-- Run once in Supabase Dashboard -> SQL Editor to create the shared farmer profiles table.
create table if not exists public.farmer_profiles (
  id text primary key,
  full_name text not null,
  mobile text,
  email text,
  state text default 'मध्य प्रदेश (Madhya Pradesh)',
  district text,
  tehsil text,
  village text,
  pincode text,
  ownership text,
  area text,
  unit text default 'hectare',
  is_non_farmer boolean not null default false,
  preferred_lang text not null default 'en',
  last_scheme_id text,
  last_application_ref text,
  updated_at timestamptz not null default now()
);

alter table public.farmer_profiles enable row level security;

drop policy if exists "Allow citizen app read and write on farmer_profiles" on public.farmer_profiles;
create policy "Allow citizen app read and write on farmer_profiles"
  on public.farmer_profiles
  for all
  to anon, authenticated
  using (true)
  with check (true);
