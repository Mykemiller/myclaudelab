-- One-time setup, run in the Supabase SQL editor AFTER creating Myke's own user
-- (Authentication → Users → Add user, with "Auto confirm" on). Replace the email first.
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"director","must_change_password":false}'::jsonb
 where email = 'MYKE@EXAMPLE.COM';

insert into public.profiles (id, display_name, email, role)
select id, 'Myke', email, 'director' from auth.users where email = 'MYKE@EXAMPLE.COM'
on conflict (id) do update set role = 'director';
