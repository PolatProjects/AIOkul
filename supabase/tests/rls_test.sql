-- Yerel RLS testi: Supabase'in auth şemasını taklit eder, şemayı kurar ve yetkileri dener.
-- Çalıştırma: supabase/tests/run.sh
\set ON_ERROR_STOP on
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role authenticated;
create role anon;
alter table auth.users add column email text, add column raw_user_meta_data jsonb;
\i supabase/migrations/0001_cok_kiracili_sema.sql
\i supabase/migrations/0002_dersler.sql
\i supabase/migrations/0003_ogrenci_ayarlari.sql
\i supabase/migrations/0004_ai_izinleri.sql
\i supabase/migrations/0005_testler_ve_pazar.sql
\i supabase/migrations/0006_ai_anahtarlari.sql
\i supabase/migrations/0007_tum_siniflar.sql
\i supabase/migrations/0008_canli_kamera.sql
\i supabase/migrations/0009_kimlik_ve_roller.sql
\i supabase/migrations/0010_yetki_verileri.sql
\i supabase/migrations/0011_ai_ders_notlari.sql
\i supabase/migrations/0012_ders_anlatimlari.sql
\i supabase/migrations/0013_cozum_aliskanliklari.sql
\i supabase/migrations/0014_dijital_kopya_ve_paketler.sql
\i supabase/migrations/0015_dunya_kampusu.sql
\i supabase/migrations/0016_kopya_bilgi_bankasi.sql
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

-- ---------------------------------------------------------------------------
-- Soru bankası, testler, market, öğretmen pazarı, veli daveti
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000a3');
insert into public.profiles (id, full_name) values
 ('00000000-0000-0000-0000-0000000000a1', 'editor'), ('00000000-0000-0000-0000-0000000000a2', 'ogretmen'), ('00000000-0000-0000-0000-0000000000a3', 'anne');
insert into public.tenants (id, kind, name) values ('10000000-0000-0000-0000-0000000000a1', 'yayinevi', 'Yayınevi');
insert into public.memberships (tenant_id, user_id, role) values
 ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'yayin_editoru');
set role authenticated;

-- Okul öğretmeni soru yazar ve onaylar; test oluşturur, şubeye atar
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into public.questions (id, tenant_id, author_id, subject_id, topic, stem, choices, answer, status)
values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d',
        'tyt-tm', 'Sayılar', '2+2=?', array['1','2','3','4','5'], 3, 'taslak');
insert into public.tests (id, tenant_id, title, created_by) values
 ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Okul testi', '00000000-0000-0000-0000-00000000000d');
insert into public.test_questions values ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 0);
do $$ begin
  begin
    update public.tests set published = true where id = '50000000-0000-0000-0000-000000000001';
    insert into r values ('onaysiz soruyla test yayinlanamaz', false);
  exception when others then
    insert into r values ('onaysiz soruyla test yayinlanamaz', true);
  end;
end $$;
update public.questions set status = 'onayli', approved_by = '00000000-0000-0000-0000-00000000000d', approved_at = now()
 where id = '40000000-0000-0000-0000-000000000001';
update public.tests set published = true where id = '50000000-0000-0000-0000-000000000001';
insert into public.test_assignments (test_id, class_id) values ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001');
insert into r select 'ogretmen okul bankasini gorur', count(*) = 1 from public.questions;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baska okul ogretmeni soru bankasini goremez', count(*) = 0 from public.questions;

-- Öğrenci soruları (cevaplarıyla) doğrudan göremez, atanmış testi çözer
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'ogrenci soru bankasini (cevaplari) goremez', count(*) = 0 from public.questions;
insert into r select 'ogrenci subesine atanan testi gorur', count(*) = 1 from public.tests where id = '50000000-0000-0000-0000-000000000001';
select public.start_attempt('50000000-0000-0000-0000-000000000001') as att \gset
insert into r select 'cozum sirasinda cevap gizli', answer is null from public.attempt_questions(:'att');
select public.submit_attempt(:'att', '{"40000000-0000-0000-0000-000000000001": 3}');
insert into r select 'puani veritabani hesaplar', correct = 1 and wrong = 0 from public.test_attempts where id = :'att';
insert into r select 'bitince cevap gorunur', answer = 3 from public.attempt_questions(:'att');
do $$ begin
  begin
    update public.test_attempts set correct = 99;
    insert into r select 'ogrenci puanini degistiremez', not exists (select 1 from public.test_attempts where correct = 99);
  exception when others then
    insert into r values ('ogrenci puanini degistiremez', true);
  end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli cocugunun test sonucunu gorur', count(*) = 1 from public.test_attempts;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'baska ogrenci test sonucunu goremez', count(*) = 0 from public.test_attempts;
insert into r select 'subesi olmayan ogrenci okul testini goremez', count(*) = 0 from public.tests where id = '50000000-0000-0000-0000-000000000001';
do $$ begin
  begin
    perform public.start_attempt('50000000-0000-0000-0000-000000000001');
    insert into r values ('subesi olmayan ogrenci okul testini cozemez', false);
  exception when others then
    insert into r values ('subesi olmayan ogrenci okul testini cozemez', true);
  end;
end $$;

-- Yayınevi ücretli test satar; bağımsız öğrenci satın alıp çözer
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.questions (id, tenant_id, subject_id, topic, stem, choices, answer, status, approved_by)
values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000a1', 'tyt-tm', 'Sayılar', '3+3=?',
        array['6','2','3','4','5'], 0, 'onayli', '00000000-0000-0000-0000-0000000000a1');
