-- AIOkul: çok kiracılı temel şema (Supabase / PostgreSQL)
--
-- İlkeler
-- * Kiracı (tenant) iki türlüdür: 'okul' ve 'kisisel' (okulsuz bağımsız öğrenci).
-- * Öğrencinin öğrenme verisi (plan, deneme, konu, kamera oturumu, hata) öğrenciye
--   aittir ve student_id ile tutulur. Okul bu veriyi ancak öğrenci o okulun üyesiyse
--   ve ilgili kapsam için izin (sharing_consents) verdiyse görür.
-- * Veli ve koç, bağlı oldukları öğrencinin verisini görür.
-- * Süper admin platformu yönetir; öğrenme verisini varsayılan olarak görmez.
-- * Yetki kontrolü satır seviyesinde güvenlik (RLS) ile veritabanında yapılır.

-- gen_random_uuid() PostgreSQL 13+ içinde yerleşik; ek eklenti gerekmez.

-- ---------------------------------------------------------------------------
-- Kimlik ve kiracılar
-- ---------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  birth_year  int check (birth_year between 1900 and 2100),
  created_at  timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade
);

create table public.tenants (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('okul', 'kisisel')),
  name        text not null,
  status      text not null default 'aktif' check (status in ('aktif', 'askida', 'kapali')),
  join_code   text unique,
  created_at  timestamptz not null default now()
);

create table public.memberships (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in (
                'okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'rehberlik',
                'koc', 'ogrenci', 'veli')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (tenant_id, user_id, role)
);
create index on public.memberships (user_id);

-- ---------------------------------------------------------------------------
-- Okul yapısı
-- ---------------------------------------------------------------------------

create table public.subjects (
  id    text primary key,            -- örn. 'tyt-tm', 'ayt-fiz'
  exam  text not null check (exam in ('TYT', 'AYT', 'YDT')),
  name  text not null
);

create table public.classes (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null references public.tenants (id) on delete cascade,
  name                 text not null,           -- '11-A'
  grade                int not null check (grade between 1 and 12),
  homeroom_teacher_id  uuid references public.profiles (id) on delete set null
);

