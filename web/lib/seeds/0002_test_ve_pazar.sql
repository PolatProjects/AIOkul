-- Örnek veri: yayınevi, bağımsız öğretmen, Elif'in annesi, soru bankası ve testler. Yalnızca geliştirme.
insert into auth.users (id) values
 ('00000000-0000-0000-0000-000000000009'),
 ('00000000-0000-0000-0000-000000000010'),
 ('00000000-0000-0000-0000-000000000011');
insert into public.profiles (id, full_name, birth_year) values
 ('00000000-0000-0000-0000-000000000009', 'Derya Koç', 1982),
 ('00000000-0000-0000-0000-000000000010', 'Selin Aydın', 1990),
 ('00000000-0000-0000-0000-000000000011', 'Ayten Şahin', 1983);

update public.demo_people set sort = sort + 10 where id = '00000000-0000-0000-0000-000000000007';
insert into public.demo_people values
 ('00000000-0000-0000-0000-000000000009', 'Derya Koç', 'Yayınevi editörü · Demo Yayınevi', 9),
 ('00000000-0000-0000-0000-000000000010', 'Selin Aydın', 'Bağımsız matematik öğretmeni · özel ders verir', 10),
 ('00000000-0000-0000-0000-000000000011', 'Ayten Şahin', 'Elif''in annesi · henüz bağlı değil (davet koduyla bağlanır)', 11);

insert into public.tenants (id, kind, name) values
 ('10000000-0000-0000-0000-000000000004', 'yayinevi', 'Demo Yayınevi');
insert into public.memberships (tenant_id, user_id, role) values
 ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000009', 'yayin_editoru');

-- Sorular: (id, sahip okul/yayınevi, sahip öğretmen, ders, konu, soru, şıklar, cevap, açıklama)
insert into public.questions (id, tenant_id, owner_id, subject_id, topic, stem, choices, answer, explanation, status, approved_by, approved_at) values
 ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'tyt-tm', 'Temel Kavramlar',
  'a ve b birbirinden farklı pozitif tam sayılardır. a + b = 10 olduğuna göre a·b çarpımının alabileceği en büyük değer kaçtır?',
  array['21','24','25','16','9'], 1, 'Toplamı sabit iki sayının çarpımı, sayılar birbirine en yakınken en büyüktür. Farklı olmaları gerektiğinden 4 ve 6 seçilir: 4·6 = 24.', 'onayli', '00000000-0000-0000-0000-000000000004', now()),
 ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', null, 'tyt-tm', 'Denklem Çözme',
  '3x − 7 = 2x + 5 denkleminin çözümü kaçtır?',
  array['2','10','12','-2','7'], 2, 'x''li terimler bir tarafa: 3x − 2x = 5 + 7, x = 12.', 'onayli', '00000000-0000-0000-0000-000000000004', now()),
 ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', null, 'tyt-tm', 'Temel Kavramlar',
  'Ardışık üç tek sayının toplamı 57''dir. Bu sayıların en büyüğü kaçtır?',
  array['19','21','23','17','25'], 1, 'Ortadaki sayı 57 / 3 = 19. Sayılar 17, 19, 21; en büyüğü 21.', 'onayli', '00000000-0000-0000-0000-000000000004', now()),
 ('40000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', null, 'tyt-tm', 'Yüzde, Kâr-Zarar',
  '%20''si 36 olan sayının %35''i kaçtır?',
  array['54','60','63','72','45'], 2, 'Sayı 36 / 0,20 = 180. 180 · 0,35 = 63.', 'onayli', '00000000-0000-0000-0000-000000000004', now()),
 ('40000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', null, 'tyt-tm', 'Üslü Sayılar',
  '2^5 · 4^3 işleminin sonucu 2''nin kaçıncı kuvvetidir?',
  array['8','10','11','15','30'], 2, '4^3 = (2^2)^3 = 2^6. 2^5 · 2^6 = 2^11.', 'onayli', '00000000-0000-0000-0000-000000000004', now()),
 ('40000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', null, 'tyt-tm', 'Sayı-Kesir Problemleri',
  'Bir sınıftaki öğrencilerin 3/5''i kızdır. Erkek öğrenci sayısı 12 olduğuna göre sınıf mevcudu kaçtır?',
  array['30','20','24','36','40'], 0, 'Erkekler 2/5''tir. 2/5 → 12 ise 1/5 → 6, mevcut 30.', 'taslak', null, null),
 ('40000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000004', null, 'tyt-tm', 'İşçi-Havuz Problemleri',
  'Bir işi Ali 6 günde, Veli 12 günde bitirebiliyor. İkisi birlikte bu işi kaç günde bitirir?',
  array['3','4','5','6','9'], 1, 'Bir günde 1/6 + 1/12 = 3/12 = 1/4 iş yaparlar; iş 4 günde biter.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000004', null, 'tyt-tm', 'Hareket Problemleri',
  'Saatteki hızı 60 km olan bir araç 2 saat 30 dakikada kaç km yol alır?',
  array['120','130','140','150','160'], 3, 'Yol = hız · zaman = 60 · 2,5 = 150 km.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000004', null, 'tyt-tm', 'Yüzde, Kâr-Zarar',
  'Bir malın fiyatı önce %20 artırılıp sonra yeni fiyat üzerinden %20 indirilirse ilk fiyata göre nasıl değişir?',
  array['Değişmez','%4 artar','%4 azalır','%2 azalır','%10 azalır'], 2, '100 → 120 → 120 · 0,8 = 96. Fiyat %4 azalır.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000004', null, 'tyt-tm', 'Yaş Problemleri',
  'Annenin yaşı kızının yaşının 4 katıdır. 5 yıl sonra annenin yaşı kızının yaşının 3 katı olacaktır. Kızın bugünkü yaşı kaçtır?',
  array['8','10','12','15','5'], 1, 'Kız k, anne 4k. 4k + 5 = 3(k + 5) → k = 10.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000004', null, 'tyt-tm', 'Denklem Çözme',
  'Bir x sayısının 3 fazlasının yarısı 8''dir. x kaçtır?',
  array['16','11','19','13','5'], 3, '(x + 3) / 2 = 8 → x + 3 = 16 → x = 13.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000012', '10000000-0000-0000-0000-000000000004', null, 'tyt-tm', 'Permütasyon-Kombinasyon',
  '12 kişilik bir sınıftan 2 kişilik bir temsilci grubu kaç farklı şekilde seçilebilir?',
  array['132','24','144','66','72'], 3, 'Sıra önemsiz: C(12, 2) = 12 · 11 / 2 = 66.', 'onayli', '00000000-0000-0000-0000-000000000009', now()),
 ('40000000-0000-0000-0000-000000000013', null, '00000000-0000-0000-0000-000000000010', 'ayt-mat', 'Limit ve Süreklilik',
  'lim (x→2) (x² − 4) / (x − 2) değeri kaçtır?',
  array['0','2','4','8','Tanımsız'], 2, 'x² − 4 = (x − 2)(x + 2). Sadeleşince x + 2 kalır; x = 2 için 4.', 'onayli', '00000000-0000-0000-0000-000000000010', now()),
 ('40000000-0000-0000-0000-000000000014', null, '00000000-0000-0000-0000-000000000010', 'ayt-mat', 'Türev',
  'f(x) = x³ − 3x fonksiyonunun x = 2 noktasındaki türevi kaçtır?',
  array['3','6','9','12','2'], 2, 'f''(x) = 3x² − 3. f''(2) = 12 − 3 = 9.', 'onayli', '00000000-0000-0000-0000-000000000010', now()),
 ('40000000-0000-0000-0000-000000000015', null, '00000000-0000-0000-0000-000000000010', 'ayt-mat', 'Türev',
  'f(x) = (2x + 1)³ olduğuna göre f''(0) kaçtır?',
  array['6','3','1','9','12'], 0, 'Zincir kuralı: f''(x) = 3(2x + 1)² · 2. f''(0) = 3 · 1 · 2 = 6.', 'onayli', '00000000-0000-0000-0000-000000000010', now());

