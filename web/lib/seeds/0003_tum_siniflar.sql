-- Örnek veri: ilkokul ve ortaokul öğrencileri, 3 ve 4 şıklı sorular, LGS denemesi. Yalnızca geliştirme.
insert into auth.users (id) values
 ('00000000-0000-0000-0000-000000000012'),
 ('00000000-0000-0000-0000-000000000013');
insert into public.profiles (id, full_name, birth_year) values
 ('00000000-0000-0000-0000-000000000012', 'Deniz Yılmaz', 2018),
 ('00000000-0000-0000-0000-000000000013', 'Kerem Şahin', 2012);

update public.demo_people set note = 'Veli · Ayşe''nin ve Deniz''in babası' where id = '00000000-0000-0000-0000-000000000002';
update public.demo_people set note = 'Kerem''in annesi · Elif''e henüz bağlı değil (davet koduyla bağlanır)' where id = '00000000-0000-0000-0000-000000000011';
insert into public.demo_people values
 ('00000000-0000-0000-0000-000000000012', 'Deniz Yılmaz', 'İlkokul 3. sınıf · bağımsız öğrenci', 6),
 ('00000000-0000-0000-0000-000000000013', 'Kerem Şahin', 'Ortaokul 8. sınıf · LGS''ye hazırlanıyor', 6);

insert into public.tenants (id, kind, name) values
 ('10000000-0000-0000-0000-000000000005', 'kisisel', 'Deniz Yılmaz'),
 ('10000000-0000-0000-0000-000000000006', 'kisisel', 'Kerem Şahin');
insert into public.memberships (tenant_id, user_id, role) values
 ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000012', 'ogrenci'),
 ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000013', 'ogrenci');

insert into public.guardianships values
 ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000012'),
 ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000013');

-- Veliler AI öğretmeni açmış.
insert into public.ai_consents (student_id, feature, granted, granted_by) values
 ('00000000-0000-0000-0000-000000000012', 'ai_ogretmen', true, '00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000013', 'ai_ogretmen', true, '00000000-0000-0000-0000-000000000011');

insert into public.student_settings (student_id, grade, track, target, hours_weekday, hours_weekend, exam_date) values
 ('00000000-0000-0000-0000-000000000012', 3, 'SAY', 'Çarpım tablosunu ezberlemek', 1, 1.5, '2028-06-17'),
 ('00000000-0000-0000-0000-000000000013', 8, 'SAY', 'Fen lisesi', 2.5, 4, '2027-06-12');

insert into public.topic_progress (student_id, subject_id, topic, status) values
 ('00000000-0000-0000-0000-000000000012', 'g3-mat', 'Çarpma', 'calisiyor'),
 ('00000000-0000-0000-0000-000000000012', 'g3-tr', 'Okuduğunu anlama', 'bitti'),
 ('00000000-0000-0000-0000-000000000013', 'g8-mat', 'Üslü ifadeler', 'tekrar'),
 ('00000000-0000-0000-0000-000000000013', 'g8-mat', 'Çarpanlar ve katlar', 'bitti'),
 ('00000000-0000-0000-0000-000000000013', 'g8-fen', 'Basınç', 'calisiyor');

-- Kerem'in LGS denemesi (3 yanlış 1 doğruyu götürür).
insert into public.exams (id, student_id, kind, taken_on, name) values
 ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000013', 'LGS', current_date - 7, 'LGS deneme 1');
insert into public.exam_sections (exam_id, name, questions, correct, wrong, wrong_per) values
 ('60000000-0000-0000-0000-000000000001', 'Türkçe', 20, 15, 3, 3),
 ('60000000-0000-0000-0000-000000000001', 'Matematik', 20, 10, 6, 3),
 ('60000000-0000-0000-0000-000000000001', 'Fen Bilimleri', 20, 14, 3, 3),
 ('60000000-0000-0000-0000-000000000001', 'İnkılap Tarihi', 10, 8, 1, 3),
 ('60000000-0000-0000-0000-000000000001', 'Din Kültürü', 10, 9, 1, 3),
 ('60000000-0000-0000-0000-000000000001', 'İngilizce', 10, 7, 2, 3);

