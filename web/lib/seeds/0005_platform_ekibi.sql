-- Demo süper admin yeni platform ekibi tablosunda da yer alsın.
insert into public.platform_staff (user_id, role)
select user_id, 'superadmin' from public.platform_admins on conflict do nothing;