create table public.class_students (
  class_id    uuid not null references public.classes (id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (class_id, student_id)
);

-- Bir şubede bir derse bir veya daha fazla öğretmen atanabilir.
create table public.teaching_assignments (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  subject_id  text not null references public.subjects (id),
  teacher_id  uuid not null references public.profiles (id) on delete cascade,
  unique (class_id, subject_id, teacher_id)
);

-- Rehberlik öğretmeni sınıf seviyesine göre atanır.
create table public.counselor_scopes (
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  counselor_id  uuid not null references public.profiles (id) on delete cascade,
  grade         int not null check (grade between 1 and 12),
  primary key (tenant_id, counselor_id, grade)
);

-- Veli ve koç bağları okuldan bağımsızdır (bağımsız öğrenci de veli/koç ekleyebilir).
create table public.guardianships (
  guardian_id  uuid not null references public.profiles (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  primary key (guardian_id, student_id)
);

create table public.coachings (
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  tenant_id   uuid references public.tenants (id) on delete cascade,
  primary key (coach_id, student_id)
);

-- Öğrencinin bir okula hangi veriyi açtığı.
create table public.sharing_consents (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  scope       text not null check (scope in ('deneme', 'konu', 'plan', 'kamera_ozet', 'hata')),
  granted     boolean not null default true,
  updated_at  timestamptz not null default now(),
  primary key (student_id, tenant_id, scope)
);

-- ---------------------------------------------------------------------------
-- Öğrenme verisi (öğrenciye ait)
-- ---------------------------------------------------------------------------

create table public.topic_progress (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  subject_id  text not null references public.subjects (id),
  topic       text not null,
  status      text not null default 'yok' check (status in ('yok', 'calisiyor', 'bitti', 'tekrar')),
  updated_at  timestamptz not null default now(),
  primary key (student_id, subject_id, topic)
);

create table public.study_plans (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  week_start  date not null,
  created_by  uuid references public.profiles (id) on delete set null,
  unique (student_id, week_start)
);

create table public.plan_items (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.study_plans (id) on delete cascade,
  day         int not null check (day between 0 and 6),   -- 0 = Pazartesi
  position    int not null default 0,
  label       text not null,
  subject_id  text references public.subjects (id),
  topic       text,
  done        boolean not null default false
);

create table public.exams (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('TYT', 'AYT-SAY', 'AYT-EA', 'AYT-SOZ', 'YDT')),
  taken_on    date not null,
  name        text not null default '',
  created_at  timestamptz not null default now()
);

create table public.exam_sections (
  id         uuid primary key default gen_random_uuid(),
  exam_id    uuid not null references public.exams (id) on delete cascade,
  name       text not null,
  questions  int not null check (questions > 0),
  correct    int not null default 0 check (correct >= 0),
  wrong      int not null default 0 check (wrong >= 0),
  net        numeric(5,2) generated always as (correct - wrong / 4.0) stored,
  check (correct + wrong <= questions)
);

-- Kamera veya fotoğraf ile çözüm oturumu. Görüntü saklanmaz, yalnızca yapılandırılmış sonuç.
create table public.solve_sessions (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  source      text not null check (source in ('foto', 'kamera')),
  subject_id  text references public.subjects (id),
  topic       text,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  summary     text
);

create table public.solve_steps (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.solve_sessions (id) on delete cascade,
  idx         int not null,
  text        text not null,
  correct     boolean,
  ai_comment  text,
  duration_s  int,
  unique (session_id, idx)
);

create table public.error_events (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  session_id  uuid references public.solve_sessions (id) on delete cascade,
  step_id     uuid references public.solve_steps (id) on delete set null,
  error_type  text not null check (error_type in ('okuma', 'islem', 'kavram', 'strateji', 'zaman', 'kontrol')),
  subject_id  text references public.subjects (id),
  topic       text,
  created_at  timestamptz not null default now()
);
create index on public.error_events (student_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Yetki fonksiyonları
-- ---------------------------------------------------------------------------

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;

create or replace function public.has_role(t uuid, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships
    where tenant_id = t and user_id = auth.uid() and active and role = any (roles));
$$;

-- Okul tarafındaki bir rolün (yönetici, şube/ders öğretmeni, rehberlik) öğrenciyi görme yetkisi.
create or replace function public.school_can_view(s uuid, sc text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from memberships m
    join sharing_consents c
      on c.student_id = s and c.tenant_id = m.tenant_id and c.scope = sc and c.granted
    where m.user_id = s and m.role = 'ogrenci' and m.active
      and (
        has_role(m.tenant_id, array['okul_yoneticisi'])
        or exists (                                   -- şube öğretmeni
          select 1 from classes k join class_students cs on cs.class_id = k.id
          where k.tenant_id = m.tenant_id and cs.student_id = s
            and k.homeroom_teacher_id = auth.uid())
        or exists (                                   -- ders öğretmeni
          select 1 from classes k
          join class_students cs on cs.class_id = k.id
          join teaching_assignments ta on ta.class_id = k.id
          where k.tenant_id = m.tenant_id and cs.student_id = s
            and ta.teacher_id = auth.uid())
        or exists (                                   -- rehberlik
          select 1 from classes k
          join class_students cs on cs.class_id = k.id
          join counselor_scopes r on r.tenant_id = k.tenant_id and r.grade = k.grade
          where k.tenant_id = m.tenant_id and cs.student_id = s
            and r.counselor_id = auth.uid())
      ));
$$;

-- Öğrencinin verisini görebilir mi? (kendisi, velisi, koçu, izin verilmiş okul rolleri)
create or replace function public.can_view_student(s uuid, sc text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = s
      or exists (select 1 from guardianships where guardian_id = auth.uid() and student_id = s)
      or exists (select 1 from coachings where coach_id = auth.uid() and student_id = s)
      or school_can_view(s, sc);
$$;

-- Planı öğrenci veya koçu düzenleyebilir.
create or replace function public.can_edit_plan(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = s
      or exists (select 1 from coachings where coach_id = auth.uid() and student_id = s);
$$;

-- ---------------------------------------------------------------------------
-- Satır güvenliği
-- ---------------------------------------------------------------------------

alter table public.profiles             enable row level security;
alter table public.platform_admins      enable row level security;
alter table public.tenants              enable row level security;
alter table public.memberships          enable row level security;
alter table public.subjects             enable row level security;
alter table public.classes              enable row level security;
alter table public.class_students       enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.counselor_scopes     enable row level security;
alter table public.guardianships        enable row level security;
alter table public.coachings            enable row level security;
alter table public.sharing_consents     enable row level security;
alter table public.topic_progress       enable row level security;
alter table public.study_plans          enable row level security;
alter table public.plan_items           enable row level security;
alter table public.exams                enable row level security;
alter table public.exam_sections        enable row level security;
alter table public.solve_sessions       enable row level security;
alter table public.solve_steps          enable row level security;
alter table public.error_events         enable row level security;

-- Profiller: kendisi ve onu görebilen herkes adını görür; yalnızca kendisi düzenler.
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or can_view_student(id, 'deneme') or is_platform_admin()
         or exists (select 1 from memberships a join memberships b on a.tenant_id = b.tenant_id
                    where a.user_id = auth.uid() and b.user_id = profiles.id
                      and a.role in ('okul_yoneticisi') and a.active));
create policy profiles_write on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

create policy admins_select on public.platform_admins for select using (is_platform_admin());

-- Kiracılar: üyeler görür, süper admin yönetir.
create policy tenants_select on public.tenants for select
  using (is_platform_admin() or exists (
    select 1 from memberships where tenant_id = tenants.id and user_id = auth.uid()));
create policy tenants_admin on public.tenants for all
  using (is_platform_admin()) with check (is_platform_admin());

-- Üyelikler: kişi kendininkini, okul yöneticisi ve süper admin okulunkini görür ve yönetir.
create policy memberships_select on public.memberships for select
  using (user_id = auth.uid() or has_role(tenant_id, array['okul_yoneticisi']) or is_platform_admin());
create policy memberships_admin on public.memberships for all
  using (has_role(tenant_id, array['okul_yoneticisi']) or is_platform_admin())
  with check (has_role(tenant_id, array['okul_yoneticisi']) or is_platform_admin());

-- Ders listesi herkese açık okuma.
create policy subjects_select on public.subjects for select using (true);

-- Okul yapısı: okul üyeleri görür, okul yöneticisi düzenler.
create policy classes_select on public.classes for select
  using (has_role(tenant_id, array['okul_yoneticisi','ogretmen','sinif_ogretmeni','rehberlik','ogrenci'])
         or is_platform_admin());
create policy classes_admin on public.classes for all
  using (has_role(tenant_id, array['okul_yoneticisi'])) with check (has_role(tenant_id, array['okul_yoneticisi']));

create policy class_students_select on public.class_students for select
  using (student_id = auth.uid() or exists (
    select 1 from classes k where k.id = class_id
      and has_role(k.tenant_id, array['okul_yoneticisi','ogretmen','sinif_ogretmeni','rehberlik'])));
create policy class_students_admin on public.class_students for all
  using (exists (select 1 from classes k where k.id = class_id and has_role(k.tenant_id, array['okul_yoneticisi'])))
  with check (exists (select 1 from classes k where k.id = class_id and has_role(k.tenant_id, array['okul_yoneticisi'])));

create policy teaching_select on public.teaching_assignments for select
  using (exists (select 1 from classes k where k.id = class_id
    and has_role(k.tenant_id, array['okul_yoneticisi','ogretmen','sinif_ogretmeni','rehberlik','ogrenci'])));
create policy teaching_admin on public.teaching_assignments for all
  using (exists (select 1 from classes k where k.id = class_id and has_role(k.tenant_id, array['okul_yoneticisi'])))
  with check (exists (select 1 from classes k where k.id = class_id and has_role(k.tenant_id, array['okul_yoneticisi'])));

create policy counselor_select on public.counselor_scopes for select
  using (counselor_id = auth.uid() or has_role(tenant_id, array['okul_yoneticisi']));
create policy counselor_admin on public.counselor_scopes for all
  using (has_role(tenant_id, array['okul_yoneticisi'])) with check (has_role(tenant_id, array['okul_yoneticisi']));

-- Veli ve koç bağları: taraflar görür; bağı öğrenci kurar veya kaldırır (davet akışı uygulamada).
create policy guardianships_select on public.guardianships for select
  using (guardian_id = auth.uid() or student_id = auth.uid());
create policy guardianships_write on public.guardianships for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy coachings_select on public.coachings for select
  using (coach_id = auth.uid() or student_id = auth.uid()
         or (tenant_id is not null and has_role(tenant_id, array['okul_yoneticisi'])));
create policy coachings_write on public.coachings for all
  using (student_id = auth.uid() or (tenant_id is not null and has_role(tenant_id, array['okul_yoneticisi'])))
  with check (student_id = auth.uid() or (tenant_id is not null and has_role(tenant_id, array['okul_yoneticisi'])));

-- İzinleri yalnızca öğrenci verir veya geri alır.
create policy consents_select on public.sharing_consents for select
  using (student_id = auth.uid() or has_role(tenant_id, array['okul_yoneticisi']));
create policy consents_write on public.sharing_consents for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- Öğrenme verisi
create policy topic_select on public.topic_progress for select using (can_view_student(student_id, 'konu'));
create policy topic_write on public.topic_progress for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy plans_select on public.study_plans for select using (can_view_student(student_id, 'plan'));
create policy plans_write on public.study_plans for all
  using (can_edit_plan(student_id)) with check (can_edit_plan(student_id));

create policy plan_items_select on public.plan_items for select
  using (exists (select 1 from study_plans p where p.id = plan_id and can_view_student(p.student_id, 'plan')));
create policy plan_items_write on public.plan_items for all
  using (exists (select 1 from study_plans p where p.id = plan_id and can_edit_plan(p.student_id)))
  with check (exists (select 1 from study_plans p where p.id = plan_id and can_edit_plan(p.student_id)));

create policy exams_select on public.exams for select using (can_view_student(student_id, 'deneme'));
create policy exams_write on public.exams for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy exam_sections_select on public.exam_sections for select
  using (exists (select 1 from exams e where e.id = exam_id and can_view_student(e.student_id, 'deneme')));
create policy exam_sections_write on public.exam_sections for all
  using (exists (select 1 from exams e where e.id = exam_id and e.student_id = auth.uid()))
  with check (exists (select 1 from exams e where e.id = exam_id and e.student_id = auth.uid()));

create policy sessions_select on public.solve_sessions for select using (can_view_student(student_id, 'kamera_ozet'));
create policy sessions_write on public.solve_sessions for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy steps_select on public.solve_steps for select
  using (exists (select 1 from solve_sessions s where s.id = session_id and can_view_student(s.student_id, 'kamera_ozet')));
create policy steps_write on public.solve_steps for all
  using (exists (select 1 from solve_sessions s where s.id = session_id and s.student_id = auth.uid()))
  with check (exists (select 1 from solve_sessions s where s.id = session_id and s.student_id = auth.uid()));

create policy errors_select on public.error_events for select using (can_view_student(student_id, 'hata'));
create policy errors_write on public.error_events for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Kişisel kiracı ve okula katılma
-- ---------------------------------------------------------------------------

-- Bağımsız öğrenci kaydolunca kendi kişisel kiracısını açar.
create or replace function public.create_personal_tenant(display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select m.tenant_id into t from memberships m join tenants x on x.id = m.tenant_id
   where m.user_id = auth.uid() and x.kind = 'kisisel' limit 1;
  if t is not null then return t; end if;
  insert into tenants (kind, name) values ('kisisel', coalesce(nullif(display_name, ''), 'Kişisel alan'))
  returning id into t;
  insert into memberships (tenant_id, user_id, role) values (t, auth.uid(), 'ogrenci');
  return t;
end $$;

-- Öğrenci okulun davet koduyla okula katılır. Varsayılan izinler: deneme ve konu açık,
-- plan, kamera özeti ve hata profili kapalı. Öğrenci bunları sonra değiştirebilir.
create or replace function public.join_school(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select id into t from tenants where join_code = code and kind = 'okul' and status = 'aktif';
  if t is null then raise exception 'gecersiz kod'; end if;
  insert into memberships (tenant_id, user_id, role) values (t, auth.uid(), 'ogrenci')
    on conflict (tenant_id, user_id, role) do update set active = true;
  insert into sharing_consents (student_id, tenant_id, scope, granted)
  select auth.uid(), t, s.scope, s.scope in ('deneme', 'konu')
    from (values ('deneme'), ('konu'), ('plan'), ('kamera_ozet'), ('hata')) as s(scope)
  on conflict do nothing;
  return t;
end $$;