-- Testler (yayına alma tetikleyicisi soruların onaylı olmasını ister, bu yüzden önce taslak eklenir)
insert into public.tests (id, tenant_id, owner_id, title, kind, exam, subject_id, description, duration_min, price_kurus, created_by) values
 ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'Matematik tarama testi 1', 'konu', 'TYT', 'tyt-tm',
  '11-A için temel kavramlar, denklem, yüzde ve üslü sayılar tekrarı.', 10, 0, '00000000-0000-0000-0000-000000000004'),
 ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', null, 'TYT Problemler · ücretsiz deneme', 'konu', 'TYT', 'tyt-tm',
  'İşçi ve hareket problemlerinden iki örnek soru.', 5, 0, '00000000-0000-0000-0000-000000000009'),
 ('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004', null, 'TYT Problemler seti', 'konu', 'TYT', 'tyt-tm',
  'İşçi, hareket, yüzde, yaş, denklem ve kombinasyon problemleri; çözümlü.', 15, 4900, '00000000-0000-0000-0000-000000000009'),
 ('50000000-0000-0000-0000-000000000004', null, '00000000-0000-0000-0000-000000000010', 'AYT Limit ve türev ısınma', 'konu', 'AYT', 'ayt-mat',
  'Selin Aydın''ın hazırladığı, çözümlü kısa set.', 10, 2900, '00000000-0000-0000-0000-000000000010');
insert into public.test_questions values
 ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 0),
 ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 1),
 ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 2),
 ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000004', 3),
 ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000005', 4),
 ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000007', 0),
 ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000008', 1),
 ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000007', 0),
 ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000008', 1),
 ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000009', 2),
 ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000010', 3),
 ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000011', 4),
 ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000012', 5),
 ('50000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000013', 0),
 ('50000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000014', 1),
 ('50000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000015', 2);
update public.tests set published = true where id in (
 '50000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002',
 '50000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000004');
insert into public.test_assignments (test_id, class_id, assigned_by, due_on) values
 ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', current_date + 5);

-- Bağımsız öğretmen profili ve boş ders saatleri
insert into public.teacher_profiles (user_id, display_name, headline, bio, subjects, hourly_kurus, city, online, in_person, published) values
 ('00000000-0000-0000-0000-000000000010', 'Selin Aydın', 'AYT Matematik · limit, türev, integral',
  '12 yıllık matematik öğretmeni. Konuyu önce sezgisiyle anlatır, sonra YKS tarzı sorularla pekiştiririm. İlk derste kısa bir seviye belirleme yaparım.',
  array['ayt-mat', 'tyt-tm'], 75000, 'İstanbul', true, true, true);
insert into public.lesson_slots (teacher_id, starts_at, minutes, mode, price_kurus)
select '00000000-0000-0000-0000-000000000010', date_trunc('day', now()) + d * interval '1 day' + h * interval '1 hour', 60,
       case when h = 19 then 'yuz_yuze' else 'online' end, 75000
from generate_series(1, 6) d, unnest(array[17, 19]) h;