-- 3. sınıf (3 şık): Selin Aydın'ın bankası. 8. sınıf LGS (4 şık): Demo Yayınevi.
insert into public.questions (id, tenant_id, owner_id, subject_id, topic, stem, choices, answer, explanation, status, approved_by, approved_at) values
 ('40000000-0000-0000-0000-000000000021', null, '00000000-0000-0000-0000-000000000010', 'g3-mat', 'Çarpma',
  'Ali''nin 4 kutusu var. Her kutuda 6 kalem var. Ali''nin toplam kaç kalemi vardır?',
  array['10','24','20'], 1, '4 kutu, her birinde 6 kalem: 4 x 6 = 24.', 'onayli', '00000000-0000-0000-0000-000000000010', now()),
 ('40000000-0000-0000-0000-000000000022', null, '00000000-0000-0000-0000-000000000010', 'g3-mat', 'Bölme',
  '18 ceviz 3 arkadaşa eşit olarak paylaştırılıyor. Her arkadaş kaç ceviz alır?',
  array['6','5','15'], 0, '18 ÷ 3 = 6.', 'onayli', '00000000-0000-0000-0000-000000000010', now()),
 ('40000000-0000-0000-0000-000000000023', null, '00000000-0000-0000-0000-000000000010', 'g3-mat', 'Toplama',
  'Bir kütüphanede 245 hikâye kitabı ve 132 masal kitabı var. Kütüphanede toplam kaç kitap vardır?',
  array['367','377','113'], 1, 'Birler 5 + 2 = 7, onlar 4 + 3 = 7, yüzler 2 + 1 = 3: 377.', 'onayli', '00000000-0000-0000-0000-000000000010', now()),
 ('40000000-0000-0000-0000-000000000024', null, '00000000-0000-0000-0000-000000000010', 'g3-mat', 'Zaman ölçme',
  'Ders saat 09.00''da başlıyor ve 40 dakika sürüyor. Ders saat kaçta biter?',
  array['09.40','09.30','10.00'], 0, '09.00''a 40 dakika eklenir: 09.40.', 'onayli', '00000000-0000-0000-0000-000000000010', now()),
 ('40000000-0000-0000-0000-000000000031', '10000000-0000-0000-0000-000000000004', null, 'g8-mat', 'Üslü ifadeler',
  '2^3 · 2^4 işleminin sonucu aşağıdakilerden hangisidir?',
  array['2^7','2^12','4^7','2^1'], 0, 'Tabanları aynı üslü ifadeler çarpılırken üsler toplanır: 3 + 4 = 7.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000032', '10000000-0000-0000-0000-000000000004', null, 'g8-mat', 'Kareköklü ifadeler',
  '√48 ifadesi a√3 biçiminde yazıldığında a kaçtır?',
  array['3','4','6','16'], 1, '48 = 16 · 3 olduğundan √48 = 4√3.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000033', '10000000-0000-0000-0000-000000000004', null, 'g8-mat', 'Çarpanlar ve katlar',
  '12 ve 18 sayılarının en büyük ortak böleni kaçtır?',
  array['3','36','6','2'], 2, '12 = 2^2 · 3, 18 = 2 · 3^2. Ortak çarpanların en küçük üslüleri: 2 · 3 = 6.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000034', '10000000-0000-0000-0000-000000000004', null, 'g8-mat', 'Basit olayların olma olasılığı',
  'İçinde 3 kırmızı ve 5 mavi bilye bulunan bir torbadan rastgele bir bilye çekiliyor. Çekilen bilyenin kırmızı olma olasılığı kaçtır?',
  array['3/5','5/8','1/3','3/8'], 3, 'Toplam 8 bilyenin 3''ü kırmızı: 3/8.', 'onayli', '00000000-0000-0000-0000-000000000009', now());

insert into public.tests (id, tenant_id, owner_id, title, kind, exam, subject_id, description, duration_min, price_kurus, created_by) values
 ('50000000-0000-0000-0000-000000000005', null, '00000000-0000-0000-0000-000000000010', '3. sınıf matematik alıştırması', 'konu', 'OKUL', 'g3-mat',
  'Çarpma, bölme, toplama ve zaman ölçme; 3 şıklı, ücretsiz.', 10, 0, '00000000-0000-0000-0000-000000000010'),
 ('50000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000004', null, 'LGS Matematik mini deneme', 'konu', 'LGS', 'g8-mat',
  'Üslü ve kareköklü ifadeler, EBOB, olasılık; LGS tarzı 4 şıklı, çözümlü.', 10, 2990, '00000000-0000-0000-0000-000000000009');
insert into public.test_questions values
 ('50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000021', 0),
 ('50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000022', 1),
 ('50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000023', 2),
 ('50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000024', 3),
 ('50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000031', 0),
 ('50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000032', 1),
 ('50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000033', 2),
 ('50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000034', 3);
update public.tests set published = true
 where id in ('50000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000006');
