-- Örnek veri: Selin Aydın'ın dijital kopyası, paketi, kopya dersi; dünya kampüsü odaları ve mesajları. Yalnızca geliştirme.
insert into public.teacher_twins (teacher_id, name, style, phrases, samples, rules, published, consent_at) values
 ('00000000-0000-0000-0000-000000000010', 'Selin Hoca (AI)',
  'Önce sezgiyle başlarım, günlük hayattan örnek veririm; formülü en son yazarım. Öğrenciye “sen” diye hitap ederim, sıcak ama net konuşurum.',
  '“Önce resmi çiz, sonra işlem.” “Türev, anlık hızdır.” “Soruyu iki kez oku.”',
  'Limit konusuna şöyle girerim: Arabanın hız göstergesini düşünün. 3. saniyede tam olarak kaç km/sa gidiyorsunuz? Ortalama hızı biliyoruz ama o anki hız için aralığı küçültmemiz gerekir. İşte limit bu küçültmedir.',
  'Cevabı hemen söyleme, önce ipucu ver. Ezber kısayol öğretme; neden çalıştığını göster.',
  true, now());
insert into public.twin_lessons (teacher_id, subject_id, topic, content, ai_review, status, published_at) values
 ('00000000-0000-0000-0000-000000000010', 'ayt-mat', 'Limit ve Süreklilik', $json${"title": "Limit ve Süreklilik", "goals": ["Limitin sezgisel anlamı", "Soldan ve sağdan limit", "Süreklilik şartı"], "steps": [{"kind": "anlatim", "say": "Merhaba! Ben Selin Hoca'nın dijital kopyasıyım. Bugün limiti sezgiyle anlayacağız; formül en sona kalsın. Bir arabanın hız göstergesini düşün: tam o anda kaç kilometre gittiğini gösteriyor. Limit de tam olarak buna yaklaşmak demek. Tahtaya bak.", "board": [{"type": "baslik", "text": "Limit: yaklaşmak"}, {"type": "metin", "text": "x bir sayıya yaklaşırken f(x) neye yaklaşıyor?"}], "cizim": "", "question": "", "choices": [], "answer": -1, "explanation": ""}, {"kind": "anlatim", "say": "Önce resmi çiz, sonra işlem. f(x) = x + 1 fonksiyonunda x, 2'ye soldan da sağdan da yaklaşınca f(x) 3'e yaklaşır. Bu yüzden x 2'ye giderken limit 3'tür.", "board": [{"type": "formul", "text": "lim (x→2) (x + 1) = 3"}, {"type": "madde", "text": "Soldan: 1,9 → 2,9 ; 1,99 → 2,99"}, {"type": "madde", "text": "Sağdan: 2,1 → 3,1 ; 2,01 → 3,01"}], "cizim": "", "question": "", "choices": [], "answer": -1, "explanation": ""}, {"kind": "ornek", "say": "Şimdi bir örnek: f(x) = (x² - 4) / (x - 2). x = 2'de fonksiyon tanımsız ama limit var mı? Payı çarpanlarına ayıralım: x kare eksi dört, x eksi iki çarpı x artı iki. Sadeleşince x artı iki kalır, limit 4 olur.", "board": [{"type": "formul", "text": "(x² - 4)/(x - 2) = (x - 2)(x + 2)/(x - 2) = x + 2"}, {"type": "formul", "text": "lim (x→2) = 4"}, {"type": "vurgu", "text": "Tanımsız olması limitin olmadığı anlamına gelmez!"}], "cizim": "", "question": "", "choices": [], "answer": -1, "explanation": ""}, {"kind": "soru", "say": "Hadi senin sıran. Soruyu dikkatle oku, sonra cevapla.", "board": [{"type": "metin", "text": "Kontrol 1"}], "cizim": "", "question": "lim (x→3) (x² - 9)/(x - 3) kaçtır?", "choices": ["0", "3", "6", "9", "Limit yoktur"], "answer": 2, "explanation": "x² - 9 = (x - 3)(x + 3); sadeleşince x + 3, x = 3 için 6."}, {"kind": "anlatim", "say": "Süreklilik: Bir fonksiyon bir noktada sürekliyse kalemi kaldırmadan çizebilirsin. Üç şart var: fonksiyon o noktada tanımlı olacak, limit olacak ve ikisi birbirine eşit olacak.", "board": [{"type": "baslik", "text": "Süreklilik"}, {"type": "madde", "text": "f(a) tanımlı"}, {"type": "madde", "text": "lim (x→a) f(x) var"}, {"type": "madde", "text": "lim (x→a) f(x) = f(a)"}], "cizim": "", "question": "", "choices": [], "answer": -1, "explanation": ""}, {"kind": "soru", "say": "Son bir soru.", "board": [{"type": "metin", "text": "Kontrol 2"}], "cizim": "", "question": "f(x) = (x² - 4)/(x - 2) fonksiyonu x = 2'de sürekli midir?", "choices": ["Evet, limit 4", "Hayır, f(2) tanımsız", "Evet, f(2) = 0", "Hayır, limit yok", "Evet, her yerde sürekli"], "answer": 1, "explanation": "Limit 4 ama f(2) tanımsız; birinci şart sağlanmıyor."}, {"kind": "ozet", "say": "Özetleyelim: limit yaklaşmaktır, tanımsız noktada bile var olabilir; süreklilik için üç şart gerekir. Bir sonraki derste türevi, yani o anlık hızı konuşacağız.", "board": [{"type": "madde", "text": "Limit = yaklaşılan değer"}, {"type": "madde", "text": "Soldan = sağdan olmalı"}, {"type": "madde", "text": "Süreklilik: tanımlı + limit var + eşit"}], "cizim": "", "question": "", "choices": [], "answer": -1, "explanation": ""}]}$json$, 'Denetimden geçti.', 'yayinda', now());
