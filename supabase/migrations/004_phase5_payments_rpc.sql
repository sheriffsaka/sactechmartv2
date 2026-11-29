-- Phase 5: Paystack Payment Integration, Server Verification, Webhooks & Idempotent Settlement
-- Run this migration in your Supabase SQL Editor after 001, 002, and 003 migrations.

-- 1. Extend payments table with safe non-sensitive gateway metadata (never store card numbers or CVVs)
alter table public.payments
  add column if not exists authorization_url text,
  add column if not exists access_code text,
  add column if not exists channel text,
  add column if not exists gateway_response text,
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_payments_order_created
  on public.payments(order_id, created_at desc);

-- 2. Webhook delivery audit & deduplication log
create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  payment_reference text,
  order_id uuid references public.orders(id) on delete set null,
  signature_verified boolean not null default false,
  processing_status text not null default 'received' check (
    processing_status in ('received', 'processed', 'ignored', 'failed')
  ),
  payload jsonb not null,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_webhook_events_ref
  on public.payment_webhook_events(payment_reference, event_type);

alter table public.payment_webhook_events enable row level security;

create policy "Admins read payment webhook events" on public.payment_webhook_events
  for select using (public.is_admin());

-- 3. Upgrade get_order_confirmation to include latest payment record (backward-compatible)
create or replace function public.get_order_confirmation(
  p_order_number text,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_items jsonb;
  v_reservation_expires_at timestamptz;
  v_latest_payment jsonb;
begin
  select * into v_order
  from public.orders
  where upper(order_number) = upper(trim(coalesce(p_order_number, '')))
  limit 1;

  if not found then
    return null;
  end if;

  if not (
    public.is_admin()
    or (v_user_id is not null and v_order.user_id = v_user_id)
    or (
      nullif(trim(coalesce(p_email, '')), '') is not null
      and lower(v_order.customer_email) = lower(trim(p_email))
    )
  ) then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'order_id', oi.order_id,
        'product_id', oi.product_id,
        'product_name', oi.product_name,
        'product_sku', oi.product_sku,
        'product_image', oi.product_image,
        'unit_price', oi.unit_price,
        'quantity', oi.quantity,
        'subtotal', oi.subtotal
      )
    ),
    '[]'::jsonb
  )
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  select min(ir.expires_at)
  into v_reservation_expires_at
  from public.inventory_reservations ir
  where ir.order_id = v_order.id
    and ir.status = 'reserved';

  select jsonb_build_object(
    'id', p.id,
    'order_id', p.order_id,
    'payment_reference', p.payment_reference,
    'payment_provider', p.payment_provider,
    'amount', p.amount,
    'currency', p.currency,
    'status', p.status,
    'channel', p.channel,
    'gateway_response', p.gateway_response,
    'verified_at', p.verified_at,
    'created_at', p.created_at
  )
  into v_latest_payment
  from public.payments p
  where p.order_id = v_order.id
  order by p.created_at desc
  limit 1;

  return jsonb_build_object(
    'order', to_jsonb(v_order),
    'items', v_items,
    'reservation_expires_at', v_reservation_expires_at,
    'latest_payment', v_latest_payment
  );
end;
$$;

-- 4. Server-only RPC: validate order readiness & ownership before Paystack initialization
create or replace function public.prepare_order_for_payment(
  p_order_number text,
  p_actor_user_id uuid default null,
  p_actor_is_admin boolean default false,
  p_guest_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_res_expires_at timestamptz;
begin
  perform public.release_expired_reservations();

  select * into v_order
  from public.orders
  where upper(order_number) = upper(trim(coalesce(p_order_number, '')))
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  if not (
    p_actor_is_admin
    or (p_actor_user_id is not null and v_order.user_id = p_actor_user_id)
    or (
      nullif(trim(coalesce(p_guest_email, '')), '') is not null
      and lower(v_order.customer_email) = lower(trim(p_guest_email))
    )
  ) then
    raise exception 'You are not authorized to initialize payment for this order.';
  end if;

  if v_order.payment_method <> 'paystack' then
    raise exception 'This order is configured for Pay on Delivery.';
  end if;

  if v_order.payment_status = 'paid' then
    raise exception 'This order has already been paid.';
  end if;

  if v_order.order_status <> 'pending_payment' then
    raise exception 'This order is no longer awaiting payment (status: %).', v_order.order_status;
  end if;

  if v_order.total_amount <= 0 then
    raise exception 'Order payable amount must be greater than zero.';
  end if;

  select min(expires_at) into v_res_expires_at
  from public.inventory_reservations
  where order_id = v_order.id
    and status = 'reserved';

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'customer_name', v_order.customer_name,
    'customer_email', v_order.customer_email,
    'total_amount', v_order.total_amount,
    'amount_kobo', round(v_order.total_amount * 100)::bigint,
    'currency', 'NGN',
    'reservation_expires_at', v_res_expires_at
  );
