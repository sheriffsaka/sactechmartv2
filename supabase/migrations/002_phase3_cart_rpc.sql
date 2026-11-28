-- Phase 3: Persistent Guest & Authenticated Shopping Cart RPCs
-- Run this migration in your Supabase SQL Editor after 001_sactechmart_schema.sql.

-- Index for fast guest cart lookup by hash
create index if not exists idx_carts_guest_token_active
  on public.carts(guest_token_hash, status)
  where guest_token_hash is not null;

create index if not exists idx_carts_user_active
  on public.carts(user_id, status)
  where user_id is not null;

-- Helper: resolve or optionally create an active cart for authenticated user or guest hash
create or replace function public._resolve_active_cart(
  p_guest_token_hash text default null,
  p_create_if_missing boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_cart_id uuid;
  v_clean_hash text := nullif(trim(coalesce(p_guest_token_hash, '')), '');
begin
  if v_user_id is not null then
    select id into v_cart_id
    from public.carts
    where user_id = v_user_id
      and status = 'active'
    order by updated_at desc
    limit 1;

    if v_cart_id is null and p_create_if_missing then
      insert into public.carts (user_id, status)
      values (v_user_id, 'active')
      returning id into v_cart_id;
    end if;

    return v_cart_id;
  end if;

  if v_clean_hash is null or length(v_clean_hash) < 32 then
    if p_create_if_missing then
      raise exception 'A valid anonymous cart token is required.';
    end if;
    return null;
  end if;

  select id into v_cart_id
  from public.carts
  where guest_token_hash = v_clean_hash
    and user_id is null
    and status = 'active'
  order by updated_at desc
  limit 1;

  if v_cart_id is null and p_create_if_missing then
    insert into public.carts (guest_token_hash, status)
    values (v_clean_hash, 'active')
    returning id into v_cart_id;
  end if;

  return v_cart_id;
end;
$$;

-- 1. Get cart items joined with live product pricing, stock, category, and primary image
create or replace function public.get_cart_details(
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cart_id uuid;
  v_items jsonb;
begin
  v_cart_id := public._resolve_active_cart(p_guest_token_hash, false);

  if v_cart_id is null then
    return jsonb_build_object(
      'cart_id', null,
      'items', '[]'::jsonb
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', ci.id,
        'cart_id', ci.cart_id,
        'product_id', ci.product_id,
        'quantity', ci.quantity,
        'product_name', p.name,
        'product_slug', p.slug,
        'product_sku', p.sku,
        'regular_price', p.price,
        'discount_price', p.discount_price,
        'unit_price', case
          when p.discount_price is not null and p.discount_price < p.price then p.discount_price
          else p.price
        end,
        'stock_quantity', p.stock_quantity,
        'low_stock_threshold', p.low_stock_threshold,
        'is_active', p.is_active,
        'category_name', c.name,
        'category_slug', c.slug,
        'primary_image_url', (
          select pi.image_url
          from public.product_images pi
          where pi.product_id = p.id
          order by pi.display_order asc, pi.created_at asc
          limit 1
        ),
        'updated_at', ci.updated_at
      )
      order by ci.created_at asc
    ),
    '[]'::jsonb
  )
  into v_items
  from public.cart_items ci
  inner join public.products p on p.id = ci.product_id
  left join public.categories c on c.id = p.category_id
  where ci.cart_id = v_cart_id;

  return jsonb_build_object(
    'cart_id', v_cart_id,
    'items', v_items
  );
end;
$$;