insert into public.teacher_packages (id, teacher_id, title, description, price_kurus, twin_access, live_minutes, videos, published) values
 ('64000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000010', 'AYT Matematik aylık paket',
  'Dijital kopyamla istediğin kadar ders ve soru çözümü, video kütüphanem ve ayda bir saat birebir canlı ders.', 49900, true, 60,
  '[{"title": "Limit: sezgisel giriş", "url": "https://www.youtube.com/results?search_query=limit+sezgisel+giris"}, {"title": "Türev kuralları", "url": "https://www.youtube.com/results?search_query=turev+kurallari"}]', true);
-- Elif paketi almış ve yorum yazmış.
insert into public.purchases (id, buyer_id, item_kind, package_id, amount_kurus, commission_kurus) values
 ('65000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'paket', '64000000-0000-0000-0000-000000000001', 49900, 0);
insert into public.package_subscriptions (package_id, student_id, purchase_id, starts_at, ends_at) values
 ('64000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', '65000000-0000-0000-0000-000000000001', now() - interval '5 days', now() + interval '25 days');
insert into public.teacher_reviews (teacher_id, student_id, rating, comment) values
 ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000005', 5, 'Limiti ilk kez gerçekten anladım. Kopyası da Selin Hoca gibi önce ipucu veriyor.');

-- Kampüs izinleri: Ayşe (velisi Mehmet açtı), Kerem (annesi Ayten açtı), Burak. Elif'in velisi yok: kampüs kapalı.
insert into public.ai_consents (student_id, feature, granted, granted_by) values
 ('00000000-0000-0000-0000-000000000001', 'kampus', true, '00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000013', 'kampus', true, '00000000-0000-0000-0000-000000000011'),
 ('00000000-0000-0000-0000-000000000008', 'kampus', true, null)
on conflict (student_id, feature) do nothing;

insert into public.campus_rooms (id, kind, band, title, description, subject_id, starts_at, minutes, host_id) values
 ('66000000-0000-0000-0000-000000000001', 'calisma', 'lise', 'Sessiz çalışma salonu', '50 dakika çalış, 10 dakika mola. Odaya girince ne çalıştığını yaz; herkes birbirini görür, kimse konuşmaz.', null, null, null, null),
 ('66000000-0000-0000-0000-000000000002', 'tartisma', 'lise', 'AYT Matematik soru tartışması', 'Takıldığın soruyu yaz, birlikte çözelim. Cevabı direkt vermek yerine ipucu ver.', 'ayt-mat', null, null, null),
 ('66000000-0000-0000-0000-000000000003', 'etkinlik', 'lise', 'Türev maratonu: 20 soruda türev', 'Selin Hoca ile canlı soru çözümü. Katılacağını işaretle, bağlantı etkinlikten önce burada paylaşılır.', 'ayt-mat', date_trunc('day', now()) + interval '2 days 19 hours', 60, '00000000-0000-0000-0000-000000000010'),
 ('66000000-0000-0000-0000-000000000004', 'calisma', 'ortaokul', 'LGS sessiz çalışma salonu', '50 dakika çalış, 10 dakika mola.', null, null, null, null),
 ('66000000-0000-0000-0000-000000000005', 'tartisma', 'ortaokul', 'LGS Matematik soru tartışması', 'Takıldığın soruyu yaz, birlikte çözelim.', 'g8-mat', null, null, null),
 ('66000000-0000-0000-0000-000000000006', 'etkinlik', 'ortaokul', 'Üslü ifadeler yarışması', 'Hızlı soru turu; en çok doğru yapan haftanın yıldızı olur.', 'g8-mat', date_trunc('day', now()) + interval '3 days 18 hours', 45, null),
 ('66000000-0000-0000-0000-000000000007', 'tartisma', 'ilkokul', 'Merak köşesi', 'Neden gökyüzü mavi? Merak ettiğin soruyu yaz.', null, null, null, null);

insert into public.campus_posts (id, room_id, author_id, kind, body, created_at) values
 ('67000000-0000-0000-0000-000000000001', '66000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000008', 'soru',
  'lim (x→0) sin(3x)/x sorusunda neden cevap 3 çıkıyor? sin x / x = 1 olduğunu biliyorum ama 3 nereden geliyor?', now() - interval '3 hours'),
 ('67000000-0000-0000-0000-000000000002', '66000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'cevap',
  'İpucu: payda da 3x olsaydı sonuç 1 olurdu. Paydayı 3x yapmak için ifadeyi 3 ile çarpıp bölmeyi dene.', now() - interval '2 hours'),
 ('67000000-0000-0000-0000-000000000003', '66000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000013', 'soru',
  '(-2)^4 ile -2^4 aynı şey mi? İkisinin cevabı farklı çıktı.', now() - interval '1 hours');
update public.campus_posts set parent_id = '67000000-0000-0000-0000-000000000001' where id = '67000000-0000-0000-0000-000000000002';
update public.campus_posts set helpful = 1 where id = '67000000-0000-0000-0000-000000000002';
