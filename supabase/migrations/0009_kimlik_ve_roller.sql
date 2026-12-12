-- Kimlik, kayıt ve roller (Supabase Auth ile).
--
-- Güvenlik planı
-- * Herkes yalnızca e-posta + şifreyle kendisi için hesap açar. Kayıtta seçilebilen
--   hesap türleri yetki vermez: öğrenci (bağımsız), veli, bağımsız öğretmen, koç, kurum.
-- * Yetkili roller kendiliğinden alınamaz:
--   - Okul ve yayınevi: başvuru yapılır, süper admin onaylar; başvuran kurumun yöneticisi olur.
--   - Okul çalışanları (öğretmen, sınıf öğretmeni, rehber, koç, ek yönetici) ve okul öğrencileri:
--     okul yöneticisinin davet bağlantısıyla. Öğrenciler ayrıca okulun katılım koduyla.
--   - Yayınevi kullanıcıları (yönetici, editör, satış): yayınevi yöneticisinin davetiyle.
--   - Platform çalışanları (süper admin, destek, finans, içerik): yalnızca süper admin davetiyle.
--   - Veli ve koç: öğrencinin ürettiği tek kullanımlık kodla öğrenciye bağlanır.
-- * Süper admin ve çalışan yetkileri iki adımlı doğrulama (aal2) olmadan çalışmaz.
-- * Rol ve üyelik değişiklikleri, başvuru kararları ve davetler işlem kaydına yazılır.
-- * Anonim (giriş yapmamış) kullanıcı veritabanında hiçbir tabloya ve fonksiyona erişemez.

-- ---------------------------------------------------------------------------
-- JWT yardımcıları. Supabase'te auth.jwt() vardır; yerel test ortamı için yoksa oluşturulur.
-- ---------------------------------------------------------------------------
do $outer$ begin
  if to_regprocedure('auth.jwt()') is null then
    execute $f$ create function auth.jwt() returns jsonb language sql stable as
      $b$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $b$ $f$;
  end if;
end $outer$;

-- İki adımlı doğrulama yapılmış oturum mu? JWT yoksa (yerel demo) doğrulanmış sayılır.
create or replace function public.mfa_ok() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal2') = 'aal2';
$$;

-- ---------------------------------------------------------------------------
-- Profiller ve hesap türü
-- ---------------------------------------------------------------------------
alter table public.profiles add column account_type text not null default 'ogrenci'
  check (account_type in ('ogrenci', 'veli', 'ogretmen', 'koc', 'kurum'));
alter table public.profiles add column terms_accepted_at timestamptz;

-- Yayınevi kullanıcı rolleri
alter table public.memberships drop constraint memberships_role_check;
alter table public.memberships add constraint memberships_role_check check (role in (
  'okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'rehberlik', 'koc', 'ogrenci', 'veli',
  'yayin_yoneticisi', 'yayin_editoru', 'yayin_satis'));

-- ---------------------------------------------------------------------------
-- Platform çalışanları
-- ---------------------------------------------------------------------------
create table public.platform_staff (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  role        text not null check (role in ('superadmin', 'destek', 'finans', 'icerik')),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
insert into public.platform_staff (user_id, role) select user_id, 'superadmin' from public.platform_admins
on conflict do nothing;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select mfa_ok() and (
    exists (select 1 from platform_staff where user_id = auth.uid() and role = 'superadmin')
    or exists (select 1 from platform_admins where user_id = auth.uid()));
$$;

-- Çalışan bu rollerden birine (veya süper adminliğe) sahip mi?
create or replace function public.staff_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select is_platform_admin() or (mfa_ok() and exists (select 1 from platform_staff
                              where user_id = auth.uid() and role = any(roles)));
$$;

alter table public.platform_staff enable row level security;
create policy staff_select on public.platform_staff for select using (user_id = auth.uid() or is_platform_admin());
-- Yazma yalnızca aşağıdaki fonksiyonlarla.

-- ---------------------------------------------------------------------------
-- İşlem kaydı
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid,
  tenant_id  uuid references public.tenants (id) on delete set null,
  action     text not null,
  target     text,
  detail     jsonb not null default '{}'
);
create index on public.audit_log (tenant_id, at desc);
alter table public.audit_log enable row level security;
create policy audit_select on public.audit_log for select
  using (is_platform_admin() or (tenant_id is not null and has_role(tenant_id, array['okul_yoneticisi', 'yayin_yoneticisi'])));