-- 2. Add or set cart item quantity with server-side stock validation
create or replace function public.upsert_cart_item(
  p_product_id uuid,
  p_quantity integer,
  p_mode text default 'add',
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cart_id uuid;
  v_product record;
  v_existing_qty integer := 0;
  v_target_qty integer;
begin
  if p_mode not in ('add', 'set') then
    raise exception 'Invalid cart update mode.';
  end if;

  if p_mode = 'add' and (p_quantity is null or p_quantity <= 0) then
    raise exception 'Quantity must be at least 1.';
  end if;

  if p_mode = 'set' and (p_quantity is null or p_quantity < 0) then
    raise exception 'Quantity cannot be negative.';
  end if;

  v_cart_id := public._resolve_active_cart(p_guest_token_hash, true);

  if p_mode = 'set' and p_quantity = 0 then
    delete from public.cart_items
    where cart_id = v_cart_id
      and product_id = p_product_id;

    update public.carts set updated_at = now() where id = v_cart_id;
    return public.get_cart_details(p_guest_token_hash);
  end if;

  select id, name, stock_quantity, is_active
  into v_product
  from public.products
  where id = p_product_id
  for share;

  if not found or v_product.is_active = false then
    raise exception 'This product is no longer available.';
  end if;

  if v_product.stock_quantity <= 0 then
    raise exception '"%" is currently out of stock.', v_product.name;
  end if;

  select quantity into v_existing_qty
  from public.cart_items
  where cart_id = v_cart_id
    and product_id = p_product_id;

  v_existing_qty := coalesce(v_existing_qty, 0);
  v_target_qty := case
    when p_mode = 'add' then v_existing_qty + p_quantity
    else p_quantity
  end;

  if v_target_qty > v_product.stock_quantity then
    raise exception 'Only % unit(s) of "%" available in stock.', v_product.stock_quantity, v_product.name;
  end if;

  insert into public.cart_items (cart_id, product_id, quantity)
  values (v_cart_id, p_product_id, v_target_qty)
  on conflict (cart_id, product_id)
  do update set
    quantity = excluded.quantity,
    updated_at = now();

  update public.carts set updated_at = now() where id = v_cart_id;

  return public.get_cart_details(p_guest_token_hash);
end;
$$;

-- 3. Remove a single item from active cart
create or replace function public.remove_cart_item(
  p_product_id uuid,
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cart_id uuid;
begin
  v_cart_id := public._resolve_active_cart(p_guest_token_hash, false);

  if v_cart_id is not null then
    delete from public.cart_items
    where cart_id = v_cart_id
      and product_id = p_product_id;

    update public.carts set updated_at = now() where id = v_cart_id;
  end if;

  return public.get_cart_details(p_guest_token_hash);
end;
$$;

-- 4. Clear active cart
create or replace function public.clear_cart(
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cart_id uuid;
begin
  v_cart_id := public._resolve_active_cart(p_guest_token_hash, false);

  if v_cart_id is not null then
    delete from public.cart_items where cart_id = v_cart_id;
    update public.carts set updated_at = now() where id = v_cart_id;
  end if;

  return public.get_cart_details(p_guest_token_hash);
end;
$$;

-- 5. Merge guest cart into authenticated user cart on login, validating live stock & active status
create or replace function public.merge_guest_cart_to_user(
  p_guest_token_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_hash text := nullif(trim(coalesce(p_guest_token_hash, '')), '');
  v_guest_cart_id uuid;
  v_user_cart_id uuid;
  v_item record;
  v_existing_qty integer;
  v_merged_qty integer;
  v_merged_count integer := 0;
  v_adjusted_count integer := 0;
  v_removed_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required to merge carts.';
  end if;

  if v_clean_hash is null or length(v_clean_hash) < 32 then
    return jsonb_build_object(
      'merged_count', 0,
      'adjusted_count', 0,
      'removed_count', 0
    );
  end if;

  select id into v_guest_cart_id
  from public.carts
  where guest_token_hash = v_clean_hash
    and user_id is null
    and status = 'active'
  order by updated_at desc
  limit 1;

  if v_guest_cart_id is null then
    return jsonb_build_object(
      'merged_count', 0,
      'adjusted_count', 0,
      'removed_count', 0
    );
  end if;

  select id into v_user_cart_id
  from public.carts
  where user_id = v_user_id
    and status = 'active'
  order by updated_at desc
  limit 1;

  if v_user_cart_id is null then
    insert into public.carts (user_id, status)
    values (v_user_id, 'active')
    returning id into v_user_cart_id;
  end if;

  for v_item in
    select ci.product_id, ci.quantity, p.stock_quantity, p.is_active
    from public.cart_items ci
    inner join public.products p on p.id = ci.product_id
    where ci.cart_id = v_guest_cart_id
  loop
    if v_item.is_active = false or v_item.stock_quantity <= 0 then
      v_removed_count := v_removed_count + 1;
      continue;
    end if;

    select quantity into v_existing_qty
    from public.cart_items
    where cart_id = v_user_cart_id
      and product_id = v_item.product_id;

    v_existing_qty := coalesce(v_existing_qty, 0);
    v_merged_qty := least(v_existing_qty + v_item.quantity, v_item.stock_quantity);

    if v_merged_qty < (v_existing_qty + v_item.quantity) then
      v_adjusted_count := v_adjusted_count + 1;
    end if;

    if v_merged_qty > 0 then
      insert into public.cart_items (cart_id, product_id, quantity)
      values (v_user_cart_id, v_item.product_id, v_merged_qty)
      on conflict (cart_id, product_id)
      do update set
        quantity = excluded.quantity,
        updated_at = now();

      v_merged_count := v_merged_count + 1;
    end if;
  end loop;

  delete from public.cart_items where cart_id = v_guest_cart_id;
  update public.carts
  set status = 'merged', updated_at = now()
  where id = v_guest_cart_id;

  update public.carts set updated_at = now() where id = v_user_cart_id;

  return jsonb_build_object(
    'merged_count', v_merged_count,
    'adjusted_count', v_adjusted_count,
    'removed_count', v_removed_count
  );
end;
$$;

grant execute on function public.get_cart_details(text) to anon, authenticated;
grant execute on function public.upsert_cart_item(uuid, integer, text, text) to anon, authenticated;
grant execute on function public.remove_cart_item(uuid, text) to anon, authenticated;
grant execute on function public.clear_cart(text) to anon, authenticated;
grant execute on function public.merge_guest_cart_to_user(text) to authenticated;
