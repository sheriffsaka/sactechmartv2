-- SactechMart Supabase PostgreSQL Schema & Security Policies (Phase 1 & 2 Foundation + Full PRD Blueprint)
-- Run this migration in your Supabase SQL Editor.

-- Extensions
create extension if not exists "pgcrypto";

-- Helper function: updated_at trigger
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  email text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 2. user_roles
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('customer', 'admin', 'super_admin')) default 'customer',
  created_at timestamptz not null default now()
);

-- Secure helper to verify admin privileges server-side without infinite RLS recursion
create or replace function public.is_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = check_user_id
      and role in ('admin', 'super_admin')
  );
$$;

-- Auto-create profile and default customer role on Supabase Auth sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'phone',
    new.email
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  sku text not null unique,
  description text,
  price numeric(12,2) not null check (price >= 0),
  discount_price numeric(12,2) check (discount_price is null or discount_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_discount_lt_price check (discount_price is null or discount_price <= price)
);

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

create index if not exists idx_products_category_active on public.products(category_id, is_active);
create index if not exists idx_products_featured_active on public.products(is_featured, is_active);
create index if not exists idx_products_slug on public.products(slug);

-- 5. product_images
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product_order on public.product_images(product_id, display_order);

-- 6. carts
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  guest_token_hash text,
  status text not null default 'active' check (status in ('active', 'merged', 'converted', 'abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. cart_items
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, product_id)
);

-- 8. addresses
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  address_line text not null,
  city text not null,
  state text not null,
  postal_code text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 9. orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  delivery_address text not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  payment_method text not null check (payment_method in ('paystack', 'pay_on_delivery')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  order_status text not null default 'pending_payment' check (
    order_status in (
      'pending_payment', 'payment_confirmed', 'processing',
      'ready_for_dispatch', 'shipped', 'out_for_delivery',
      'delivered', 'cancelled', 'refunded'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_orders_order_number on public.orders(order_number);

-- 10. order_items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  product_sku text not null,
  product_image text,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  subtotal numeric(12,2) not null check (subtotal >= 0)
);

-- 11. payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  payment_reference text not null unique,
  payment_provider text not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 12. reviews
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  review_title text,
  review_text text not null,
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);

create index if not exists idx_reviews_product_approved on public.reviews(product_id, is_approved);

-- Safe public view for approved reviews (exposes display name only, never customer email/phone)
create or replace view public.public_product_reviews
with (security_invoker = false)
as
select
  r.id,
  r.product_id,
  r.rating,
  r.review_title,
  r.review_text,
  r.created_at,
  coalesce(p.full_name, 'Verified Customer') as reviewer_name,
  pr.name as product_name,
  pr.slug as product_slug
from public.reviews r
left join public.profiles p on p.id = r.user_id
inner join public.products pr on pr.id = r.product_id
where r.is_approved = true
  and pr.is_active = true;

grant select on public.public_product_reviews to anon, authenticated;

-- 13. wishlists
create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

-- 14. coupons
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  minimum_order_amount numeric(12,2) not null default 0 check (minimum_order_amount >= 0),
  usage_limit integer,
  used_count integer not null default 0,
  start_date timestamptz,
  expiry_date timestamptz,
  is_active boolean not null default true
);

-- 15. inventory_logs
create table if not exists public.inventory_logs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  previous_quantity integer not null,
  adjustment_quantity integer not null,
  new_quantity integer not null,
  reason text not null,
  adjusted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 16. order_status_history
create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

-- 17. store_settings
create table if not exists public.store_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 18. contact_messages
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

-- 19. newsletter_subscribers
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

-- Enable RLS on all exposed tables
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.wishlists enable row level security;
alter table public.coupons enable row level security;
alter table public.inventory_logs enable row level security;
alter table public.order_status_history enable row level security;
alter table public.store_settings enable row level security;
alter table public.contact_messages enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- RLS Policies: profiles
create policy "Users view own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id or public.is_admin());

-- RLS Policies: user_roles
create policy "Users read own role" on public.user_roles
  for select using (auth.uid() = user_id or public.is_admin());
create policy "Admins manage roles" on public.user_roles
  for all using (public.is_admin());

-- RLS Policies: categories (public read active)
create policy "Public read active categories" on public.categories
  for select using (is_active = true or public.is_admin());
create policy "Admins manage categories" on public.categories
  for all using (public.is_admin());

-- RLS Policies: products (public read active)
create policy "Public read active products" on public.products
  for select using (is_active = true or public.is_admin());
create policy "Admins manage products" on public.products
  for all using (public.is_admin());

-- RLS Policies: product_images (public read for active products)
create policy "Public read active product images" on public.product_images
  for select using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and (p.is_active = true or public.is_admin())
    )
  );
create policy "Admins manage product images" on public.product_images
  for all using (public.is_admin());

-- RLS Policies: reviews
create policy "Public read approved reviews" on public.reviews
  for select using (is_approved = true or auth.uid() = user_id or public.is_admin());
create policy "Admins manage reviews" on public.reviews
  for all using (public.is_admin());

-- RLS Policies: addresses & wishlists & carts & orders
create policy "Users manage own addresses" on public.addresses
  for all using (auth.uid() = user_id or public.is_admin());
create policy "Users manage own wishlists" on public.wishlists
  for all using (auth.uid() = user_id or public.is_admin());
create policy "Users manage own carts" on public.carts
  for all using (auth.uid() = user_id or public.is_admin());
create policy "Users manage own cart items" on public.cart_items
  for all using (
    exists (
      select 1 from public.carts c
      where c.id = cart_items.cart_id
        and (c.user_id = auth.uid() or public.is_admin())
    )
  );
create policy "Users read own orders" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());
create policy "Admins manage orders" on public.orders
  for all using (public.is_admin());
create policy "Users read own order items" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (o.user_id = auth.uid() or public.is_admin())
    )
  );
create policy "Users read own payments" on public.payments
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = payments.order_id
        and (o.user_id = auth.uid() or public.is_admin())
    )
  );
create policy "Users read own order status history" on public.order_status_history
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id
        and (o.user_id = auth.uid() or public.is_admin())
    )
  );

-- RLS Policies: coupons, inventory_logs, store_settings, contact_messages, newsletter_subscribers
create policy "Admins manage coupons" on public.coupons
  for all using (public.is_admin());
create policy "Admins manage inventory logs" on public.inventory_logs
  for all using (public.is_admin());
create policy "Public read store settings" on public.store_settings
  for select using (true);
create policy "Admins manage store settings" on public.store_settings
  for all using (public.is_admin());
create policy "Public submit contact messages" on public.contact_messages
  for insert with check (true);
create policy "Admins manage contact messages" on public.contact_messages
  for select using (public.is_admin());
create policy "Admins update contact messages" on public.contact_messages
  for update using (public.is_admin());
create policy "Public subscribe newsletter" on public.newsletter_subscribers
  for insert with check (true);
create policy "Admins view newsletter subscribers" on public.newsletter_subscribers
  for select using (public.is_admin());

-- Storage Buckets (product-images, category-images, store-assets)
insert into storage.buckets (id, name, public)
values
  ('product-images', 'product-images', true),
  ('category-images', 'category-images', true),
  ('store-assets', 'store-assets', true)
on conflict (id) do nothing;

create policy "Public read product images storage" on storage.objects
  for select using (bucket_id in ('product-images', 'category-images', 'store-assets'));
create policy "Admins manage storage objects" on storage.objects
  for all using (
    bucket_id in ('product-images', 'category-images', 'store-assets')
    and public.is_admin()
  );