create or replace function public.audit(a text, t uuid, tgt text, d jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into audit_log (actor, tenant_id, action, target, detail) values (auth.uid(), t, a, tgt, coalesce(d, '{}'));
$$;

-- Üyelik değişiklikleri hangi yoldan yapılırsa yapılsın kaydedilir.
create or replace function public.memberships_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform audit('uyelik_eklendi', new.tenant_id, new.user_id::text, jsonb_build_object('rol', new.role));
  elsif tg_op = 'UPDATE' and (old.active, old.role) is distinct from (new.active, new.role) then
    perform audit(case when new.active then 'uyelik_guncellendi' else 'uyelik_durduruldu' end, new.tenant_id, new.user_id::text,
                  jsonb_build_object('rol', new.role, 'eski_rol', old.role));
  elsif tg_op = 'DELETE' then
    perform audit('uyelik_silindi', old.tenant_id, old.user_id::text, jsonb_build_object('rol', old.role));
  end if;
  return null;
end $$;
create trigger memberships_audit after insert or update or delete on public.memberships
  for each row execute function public.memberships_audit();

-- ---------------------------------------------------------------------------
-- Okul ve yayınevi başvuruları
-- ---------------------------------------------------------------------------
create table public.tenant_applications (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('okul', 'yayinevi')),
  name           text not null check (length(name) between 2 and 160),
  city           text not null default '',
  official_code  text not null default '',   -- okulda MEB kurum kodu, yayınevinde vergi no
  phone          text not null default '',
  note           text not null default '',
  applicant_id   uuid not null references public.profiles (id) on delete cascade,
  status         text not null default 'beklemede' check (status in ('beklemede', 'onaylandi', 'reddedildi')),
  decided_by     uuid references public.profiles (id) on delete set null,
  decided_at     timestamptz,
  decision_note  text not null default '',
  tenant_id      uuid references public.tenants (id) on delete set null,
  created_at     timestamptz not null default now()
);
alter table public.tenant_applications enable row level security;
create policy apps_select on public.tenant_applications for select
  using (applicant_id = auth.uid() or staff_role(array['destek']));

create or replace function public.submit_application(k text, n text, c text, code text, ph text, nt text) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  if k not in ('okul', 'yayinevi') then raise exception 'Geçersiz başvuru türü'; end if;
  if exists (select 1 from tenant_applications where applicant_id = auth.uid() and status = 'beklemede') then
    raise exception 'Bekleyen bir başvurunuz zaten var';
  end if;
  insert into tenant_applications (kind, name, city, official_code, phone, note, applicant_id)
  values (k, trim(n), left(trim(coalesce(c, '')), 80), left(trim(coalesce(code, '')), 40), left(trim(coalesce(ph, '')), 40),
          left(trim(coalesce(nt, '')), 1000), auth.uid())
  returning id into a;
  perform audit('basvuru_yapildi', null, a::text, jsonb_build_object('tur', k, 'ad', n));
  return a;
end $$;

