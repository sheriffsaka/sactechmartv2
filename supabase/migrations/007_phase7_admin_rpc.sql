-- Phase 7: Administration (Dashboard Analytics, Product/Inventory Transactions, Order Fulfillment & Customer Control)
-- Run this migration in your Supabase SQL Editor after 001 through 006.

-- 1. Track whether a cancelled/refunded order has already had its inventory restored (prevents double-restoration)
alter table public.orders
  add column if not exists stock_restored boolean not null default false;

create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_orders_status on public.orders(order_status, payment_status);
create index if not exists idx_inventory_logs_created_at on public.inventory_logs(created_at desc);

-- 2. RPC: Admin Dashboard Overview & Analytics
create or replace function public.admin_get_dashboard_overview(
  p_days integer default 14
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days integer := greatest(7, least(coalesce(p_days, 14), 90));
  v_summary jsonb;
  v_sales_series jsonb;
  v_order_distribution jsonb;
  v_best_selling jsonb;
  v_recent_orders jsonb;
  v_low_stock_items jsonb;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  -- Clean up any stale unpaid reservations so stock numbers reflect accurate availability
  perform public.release_expired_reservations();

  select jsonb_build_object(
    'total_products', (select count(*)::int from public.products),
    'active_products', (select count(*)::int from public.products where is_active = true),
    'out_of_stock_products', (select count(*)::int from public.products where is_active = true and stock_quantity <= 0),
    'low_stock_products', (select count(*)::int from public.products where is_active = true and stock_quantity > 0 and stock_quantity <= low_stock_threshold),
    'total_orders', (select count(*)::int from public.orders),
    'pending_orders', (select count(*)::int from public.orders where order_status in ('pending_payment', 'payment_confirmed', 'processing', 'ready_for_dispatch', 'shipped', 'out_for_delivery')),
    'completed_orders', (select count(*)::int from public.orders where order_status = 'delivered'),
    'cancelled_orders', (select count(*)::int from public.orders where order_status in ('cancelled', 'refunded')),
    'guest_orders', (select count(*)::int from public.orders where user_id is null),
    'registered_orders', (select count(*)::int from public.orders where user_id is not null),
    'total_customers', (
      select count(*)::int
      from public.profiles p
      where not exists (
        select 1 from public.user_roles ur
        where ur.user_id = p.id and ur.role in ('admin', 'super_admin')
      )
    ),
    'total_sales', (
      select coalesce(sum(total_amount), 0)::numeric(12,2)
      from public.orders
      where order_status not in ('cancelled', 'refunded')
        and (payment_status = 'paid' or (payment_method = 'pay_on_delivery' and order_status = 'delivered'))
    ),
    'average_order_value', (
      select coalesce(round(avg(total_amount), 2), 0)::numeric(12,2)
      from public.orders
      where order_status not in ('cancelled', 'refunded')
    )
  ) into v_summary;

  -- Daily sales over time
  with day_grid as (
    select generate_series(
      (current_date - (v_days - 1)),
      current_date,
      interval '1 day'
    )::date as day
  ),
  daily_orders as (
    select
      created_at::date as day,
      count(*)::int as order_count,
      coalesce(sum(
        case
          when order_status not in ('cancelled', 'refunded')
            and (payment_status = 'paid' or (payment_method = 'pay_on_delivery' and order_status = 'delivered'))
            then total_amount
          else 0
        end
      ), 0)::numeric(12,2) as revenue
    from public.orders
    where created_at >= (current_date - (v_days - 1))
    group by created_at::date
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(dg.day, 'YYYY-MM-DD'),
        'label', to_char(dg.day, 'Mon DD'),
        'orders', coalesce(dord.order_count, 0),
        'revenue', coalesce(dord.revenue, 0)
      )
      order by dg.day asc
    ),
    '[]'::jsonb
  )
  into v_sales_series
  from day_grid dg
  left join daily_orders dord on dord.day = dg.day;

  -- Order status distribution
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'status', s.order_status,
        'count', s.cnt
      )
      order by s.cnt desc
    ),
    '[]'::jsonb
  )
  into v_order_distribution
  from (
    select order_status, count(*)::int as cnt
    from public.orders
    group by order_status
  ) s;

  -- Best-selling products
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_id', bs.product_id,
        'product_name', bs.product_name,
        'product_sku', bs.product_sku,
        'units_sold', bs.units_sold,
        'revenue', bs.revenue
      )
      order by bs.units_sold desc, bs.revenue desc
    ),
    '[]'::jsonb
  )
  into v_best_selling
  from (
    select
      oi.product_id,
      max(oi.product_name) as product_name,
      max(oi.product_sku) as product_sku,
      sum(oi.quantity)::int as units_sold,
      sum(oi.subtotal)::numeric(12,2) as revenue
    from public.order_items oi
    inner join public.orders o on o.id = oi.order_id
    where o.order_status not in ('cancelled', 'refunded')
    group by oi.product_id, oi.product_sku
    order by sum(oi.quantity) desc, sum(oi.subtotal) desc
    limit 6
  ) bs;

  -- Recent orders
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', ro.id,
        'order_number', ro.order_number,
        'customer_name', ro.customer_name,
        'customer_email', ro.customer_email,
        'total_amount', ro.total_amount,
        'payment_method', ro.payment_method,
        'payment_status', ro.payment_status,
        'order_status', ro.order_status,
        'is_guest', (ro.user_id is null),
        'created_at', ro.created_at
      )
      order by ro.created_at desc
    ),
    '[]'::jsonb
  )
  into v_recent_orders
  from (
    select *
    from public.orders
    order by created_at desc
    limit 8
  ) ro;

  -- Low stock / out of stock active products
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', lp.id,
        'name', lp.name,
        'sku', lp.sku,
        'stock_quantity', lp.stock_quantity,
        'low_stock_threshold', lp.low_stock_threshold
      )
      order by lp.stock_quantity asc, lp.name asc
    ),
    '[]'::jsonb
  )
  into v_low_stock_items
  from (
    select id, name, sku, stock_quantity, low_stock_threshold
    from public.products
    where is_active = true
      and stock_quantity <= low_stock_threshold
    order by stock_quantity asc, name asc
    limit 8
  ) lp;

  return jsonb_build_object(
    'summary', v_summary,
    'sales_series', v_sales_series,
    'order_distribution', v_order_distribution,
    'best_selling_products', v_best_selling,
    'recent_orders', v_recent_orders,
    'low_stock_items', v_low_stock_items
  );
