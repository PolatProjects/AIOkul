-- Yerel RLS testi: Supabase'in auth şemasını taklit eder, şemayı kurar ve yetkileri dener.
-- Çalıştırma: supabase/tests/run.sh
\set ON_ERROR_STOP on
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role authenticated;
\i supabase/migrations/0001_cok_kiracili_sema.sql
\i supabase/migrations/0002_dersler.sql
\i supabase/migrations/0003_ogrenci_ayarlari.sql
\i supabase/migrations/0004_ai_izinleri.sql
grant usage on schema public, auth to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public, auth to authenticated;

-- Kişiler
insert into auth.users values
 ('00000000-0000-0000-0000-00000000000a'),  -- Ayşe, öğrenci
 ('00000000-0000-0000-0000-00000000000b'),  -- veli
 ('00000000-0000-0000-0000-00000000000c'),  -- okul yöneticisi
 ('00000000-0000-0000-0000-00000000000d'),  -- matematik öğretmeni
 ('00000000-0000-0000-0000-00000000000e'),  -- başka okuldan öğretmen
 ('00000000-0000-0000-0000-00000000000f');  -- başka öğrenci
insert into public.profiles (id, full_name) select id, 'u' from auth.users;
insert into public.tenants (id, kind, name, join_code) values
 ('10000000-0000-0000-0000-000000000001', 'okul', 'Pilot Lise', 'PILOT1'),
 ('10000000-0000-0000-0000-000000000002', 'okul', 'Diğer Lise', 'DIGER1');
insert into public.memberships (tenant_id, user_id, role) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'okul_yoneticisi'),
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d', 'ogretmen'),
 ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000e', 'ogretmen');
insert into public.classes (id, tenant_id, name, grade) values
 ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '11-A', 11);
insert into public.teaching_assignments (class_id, subject_id, teacher_id) values
 ('20000000-0000-0000-0000-000000000001', 'tyt-tm', '00000000-0000-0000-0000-00000000000d');

set role authenticated;
create temp table r (test text, ok boolean);
create function pg_temp.as_user(u text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', u, false) $$;

-- Ayşe kişisel alan açar, deneme girer, velisini ekler
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.create_personal_tenant('Ayşe');
insert into public.exams (id, student_id, kind, taken_on) values
 ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'TYT', '2026-12-06');
insert into public.exam_sections (exam_id, name, questions, correct, wrong) values
 ('30000000-0000-0000-0000-000000000001', 'Türkçe', 40, 30, 8);
insert into public.error_events (student_id, error_type) values ('00000000-0000-0000-0000-00000000000a', 'islem');
insert into public.guardianships values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
insert into r select 'ogrenci kendi denemesini gorur', count(*) = 1 from public.exams;
insert into r select 'net otomatik hesaplanir (28.00)', net = 28 from public.exam_sections;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli cocugunun denemesini gorur', count(*) = 1 from public.exams;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'baska ogrenci goremez', count(*) = 0 from public.exams;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into r select 'okul, ogrenci katilmadan goremez', count(*) = 0 from public.exams;

-- Ayşe okula katılır; yönetici onu şubeye ekler
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.join_school('PILOT1');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.class_students values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a');
insert into r select 'yonetici, izinle denemeyi gorur', count(*) = 1 from public.exams;
insert into r select 'yonetici, hata profilini izinsiz goremez', count(*) = 0 from public.error_events;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into r select 'ders ogretmeni denemeyi gorur', count(*) = 1 from public.exams;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baska okulun ogretmeni goremez', count(*) = 0 from public.exams;

-- Ayşe deneme iznini geri alır
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update public.sharing_consents set granted = false where scope = 'deneme';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into r select 'izin geri alininca ogretmen goremez', count(*) = 0 from public.exams;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  begin
    insert into public.exams (student_id, kind, taken_on) values ('00000000-0000-0000-0000-00000000000a', 'TYT', '2026-12-07');
    insert into r values ('ogretmen ogrenci adina deneme yazamaz', false);
  exception when insufficient_privilege then
    insert into r values ('ogretmen ogrenci adina deneme yazamaz', true);
  end;
end $$;

-- Öğrenci ayarları
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.student_settings (student_id, track, target) values ('00000000-0000-0000-0000-00000000000a', 'SAY', 'Tıp');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli ogrenci ayarlarini gorur', count(*) = 1 from public.student_settings;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into r select 'ogretmen plan izni yokken ayarlari goremez', count(*) = 0 from public.student_settings;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'baska ogrenci ayarlari goremez', count(*) = 0 from public.student_settings;
do $$ begin
  begin
    insert into public.student_settings (student_id) values ('00000000-0000-0000-0000-00000000000a');
    insert into r values ('baska ogrenci ayar yazamaz', false);
  exception when insufficient_privilege then
    insert into r values ('baska ogrenci ayar yazamaz', true);
  end;
end $$;

-- Veli izni (AI / kamera)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'izin yokken ogrenci AI kullanamaz', not public.ai_allowed('00000000-0000-0000-0000-00000000000a', 'ai_ogretmen');
do $$ begin
  begin
    insert into public.ai_consents (student_id, feature, granted_by) values ('00000000-0000-0000-0000-00000000000a', 'ai_ogretmen', '00000000-0000-0000-0000-00000000000a');
    insert into r values ('ogrenci kendi AI iznini veremez', false);
  exception when insufficient_privilege then
    insert into r values ('ogrenci kendi AI iznini veremez', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.ai_consents (student_id, feature, granted_by) values ('00000000-0000-0000-0000-00000000000a', 'ai_ogretmen', '00000000-0000-0000-0000-00000000000b');
insert into r select 'veli izni gorur', count(*) = 1 from public.ai_consents;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'veli izni verince ogrenci AI kullanabilir', public.ai_allowed('00000000-0000-0000-0000-00000000000a', 'ai_ogretmen');
insert into r select 'AI izni kamera iznini acmaz', not public.ai_allowed('00000000-0000-0000-0000-00000000000a', 'kamera');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'baska ogrenci AI iznini goremez', count(*) = 0 from public.ai_consents;
do $$ begin
  begin
    insert into public.ai_consents (student_id, feature, granted_by) values ('00000000-0000-0000-0000-00000000000a', 'kamera', '00000000-0000-0000-0000-00000000000f');
    insert into r values ('veli olmayan izin veremez', false);
  exception when insufficient_privilege then
    insert into r values ('veli olmayan izin veremez', true);
  end;
end $$;

select test, case when ok then 'GECTI' else 'KALDI' end as sonuc from r;
select count(*) filter (where not ok) as kalan from r \gset
\if :kalan
  \echo 'TEST BASARISIZ'
  select 1/0;
\endif