insert into public.tests (id, tenant_id, title, price_kurus) values ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-0000000000a1', 'Yayın testi', 4900);
insert into public.test_questions values ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 0);
update public.tests set published = true where id = '50000000-0000-0000-0000-000000000002';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into r select 'okul ogretmeni yayinevi bankasini goremez', count(*) = 0 from public.questions where id = '40000000-0000-0000-0000-000000000002';

select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'satistaki test katalogda gorunur', count(*) = 1 from public.tests where id = '50000000-0000-0000-0000-000000000002';
do $$ begin
  begin
    perform public.start_attempt('50000000-0000-0000-0000-000000000002');
    insert into r values ('satin almadan ucretli test cozulemez', false);
  exception when others then
    insert into r values ('satin almadan ucretli test cozulemez', true);
  end;
end $$;
do $$ begin
  begin
    insert into public.purchases (buyer_id, item_kind, test_id, amount_kurus) values ('00000000-0000-0000-0000-00000000000f', 'test', '50000000-0000-0000-0000-000000000002', 0);
    insert into r values ('satin alma kaydi elle yazilamaz', false);
  exception when insufficient_privilege then
    insert into r values ('satin alma kaydi elle yazilamaz', true);
  end;
end $$;
select public.buy_test('50000000-0000-0000-0000-000000000002');
insert into r select 'satin alinca test cozulebilir', public.start_attempt('50000000-0000-0000-0000-000000000002') is not null;
insert into r select 'satin alma 49 TL kaydedilir', amount_kurus = 4900 from public.purchases;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'baskasinin satin almasini goremez', count(*) = 0 from public.purchases;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into r select 'yayinevi satisini gorur', n = 1 from public.test_sales('50000000-0000-0000-0000-000000000002');

-- AI mini test: yalnızca sahibi çözebilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
select public.create_mini_test('tyt-tm', 'Sayılar',
  '[{"stem":"5+5=?","choices":["10","2","3","4","5"],"answer":0,"explanation":"toplama"}]'::jsonb) as mini \gset
insert into r select 'mini testi sahibi gorur', count(*) = 1 from public.tests where id = :'mini';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'baskasinin mini testini goremez', count(*) = 0 from public.tests where id = :'mini';

-- Öğretmen pazarı
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into public.teacher_profiles (user_id, display_name, published) values ('00000000-0000-0000-0000-0000000000a2', 'Öğretmen', false);
insert into public.lesson_slots (id, teacher_id, starts_at, price_kurus) values
 ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', now() + interval '2 days', 50000);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'yayinda olmayan ogretmen gorunmez', count(*) = 0 from public.teacher_profiles;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
update public.teacher_profiles set published = true;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into r select 'yayindaki ogretmen ve bos saat gorunur', count(*) = 1 from public.lesson_slots;
do $$ begin
  begin
    update public.teacher_profiles set bio = 'x';
    insert into r select 'baskasinin profilini degistiremez', not exists (select 1 from public.teacher_profiles where bio = 'x');
  exception when others then
    insert into r values ('baskasinin profilini degistiremez', true);
  end;
