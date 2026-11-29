-- Phase 4: Checkout, Transactional Order Creation, Inventory Reservation & Guest Order Verification
-- Run this migration in your Supabase SQL Editor after 001_sactechmart_schema.sql and 002_phase3_cart_rpc.sql.

-- 1. Extend orders table for structured delivery metadata & duplicate-order idempotency
alter table public.orders
  add column if not exists city text,
  add column if not exists state text,
  add column if not exists delivery_instructions text,
  add column if not exists coupon_code text,
  add column if not exists idempotency_key text;

create unique index if not exists idx_orders_idempotency_key
  on public.orders(idempotency_key)
  where idempotency_key is not null;

-- 2. Inventory reservations for online payment expiry protection (PRD Section 8)
create table if not exists public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  status text not null default 'reserved' check (status in ('reserved', 'committed', 'released', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_inventory_reservations_expiry
  on public.inventory_reservations(status, expires_at)
  where status = 'reserved';

alter table public.inventory_reservations enable row level security;

create policy "Admins manage inventory reservations" on public.inventory_reservations
  for all using (public.is_admin());

-- 3. Default store_settings configuration (idempotent seed)
insert into public.store_settings (setting_key, setting_value)
values
  (
    'payment_methods',
    '{"paystack": true, "pay_on_delivery": true}'::jsonb
  ),
  (
    'delivery_config',
    '{
      "default_fee": 3500,
      "free_delivery_threshold": 150000,
      "state_fees": {
        "Lagos": 2000,
        "FCT - Abuja": 3000,
        "Ogun": 2500,
        "Oyo": 2800,
        "Rivers": 3500
      }
    }'::jsonb
  ),
  (
    'tax_config',
    '{"enabled": false, "rate": 0.075, "label": "VAT (7.5%)"}'::jsonb
  ),
  (
    'reservation_config',
    '{"expiry_minutes": 15}'::jsonb
  )
on conflict (setting_key) do nothing;

-- 4. Helper: release expired unpaid online reservations safely
create or replace function public.release_expired_reservations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res record;
  v_prev_qty integer;
  v_new_qty integer;
  v_released_count integer := 0;
begin
  for v_res in
    select ir.id as reservation_id, ir.order_id, ir.product_id, ir.quantity, o.order_number, o.order_status, o.payment_status
    from public.inventory_reservations ir
    inner join public.orders o on o.id = ir.order_id
    where ir.status = 'reserved'
      and ir.expires_at < now()
    order by ir.product_id asc
    for update of ir skip locked
  loop
    if v_res.payment_status = 'paid' then
      update public.inventory_reservations
      set status = 'committed', updated_at = now()
      where id = v_res.reservation_id;
      continue;
    end if;

    select stock_quantity into v_prev_qty
    from public.products
    where id = v_res.product_id
    for update;

    if found then
      v_new_qty := v_prev_qty + v_res.quantity;
      update public.products
      set stock_quantity = v_new_qty, updated_at = now()
      where id = v_res.product_id;

      insert into public.inventory_logs (
        product_id, previous_quantity, adjustment_quantity, new_quantity, reason
      )
      values (
        v_res.product_id,
        v_prev_qty,
        v_res.quantity,
        v_new_qty,
        format('Expired reservation released for order %s', v_res.order_number)
      );
    end if;

    update public.inventory_reservations
    set status = 'expired', updated_at = now()
    where id = v_res.reservation_id;

    if v_res.order_status = 'pending_payment' then
      update public.orders
      set order_status = 'cancelled',
          payment_status = 'failed',
          updated_at = now()
      where id = v_res.order_id;

      insert into public.order_status_history (
        order_id, previous_status, new_status, notes
      )
      values (
        v_res.order_id,
        'pending_payment',
        'cancelled',
        'Payment reservation window expired.'
      );
    end if;

    v_released_count := v_released_count + 1;
  end loop;

  return v_released_count;
end;
$$;

-- 5. Helper: compute delivery fee, coupon discount, tax, and enabled payment methods from store_settings
create or replace function public._compute_checkout_totals(
  p_subtotal numeric,
  p_state text,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delivery_cfg jsonb;
  v_tax_cfg jsonb;
  v_payment_cfg jsonb;
  v_default_fee numeric := 3500;
  v_free_threshold numeric := 0;
  v_delivery_fee numeric := 0;
  v_state_clean text := trim(coalesce(p_state, ''));
  v_coupon record;
  v_coupon_clean text := upper(nullif(trim(coalesce(p_coupon_code, '')), ''));
  v_discount numeric := 0;
  v_coupon_valid boolean := false;
  v_coupon_message text := null;
  v_tax_enabled boolean := false;
  v_tax_rate numeric := 0;
  v_tax_amount numeric := 0;
  v_total numeric := 0;
begin
  select setting_value into v_delivery_cfg
  from public.store_settings where setting_key = 'delivery_config';

  select setting_value into v_tax_cfg
  from public.store_settings where setting_key = 'tax_config';

  select setting_value into v_payment_cfg
  from public.store_settings where setting_key = 'payment_methods';

  if v_delivery_cfg is not null then
    v_default_fee := coalesce((v_delivery_cfg->>'default_fee')::numeric, 3500);
    v_free_threshold := coalesce((v_delivery_cfg->>'free_delivery_threshold')::numeric, 0);

    if v_state_clean <> '' and (v_delivery_cfg->'state_fees') ? v_state_clean then
      v_delivery_fee := coalesce(((v_delivery_cfg->'state_fees')->>v_state_clean)::numeric, v_default_fee);
    else
      v_delivery_fee := v_default_fee;
    end if;

    if v_free_threshold > 0 and p_subtotal >= v_free_threshold then
      v_delivery_fee := 0;
    end if;
  else
    v_delivery_fee := 3500;
  end if;

  if p_subtotal <= 0 then
    v_delivery_fee := 0;
  end if;

  -- Coupon validation
  if v_coupon_clean is not null then
    select * into v_coupon
    from public.coupons
    where upper(code) = v_coupon_clean
      and is_active = true
    limit 1;

    if not found then
      v_coupon_message := 'Coupon code was not found or is inactive.';
    elsif v_coupon.start_date is not null and v_coupon.start_date > now() then
      v_coupon_message := 'This coupon is not active yet.';
    elsif v_coupon.expiry_date is not null and v_coupon.expiry_date < now() then
      v_coupon_message := 'This coupon has expired.';
    elsif v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then
      v_coupon_message := 'This coupon has reached its usage limit.';
    elsif p_subtotal < coalesce(v_coupon.minimum_order_amount, 0) then
      v_coupon_message := format('Minimum order of NGN %s required for this coupon.', v_coupon.minimum_order_amount);
    else
      v_coupon_valid := true;
      if v_coupon.discount_type = 'percentage' then
        v_discount := round((p_subtotal * (v_coupon.discount_value / 100.0)), 2);
      else
        v_discount := v_coupon.discount_value;
      end if;
      v_discount := least(v_discount, p_subtotal);
      v_coupon_message := 'Coupon applied.';
    end if;
  end if;

  -- Tax calculation
  if v_tax_cfg is not null then
    v_tax_enabled := coalesce((v_tax_cfg->>'enabled')::boolean, false);
    v_tax_rate := coalesce((v_tax_cfg->>'rate')::numeric, 0);
    if v_tax_enabled and v_tax_rate > 0 then
      v_tax_amount := round(greatest(0, p_subtotal - v_discount) * v_tax_rate, 2);
    end if;
  end if;

  v_total := round(greatest(0, p_subtotal - v_discount) + v_delivery_fee + v_tax_amount, 2);

  return jsonb_build_object(
    'subtotal', round(p_subtotal, 2),
    'delivery_fee', round(v_delivery_fee, 2),
    'discount_amount', round(v_discount, 2),
    'tax_amount', round(v_tax_amount, 2),
    'total_amount', v_total,
    'coupon_code', case when v_coupon_valid then v_coupon_clean else null end,
    'coupon_valid', v_coupon_valid,
    'coupon_message', v_coupon_message,
    'payment_methods', coalesce(v_payment_cfg, '{"paystack": true, "pay_on_delivery": true}'::jsonb)
  );
end;
$$;

-- 6. Quote RPC for live Checkout Step 4 Order Summary preview
create or replace function public.get_checkout_quote(
  p_state text default '',
  p_coupon_code text default null,
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cart_id uuid;
  v_subtotal numeric := 0;
  v_has_issues boolean := false;
  v_item_count integer := 0;
  v_totals jsonb;
begin
  perform public.release_expired_reservations();

  v_cart_id := public._resolve_active_cart(p_guest_token_hash, false);
  if v_cart_id is null then
    return public._compute_checkout_totals(0, p_state, p_coupon_code) || jsonb_build_object(
      'item_count', 0,
      'has_issues', false
    );
  end if;

  select
    coalesce(sum(ci.quantity), 0),
    coalesce(sum(
      ci.quantity * (
        case
          when p.discount_price is not null and p.discount_price < p.price then p.discount_price
          else p.price
        end
      )
    ), 0),
    coalesce(bool_or(p.is_active = false or p.stock_quantity < ci.quantity or p.stock_quantity <= 0), false)
  into v_item_count, v_subtotal, v_has_issues
  from public.cart_items ci
  inner join public.products p on p.id = ci.product_id
  where ci.cart_id = v_cart_id;

  v_totals := public._compute_checkout_totals(v_subtotal, p_state, p_coupon_code);

  return v_totals || jsonb_build_object(
    'item_count', v_item_count,
    'has_issues', v_has_issues
  );
end;
$$;

-- 7. Transactional Order Creation RPC (concurrency-safe locking + inventory deduction/reservation)
create or replace function public.create_checkout_order(
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_address_line text,
  p_city text,
  p_state text,
  p_delivery_instructions text default null,
  p_payment_method text default 'paystack',
  p_coupon_code text default null,
  p_idempotency_key text default null,
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_cart_id uuid;
  v_existing_order public.orders%rowtype;
  v_clean_idem text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_item record;
  v_subtotal numeric := 0;
  v_totals jsonb;
  v_payment_cfg jsonb;
  v_expiry_minutes integer := 15;
  v_res_cfg jsonb;
  v_order_number text;
  v_order_id uuid;
  v_initial_order_status text;
  v_full_delivery_address text;
  v_effective_price numeric;
  v_applied_coupon text;
begin
  -- Validate inputs
  if trim(coalesce(p_customer_name, '')) = '' then
    raise exception 'Full name is required.';
  end if;
  if trim(coalesce(p_customer_email, '')) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email address is required.';
  end if;
  if trim(coalesce(p_customer_phone, '')) = '' then
    raise exception 'Phone number is required.';
  end if;
  if trim(coalesce(p_address_line, '')) = '' then
    raise exception 'Delivery address is required.';
  end if;
  if trim(coalesce(p_city, '')) = '' then
    raise exception 'City or town is required.';
  end if;
  if trim(coalesce(p_state, '')) = '' then
    raise exception 'Delivery state is required.';
  end if;
  if p_payment_method not in ('paystack', 'pay_on_delivery') then
    raise exception 'Unsupported payment method selected.';
  end if;

  -- Idempotency guard against duplicate order submissions
  if v_clean_idem is not null then
    select * into v_existing_order
    from public.orders
    where idempotency_key = v_clean_idem
    limit 1;

    if found then
      return public.get_order_confirmation(v_existing_order.order_number, v_existing_order.customer_email);
    end if;
  end if;

  -- Verify payment method is enabled in store_settings
  select setting_value into v_payment_cfg
  from public.store_settings where setting_key = 'payment_methods';

  if v_payment_cfg is not null and coalesce((v_payment_cfg->>p_payment_method)::boolean, false) = false then
    raise exception 'The selected payment method is currently disabled.';
  end if;

  -- Release expired online payment reservations before checking stock
  perform public.release_expired_reservations();

  v_cart_id := public._resolve_active_cart(p_guest_token_hash, false);
  if v_cart_id is null then
    raise exception 'Your shopping cart is empty.';
  end if;

  -- Lock cart items and product rows in deterministic order to prevent concurrent overselling
  for v_item in
    select
      ci.product_id,
      ci.quantity,
      p.name,
      p.sku,
      p.price,
      p.discount_price,
      p.stock_quantity,
      p.is_active,
      (
        select pi.image_url
        from public.product_images pi
        where pi.product_id = p.id
        order by pi.display_order asc, pi.created_at asc
        limit 1
      ) as primary_image
    from public.cart_items ci
    inner join public.products p on p.id = ci.product_id
    where ci.cart_id = v_cart_id
    order by ci.product_id asc
    for update of p
  loop
    if v_item.is_active = false then
      raise exception '"%" is no longer available.', v_item.name;
    end if;
    if v_item.stock_quantity < v_item.quantity then
      raise exception 'Insufficient stock for "%". Only % unit(s) remaining.', v_item.name, v_item.stock_quantity;
    end if;

    v_effective_price := case
      when v_item.discount_price is not null and v_item.discount_price < v_item.price
        then v_item.discount_price
      else v_item.price
    end;

    v_subtotal := v_subtotal + (v_effective_price * v_item.quantity);
  end loop;

  if v_subtotal <= 0 then
    raise exception 'Your shopping cart is empty.';
  end if;

  v_totals := public._compute_checkout_totals(v_subtotal, p_state, p_coupon_code);
  v_applied_coupon := v_totals->>'coupon_code';

  -- Atomically increment coupon usage if valid
  if v_applied_coupon is not null then
    update public.coupons
    set used_count = used_count + 1
    where upper(code) = v_applied_coupon
      and is_active = true
      and (usage_limit is null or used_count < usage_limit);

    if not found then
      raise exception 'The applied coupon is no longer available.';
    end if;
  end if;

  -- Generate unique order reference
  v_order_number := 'STM-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6));
  v_initial_order_status := case
    when p_payment_method = 'pay_on_delivery' then 'processing'
    else 'pending_payment'
  end;

  v_full_delivery_address := concat_ws(', ', trim(p_address_line), trim(p_city), trim(p_state));

  insert into public.orders (
    order_number,
    user_id,
    customer_name,
    customer_email,
    customer_phone,
    delivery_address,
    city,
    state,
    delivery_instructions,
    coupon_code,
    idempotency_key,
    subtotal,
    delivery_fee,
    discount_amount,
    tax_amount,
    total_amount,
    payment_method,
    payment_status,
    order_status
  )
  values (
    v_order_number,
    v_user_id,
    trim(p_customer_name),
    lower(trim(p_customer_email)),
    trim(p_customer_phone),
    v_full_delivery_address,
    trim(p_city),
    trim(p_state),
    nullif(trim(coalesce(p_delivery_instructions, '')), ''),
    v_applied_coupon,
    v_clean_idem,
    (v_totals->>'subtotal')::numeric,
    (v_totals->>'delivery_fee')::numeric,
    (v_totals->>'discount_amount')::numeric,
    (v_totals->>'tax_amount')::numeric,
    (v_totals->>'total_amount')::numeric,
    p_payment_method,
    'pending',
    v_initial_order_status
  )
  returning id into v_order_id;

  select setting_value into v_res_cfg
  from public.store_settings where setting_key = 'reservation_config';
  if v_res_cfg is not null then
    v_expiry_minutes := coalesce((v_res_cfg->>'expiry_minutes')::integer, 15);
  end if;

  -- Create immutable order_items, deduct stock, and reserve/log inventory
  for v_item in
    select
      ci.product_id,
      ci.quantity,
      p.name,
      p.sku,
      p.price,
      p.discount_price,
      p.stock_quantity,
      (
        select pi.image_url
        from public.product_images pi
        where pi.product_id = p.id
        order by pi.display_order asc, pi.created_at asc
        limit 1
      ) as primary_image
    from public.cart_items ci
    inner join public.products p on p.id = ci.product_id
    where ci.cart_id = v_cart_id
    order by ci.product_id asc
  loop
    v_effective_price := case
      when v_item.discount_price is not null and v_item.discount_price < v_item.price
        then v_item.discount_price
      else v_item.price
    end;

    insert into public.order_items (
      order_id, product_id, product_name, product_sku, product_image, unit_price, quantity, subtotal
    )
    values (
      v_order_id,
      v_item.product_id,
      v_item.name,
      v_item.sku,
      v_item.primary_image,
      v_effective_price,
      v_item.quantity,
      round(v_effective_price * v_item.quantity, 2)
    );

    update public.products
    set stock_quantity = stock_quantity - v_item.quantity,
        updated_at = now()
    where id = v_item.product_id;

    insert into public.inventory_logs (
      product_id, previous_quantity, adjustment_quantity, new_quantity, reason, adjusted_by
    )
    values (
      v_item.product_id,
      v_item.stock_quantity,
      -v_item.quantity,
      v_item.stock_quantity - v_item.quantity,
      case
        when p_payment_method = 'paystack' then format('Reserved for online order %s', v_order_number)
        else format('Deducted for Pay on Delivery order %s', v_order_number)
      end,
      v_user_id
    );

    if p_payment_method = 'paystack' then
      insert into public.inventory_reservations (
        order_id, product_id, quantity, status, expires_at
      )
      values (
        v_order_id,
        v_item.product_id,
        v_item.quantity,
        'reserved',
        now() + make_interval(mins => v_expiry_minutes)
      );
    end if;
  end loop;

  insert into public.order_status_history (
    order_id, previous_status, new_status, changed_by, notes
  )
  values (
    v_order_id,
    null,
    v_initial_order_status,
    v_user_id,
    case
      when p_payment_method = 'pay_on_delivery' then 'Order created with Pay on Delivery.'
      else 'Order created; inventory reserved pending Paystack payment verification.'
    end
  );

  -- Clear converted cart
  delete from public.cart_items where cart_id = v_cart_id;
  update public.carts
  set status = 'converted', updated_at = now()
  where id = v_cart_id;

  return public.get_order_confirmation(v_order_number, trim(p_customer_email));
end;
$$;

-- 8. Secure Order Confirmation & Guest Order Verification Lookup RPC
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
begin
  select * into v_order
  from public.orders
  where upper(order_number) = upper(trim(coalesce(p_order_number, '')))
  limit 1;

  if not found then
    return null;
  end if;

  -- Authorization check: owner, admin, or verified guest email match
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

  return jsonb_build_object(
    'order', to_jsonb(v_order),
    'items', v_items,
    'reservation_expires_at', v_reservation_expires_at
  );
end;
$$;

grant execute on function public.release_expired_reservations() to anon, authenticated;
grant execute on function public.get_checkout_quote(text, text, text) to anon, authenticated;
grant execute on function public.create_checkout_order(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_order_confirmation(text, text) to anon, authenticated;