-- Süper admin onaylar: kurum açılır, başvuran yönetici olur. Okula katılım kodu üretilir.
create or replace function public.decide_application(app uuid, approve boolean, dnote text) returns uuid
language plpgsql security definer set search_path = public as $$
declare x tenant_applications; t uuid;
begin
  if not is_platform_admin() then raise exception 'Yetkiniz yok'; end if;
  select * into x from tenant_applications where id = app for update;
  if x.id is null or x.status <> 'beklemede' then raise exception 'Başvuru bulunamadı veya karara bağlanmış'; end if;
  if approve then
    insert into tenants (kind, name, join_code)
    values (x.kind, x.name, case when x.kind = 'okul' then upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) end)
    returning id into t;
    insert into memberships (tenant_id, user_id, role)
    values (t, x.applicant_id, case when x.kind = 'okul' then 'okul_yoneticisi' else 'yayin_yoneticisi' end);
  end if;
  update tenant_applications set status = case when approve then 'onaylandi' else 'reddedildi' end,
    decided_by = auth.uid(), decided_at = now(), decision_note = left(coalesce(dnote, ''), 1000), tenant_id = t
  where id = app;
  perform audit(case when approve then 'basvuru_onaylandi' else 'basvuru_reddedildi' end, t, app::text,
                jsonb_build_object('ad', x.name, 'not', dnote));
  return t;
end $$;

-- Kurumu askıya alma / yeniden açma (süper admin).
create or replace function public.set_tenant_status(t uuid, s text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Yetkiniz yok'; end if;
  if s not in ('aktif', 'askida', 'kapali') then raise exception 'Geçersiz durum'; end if;
  update tenants set status = s where id = t;
  perform audit('kurum_durumu', t, t::text, jsonb_build_object('durum', s));
end $$;

-- ---------------------------------------------------------------------------
-- Davetler (kurum rolleri ve platform çalışanları)
-- ---------------------------------------------------------------------------
create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  tenant_id   uuid references public.tenants (id) on delete cascade,
  role        text,           -- kurum rolü
  staff_role  text check (staff_role in ('superadmin', 'destek', 'finans', 'icerik')),
  email       text,           -- doluysa yalnızca bu e-postayla giriş yapan kabul edebilir
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references public.profiles (id) on delete set null,
  used_at     timestamptz,
  revoked     boolean not null default false,
  check ((tenant_id is null and staff_role is not null and role is null)
      or (tenant_id is not null and staff_role is null and role is not null))
);
alter table public.invitations enable row level security;

