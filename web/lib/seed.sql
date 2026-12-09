-- Geçici veritabanı için örnek veri. Yalnızca geliştirme.
create table public.demo_people (id uuid primary key, full_name text, note text, sort int);

insert into auth.users (id) values
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003'),
 ('00000000-0000-0000-0000-000000000004'),
 ('00000000-0000-0000-0000-000000000005'),
 ('00000000-0000-0000-0000-000000000006'),
 ('00000000-0000-0000-0000-000000000007'),
 ('00000000-0000-0000-0000-000000000008');

insert into public.profiles (id, full_name, birth_year) values
 ('00000000-0000-0000-0000-000000000001', 'Ayşe Yılmaz', 2010),
 ('00000000-0000-0000-0000-000000000002', 'Mehmet Yılmaz', 1980),
 ('00000000-0000-0000-0000-000000000003', 'Zeynep Kaya', 1975),
 ('00000000-0000-0000-0000-000000000004', 'Ali Demir', 1985),
 ('00000000-0000-0000-0000-000000000005', 'Elif Şahin', 2010),
 ('00000000-0000-0000-0000-000000000006', 'Can Öztürk', 1995),
 ('00000000-0000-0000-0000-000000000007', 'Platform Yöneticisi', 1990),
 ('00000000-0000-0000-0000-000000000008', 'Burak Arslan', 2010);

insert into public.demo_people values
 ('00000000-0000-0000-0000-000000000001', 'Ayşe Yılmaz', 'Öğrenci · Pilot Lise 11-A', 1),
 ('00000000-0000-0000-0000-000000000002', 'Mehmet Yılmaz', 'Veli · Ayşe''nin babası', 2),
 ('00000000-0000-0000-0000-000000000004', 'Ali Demir', 'Matematik öğretmeni · Pilot Lise 11-A', 3),
 ('00000000-0000-0000-0000-000000000003', 'Zeynep Kaya', 'Okul yöneticisi · Pilot Lise', 4),
 ('00000000-0000-0000-0000-000000000005', 'Elif Şahin', 'Bağımsız öğrenci · okulu yok', 5),
 ('00000000-0000-0000-0000-000000000006', 'Can Öztürk', 'Koç · Elif''in koçu', 6),
 ('00000000-0000-0000-0000-000000000008', 'Burak Arslan', 'Öğrenci · Diğer Lise', 7),
 ('00000000-0000-0000-0000-000000000007', 'Platform Yöneticisi', 'Süper admin', 8);

insert into public.platform_admins values ('00000000-0000-0000-0000-000000000007');

insert into public.tenants (id, kind, name, join_code) values
 ('10000000-0000-0000-0000-000000000001', 'okul', 'Pilot Lise', 'PILOT1'),
 ('10000000-0000-0000-0000-000000000002', 'okul', 'Diğer Lise', 'DIGER1'),
 ('10000000-0000-0000-0000-000000000003', 'kisisel', 'Elif Şahin', null);

insert into public.memberships (tenant_id, user_id, role) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'okul_yoneticisi'),
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'ogretmen'),
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'ogrenci'),
 ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000008', 'ogrenci'),
 ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'ogrenci');

insert into public.classes (id, tenant_id, name, grade) values
 ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '11-A', 11);
insert into public.class_students values
 ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
insert into public.teaching_assignments (class_id, subject_id, teacher_id) values
 ('20000000-0000-0000-0000-000000000001', 'tyt-tm', '00000000-0000-0000-0000-000000000004'),
 ('20000000-0000-0000-0000-000000000001', 'ayt-mat', '00000000-0000-0000-0000-000000000004');

insert into public.guardianships values
 ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001');
insert into public.coachings (coach_id, student_id) values
 ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000005');

insert into public.sharing_consents (student_id, tenant_id, scope, granted)
select '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', s, s in ('deneme', 'konu')
from unnest(array['deneme', 'konu', 'plan', 'kamera_ozet', 'hata']) s;
insert into public.sharing_consents (student_id, tenant_id, scope, granted)
select '00000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000002', s, true
from unnest(array['deneme', 'konu', 'plan', 'kamera_ozet', 'hata']) s;

-- Denemeler: (öğrenci, tarih, Türkçe D/Y, Sosyal D/Y, Matematik D/Y, Fen D/Y)
with d(student, taken, n, tr_d, tr_y, so_d, so_y, ma_d, ma_y, fe_d, fe_y) as (values
 ('00000000-0000-0000-0000-000000000001'::uuid, date '2026-10-18', 'Okul denemesi 1', 26, 9, 11, 5, 14, 10, 6, 6),
 ('00000000-0000-0000-0000-000000000001'::uuid, date '2026-11-08', 'Okul denemesi 2', 28, 8, 12, 4, 17, 9, 7, 5),
 ('00000000-0000-0000-0000-000000000001'::uuid, date '2026-11-29', 'Türkiye geneli 1', 30, 7, 13, 4, 19, 8, 9, 5),
 ('00000000-0000-0000-0000-000000000005'::uuid, date '2026-11-15', 'Yayın denemesi', 33, 5, 14, 3, 24, 7, 11, 4),
 ('00000000-0000-0000-0000-000000000005'::uuid, date '2026-12-06', 'Yayın denemesi 2', 34, 4, 15, 2, 26, 6, 12, 4),
 ('00000000-0000-0000-0000-000000000008'::uuid, date '2026-11-22', 'Okul denemesi', 22, 10, 9, 6, 12, 11, 5, 7)
), ins as (
  insert into public.exams (student_id, kind, taken_on, name)
  select student, 'TYT', taken, n from d returning id, student_id, taken_on
)
insert into public.exam_sections (exam_id, name, questions, correct, wrong)
select ins.id, s.name, s.q, s.c, s.w
from ins join d on d.student = ins.student_id and d.taken = ins.taken_on
cross join lateral (values
  ('Türkçe', 40, d.tr_d, d.tr_y), ('Sosyal Bilimler', 20, d.so_d, d.so_y),
  ('Temel Matematik', 40, d.ma_d, d.ma_y), ('Fen Bilimleri', 20, d.fe_d, d.fe_y)) s(name, q, c, w);

insert into public.error_events (student_id, error_type, subject_id, topic) values
 ('00000000-0000-0000-0000-000000000001', 'islem', 'tyt-tm', 'Rasyonel Sayılar'),
 ('00000000-0000-0000-0000-000000000001', 'islem', 'tyt-tm', 'Denklem Çözme'),
 ('00000000-0000-0000-0000-000000000001', 'okuma', 'tyt-tr', 'Paragraf');

insert into public.student_settings (student_id, track, target, hours_weekday, hours_weekend) values
 ('00000000-0000-0000-0000-000000000001', 'SAY', 'Bilgisayar Mühendisliği, ilk 30 bin', 3, 6),
 ('00000000-0000-0000-0000-000000000005', 'EA', 'Hukuk, ilk 10 bin', 4, 6),
 ('00000000-0000-0000-0000-000000000008', 'SAY', '', 2, 4);