end;
$$;

-- 3. RPC: Transactional Inventory Adjustment with Audit Log
create or replace function public.admin_adjust_product_stock(
  p_product_id uuid,
  p_adjustment integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_clean_reason text := trim(coalesce(p_reason, ''));
  v_product public.products%rowtype;
  v_new_qty integer;
  v_log public.inventory_logs%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  if p_adjustment is null or p_adjustment = 0 then
    raise exception 'Adjustment quantity must be a non-zero integer.';
  end if;

  if v_clean_reason = '' then
    raise exception 'A reason is required for every inventory adjustment.';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Product not found.';
  end if;

  v_new_qty := v_product.stock_quantity + p_adjustment;
  if v_new_qty < 0 then
    raise exception 'Cannot reduce stock below 0 (current stock: %, requested change: %).',
      v_product.stock_quantity, p_adjustment;
  end if;

  update public.products
  set stock_quantity = v_new_qty,
      updated_at = now()
  where id = p_product_id
  returning * into v_product;

  insert into public.inventory_logs (
    product_id,
    previous_quantity,
    adjustment_quantity,
    new_quantity,
    reason,
    adjusted_by
  )
  values (
    p_product_id,
    v_product.stock_quantity - p_adjustment,
    p_adjustment,
    v_new_qty,
    v_clean_reason,
    v_admin_id
  )
  returning * into v_log;

  return jsonb_build_object(
    'product', to_jsonb(v_product),
    'log', to_jsonb(v_log)
  );
end;
$$;

-- 4. RPC: Atomic Product Create / Update with Images & Initial Stock Audit
create or replace function public.admin_save_product(
  p_product_id uuid default null,
  p_category_id uuid default null,
  p_name text default '',
  p_slug text default '',
  p_sku text default '',
  p_description text default null,
  p_price numeric default 0,
  p_discount_price numeric default null,
  p_stock_quantity integer default 0,
  p_low_stock_threshold integer default 5,
  p_is_featured boolean default false,
  p_is_active boolean default true,
  p_image_urls text[] default array[]::text[]
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_slug text := lower(trim(coalesce(p_slug, '')));
  v_clean_sku text := upper(trim(coalesce(p_sku, '')));
  v_existing public.products%rowtype;
  v_saved public.products%rowtype;
  v_img text;
  v_idx integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  if v_clean_name = '' then
    raise exception 'Product name is required.';
  end if;
  if v_clean_slug = '' then
    raise exception 'Product slug is required.';
  end if;
  if v_clean_sku = '' then
    raise exception 'Product SKU is required.';
  end if;
  if p_price is null or p_price < 0 then
    raise exception 'Regular price must be zero or greater.';
  end if;
  if p_discount_price is not null and (p_discount_price < 0 or p_discount_price > p_price) then
    raise exception 'Discount price must be between 0 and regular price.';
  end if;
  if p_stock_quantity is null or p_stock_quantity < 0 then
    raise exception 'Stock quantity cannot be negative.';
  end if;

  if p_product_id is null then
    insert into public.products (
      category_id,
      name,
      slug,
      sku,
      description,
      price,
      discount_price,
      stock_quantity,
      low_stock_threshold,
      is_featured,
      is_active
    )
    values (
      p_category_id,
      v_clean_name,
      v_clean_slug,
      v_clean_sku,
      nullif(trim(coalesce(p_description, '')), ''),
      p_price,
      p_discount_price,
      p_stock_quantity,
      greatest(0, coalesce(p_low_stock_threshold, 5)),
      coalesce(p_is_featured, false),
      coalesce(p_is_active, true)
    )
    returning * into v_saved;

    if p_stock_quantity > 0 then
      insert into public.inventory_logs (
        product_id, previous_quantity, adjustment_quantity, new_quantity, reason, adjusted_by
      )
      values (
        v_saved.id, 0, p_stock_quantity, p_stock_quantity, 'Initial stock on product creation', v_admin_id
      );
    end if;
  else
    select * into v_existing
    from public.products
    where id = p_product_id
    for update;

    if not found then
      raise exception 'Product not found.';
    end if;

    update public.products
    set category_id = p_category_id,
        name = v_clean_name,
        slug = v_clean_slug,
        sku = v_clean_sku,
        description = nullif(trim(coalesce(p_description, '')), ''),
        price = p_price,
        discount_price = p_discount_price,
        low_stock_threshold = greatest(0, coalesce(p_low_stock_threshold, 5)),
        is_featured = coalesce(p_is_featured, false),
        is_active = coalesce(p_is_active, true),
        updated_at = now()
    where id = p_product_id
    returning * into v_saved;
  end if;

  -- Sync ordered product_images when provided
  if p_image_urls is not null then
    delete from public.product_images where product_id = v_saved.id;

    foreach v_img in array p_image_urls loop
      v_img := trim(coalesce(v_img, ''));
      if v_img <> '' and (v_img ~* '^https?://' or v_img like '/%') then
        insert into public.product_images (product_id, image_url, display_order)
        values (v_saved.id, v_img, v_idx);
        v_idx := v_idx + 1;
      end if;
    end loop;
  end if;

  return v_saved;
end;
$$;

-- 5. RPC: Admin Order Status Update with History Audit & Single-Restore Inventory Guard
create or replace function public.admin_update_order_status(
  p_order_id uuid,
  p_new_status text,
  p_notes text default null,
  p_restore_stock boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_prev_status text;
  v_clean_status text := trim(coalesce(p_new_status, ''));
  v_clean_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_new_payment_status text;
  v_item record;
  v_product public.products%rowtype;
  v_restored_units integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  if v_clean_status not in (
    'pending_payment', 'payment_confirmed', 'processing',
    'ready_for_dispatch', 'shipped', 'out_for_delivery',
    'delivered', 'cancelled', 'refunded'
  ) then
    raise exception 'Invalid order status: %.', v_clean_status;
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  v_prev_status := v_order.order_status;

  if v_order.payment_method = 'paystack'
    and v_order.payment_status <> 'paid'
    and v_clean_status in ('payment_confirmed', 'processing', 'ready_for_dispatch', 'shipped', 'out_for_delivery', 'delivered')
  then
    raise exception 'Cannot advance an unpaid Paystack order to "%". Wait for Paystack payment verification.', v_clean_status;
  end if;

  if v_clean_status = 'refunded' and v_order.payment_status <> 'paid' then
    raise exception 'Only paid orders can be marked as refunded. Use "cancelled" for unpaid orders.';
  end if;

  v_new_payment_status := v_order.payment_status;

  if v_clean_status = 'refunded' then
    v_new_payment_status := 'refunded';
    update public.payments
    set status = 'refunded', updated_at = now()
    where order_id = v_order.id and status = 'paid';
  elsif v_order.payment_method = 'pay_on_delivery' and v_clean_status in ('payment_confirmed', 'delivered') and v_order.payment_status = 'pending' then
    v_new_payment_status := 'paid';
  elsif v_clean_status = 'cancelled' and v_order.payment_status = 'pending' then
    v_new_payment_status := 'failed';
  end if;

  if v_clean_status in ('cancelled', 'refunded')
    and coalesce(p_restore_stock, true) = true
    and v_order.stock_restored = false
  then
    update public.inventory_reservations
    set status = 'released', updated_at = now()
    where order_id = v_order.id
      and status = 'reserved';

    for v_item in
      select oi.product_id, oi.quantity
      from public.order_items oi
      where oi.order_id = v_order.id
        and oi.product_id is not null
      order by oi.product_id asc
    loop
      select * into v_product
      from public.products
      where id = v_item.product_id
      for update;

      if found then
        update public.products
        set stock_quantity = stock_quantity + v_item.quantity,
            updated_at = now()
        where id = v_product.id;

        insert into public.inventory_logs (
          product_id, previous_quantity, adjustment_quantity, new_quantity, reason, adjusted_by
        )
        values (
          v_product.id,
          v_product.stock_quantity,
          v_item.quantity,
          v_product.stock_quantity + v_item.quantity,
          format('Restored from %s order %s', v_clean_status, v_order.order_number),
          v_admin_id
        );

        v_restored_units := v_restored_units + v_item.quantity;
      end if;
    end loop;

    update public.orders
    set stock_restored = true
    where id = v_order.id;
  end if;

  update public.orders
  set order_status = v_clean_status,
      payment_status = v_new_payment_status,
      updated_at = now()
  where id = v_order.id
  returning * into v_order;

  insert into public.order_status_history (
    order_id, previous_status, new_status, changed_by, notes
  )
  values (
    v_order.id,
    v_prev_status,
    v_clean_status,
    v_admin_id,
    coalesce(
      v_clean_notes,
      case
        when v_restored_units > 0 then format('Status updated to %s (%s unit(s) restored to stock).', v_clean_status, v_restored_units)
        else format('Status updated to %s by administrator.', v_clean_status)
      end
    )
  );

  return jsonb_build_object(
    'order', to_jsonb(v_order),
    'restored_units', v_restored_units
  );
end;
$$;

-- 6. RPC: Admin Customers Directory & Order Summaries
create or replace function public.admin_get_customers(
  p_search text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_search text := lower(trim(coalesce(p_search, '')));
  v_rows jsonb;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'full_name', c.full_name,
        'email', c.email,
        'phone', c.phone,
        'is_active', c.is_active,
        'created_at', c.created_at,
        'updated_at', c.updated_at,
        'order_count', c.order_count,
        'total_spent', c.total_spent,
        'last_order_at', c.last_order_at,
        'address_count', c.address_count
      )
      order by c.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      p.id,
      p.full_name,
      p.email,
      p.phone,
      p.is_active,
      p.created_at,
      p.updated_at,
      count(o.id)::int as order_count,
      coalesce(sum(
        case when o.order_status not in ('cancelled', 'refunded') then o.total_amount else 0 end
      ), 0)::numeric(12,2) as total_spent,
      max(o.created_at) as last_order_at,
      (select count(*)::int from public.addresses a where a.user_id = p.id) as address_count
    from public.profiles p
    left join public.user_roles ur on ur.user_id = p.id
    left join public.orders o on o.user_id = p.id
    where coalesce(ur.role, 'customer') = 'customer'
      and (
        v_clean_search = ''
        or lower(p.full_name) like '%' || v_clean_search || '%'
        or lower(p.email) like '%' || v_clean_search || '%'
        or lower(coalesce(p.phone, '')) like '%' || v_clean_search || '%'
      )
    group by p.id
  ) c;

  return v_rows;
end;
$$;

-- 7. RPC: Admin Toggle Customer Active Flag
create or replace function public.admin_toggle_customer_active(
  p_customer_id uuid,
  p_is_active boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_target_role text;
  v_updated public.profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  if p_customer_id = v_admin_id then
    raise exception 'You cannot deactivate your own account.';
  end if;

  select role into v_target_role
  from public.user_roles
  where user_id = p_customer_id;

  if v_target_role in ('admin', 'super_admin') then
    raise exception 'Administrative accounts cannot be modified from the customer directory.';
  end if;

  update public.profiles
  set is_active = coalesce(p_is_active, true),
      updated_at = now()
  where id = p_customer_id
  returning * into v_updated;

  if not found then
    raise exception 'Customer profile not found.';
  end if;

  return v_updated;
end;
$$;

-- Restrict all Phase 7 Admin RPCs strictly to authenticated users (and enforced via is_admin() inside)
revoke all on function public.admin_get_dashboard_overview(integer) from public, anon;
grant execute on function public.admin_get_dashboard_overview(integer) to authenticated;

revoke all on function public.admin_adjust_product_stock(uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_product_stock(uuid, integer, text) to authenticated;

revoke all on function public.admin_save_product(uuid, uuid, text, text, text, text, numeric, numeric, integer, integer, boolean, boolean, text[]) from public, anon;
grant execute on function public.admin_save_product(uuid, uuid, text, text, text, text, numeric, numeric, integer, integer, boolean, boolean, text[]) to authenticated;

revoke all on function public.admin_update_order_status(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_update_order_status(uuid, text, text, boolean) to authenticated;

revoke all on function public.admin_get_customers(text) from public, anon;
grant execute on function public.admin_get_customers(text) to authenticated;

revoke all on function public.admin_toggle_customer_active(uuid, boolean) from public, anon;
grant execute on function public.admin_toggle_customer_active(uuid, boolean) to authenticated;
