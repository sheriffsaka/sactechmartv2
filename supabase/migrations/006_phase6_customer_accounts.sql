-- Phase 6: Customer Accounts (Profile Self-Service, Default Address Atomicity & RLS Hardening)
-- Run this migration in your Supabase SQL Editor after 001 through 005.

-- 1. Ensure authenticated users can safely insert their own profile row if triggered manually
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert
  with check (auth.uid() = id);

-- 2. RPC: Safely update customer profile (prevents modifying email, role, or is_active flags)
create or replace function public.update_customer_profile(
  p_full_name text,
  p_phone text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_full_name, ''));
  v_clean_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_updated public.profiles%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required to update profile.';
  end if;

  if v_clean_name = '' then
    raise exception 'Full name is required.';
  end if;

  update public.profiles
  set full_name = v_clean_name,
      phone = v_clean_phone,
      updated_at = now()
  where id = v_user_id
  returning * into v_updated;

  if not found then
    insert into public.profiles (id, full_name, phone, email)
    select u.id, v_clean_name, v_clean_phone, coalesce(u.email, '')
    from auth.users u
    where u.id = v_user_id
    returning * into v_updated;
  end if;

  return v_updated;
end;
$$;

-- 3. RPC: Atomically switch customer's default delivery address
create or replace function public.set_default_address(
  p_address_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_exists boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select exists (
    select 1
    from public.addresses
    where id = p_address_id
      and user_id = v_user_id
  ) into v_exists;

  if not v_exists then
    raise exception 'Delivery address not found.';
  end if;

  update public.addresses
  set is_default = false
  where user_id = v_user_id
    and is_default = true;

  update public.addresses
  set is_default = true
  where id = p_address_id
    and user_id = v_user_id;

  return true;
end;
$$;

revoke all on function public.update_customer_profile(text, text) from public, anon;
grant execute on function public.update_customer_profile(text, text) to authenticated;

revoke all on function public.set_default_address(uuid) from public, anon;
grant execute on function public.set_default_address(uuid) to authenticated;