end $$;
select public.book_slot('60000000-0000-0000-0000-000000000001', 'Türev');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'dolu saat baskasina gorunmez', count(*) = 0 from public.lesson_slots;
do $$ begin
  begin
    perform public.book_slot('60000000-0000-0000-0000-000000000001', '');
    insert into r values ('dolu saat ikinci kez alinamaz', false);
  exception when others then
    insert into r values ('dolu saat ikinci kez alinamaz', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into r select 'ogretmen rezervasyonu ve ogrenci adini gorur', public.slot_student_name(id) = 'u' from public.lesson_slots;

-- Veli daveti
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
insert into public.guardian_invites (code, student_id) values ('ABC123', '00000000-0000-0000-0000-00000000000f');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
insert into r select 'davet kodu baskasina gorunmez', count(*) = 0 from public.guardian_invites;
select public.accept_guardian_invite('abc123');
insert into r select 'kodla veli baglanir', count(*) = 1 from public.guardianships where student_id = '00000000-0000-0000-0000-00000000000f';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin
    perform public.accept_guardian_invite('ABC123');
    insert into r values ('kullanilmis kod tekrar kullanilamaz', false);
  exception when others then
    insert into r values ('kullanilmis kod tekrar kullanilamaz', true);
  end;
end $$;

-- AI anahtarları ve kullanım
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.ai_keys (tenant_id, ciphertext, last4, per_user_monthly_usd) values ('10000000-0000-0000-0000-000000000001', 'sifreli-okul', 'OKUL', 2);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.ai_keys (owner_id, ciphertext, last4) values ('00000000-0000-0000-0000-00000000000b', 'sifreli-veli', 'VELI');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'ogrenci anahtar tablosunu goremez', count(*) = 0 from public.ai_keys;
insert into r select 'okullu ogrenci okul anahtarini kullanir', source = 'okul' and limit_usd = 2 from public.resolve_ai_key();
insert into public.ai_usage (user_id, key_id, key_source, feature, model, cost_usd)
 select '00000000-0000-0000-0000-00000000000a', key_id, 'okul', 'sohbet', 'm', 0.5 from public.resolve_ai_key();
insert into r select 'aylik harcama hesaplanir', used_usd = 0.5 from public.resolve_ai_key();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into r select 'okul yoneticisi anahtarla yapilan harcamayi gorur', count(*) = 1 from public.ai_usage;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into r select 'ogretmen okul anahtarini goremez', count(*) = 0 from public.ai_keys;
insert into r select 'ogretmen okul anahtarini kullanir', source = 'kurum' from public.resolve_ai_key();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli cocugunun harcamasini gorur', count(*) = 1 from public.ai_usage;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baska okul harcamayi goremez', count(*) = 0 from public.ai_usage;
insert into r select 'anahtari olmayanin anahtari yok', count(*) = 0 from public.resolve_ai_key();
do $$ begin
  begin
    update public.ai_keys set last4 = 'XXXX';
    insert into r select 'baskasinin anahtarini degistiremez', true;
  exception when others then
    insert into r values ('baskasinin anahtarini degistiremez', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into r select 'anahtar degismedi', count(*) = 0 from public.ai_keys where last4 = 'XXXX';

-- Tüm sınıflar: sınıf ayarı, 3-5 şıklı sorular, LGS neti, okul testi neti
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update public.student_settings set grade = 8 where student_id = '00000000-0000-0000-0000-00000000000a';
insert into r select 'ogrenci kendi sinifini degistirir', grade = 8 from public.student_settings;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli cocugunun sinifini gorur', grade = 8 from public.student_settings;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baska okul sinif ayarini goremez', count(*) = 0 from public.student_settings;
do $$ begin
  begin
    update public.student_settings set grade = 3;
    insert into r select 'baskasinin sinifini degistiremez', true;
  exception when others then insert into r values ('baskasinin sinifini degistiremez', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into r select 'sinif degismedi', grade = 8 from public.student_settings;
insert into public.exams (id, student_id, kind, taken_on) values
 ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'LGS', current_date);
insert into public.exam_sections (exam_id, name, questions, correct, wrong, wrong_per) values
 ('60000000-0000-0000-0000-000000000001', 'Matematik', 20, 14, 3, 3);
insert into r select 'LGS neti 3 yanlis 1 dogru (13.00)', net = 13 from public.exam_sections where exam_id = '60000000-0000-0000-0000-000000000001';
select public.create_mini_test('g3-mat', 'Çarpma', '[{"stem":"3 x 4 kaçtır?","choices":["7","12","10"],"answer":1},{"stem":"2 x 5 kaçtır?","choices":["10","7","12"],"answer":0}]') as mt \gset
insert into r select 'ilkokul mini testi OKUL turunde', exam = 'OKUL' from public.tests where id = :'mt';
select public.start_attempt(:'mt') as mta \gset
select public.submit_attempt(:'mta', (select jsonb_object_agg(question_id::text, case when pos = 0 then 1 else 2 end) from public.attempt_questions(:'mta')));
insert into r select 'okul testinde yanlis dogruyu goturmez', correct = 1 and wrong = 1 and net = 1 from public.test_attempts where id = :'mta';
select public.create_mini_test('g8-mat', 'Üslü ifadeler', '[{"stem":"2^3 kaçtır?","choices":["6","8","9","5"],"answer":1}]') as lt \gset
insert into r select '8. sinif mini testi LGS turunde', exam = 'LGS' from public.tests where id = :'lt';
do $$ begin
  begin
    perform public.create_mini_test('g3-mat', 'Çarpma', '[{"stem":"x","choices":["1","2"],"answer":0}]');
    insert into r values ('iki sikli soru kabul edilmez', false);
  exception when others then insert into r values ('iki sikli soru kabul edilmez', true);
  end;
  begin
    perform public.create_mini_test('g3-mat', 'Çarpma', '[{"stem":"x","choices":["1","2","3"],"answer":3}]');
    insert into r values ('cevap siklarin disinda olamaz', false);
  exception when others then insert into r values ('cevap siklarin disinda olamaz', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baskasi ilkokul mini testini goremez', count(*) = 0 from public.tests where id = :'mt';

-- Canlı kamera oturumu: öğrenci yazar, veli görür, başkası göremez, AI harcaması 'kamera' olarak kaydedilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.solve_sessions (id, student_id, source, subject_id, topic, ended_at, summary) values
 ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'kamera', 'g8-mat', 'Üslü ifadeler', now(), '3 adım, 1 hata');
insert into public.solve_steps (session_id, idx, text, correct, duration_s) values
 ('70000000-0000-0000-0000-000000000001', 0, '2^3 · 2^4 = 2^12', false, 40);
insert into public.ai_usage (user_id, key_source, feature, model, cost_usd) values
 ('00000000-0000-0000-0000-00000000000a', 'platform', 'kamera', 'm', 0.01);
insert into r select 'kamera harcamasi kaydedilir', count(*) = 1 from public.ai_usage where feature = 'kamera';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli kamera oturumunu gorur', count(*) = 1 from public.solve_sessions where source = 'kamera';
insert into r select 'veli kamera adimlarini gorur', count(*) = 1 from public.solve_steps where session_id = '70000000-0000-0000-0000-000000000001';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baskasi kamera oturumunu goremez', count(*) = 0 from public.solve_sessions where source = 'kamera';
insert into r select 'baskasi kamera adimlarini goremez', count(*) = 0 from public.solve_steps;
do $$ begin
  begin
    insert into public.solve_sessions (student_id, source) values ('00000000-0000-0000-0000-00000000000a', 'kamera');
    insert into r values ('baskasi adina kamera oturumu yazamaz', false);
  exception when others then insert into r values ('baskasi adina kamera oturumu yazamaz', true);
  end;
end $$;

-- Çözüm alışkanlıkları: öğrenci yazar, veli görür, başkası göremez ve başkasının oturumuna yazamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.solve_habits (student_id, session_id, habit, positive) values
 ('00000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000001', 'sonucu_kontrol_eder', false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli cozum aliskanligini gorur', count(*) = 1 from public.solve_habits;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into r select 'baskasi cozum aliskanligini goremez', count(*) = 0 from public.solve_habits;
do $$ begin
  begin
    insert into public.solve_habits (student_id, session_id, habit, positive) values
     ('00000000-0000-0000-0000-00000000000e', '70000000-0000-0000-0000-000000000001', 'duzenli_yazar', true);
    insert into r values ('baskasinin oturumuna aliskanlik yazamaz', false);
  exception when others then insert into r values ('baskasinin oturumuna aliskanlik yazamaz', true);
  end;
end $$;

-- ===== Kimlik ve roller =====
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000101', 'yeni@ornek.com', '{"account_type":"ogrenci","full_name":"Yeni Öğrenci","birth_year":"2014","grade":"6","terms":"true"}'),
 ('00000000-0000-0000-0000-000000000102', 'sahte@ornek.com', '{"account_type":"superadmin","full_name":"Sahte","role":"okul_yoneticisi"}'),
 ('00000000-0000-0000-0000-000000000103', 'veli@ornek.com', '{"account_type":"veli","full_name":"Veli"}'),
 ('00000000-0000-0000-0000-000000000104', 'mudur@ornek.com', '{"account_type":"kurum","full_name":"Müdür"}'),
 ('00000000-0000-0000-0000-000000000105', 'ogretmen@ornek.com', '{"account_type":"ogretmen","full_name":"Öğretmen"}'),
 ('00000000-0000-0000-0000-000000000106', 'baskasi@ornek.com', '{"account_type":"ogretmen","full_name":"Başkası"}'),
 ('00000000-0000-0000-0000-000000000110', 'admin@ornek.com', '{"account_type":"kurum","full_name":"Süper Admin"}'),
 ('00000000-0000-0000-0000-000000000111', 'destek@ornek.com', '{"account_type":"kurum","full_name":"Destek"}');
insert into r select 'kayit: ogrenci profili acilir', count(*) = 1 from public.profiles where id = '00000000-0000-0000-0000-000000000101' and account_type = 'ogrenci' and birth_year = 2014 and terms_accepted_at is not null;
insert into r select 'kayit: ogrenciye kisisel alan', count(*) = 1 from public.memberships m join public.tenants t on t.id = m.tenant_id where m.user_id = '00000000-0000-0000-0000-000000000101' and t.kind = 'kisisel' and m.role = 'ogrenci';
insert into r select 'kayit: sinif ayari 6', grade = 6 from public.student_settings where student_id = '00000000-0000-0000-0000-000000000101';
insert into r select 'kayit: sahte rol yetki vermez', (select account_type from public.profiles where id = '00000000-0000-0000-0000-000000000102') = 'ogrenci'
  and not exists (select 1 from public.platform_staff where user_id = '00000000-0000-0000-0000-000000000102')
  and not exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-000000000102' and role <> 'ogrenci');
insert into r select 'kayit: veliye uyelik acilmaz', not exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-000000000103');
select public.make_first_superadmin('admin@ornek.com');
do $$ begin
  begin
    perform public.make_first_superadmin('destek@ornek.com');
    insert into r values ('ikinci ilk-superadmin olamaz', false);
  exception when others then insert into r values ('ikinci ilk-superadmin olamaz', true);
  end;
end $$;
set role authenticated;
create function pg_temp.jwt(u text, e text, aal text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claims', json_build_object('sub', u, 'email', e, 'aal', aal)::text, false) $$;

-- Hesap türü değiştirilemez
select pg_temp.jwt('00000000-0000-0000-0000-000000000103', 'veli@ornek.com', 'aal1');
update public.profiles set account_type = 'kurum', full_name = 'Veli Yeni' where id = auth.uid();
insert into r select 'kullanici hesap turunu degistiremez', account_type = 'veli' and full_name = 'Veli Yeni' from public.profiles where id = auth.uid();
select pg_temp.jwt('00000000-0000-0000-0000-000000000101', 'yeni@ornek.com', 'aal1');
update public.profiles set birth_year = 1990 where id = auth.uid();
insert into r select 'ogrenci dogum yilini degistirip veli iznini atlayamaz', birth_year = 2014 from public.profiles where id = auth.uid();

-- Okul başvurusu
select pg_temp.jwt('00000000-0000-0000-0000-000000000104', 'mudur@ornek.com', 'aal1');
select public.submit_application('okul', 'Yeni Ortaokul', 'İzmir', '123456', '', '') as app \gset
insert into r select 'basvuran kendi basvurusunu gorur', count(*) = 1 from public.tenant_applications;
do $$ begin
  begin
    perform public.submit_application('okul', 'İkinci', '', '', '', '');
    insert into r values ('ikinci bekleyen basvuru olmaz', false);
  exception when others then insert into r values ('ikinci bekleyen basvuru olmaz', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-000000000106', 'baskasi@ornek.com', 'aal1');
insert into r select 'baskasi basvuruyu goremez', count(*) = 0 from public.tenant_applications;
do $$ begin
  begin
    perform public.decide_application((select id from public.tenant_applications limit 1), true, '');
    insert into r values ('yetkisiz basvuru onaylayamaz', false);
  exception when others then insert into r values ('yetkisiz basvuru onaylayamaz', true);
  end;
end $$;
-- Süper admin iki adımlı doğrulama olmadan yetkisiz
select pg_temp.jwt('00000000-0000-0000-0000-000000000110', 'admin@ornek.com', 'aal1');
insert into r select 'superadmin aal1 iken yetkisiz', not public.is_platform_admin();
insert into r select 'superadmin aal1 iken basvuruyu goremez', count(*) = 0 from public.tenant_applications;
select pg_temp.jwt('00000000-0000-0000-0000-000000000110', 'admin@ornek.com', 'aal2');
insert into r select 'superadmin aal2 ile yetkili', public.is_platform_admin();
select public.decide_application(:'app', true, 'MEB kodu doğrulandı') as yeni_okul \gset
insert into r select 'onayda okul acilir ve katilim kodu uretilir', kind = 'okul' and join_code is not null from public.tenants where id = :'yeni_okul';
select pg_temp.jwt('00000000-0000-0000-0000-000000000104', 'mudur@ornek.com', 'aal1');
insert into r select 'basvuran okul yoneticisi olur', public.has_role(:'yeni_okul', array['okul_yoneticisi']);

-- Davetler
select public.create_invitation(:'yeni_okul', 'ogretmen', '') as tok \gset
select public.create_invitation(:'yeni_okul', 'rehberlik', 'ogretmen@ornek.com') as tok2 \gset
do $$ begin
  begin
    perform public.create_invitation(null, 'destek', '');
    insert into r values ('okul yoneticisi calisan daveti olusturamaz', false);
  exception when others then insert into r values ('okul yoneticisi calisan daveti olusturamaz', true);
  end;
  begin
    perform public.create_invitation('10000000-0000-0000-0000-000000000001', 'ogretmen', '');
    insert into r values ('baska okula davet olusturamaz', false);
  exception when others then insert into r values ('baska okula davet olusturamaz', true);
  end;
  begin
    perform public.create_invitation((select tenant_id from public.memberships where user_id = auth.uid() and role = 'okul_yoneticisi'), 'yayin_editoru', '');
    insert into r values ('okula yayinevi rolu davet edilemez', false);
  exception when others then insert into r values ('okula yayinevi rolu davet edilemez', true);
  end;
end $$;
insert into r select 'yonetici davetlerini gorur', count(*) = 2 from public.invitations;
select pg_temp.jwt('00000000-0000-0000-0000-000000000106', 'baskasi@ornek.com', 'aal1');
insert into r select 'baskasi davet listesini goremez', count(*) = 0 from public.invitations;
insert into r select 'davet bilgisi token ile gorunur', state = 'gecerli' and role = 'ogretmen' from public.invitation_info(:'tok');
do $$ begin
  begin
    perform public.accept_invitation(current_setting('x.tok2', true));
  exception when others then null;
  end;
end $$;
select set_config('x.tok2', :'tok2', false);
do $$ begin
  begin
    perform public.accept_invitation(current_setting('x.tok2'));
    insert into r values ('baska e-postaya ait davet kabul edilemez', false);
  exception when others then insert into r values ('baska e-postaya ait davet kabul edilemez', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-000000000105', 'ogretmen@ornek.com', 'aal1');
select public.accept_invitation(:'tok');
select public.accept_invitation(:'tok2');
insert into r select 'davetle ogretmen olunur', public.has_role(:'yeni_okul', array['ogretmen']) and public.has_role(:'yeni_okul', array['rehberlik']);
do $$ begin
  begin
    perform public.create_invitation((select tenant_id from public.memberships where user_id = auth.uid() limit 1), 'okul_yoneticisi', '');
    insert into r values ('ogretmen yonetici daveti olusturamaz', false);
  exception when others then insert into r values ('ogretmen yonetici daveti olusturamaz', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-000000000106', 'baskasi@ornek.com', 'aal1');
select set_config('x.tok', :'tok', false);
do $$ begin
  begin
    perform public.accept_invitation(current_setting('x.tok'));
    insert into r values ('kullanilmis davet tekrar kullanilamaz', false);
  exception when others then insert into r values ('kullanilmis davet tekrar kullanilamaz', true);
  end;
end $$;

-- Üyelik: yönetici doğrudan üye ekleyemez, rol değiştiremez; durdurabilir
select pg_temp.jwt('00000000-0000-0000-0000-000000000104', 'mudur@ornek.com', 'aal1');
do $$ begin
  begin
    insert into public.memberships (tenant_id, user_id, role)
    select tenant_id, '00000000-0000-0000-0000-000000000106', 'okul_yoneticisi' from public.memberships where user_id = auth.uid() and role = 'okul_yoneticisi';
    insert into r values ('yonetici dogrudan uye ekleyemez', false);
  exception when others then insert into r values ('yonetici dogrudan uye ekleyemez', true);
  end;
  begin
    update public.memberships set role = 'okul_yoneticisi' where user_id = '00000000-0000-0000-0000-000000000105' and role = 'ogretmen';
    insert into r values ('yonetici rol degistiremez', false);
  exception when others then insert into r values ('yonetici rol degistiremez', true);
  end;
end $$;
update public.memberships set active = false where user_id = '00000000-0000-0000-0000-000000000105' and role = 'rehberlik';
insert into r select 'yonetici uyeligi durdurur', not active from public.memberships where user_id = '00000000-0000-0000-0000-000000000105' and role = 'rehberlik';
select pg_temp.jwt('00000000-0000-0000-0000-000000000105', 'ogretmen@ornek.com', 'aal1');
do $$ begin
  begin
    update public.memberships set active = true where user_id = auth.uid();
  exception when others then null;
  end;
end $$;
insert into r select 'ogretmen kendi uyeligini acamaz', not active from public.memberships where user_id = auth.uid() and role = 'rehberlik';

-- İşlem kaydı
select pg_temp.jwt('00000000-0000-0000-0000-000000000104', 'mudur@ornek.com', 'aal1');
insert into r select 'okul yoneticisi kendi okulunun islem kaydini gorur', count(*) >= 3 from public.audit_log where tenant_id = :'yeni_okul';
select pg_temp.jwt('00000000-0000-0000-0000-000000000105', 'ogretmen@ornek.com', 'aal1');
insert into r select 'ogretmen islem kaydini goremez', count(*) = 0 from public.audit_log;
do $$ begin
  begin
    insert into public.audit_log (action) values ('sahte');
    insert into r values ('islem kaydina elle yazilamaz', false);
  exception when others then insert into r values ('islem kaydina elle yazilamaz', true);
  end;
end $$;

-- Platform çalışanı daveti
select pg_temp.jwt('00000000-0000-0000-0000-000000000110', 'admin@ornek.com', 'aal2');
do $$ begin
  begin
    perform public.create_invitation(null, 'destek', '');
    insert into r values ('calisan daveti e-postasiz olusturulamaz', false);
  exception when others then insert into r values ('calisan daveti e-postasiz olusturulamaz', true);
  end;
end $$;
select public.create_invitation(null, 'destek', 'destek@ornek.com') as stok \gset
insert into r select 'superadmin tum islem kaydini gorur', count(*) >= 5 from public.audit_log;
select pg_temp.jwt('00000000-0000-0000-0000-000000000111', 'destek@ornek.com', 'aal1');
select public.accept_invitation(:'stok');
insert into r select 'destek aal1 iken kurumlari goremez', count(*) = 0 from public.tenants where id = :'yeni_okul';
select pg_temp.jwt('00000000-0000-0000-0000-000000000111', 'destek@ornek.com', 'aal2');
insert into r select 'destek aal2 ile kurumlari gorur', count(*) = 1 from public.tenants where id = :'yeni_okul';
insert into r select 'destek superadmin degildir', not public.is_platform_admin();
insert into r select 'destek ogrenme verisini goremez', count(*) = 0 from public.exams;
do $$ begin
  begin
    perform public.decide_application(gen_random_uuid(), true, '');
    insert into r values ('destek basvuru onaylayamaz', false);
  exception when others then insert into r values ('destek basvuru onaylayamaz', true);
  end;
end $$;

-- Koç kodu
select pg_temp.jwt('00000000-0000-0000-0000-000000000101', 'yeni@ornek.com', 'aal1');
insert into public.guardian_invites (code, student_id, kind) values ('KOC123', auth.uid(), 'koc');
select pg_temp.jwt('00000000-0000-0000-0000-000000000105', 'ogretmen@ornek.com', 'aal1');
select public.accept_guardian_invite('koc123');
insert into r select 'koc kodla ogrenciye baglanir', count(*) = 1 from public.coachings where student_id = '00000000-0000-0000-0000-000000000101';

-- AI ders notları: öğrenci kendi durumunu ve notunu yazar, AI alanlarını yazamaz
select pg_temp.jwt('00000000-0000-0000-0000-000000000101', 'yeni@ornek.com', 'aal1');
insert into public.topic_progress (student_id, subject_id, topic, status, student_note)
  values (auth.uid(), 'tyt-tm', 'Üslü sayılar', 'calisiyor', 'kurallari tekrar et');
insert into r select 'ogrenci konu notunu yazar', count(*) = 1 from public.topic_progress where student_note = 'kurallari tekrar et';
do $$ begin
  begin
    update public.topic_progress set ai_status = 'bitti', ai_note = 'sahte' where student_id = auth.uid();
    insert into r values ('ogrenci AI durumunu degistiremez', false);
  exception when others then insert into r values ('ogrenci AI durumunu degistiremez', true);
  end;
  begin
    insert into public.topic_progress (student_id, subject_id, topic, ai_status) values (auth.uid(), 'tyt-tm', 'Kümeler', 'bitti');
    insert into r values ('ogrenci AI durumuyla kayit acamaz', false);
  exception when others then insert into r values ('ogrenci AI durumuyla kayit acamaz', true);
  end;
end $$;
reset role;
update public.topic_progress set ai_status = 'tekrar', ai_note = 'Kuralları karıştırıyor', lesson_count = 1
  where student_id = '00000000-0000-0000-0000-000000000101';
set role authenticated;
insert into r select 'sunucu AI notunu yazar, ogrenci gorur', ai_note = 'Kuralları karıştırıyor' from public.topic_progress;
select pg_temp.jwt('00000000-0000-0000-0000-000000000106', 'baskasi@ornek.com', 'aal1');
insert into r select 'baskasi AI ders notunu goremez', count(*) = 0 from public.topic_progress where student_id = '00000000-0000-0000-0000-000000000101';

-- Ders anlatımları: isteğe bağlı öğretmen onayı
reset role;
insert into public.lesson_plans (id, subject_id, topic, content) values ('40000000-0000-0000-0000-000000000001', 'tyt-tm', 'Üslü Sayılar', '{}');
set role authenticated;
select pg_temp.jwt('00000000-0000-0000-0000-00000000000a', 'ayse@ornek.com', 'aal1');
insert into r select 'onay kapaliyken ders hazir', public.lesson_state('40000000-0000-0000-0000-000000000001') = 'hazir';
do $$ begin
  begin
    insert into public.lesson_plans (subject_id, topic, content) values ('tyt-tm', 'Kümeler', '{}');
    insert into r values ('ogrenci ders plani yazamaz', false);
  exception when others then insert into r values ('ogrenci ders plani yazamaz', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-00000000000e', 'e@ornek.com', 'aal2');
do $$ begin
  begin
    perform public.set_lesson_approval('10000000-0000-0000-0000-000000000001', true);
    insert into r values ('baska okul onay ayarini degistiremez', false);
  exception when others then insert into r values ('baska okul onay ayarini degistiremez', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-00000000000c', 'c@ornek.com', 'aal2');
select public.set_lesson_approval('10000000-0000-0000-0000-000000000001', true);
select pg_temp.jwt('00000000-0000-0000-0000-00000000000a', 'ayse@ornek.com', 'aal1');
insert into r select 'okul onay isteyince ders bekler', public.lesson_state('40000000-0000-0000-0000-000000000001') = 'onay_bekliyor';
select pg_temp.jwt('00000000-0000-0000-0000-00000000000e', 'e@ornek.com', 'aal1');
do $$ begin
  begin
    perform public.decide_lesson('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', true, '');
    insert into r values ('baska okul ogretmeni onaylayamaz', false);
  exception when others then insert into r values ('baska okul ogretmeni onaylayamaz', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-00000000000d', 'd@ornek.com', 'aal1');
select public.decide_lesson('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', true, 'uygun');
do $$ begin
  begin
    perform public.decide_lesson('40000000-0000-0000-0000-000000000001', null, true, '');
    insert into r values ('okul ogretmeni platform onayi veremez', false);
  exception when others then insert into r values ('okul ogretmeni platform onayi veremez', true);
  end;
end $$;
select pg_temp.jwt('00000000-0000-0000-0000-00000000000a', 'ayse@ornek.com', 'aal1');
insert into r select 'okul ogretmeni onaylayinca ders hazir', public.lesson_state('40000000-0000-0000-0000-000000000001') = 'hazir';

-- ===== Dijital kopya, paketler, yorumlar, dünya kampüsü =====
reset role;
insert into auth.users (id) values
 ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2'),
 ('00000000-0000-0000-0000-0000000000c3'), ('00000000-0000-0000-0000-0000000000c4');
insert into public.profiles (id, full_name) values
 ('00000000-0000-0000-0000-0000000000c1', 'Can Lise'), ('00000000-0000-0000-0000-0000000000c2', 'İzinsiz Lise'),
 ('00000000-0000-0000-0000-0000000000c3', 'Ece Ortaokul'), ('00000000-0000-0000-0000-0000000000c4', 'Deniz Lise');
insert into public.memberships (tenant_id, user_id, role)
select '10000000-0000-0000-0000-000000000002', id, 'ogrenci' from auth.users
where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c4');
insert into public.student_settings (student_id, grade) values
 ('00000000-0000-0000-0000-0000000000c1', 11), ('00000000-0000-0000-0000-0000000000c2', 10),
 ('00000000-0000-0000-0000-0000000000c3', 7), ('00000000-0000-0000-0000-0000000000c4', 12);
insert into public.ai_consents (student_id, feature, granted) values
 ('00000000-0000-0000-0000-0000000000c1', 'kampus', true), ('00000000-0000-0000-0000-0000000000c3', 'kampus', true),
 ('00000000-0000-0000-0000-0000000000c4', 'kampus', true);
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into public.teacher_twins (teacher_id, name, style, published, consent_at) values
 ('00000000-0000-0000-0000-0000000000a2', 'Öğretmen (AI)', 'GIZLI-USLUP', true, now());
insert into public.teacher_packages (id, teacher_id, title, price_kurus, published) values
 ('61000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'Aylık paket', 49900, true);
reset role;
insert into public.twin_lessons (id, teacher_id, subject_id, topic, content, status) values
 ('62000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'tyt-tm', 'Üslü Sayılar', '{"steps":[]}', 'yayinda'),
 ('62000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'tyt-tm', 'Köklü Sayılar', '{"steps":[]}', 'taslak');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into r select 'abonelik olmadan kopya dersi gorunmez', count(*) = 0 from public.twin_lessons;
insert into r select 'yayindaki paket gorunur', count(*) = 1 from public.teacher_packages;
do $$ begin
  begin
    insert into public.teacher_reviews (teacher_id, student_id, rating) values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', 5);
    insert into r values ('ders/paket almadan yorum yazamaz', false);
  exception when others then insert into r values ('ders/paket almadan yorum yazamaz', true);
  end;
end $$;
select public.buy_package('61000000-0000-0000-0000-000000000001');
insert into r select 'paket alinca yalniz yayindaki kopya dersi gorunur', count(*) = 1 from public.twin_lessons;
insert into r select 'paket alinca kopyaya erisir', public.has_twin_access('00000000-0000-0000-0000-0000000000a2');
insert into r select 'kopyanin uslup metni ogrenciye gorunmez', count(*) = 0 from public.teacher_twins;
insert into r select 'kopya karti gorunur', (select lessons from public.twin_card('00000000-0000-0000-0000-0000000000a2')) = 1;
insert into public.teacher_reviews (teacher_id, student_id, rating, comment) values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', 5, 'Çok iyi');
insert into r select 'yorum yazan adi kisaltilir', public.reviewer_name(id) = 'Can L.' from public.teacher_reviews;
do $$ begin
  begin
    perform public.buy_package('61000000-0000-0000-0000-000000000001');
    insert into r values ('etkin paket ikinci kez alinamaz', false);
  exception when others then insert into r values ('etkin paket ikinci kez alinamaz', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
insert into r select 'baska ogrenci kopya dersini goremez', count(*) = 0 from public.twin_lessons;
insert into r select 'baska ogrenci aboneligi goremez', count(*) = 0 from public.package_subscriptions;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into r select 'ogretmen aboneligi gorur', count(*) = 1 from public.package_subscriptions;
insert into r select 'ogretmen kendi taslaklarini gorur', count(*) = 2 from public.twin_lessons;
do $$ begin
  begin
    insert into public.twin_lessons (teacher_id, subject_id, topic, content) values ('00000000-0000-0000-0000-0000000000a2', 'tyt-tm', 'X', '{}');
    insert into r values ('kopya dersi dogrudan yazilamaz (yalniz sunucu)', false);
  exception when others then insert into r values ('kopya dersi dogrudan yazilamaz (yalniz sunucu)', true);
  end;
end $$;

-- Dünya kampüsü
reset role;
insert into public.campus_rooms (id, kind, band, title) values
 ('63000000-0000-0000-0000-000000000001', 'tartisma', 'lise', 'Lise matematik soruları'),
 ('63000000-0000-0000-0000-000000000002', 'calisma', 'ortaokul', 'LGS çalışma odası');
insert into public.campus_posts (room_id, author_id, kind, body, status) values
 ('63000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'soru', 'Türevde zincir kuralı?', 'yayinda'),
 ('63000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'mesaj', 'gizlenen', 'gizli');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into r select 'lise ogrencisi yalniz lise odasini gorur', count(*) = 1 and bool_and(band = 'lise') from public.campus_rooms;
insert into r select 'yazar kendi gizlenen mesajini gorur', count(*) = 2 from public.campus_posts;
do $$ begin
  begin
    insert into public.campus_posts (room_id, author_id, body) values ('63000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'denetimsiz');
    insert into r values ('kampuse denetimsiz dogrudan yazilamaz', false);
  exception when others then insert into r values ('kampuse denetimsiz dogrudan yazilamaz', true);
  end;
  begin
    perform public.campus_moderate((select id from public.campus_posts limit 1), true, 'x');
    insert into r values ('ogrenci moderasyon yapamaz', false);
  exception when others then insert into r values ('ogrenci moderasyon yapamaz', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c4');
insert into r select 'diger lise ogrencisi yalniz yayindaki mesaji gorur', count(*) = 1 from public.campus_posts;
insert into public.campus_presence (room_id, user_id, focus) values ('63000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c4', 'Türev');
insert into r select 'odada calisanlar gorunur', count(*) = 1 from public.campus_presence;
insert into public.campus_reports (post_id, reporter_id, reason)
select id, '00000000-0000-0000-0000-0000000000c4', 'konu_disi' from public.campus_posts limit 1;
insert into r select 'kampus adi kisaltilir', public.campus_name('00000000-0000-0000-0000-0000000000c1') = 'Can L.';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
insert into r select 'ortaokul ogrencisi lise odasini goremez', count(*) = 1 and bool_and(band = 'ortaokul') from public.campus_rooms;
insert into r select 'ortaokul ogrencisi lise mesajlarini goremez', count(*) = 0 from public.campus_posts;
do $$ begin
  begin
    insert into public.campus_presence (room_id, user_id) values ('63000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c3');
    insert into r values ('baska kademenin odasina giremez', false);
  exception when others then insert into r values ('baska kademenin odasina giremez', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
insert into r select 'veli izni olmayan ogrenci kampusu goremez', count(*) = 0 from public.campus_rooms;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into r select 'veli kampus mesajlarini goremez', count(*) = 0 from public.campus_posts;
insert into r select 'baskasi raporu goremez', count(*) = 0 from public.campus_reports;

-- Kopyanın bilgi bankası
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into public.twin_sources (teacher_id, title, subject_id, topic, content) values
 ('00000000-0000-0000-0000-0000000000a2', 'Üslü sayılar notum', 'tyt-tm', 'Üslü Sayılar', 'GIZLI-NOT: üs, tabanın kendisiyle kaç kez çarpıldığını gösterir.');
insert into public.twin_questions (teacher_id, subject_id, topic, stem, choices, answer, solution) values
 ('00000000-0000-0000-0000-0000000000a2', 'tyt-tm', 'Üslü Sayılar', '2 üssü 3 kaçtır?', '["6","8","9"]', 1, 'Üç tane ikiyi çarp.');
insert into r select 'ogretmen kendi belgesini ve sorusunu gorur', (select count(*) from public.twin_sources) = 1 and (select count(*) from public.twin_questions) = 1;
do $$ begin
  begin
    insert into public.twin_sources (teacher_id, title, content) values ('00000000-0000-0000-0000-0000000000a1', 'Başkasının', 'yirmi karakterden uzun bir metin');
    insert into r values ('ogretmen baskasinin kopyasina belge ekleyemez', false);
  exception when others then insert into r values ('ogretmen baskasinin kopyasina belge ekleyemez', true);
  end;
  begin
    insert into public.twin_questions (teacher_id, stem, choices, answer) values ('00000000-0000-0000-0000-0000000000a2', 'Geçersiz cevap', '["a","b"]', 3);
    insert into r values ('cevap sikki siklarin disinda olamaz', false);
  exception when others then insert into r values ('cevap sikki siklarin disinda olamaz', true);
  end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into r select 'abone ogrenci ogretmenin belgesini dogrudan goremez', count(*) = 0 from public.twin_sources;
insert into r select 'abone ogrenci ogretmenin soru cevaplarini dogrudan goremez', count(*) = 0 from public.twin_questions;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into r select 'okul yoneticisi ogretmenin belgesini goremez', count(*) = 0 from public.twin_sources;

-- Anonim erişim yok
grant insert on r to anon;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.profiles limit 1;
    insert into r values ('anonim tablo okuyamaz', false);
  exception when insufficient_privilege then insert into r values ('anonim tablo okuyamaz', true);
  end;
  begin
    perform public.join_school('PILOT1');
    insert into r values ('anonim fonksiyon calistiramaz', false);
  exception when insufficient_privilege then insert into r values ('anonim fonksiyon calistiramaz', true);
  end;
end $$;
reset role;
set role authenticated;

select test, case when ok then 'GECTI' else 'KALDI' end as sonuc from r;
select count(*) filter (where not ok) as kalan from r \gset
\if :kalan
  \echo 'TEST BASARISIZ'
  select 1/0;
\endif
