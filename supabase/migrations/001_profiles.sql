-- MY-42: one profile per invited student. Accounts themselves live in Supabase Auth.
-- Role and the first-sign-in flag live in auth app_metadata (students can't edit it); profiles.role mirrors it for the roster.
-- All writes go through the Director's server functions with the service role key, so there are no client write policies.

create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  display_name   text not null check (char_length(display_name) between 1 and 60),
  email          text not null,
  role           text not null default 'student' check (role in ('student', 'director')),
  status         text not null default 'active' check (status in ('active', 'disabled')),
  invited_at     timestamptz not null default now(),
  first_login_at timestamptz,
  last_seen_at   timestamptz
);

alter table public.profiles enable row level security;

create policy "Students read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "The Director reads every profile"
  on public.profiles for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'director');
