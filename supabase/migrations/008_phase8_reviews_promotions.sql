-- Phase 8: Reviews, Ratings, Coupons, Promotional Banners & Store Settings
-- Run this migration in your Supabase SQL Editor after 001 through 007.

-- 1. Ensure reviews updated_at trigger & coupons created_at column exist
drop trigger if exists set_reviews_updated_at on public.reviews;
create trigger set_reviews_updated_at
  before update on public.reviews
  for each row execute function public.handle_updated_at();

create index if not exists idx_reviews_created_at on public.reviews(created_at desc);

alter table public.coupons
  add column if not exists created_at timestamptz not null default now();

create index if not exists idx_coupons_active_code on public.coupons(is_active, upper(code));

-- 2. Default Phase 8 store_settings entries (idempotent)
insert into public.store_settings (setting_key, setting_value)
values
  (
    'review_policy',
    '{"auto_approve": false}'::jsonb
  ),
  (
    'promo_announcement',
    '{
      "enabled": false,
      "text": "",
      "coupon_code": "",
      "cta_label": "Shop Now",
      "cta_to": "/shop"
    }'::jsonb
  ),
  (
    'store_branding',
    '{
      "store_name": "SactechMart",
      "tagline": "Modern everyday commerce built for Nigeria.",
      "support_email": "support@sactechmart.com",
      "support_phone": "+234 800 000 0000",
      "logo_url": ""
    }'::jsonb
  )
on conflict (setting_key) do nothing;

