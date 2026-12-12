-- Örnek veri: Kerem ve Ayşe'nin kamera/fotoğraf oturumları (gelişim sayfası için). Görüntü yok, yalnızca adımlar ve hata türleri. Yalnızca geliştirme.
create temporary table _s (id uuid, student uuid, source text, subject text, topic text, days int, mins int, summary text);
insert into _s values
 ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000013', 'kamera', 'g8-mat', 'Üslü ifadeler', 40, 12, '2^3 · 2^4 sorusu. Üsleri çarptı; tabanlar aynıyken üslerin toplandığını hatırlatınca düzeltti.'),
 ('50000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000013', 'kamera', 'g8-mat', 'Üslü ifadeler', 33, 15, 'Negatif üs sorusu. Soruda istenen ifadeyi yanlış okudu, işlem sırasında işaret hatası yaptı.'),
 ('50000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000013', 'foto', 'g8-mat', 'Kareköklü ifadeler', 26, 6, '√48 sadeleştirme. 48 = 16 · 3 ayrışımını doğru yaptı, sonucu kontrol etmeden bıraktı.'),
 ('50000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000013', 'kamera', 'g8-mat', 'Üslü ifadeler', 19, 10, '3^5 + 3^5 + 3^5 sorusu. Toplamada üsleri topladı; sonra kendisi fark etti.'),
 ('50000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000013', 'kamera', 'g8-fen', 'Basınç', 12, 14, 'Katı basıncı sorusu. Formülü doğru kurdu, birim çevirmede (cm² → m²) işlem hatası yaptı.'),
 ('50000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000013', 'kamera', 'g8-mat', 'Kareköklü ifadeler', 6, 11, 'Karekök toplama. Tüm adımlar doğru; süre iyi.'),
 ('50000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000013', 'kamera', 'g8-mat', 'Üslü ifadeler', 2, 9, 'Bilimsel gösterim. Doğru çözdü, son adımda sonucu kontrol etti.'),
 ('50000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'kamera', 'tyt-tm', 'Denklem Çözme', 20, 18, 'İki bilinmeyenli denklem. Yöntemi doğru seçti, taraf değiştirirken işaret hatası yaptı.'),
 ('50000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000001', 'foto', 'tyt-tr', 'Paragraf', 9, 4, 'Paragrafta ana düşünce. Soru kökündeki "değinilmemiştir" ifadesini gözden kaçırdı.'),
 ('50000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000001', 'kamera', 'tyt-tm', 'Rasyonel Sayılar', 3, 13, 'Rasyonel sayılarda dört işlem. Payda eşitlemede strateji uzun ama doğru.');

insert into public.solve_sessions (id, student_id, source, subject_id, topic, started_at, ended_at, summary)
select id, student, source, subject, topic, now() - make_interval(days => days, hours => 3),
       now() - make_interval(days => days, hours => 3) + make_interval(mins => mins), summary
from _s;

-- Adımlar: (oturum, sıra, metin, doğru mu, yorum, süre sn, hata türü)
create temporary table _st (sid uuid, idx int, text text, ok boolean, comment text, dur int, err text);
insert into _st values
 ('50000000-0000-0000-0000-000000000001', 0, '2^3 · 2^4 = 2^12', false, 'Tabanlar aynıyken çarpmada üsler toplanır, çarpılmaz.', 95, 'kavram'),
 ('50000000-0000-0000-0000-000000000001', 1, '2^3 · 2^4 = 2^7 = 128', true, 'Düzeltme doğru.', 120, null),
 ('50000000-0000-0000-0000-000000000002', 0, 'Soru: 2^(-3) ifadesinin değerini bul → 2 · (-3) = -6 yazdı', false, 'Soruyu tekrar oku: istenen üslü ifadenin değeri.', 140, 'okuma'),
 ('50000000-0000-0000-0000-000000000002', 1, '2^(-3) = 1/8 yerine -1/8', false, 'Negatif üs işareti sonuca taşınmaz.', 160, 'islem'),
 ('50000000-0000-0000-0000-000000000002', 2, '2^(-3) = 1/8', true, '', 90, null),
 ('50000000-0000-0000-0000-000000000003', 0, '√48 = √(16 · 3)', true, 'Doğru ayrışım.', 60, null),
 ('50000000-0000-0000-0000-000000000003', 1, '= 16√3 (kontrol yok)', false, '16 karekök dışına 4 olarak çıkar; sonucu karesini alarak kontrol et.', 45, 'kontrol'),
 ('50000000-0000-0000-0000-000000000004', 0, '3^5 + 3^5 + 3^5 = 3^15', false, 'Toplamada üsler toplanmaz; 3 tane aynı terim var.', 80, 'kavram'),
 ('50000000-0000-0000-0000-000000000004', 1, '3 · 3^5 = 3^6', true, 'Kendisi fark etti.', 110, null),
 ('50000000-0000-0000-0000-000000000005', 0, 'P = F / A', true, '', 70, null),
 ('50000000-0000-0000-0000-000000000005', 1, '200 cm² = 2 m²', false, '1 m² = 10 000 cm²; 200 cm² = 0,02 m².', 130, 'islem'),
 ('50000000-0000-0000-0000-000000000005', 2, 'Çözüm 12 dakikayı geçti', false, 'Tek soruya uzun süre ayrıldı.', 300, 'zaman'),
 ('50000000-0000-0000-0000-000000000006', 0, '√12 + √27 = 2√3 + 3√3 = 5√3', true, 'Temiz çözüm.', 150, null),
 ('50000000-0000-0000-0000-000000000007', 0, '0,00045 = 4,5 · 10^(-4)', true, 'Sonucu kontrol etti.', 120, null),
 ('50000000-0000-0000-0000-000000000011', 0, 'x + y = 10, x - y = 2 → toplama yöntemi', true, 'İyi seçim.', 90, null),
 ('50000000-0000-0000-0000-000000000011', 1, '2x = 12 → x = 6, y = 10 + 6', false, 'Taraf değiştirirken işaret: y = 10 - 6.', 75, 'islem'),
 ('50000000-0000-0000-0000-000000000012', 0, 'Değinilen bir düşünceyi seçti', false, 'Soru kökü "değinilmemiştir" diyor.', 50, 'okuma'),
 ('50000000-0000-0000-0000-000000000013', 0, 'Paydaları 60''ta eşitledi', true, 'Doğru ama 12 yeterliydi.', 200, null),
 ('50000000-0000-0000-0000-000000000013', 1, 'Sonuç 7/12', true, '', 60, null);

with ins as (
  insert into public.solve_steps (session_id, idx, text, correct, ai_comment, duration_s)
  select sid, idx, text, ok, comment, dur from _st
  returning id, session_id, idx
)
insert into public.error_events (student_id, session_id, step_id, error_type, subject_id, topic, created_at)
select s.student, s.id, ins.id, st.err, s.subject, s.topic, now() - make_interval(days => s.days, hours => 3)
from ins join _st st on st.sid = ins.session_id and st.idx = ins.idx join _s s on s.id = st.sid
where st.err is not null;

drop table _st;
drop table _s;
-- Kerem okul öğrencisi değil; velisi Ayten ve koçu yok. Ayşe'nin velisi Mehmet; okulu (Ali Demir) hata profilini görmüyor (izin kapalı).
