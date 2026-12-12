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
\i supabase/migrations/0005_testler_ve_pazar.sql
\i supabase/migrations/0006_ai_anahtarlari.sql
\i supabase/migrations/0007_tum_siniflar.sql
\i supabase/migrations/0008_canli_kamera.sql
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

select test, case when ok then 'GECTI' else 'KALDI' end as sonuc from r;
select count(*) filter (where not ok) as kalan from r \gset
\if :kalan
  \echo 'TEST BASARISIZ'
  select 1/0;
\endif