-- 3. Customer RPC: Check Verified-Purchase Review Eligibility & Existing Review
create or replace function public.get_customer_review_eligibility(
  p_product_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_has_purchased boolean := false;
  v_existing public.reviews%rowtype;
begin
  if p_product_id is null then
    return jsonb_build_object(
      'authenticated', v_user_id is not null,
      'has_purchased', false,
      'can_review', false,
      'existing_review', null
    );
  end if;

  if v_user_id is null then
    return jsonb_build_object(
      'authenticated', false,
      'has_purchased', false,
      'can_review', false,
      'existing_review', null
    );
  end if;

  select exists (
    select 1
    from public.orders o
    inner join public.order_items oi on oi.order_id = o.id
    where o.user_id = v_user_id
      and oi.product_id = p_product_id
      and o.order_status not in ('cancelled', 'refunded')
      and (o.payment_status = 'paid' or o.order_status = 'delivered')
  ) into v_has_purchased;

  select * into v_existing
  from public.reviews
  where product_id = p_product_id
    and user_id = v_user_id
  limit 1;

  return jsonb_build_object(
    'authenticated', true,
    'has_purchased', v_has_purchased,
    'can_review', v_has_purchased,
    'existing_review', case when found then to_jsonb(v_existing) else null end
  );
end;
$$;

-- 4. Customer RPC: Submit or Edit Verified-Purchase Product Review
create or replace function public.submit_product_review(
  p_product_id uuid,
  p_rating integer,
  p_review_title text default null,
  p_review_text text default ''
)
returns public.reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_active_account boolean := true;
  v_product_exists boolean := false;
  v_has_purchased boolean := false;
  v_clean_title text := nullif(trim(coalesce(p_review_title, '')), '');
  v_clean_text text := trim(coalesce(p_review_text, ''));
  v_policy jsonb;
  v_auto_approve boolean := false;
  v_saved public.reviews%rowtype;
begin
  if v_user_id is null then
    raise exception 'Please sign in to submit a product review.';
  end if;

  select coalesce(is_active, true) into v_is_active_account
  from public.profiles
  where id = v_user_id;

  if coalesce(v_is_active_account, true) = false then
    raise exception 'Your customer account is currently deactivated.';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Please select a star rating between 1 and 5.';
  end if;

  if char_length(v_clean_text) < 5 then
    raise exception 'Review description must be at least 5 characters long.';
  end if;

  if char_length(v_clean_text) > 2000 then
    raise exception 'Review description cannot exceed 2000 characters.';
  end if;

  if v_clean_title is not null and char_length(v_clean_title) > 140 then
    raise exception 'Review title cannot exceed 140 characters.';
  end if;

  select exists (
    select 1 from public.products where id = p_product_id and is_active = true
  ) into v_product_exists;

  if not v_product_exists then
    raise exception 'Product not found or is no longer active.';
  end if;

  -- Strictly verify purchase tied to the authenticated account (excludes guest orders unless linked)
  select exists (
    select 1
    from public.orders o
    inner join public.order_items oi on oi.order_id = o.id
    where o.user_id = v_user_id
      and oi.product_id = p_product_id
      and o.order_status not in ('cancelled', 'refunded')
      and (o.payment_status = 'paid' or o.order_status = 'delivered')
  ) into v_has_purchased;

  if not v_has_purchased then
    raise exception 'Only customers with a verified paid or delivered purchase of this product can submit a review.';
  end if;

  select setting_value into v_policy
  from public.store_settings
  where setting_key = 'review_policy';

  if v_policy is not null then
    v_auto_approve := coalesce((v_policy->>'auto_approve')::boolean, false);
  end if;

  insert into public.reviews (
    product_id,
    user_id,
    rating,
    review_title,
    review_text,
    is_approved
  )
  values (
    p_product_id,
    v_user_id,
    p_rating,
    v_clean_title,
    v_clean_text,
    v_auto_approve
  )
  on conflict (product_id, user_id) do update
    set rating = excluded.rating,
        review_title = excluded.review_title,
        review_text = excluded.review_text,
        is_approved = v_auto_approve,
        updated_at = now()
  returning * into v_saved;

  return v_saved;
end;
$$;

-- 5. Admin RPC: List & Filter All Product Reviews
create or replace function public.admin_get_reviews(
  p_status text default 'all',
  p_search text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text := lower(trim(coalesce(p_status, 'all')));
  v_search text := lower(trim(coalesce(p_search, '')));
  v_rows jsonb;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'product_id', r.product_id,
        'user_id', r.user_id,
        'rating', r.rating,
        'review_title', r.review_title,
        'review_text', r.review_text,
        'is_approved', r.is_approved,
        'created_at', r.created_at,
        'updated_at', r.updated_at,
        'product_name', coalesce(pr.name, 'Removed Product'),
        'product_slug', coalesce(pr.slug, ''),
        'product_sku', coalesce(pr.sku, '—'),
        'reviewer_name', coalesce(pf.full_name, 'Customer'),
        'reviewer_email', coalesce(pf.email, ''),
        'verified_purchase', exists (
          select 1
          from public.orders o
          inner join public.order_items oi on oi.order_id = o.id
          where o.user_id = r.user_id
            and oi.product_id = r.product_id
            and o.order_status not in ('cancelled', 'refunded')
            and (o.payment_status = 'paid' or o.order_status = 'delivered')
        )
      )
      order by r.is_approved asc, r.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.reviews r
  left join public.products pr on pr.id = r.product_id
  left join public.profiles pf on pf.id = r.user_id
  where (
    v_status = 'all'
    or (v_status = 'pending' and r.is_approved = false)
    or (v_status = 'approved' and r.is_approved = true)
  )
  and (
    v_search = ''
    or lower(coalesce(pr.name, '')) like '%' || v_search || '%'
    or lower(coalesce(pr.sku, '')) like '%' || v_search || '%'
    or lower(coalesce(pf.full_name, '')) like '%' || v_search || '%'
    or lower(coalesce(pf.email, '')) like '%' || v_search || '%'
    or lower(coalesce(r.review_title, '')) like '%' || v_search || '%'
    or lower(coalesce(r.review_text, '')) like '%' || v_search || '%'
  );

  return v_rows;
end;
$$;

-- 6. Admin RPC: Approve or Hide a Review
create or replace function public.admin_moderate_review(
  p_review_id uuid,
  p_is_approved boolean
)
returns public.reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated public.reviews%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  update public.reviews
  set is_approved = coalesce(p_is_approved, false),
      updated_at = now()
  where id = p_review_id
  returning * into v_updated;

  if not found then
    raise exception 'Review not found.';
  end if;

  return v_updated;
end;
$$;

-- 7. Admin RPC: Delete a Review
create or replace function public.admin_delete_review(
  p_review_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  delete from public.reviews where id = p_review_id;
  if not found then
    raise exception 'Review not found.';
  end if;

  return true;
end;
$$;

-- 8. Admin RPC: Create / Update Promotional Coupon
create or replace function public.admin_save_coupon(
  p_coupon_id uuid default null,
  p_code text default '',
  p_discount_type text default 'percentage',
  p_discount_value numeric default 0,
  p_minimum_order_amount numeric default 0,
  p_usage_limit integer default null,
  p_start_date timestamptz default null,
  p_expiry_date timestamptz default null,
  p_is_active boolean default true
)
returns public.coupons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_code text := upper(trim(coalesce(p_code, '')));
  v_saved public.coupons%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  if v_clean_code !~ '^[A-Z0-9_-]{3,32}$' then
    raise exception 'Coupon code must be 3 to 32 characters (letters, numbers, hyphens, or underscores only).';
  end if;

  if p_discount_type not in ('percentage', 'fixed') then
    raise exception 'Discount type must be percentage or fixed.';
  end if;

  if p_discount_value is null or p_discount_value <= 0 then
    raise exception 'Discount value must be greater than zero.';
  end if;

  if p_discount_type = 'percentage' and p_discount_value > 100 then
    raise exception 'Percentage discount cannot exceed 100 percent.';
  end if;

  if coalesce(p_minimum_order_amount, 0) < 0 then
    raise exception 'Minimum order amount cannot be negative.';
  end if;

  if p_usage_limit is not null and p_usage_limit < 1 then
    raise exception 'Usage limit must be at least 1 or left unlimited.';
  end if;

  if p_start_date is not null and p_expiry_date is not null and p_expiry_date < p_start_date then
    raise exception 'Coupon expiry date must be on or after the start date.';
  end if;

  if p_coupon_id is null then
    insert into public.coupons (
      code,
      discount_type,
      discount_value,
      minimum_order_amount,
      usage_limit,
      start_date,
      expiry_date,
      is_active
    )
    values (
      v_clean_code,
      p_discount_type,
      round(p_discount_value, 2),
      round(coalesce(p_minimum_order_amount, 0), 2),
      p_usage_limit,
      p_start_date,
      p_expiry_date,
      coalesce(p_is_active, true)
    )
    returning * into v_saved;
  else
    update public.coupons
    set code = v_clean_code,
        discount_type = p_discount_type,
        discount_value = round(p_discount_value, 2),
        minimum_order_amount = round(coalesce(p_minimum_order_amount, 0), 2),
        usage_limit = p_usage_limit,
        start_date = p_start_date,
        expiry_date = p_expiry_date,
        is_active = coalesce(p_is_active, true)
    where id = p_coupon_id
    returning * into v_saved;

    if not found then
      raise exception 'Coupon not found.';
    end if;
  end if;

  return v_saved;
end;
$$;

-- 9. Admin RPC: Delete Promotional Coupon
create or replace function public.admin_delete_coupon(
  p_coupon_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  delete from public.coupons where id = p_coupon_id;
  if not found then
    raise exception 'Coupon not found.';
  end if;

  return true;
end;
$$;

-- 10. Admin RPC: Validated Store Settings Upsert
create or replace function public.admin_upsert_store_setting(
  p_setting_key text,
  p_setting_value jsonb
)
returns public.store_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_key text := trim(coalesce(p_setting_key, ''));
  v_saved public.store_settings%rowtype;
  v_url text;
begin
  if not public.is_admin() then
    raise exception 'Administrator privileges required.';
  end if;

  if v_clean_key not in (
    'payment_methods',
    'delivery_config',
    'tax_config',
    'reservation_config',
    'hero_banner',
    'promo_announcement',
    'review_policy',
    'store_branding'
  ) then
    raise exception 'Unsupported store setting key: %.', v_clean_key;
  end if;

  if p_setting_value is null or jsonb_typeof(p_setting_value) <> 'object' then
    raise exception 'Setting value must be a valid JSON object.';
  end if;

  -- Key-specific domain validation
  if v_clean_key = 'delivery_config' then
    if coalesce((p_setting_value->>'default_fee')::numeric, 0) < 0 then
      raise exception 'Default delivery fee cannot be negative.';
    end if;
    if coalesce((p_setting_value->>'free_delivery_threshold')::numeric, 0) < 0 then
      raise exception 'Free delivery threshold cannot be negative.';
    end if;
  elsif v_clean_key = 'tax_config' then
    if coalesce((p_setting_value->>'rate')::numeric, 0) < 0 or coalesce((p_setting_value->>'rate')::numeric, 0) > 1 then
      raise exception 'Tax rate must be between 0 and 1 (e.g. 0.075 for 7.5 percent).';
    end if;
  elsif v_clean_key = 'reservation_config' then
    if coalesce((p_setting_value->>'expiry_minutes')::integer, 15) < 5 or coalesce((p_setting_value->>'expiry_minutes')::integer, 15) > 1440 then
      raise exception 'Reservation window must be between 5 and 1440 minutes.';
    end if;
  elsif v_clean_key in ('hero_banner', 'store_branding', 'promo_announcement') then
    for v_url in
      select val
      from (
        values
          (p_setting_value->>'imageUrl'),
          (p_setting_value->>'logo_url'),
          (p_setting_value->>'ctaTo'),
          (p_setting_value->>'cta_to')
      ) as t(val)
      where val is not null and trim(val) <> ''
    loop
      if trim(v_url) ~* '^(javascript|data|vbscript):' then
        raise exception 'Unsafe URL scheme is not allowed in store settings.';
      end if;
    end loop;
  end if;

  insert into public.store_settings (setting_key, setting_value, updated_at)
  values (v_clean_key, p_setting_value, now())
  on conflict (setting_key) do update
    set setting_value = excluded.setting_value,
        updated_at = now()
  returning * into v_saved;

  return v_saved;
end;
$$;

-- Restrict execute permissions cleanly
revoke all on function public.get_customer_review_eligibility(uuid) from public, anon;
grant execute on function public.get_customer_review_eligibility(uuid) to authenticated;

revoke all on function public.submit_product_review(uuid, integer, text, text) from public, anon;
grant execute on function public.submit_product_review(uuid, integer, text, text) to authenticated;

revoke all on function public.admin_get_reviews(text, text) from public, anon;
grant execute on function public.admin_get_reviews(text, text) to authenticated;

revoke all on function public.admin_moderate_review(uuid, boolean) from public, anon;
grant execute on function public.admin_moderate_review(uuid, boolean) to authenticated;

revoke all on function public.admin_delete_review(uuid) from public, anon;
grant execute on function public.admin_delete_review(uuid) to authenticated;

revoke all on function public.admin_save_coupon(uuid, text, text, numeric, numeric, integer, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.admin_save_coupon(uuid, text, text, numeric, numeric, integer, timestamptz, timestamptz, boolean) to authenticated;

revoke all on function public.admin_delete_coupon(uuid) from public, anon;
grant execute on function public.admin_delete_coupon(uuid) to authenticated;

revoke all on function public.admin_upsert_store_setting(text, jsonb) from public, anon;
grant execute on function public.admin_upsert_store_setting(text, jsonb) to authenticated;