end;
$$;

-- 5. Server-only RPC: record Paystack initialization reference
create or replace function public.record_payment_initialization(
  p_order_id uuid,
  p_payment_reference text,
  p_amount numeric,
  p_authorization_url text,
  p_access_code text,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment_id uuid;
begin
  insert into public.payments (
    order_id,
    payment_reference,
    payment_provider,
    amount,
    currency,
    status,
    authorization_url,
    access_code,
    gateway_response,
    metadata
  )
  values (
    p_order_id,
    trim(p_payment_reference),
    'paystack',
    p_amount,
    'NGN',
    'pending',
    p_authorization_url,
    p_access_code,
    'Initialized with Paystack',
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (payment_reference) do update
    set authorization_url = excluded.authorization_url,
        access_code = excluded.access_code,
        updated_at = now()
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

-- 6. Server-only RPC: idempotent settlement after backend Paystack verification or webhook
create or replace function public.settle_verified_payment(
  p_payment_reference text,
  p_amount_kobo bigint,
  p_currency text,
  p_channel text default null,
  p_gateway_response text default null,
  p_verified_at timestamptz default now(),
  p_order_number_hint text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_expected_kobo bigint;
  v_prev_status text;
  v_new_status text;
  v_res record;
  v_product_stock integer;
  v_stock_shortage boolean := false;
begin
  if trim(coalesce(p_payment_reference, '')) = '' then
    raise exception 'Payment reference is required.';
  end if;

  if upper(trim(coalesce(p_currency, ''))) <> 'NGN' then
    raise exception 'Unsupported payment currency: %. Expected NGN.', p_currency;
  end if;

  -- Locate existing payment record with row lock
  select * into v_payment
  from public.payments
  where payment_reference = trim(p_payment_reference)
  for update;

  if found then
    select * into v_order
    from public.orders
    where id = v_payment.order_id
    for update;
  elsif nullif(trim(coalesce(p_order_number_hint, '')), '') is not null then
    select * into v_order
    from public.orders
    where upper(order_number) = upper(trim(p_order_number_hint))
    for update;
  end if;

  if v_order.id is null then
    raise exception 'Order corresponding to payment reference % was not found.', p_payment_reference;
  end if;

  -- Strict amount verification in kobo
  v_expected_kobo := round(v_order.total_amount * 100)::bigint;
  if p_amount_kobo is null or p_amount_kobo < v_expected_kobo then
    raise exception 'Payment amount mismatch for order %. Expected % kobo, received % kobo.',
      v_order.order_number, v_expected_kobo, coalesce(p_amount_kobo, 0);
  end if;

  -- Idempotency guard: prevent duplicate payment processing
  if v_order.payment_status = 'paid' and coalesce(v_payment.status, '') = 'paid' then
    return jsonb_build_object(
      'already_processed', true,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'customer_email', v_order.customer_email,
      'payment_status', v_order.payment_status,
      'order_status', v_order.order_status,
      'payment_reference', v_payment.payment_reference
    );
  end if;

  -- Commit active reservations or handle late verification after expiry
  for v_res in
    select ir.id, ir.product_id, ir.quantity, ir.status
    from public.inventory_reservations ir
    where ir.order_id = v_order.id
    order by ir.product_id asc
    for update
  loop
    if v_res.status = 'reserved' then
      update public.inventory_reservations
      set status = 'committed', updated_at = now()
      where id = v_res.id;
    elsif v_res.status in ('expired', 'released') then
      -- Attempt safe re-deduction if payment arrived just as reservation expired
      select stock_quantity into v_product_stock
      from public.products
      where id = v_res.product_id
      for update;

      if found and v_product_stock >= v_res.quantity then
        update public.products
        set stock_quantity = stock_quantity - v_res.quantity,
            updated_at = now()
        where id = v_res.product_id;

        insert into public.inventory_logs (
          product_id, previous_quantity, adjustment_quantity, new_quantity, reason
        )
        values (
          v_res.product_id,
          v_product_stock,
          -v_res.quantity,
          v_product_stock - v_res.quantity,
          format('Re-allocated for verified Paystack payment on order %s', v_order.order_number)
        );

        update public.inventory_reservations
        set status = 'committed', updated_at = now()
        where id = v_res.id;
      else
        v_stock_shortage := true;
      end if;
    end if;
  end loop;

  -- Upsert payment record as paid
  if v_payment.id is not null then
    update public.payments
    set status = 'paid',
        amount = v_order.total_amount,
        channel = coalesce(p_channel, channel),
        gateway_response = coalesce(p_gateway_response, 'Approved'),
        verified_at = coalesce(verified_at, p_verified_at, now()),
        updated_at = now()
    where id = v_payment.id;
  else
    insert into public.payments (
      order_id,
      payment_reference,
      payment_provider,
      amount,
      currency,
      status,
      channel,
      gateway_response,
      verified_at
    )
    values (
      v_order.id,
      trim(p_payment_reference),
      'paystack',
      v_order.total_amount,
      'NGN',
      'paid',
      p_channel,
      coalesce(p_gateway_response, 'Approved'),
      coalesce(p_verified_at, now())
    );
  end if;

  v_prev_status := v_order.order_status;
  v_new_status := case
    when v_order.order_status in ('pending_payment', 'cancelled') then 'payment_confirmed'
    else v_order.order_status
  end;

  update public.orders
  set payment_status = 'paid',
      order_status = v_new_status,
      updated_at = now()
  where id = v_order.id;

  insert into public.order_status_history (
    order_id, previous_status, new_status, notes
  )
  values (
    v_order.id,
    v_prev_status,
    v_new_status,
    case
      when v_stock_shortage then format('Paystack payment verified (ref: %s). Attention: reservation had expired; verify stock availability before dispatch.', p_payment_reference)
      else format('Paystack payment verified (ref: %s).', p_payment_reference)
    end
  );

  return jsonb_build_object(
    'already_processed', false,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'customer_email', v_order.customer_email,
    'payment_status', 'paid',
    'order_status', v_new_status,
    'payment_reference', trim(p_payment_reference),
    'stock_attention_required', v_stock_shortage
  );
end;
$$;

-- 7. Server-only RPC: record failed/abandoned Paystack attempt without overriding paid orders
create or replace function public.record_payment_failure(
  p_payment_reference text,
  p_gateway_response text default null,
  p_channel text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
begin
  select * into v_payment
  from public.payments
  where payment_reference = trim(coalesce(p_payment_reference, ''))
  for update;

  if not found or v_payment.status = 'paid' then
    return;
  end if;

  update public.payments
  set status = 'failed',
      channel = coalesce(p_channel, channel),
      gateway_response = coalesce(p_gateway_response, 'Transaction not completed'),
      updated_at = now()
  where id = v_payment.id;
end;
$$;

-- Restrict sensitive payment state-mutating RPCs strictly to service_role (Edge Functions)
revoke all on function public.prepare_order_for_payment(text, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.prepare_order_for_payment(text, uuid, boolean, text) to service_role;

revoke all on function public.record_payment_initialization(uuid, text, numeric, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_payment_initialization(uuid, text, numeric, text, text, jsonb) to service_role;

revoke all on function public.settle_verified_payment(text, bigint, text, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.settle_verified_payment(text, bigint, text, text, text, timestamptz, text) to service_role;

revoke all on function public.record_payment_failure(text, text, text) from public, anon, authenticated;
grant execute on function public.record_payment_failure(text, text, text) to service_role;

grant execute on function public.get_order_confirmation(text, text) to anon, authenticated;
