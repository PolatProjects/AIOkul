-- Selin Hoca'nın kopyası için örnek bilgi bankası: bir konu anlatımı ve iki soru.
insert into public.twin_sources (id, teacher_id, title, subject_id, topic, file_name, content) values
 ('67000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000010', 'Limit konu anlatımım', 'ayt-mat', 'Limit ve Süreklilik', 'limit-notlarim.pdf',
'Limit nedir?
Bir fonksiyonun x bir sayıya yaklaşırken hangi değere yaklaştığına limit deriz. Önemli olan x''in o sayıya eşit olması değil, yaklaşmasıdır.

Benim yöntemim: Önce resmi çiz. Grafiği çiz, x değerine soldan ve sağdan parmağınla yaklaş. İki parmak aynı yüksekliğe geliyorsa limit vardır.

Soldan limit ve sağdan limit
Soldan limit: x, sayıya küçük değerlerden yaklaşır (2 eksi gibi yazarız). Sağdan limit: büyük değerlerden yaklaşır. Soldan ve sağdan limit eşitse limit vardır.

Sık hata: f(2) değeri ile x 2''ye giderken limit aynı şey değildir. Fonksiyon 2''de tanımsız olsa bile limit olabilir.

Süreklilik
Bir fonksiyon bir noktada sürekliyse üç şart sağlanır: o noktada tanımlı, limiti var ve limit fonksiyonun değerine eşit. Ben öğrencilere "kalemi kaldırmadan çizebiliyor musun?" diye sorarım.

0/0 belirsizliği
Önce yerine koy. 0/0 çıkarsa çarpanlara ayır, sadeleştir, sonra tekrar yerine koy. L''Hospital''i bu aşamada kullanmıyoruz; önce çarpanlara ayırmayı oturtuyoruz.');

insert into public.twin_questions (teacher_id, subject_id, topic, stem, choices, answer, solution, source_id) values
 ('00000000-0000-0000-0000-000000000010', 'ayt-mat', 'Limit ve Süreklilik', 'x 2''ye giderken (x² − 4) / (x − 2) ifadesinin limiti kaçtır?',
  '["0", "2", "4", "8", "Limit yoktur"]', 2, 'Yerine koyunca 0/0 çıkar. x² − 4 = (x − 2)(x + 2) diye çarpanlara ayır, (x − 2) sadeleşir, x + 2 kalır. x yerine 2 koy: 4.', '67000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000010', 'ayt-mat', 'Limit ve Süreklilik', 'Bir fonksiyonun bir noktada sürekli olması için hangisi gerekli değildir?',
  '["O noktada tanımlı olması", "O noktada limitinin olması", "Limitin fonksiyon değerine eşit olması", "O noktada türevinin olması", "Soldan ve sağdan limitin eşit olması"]', 3,
  'Süreklilik üç şarttır: tanımlı, limit var, limit = değer. Türev şartı yoktur; kalemi kaldırmadan çizebiliyorsan süreklidir.', '67000000-0000-0000-0000-000000000001');