-- Bu kurum için bu rolde davet gönderebilir mi?
create or replace function public.can_invite(t uuid, r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tenants x where x.id = t and x.status = 'aktif' and (
      (x.kind = 'okul' and r in ('okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'rehberlik', 'koc', 'ogrenci')
         and has_role(t, array['okul_yoneticisi']))
   or (x.kind = 'yayinevi' and r in ('yayin_yoneticisi', 'yayin_editoru', 'yayin_satis')
         and has_role(t, array['yayin_yoneticisi']))))
  or (t is not null and is_platform_admin() and r in ('okul_yoneticisi', 'yayin_yoneticisi'));
$$;

create policy inv_select on public.invitations for select
  using (created_by = auth.uid()
         or (tenant_id is not null and has_role(tenant_id, array['okul_yoneticisi', 'yayin_yoneticisi']))
         or (tenant_id is null and is_platform_admin()));

create or replace function public.create_invitation(t uuid, r text, e text) returns text
language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  if t is null then
    if not is_platform_admin() then raise exception 'Yetkiniz yok'; end if;
    if r not in ('superadmin', 'destek', 'finans', 'icerik') then raise exception 'Geçersiz rol'; end if;
    if coalesce(trim(e), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Geçersiz e-posta: çalışan davetinde e-posta zorunlu'; end if;
    insert into invitations (staff_role, email, created_by) values (r, nullif(lower(trim(e)), ''), auth.uid()) returning token into tok;
  else
    if not can_invite(t, r) then raise exception 'Bu rol için davet yetkiniz yok'; end if;
    insert into invitations (tenant_id, role, email, created_by) values (t, r, nullif(lower(trim(e)), ''), auth.uid()) returning token into tok;
  end if;
  perform audit('davet_olusturuldu', t, coalesce(nullif(lower(trim(e)), ''), 'bağlantı'), jsonb_build_object('rol', r));
  return tok;
end $$;

create or replace function public.revoke_invitation(i uuid) returns void
language plpgsql security definer set search_path = public as $$
declare x invitations;
begin
  select * into x from invitations where id = i;
  if x.id is null then raise exception 'Davet bulunamadı'; end if;
  if not ((x.tenant_id is null and is_platform_admin()) or (x.tenant_id is not null and can_invite(x.tenant_id, x.role))) then
    raise exception 'Yetkiniz yok';
  end if;
  update invitations set revoked = true where id = i;
  perform audit('davet_iptal', x.tenant_id, i::text, '{}');
end $$;

-- Davet bağlantısını açan kişiye gösterilecek bilgi (token bilinmeden hiçbir şey görünmez).
create or replace function public.invitation_info(tok text)
returns table (tenant_name text, tenant_kind text, role text, staff_role text, email text, state text)
language sql stable security definer set search_path = public as $$
  select x.name, x.kind, i.role, i.staff_role, i.email,
         case when i.revoked then 'iptal' when i.used_by is not null then 'kullanildi'
              when i.expires_at < now() then 'suresi_doldu' else 'gecerli' end
  from invitations i left join tenants x on x.id = i.tenant_id
  where i.token = tok and auth.uid() is not null;
$$;

create or replace function public.accept_invitation(tok text) returns uuid
language plpgsql security definer set search_path = public as $$
declare i invitations; my_email text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select * into i from invitations where token = tok for update;
  if i.id is null or i.revoked or i.used_by is not null or i.expires_at < now() then
    raise exception 'Davet geçersiz, kullanılmış veya süresi dolmuş';
  end if;
  if i.email is not null and my_email is not null and my_email <> i.email then
    raise exception 'Bu davet başka bir e-posta adresi için';
  end if;
  if i.tenant_id is null then
    insert into platform_staff (user_id, role, created_by) values (auth.uid(), i.staff_role, i.created_by)
    on conflict (user_id) do update set role = excluded.role;
    update profiles set account_type = 'kurum' where id = auth.uid();
  else
    if not exists (select 1 from tenants where id = i.tenant_id and status = 'aktif') then raise exception 'Kurum aktif değil'; end if;
    insert into memberships (tenant_id, user_id, role) values (i.tenant_id, auth.uid(), i.role)
    on conflict (tenant_id, user_id, role) do update set active = true;
    if i.role = 'ogrenci' then
      insert into sharing_consents (student_id, tenant_id, scope, granted)
      select auth.uid(), i.tenant_id, s.scope, s.scope in ('deneme', 'konu')
        from (values ('deneme'), ('konu'), ('plan'), ('kamera_ozet'), ('hata')) as s(scope)
      on conflict do nothing;
    end if;
  end if;
  update invitations set used_by = auth.uid(), used_at = now() where id = i.id;
  perform audit('davet_kabul', i.tenant_id, auth.uid()::text, jsonb_build_object('rol', coalesce(i.role, i.staff_role)));
  return coalesce(i.tenant_id, auth.uid());
end $$;

-- Çalışan rolünü kaldırma (süper admin; kendini kaldıramaz).
create or replace function public.remove_staff(u uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Yetkiniz yok'; end if;
  if u = auth.uid() then raise exception 'Kendi yetkinizi kaldıramazsınız'; end if;
  delete from platform_staff where user_id = u;
  delete from platform_admins where user_id = u;
  perform audit('calisan_kaldirildi', null, u::text, '{}');
end $$;

-- İlk süper admin: yalnızca hiç süper admin yokken, SQL düzenleyicisinden (postgres) çalıştırılır.
create or replace function public.make_first_superadmin(e text) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if exists (select 1 from platform_staff where role = 'superadmin') then raise exception 'Zaten bir süper admin var'; end if;
  execute 'select id from auth.users where lower(email) = lower($1)' into u using e;
  if u is null then raise exception 'Bu e-postayla kayıtlı kullanıcı yok'; end if;
  insert into platform_staff (user_id, role) values (u, 'superadmin');
  update profiles set account_type = 'kurum' where id = u;
  return u;
end $$;

-- ---------------------------------------------------------------------------
-- Veli ve koç bağlama kodu: aynı kodla koç da bağlanabilir
-- ---------------------------------------------------------------------------
alter table public.guardian_invites add column kind text not null default 'veli' check (kind in ('veli', 'koc'));

create or replace function public.accept_guardian_invite(c text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g guardian_invites;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select * into g from guardian_invites where code = upper(trim(c)) for update;
  if g.code is null or g.used_by is not null or g.expires_at < now() then raise exception 'Kod geçersiz veya süresi dolmuş'; end if;
  if g.student_id = auth.uid() then raise exception 'Kendi kodunu kullanamazsın'; end if;
  if g.kind = 'koc' then
    insert into coachings (coach_id, student_id) values (auth.uid(), g.student_id) on conflict do nothing;
  else
    insert into guardianships values (auth.uid(), g.student_id) on conflict do nothing;
  end if;
  update guardian_invites set used_by = auth.uid() where code = g.code;
  perform audit(case when g.kind = 'koc' then 'koc_baglandi' else 'veli_baglandi' end, null, g.student_id::text, '{}');
  return g.student_id;
end $$;

-- ---------------------------------------------------------------------------
-- Yayınevi rolleri soru bankası, AI anahtarı ve satışlarda
-- ---------------------------------------------------------------------------
create or replace function public.can_manage_bank(t uuid, o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (t is not null and has_role(t, array['okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'yayin_yoneticisi', 'yayin_editoru']))
      or (o is not null and o = auth.uid());
$$;

create or replace function public.can_manage_key(t uuid, o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (t is not null and has_role(t, array['okul_yoneticisi', 'yayin_yoneticisi', 'yayin_editoru'])) or (o is not null and o = auth.uid());
$$;

create or replace function public.test_sales(t uuid) returns table (n bigint, total_kurus bigint)
language sql stable security definer set search_path = public as $$
  select count(*), coalesce(sum(amount_kurus - commission_kurus), 0) from purchases p
  where p.test_id = t and p.status <> 'iade'
    and (can_manage_test(t) or staff_role(array['finans'])
         or exists (select 1 from tests x where x.id = t and x.tenant_id is not null and has_role(x.tenant_id, array['yayin_satis'])));
$$;

-- Üyelikler: kurum yöneticisi görür, durdurur, siler; yeni üyelik yalnızca davet/katılım kodu
-- fonksiyonlarıyla (veya süper admin) eklenir. Böylece yönetici kendine ya da başkasına rol uyduramaz.
drop policy memberships_select on public.memberships;
drop policy memberships_admin on public.memberships;
create policy memberships_select on public.memberships for select
  using (user_id = auth.uid() or has_role(tenant_id, array['okul_yoneticisi', 'yayin_yoneticisi']) or is_platform_admin()
         or staff_role(array['destek']));
create policy memberships_insert on public.memberships for insert with check (is_platform_admin());
create policy memberships_update on public.memberships for update
  using (has_role(tenant_id, array['okul_yoneticisi', 'yayin_yoneticisi']) or is_platform_admin())
  with check (has_role(tenant_id, array['okul_yoneticisi', 'yayin_yoneticisi']) or is_platform_admin());
create policy memberships_delete on public.memberships for delete
  using (has_role(tenant_id, array['okul_yoneticisi', 'yayin_yoneticisi']) or is_platform_admin());
-- Güncellemede yalnızca "aktif" değişebilir (rol, kişi, kurum değişmez).
create or replace function public.memberships_guard() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and not is_platform_admin()
     and (new.role, new.user_id, new.tenant_id) is distinct from (old.role, old.user_id, old.tenant_id) then
    raise exception 'Yalnızca üyelik durumu değiştirilebilir';
  end if;
  return new;
end $$;
create trigger memberships_guard before update on public.memberships for each row execute function public.memberships_guard();

-- Çalışanlar: destek kurumları ve kişileri (öğrenme verisi değil) görür.
drop policy tenants_select on public.tenants;
create policy tenants_select on public.tenants for select
  using (is_platform_admin() or staff_role(array['destek', 'finans', 'icerik']) or exists (
    select 1 from memberships where tenant_id = tenants.id and user_id = auth.uid()));
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or can_view_student(id, 'deneme') or is_platform_admin() or staff_role(array['destek'])
         or exists (select 1 from memberships a join memberships b on a.tenant_id = b.tenant_id
                    where a.user_id = auth.uid() and b.user_id = profiles.id
                      and a.role in ('okul_yoneticisi', 'yayin_yoneticisi') and a.active));
-- Kullanıcı hesap türünü değiştiremez; doğum yılı bir kez girilir (veli izni bundan hesaplanır).
drop policy profiles_write on public.profiles;
create policy profiles_insert on public.profiles for insert
  with check (id = auth.uid() and account_type in ('ogrenci', 'veli', 'ogretmen', 'koc', 'kurum'));
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    new.account_type := old.account_type;
    if old.birth_year is not null then new.birth_year := old.birth_year; end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

-- ---------------------------------------------------------------------------
-- Yeni kullanıcı: profil, bağımsız öğrenciyse kişisel alan ve ayarlar.
-- Kayıt formundaki bilgiler (raw_user_meta_data) yalnızca yetkisiz hesap türlerini belirler.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}');
  t text := m ->> 'account_type';
  byear int;
  gr int;
  tid uuid;
begin
  if not (m ? 'account_type') then return new; end if;   -- panelden eklenen kullanıcı: profil ilk girişte açılır
  if t is null or t not in ('ogrenci', 'veli', 'ogretmen', 'koc', 'kurum') then t := 'ogrenci'; end if;
  if (m ->> 'birth_year') ~ '^[0-9]{4}$' and (m ->> 'birth_year')::int between 1900 and extract(year from now())::int then
    byear := (m ->> 'birth_year')::int;
  end if;
  insert into profiles (id, full_name, birth_year, account_type, terms_accepted_at)
  values (new.id, left(trim(coalesce(m ->> 'full_name', '')), 120), byear, t,
          case when (m ->> 'terms') = 'true' then now() end)
  on conflict (id) do nothing;
  if t = 'ogrenci' then
    insert into tenants (kind, name) values ('kisisel', coalesce(nullif(left(trim(m ->> 'full_name'), 120), ''), 'Kişisel alan'))
    returning id into tid;
    insert into memberships (tenant_id, user_id, role) values (tid, new.id, 'ogrenci');
    gr := case when (m ->> 'grade') ~ '^[0-9]{1,2}$' and (m ->> 'grade')::int between 1 and 12 then (m ->> 'grade')::int else 11 end;
    insert into student_settings (student_id, grade) values (new.id, gr) on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Erişim: giriş yapmamış (anon) rol hiçbir şeye erişemez; iç fonksiyonlar kullanıcılara kapalı.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
    execute 'revoke execute on all functions in schema public from anon';
    execute 'alter default privileges in schema public revoke all on tables from anon';
    execute 'alter default privileges in schema public revoke execute on functions from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on all functions in schema public to authenticated';
    execute 'revoke execute on function public.handle_new_user() from authenticated';
    execute 'revoke execute on function public.make_first_superadmin(text) from authenticated';
    execute 'revoke execute on function public.memberships_audit() from authenticated';
    execute 'revoke execute on function public.audit(text, uuid, text, jsonb) from authenticated';
  end if;
end $$;
