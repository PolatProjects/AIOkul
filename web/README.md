# AIOkul web (geçici veritabanıyla)

Supabase hesabı gerekmeden çalışır. Veritabanı, uygulamanın içinde çalışan gömülü bir PostgreSQL'dir (PGlite) ve `web/.data/` klasöründe durur. Şema ve yetki kuralları `supabase/migrations` dosyalarından aynen yüklenir; Supabase'e geçerken aynı dosyalar kullanılacak.

```bash
cd web
npm install
npm run dev        # http://localhost:3001
npx next dev -p 3005   # 3001 de doluysa başka bir port seçin
npm run db:reset   # veritabanını silip örnek veriyle baştan kurar (sunucuyu yeniden başlatın)
```

Giriş ekranında örnek kişilerden birini seçin:

| Kişi | Rol | Ne görür |
| --- | --- | --- |
| Ayşe Yılmaz | Öğrenci, Pilot Lise 11-A | Kendi denemeleri, okul izinleri, hata profili |
| Mehmet Yılmaz | Ayşe'nin ve Deniz'in velisi | Çocuklarının denemeleri ve test sonuçları |
| Ali Demir | Matematik öğretmeni, 11-A | Ayşe'nin denemeleri (Ayşe izin verdiği sürece) |
| Zeynep Kaya | Okul yöneticisi | İzin veren okul öğrencileri, okul üyeleri |
| Elif Şahin | Bağımsız öğrenci | Kendi verisi; PILOT1 koduyla okula katılabilir |
| Can Öztürk | Elif'in koçu | Elif'in denemeleri |
| Burak Arslan | Diğer Lise öğrencisi | Pilot Lise'den kimse onu göremez |
| Derya Koç | Demo Yayınevi editörü | Yayınevi soru bankası, ücretli/ücretsiz testler, satışlar |
| Selin Aydın | Bağımsız matematik öğretmeni | Özel ders profili, ders saatleri, rezervasyonlar; kendi testleri |
| Ayten Şahin | Kerem'in annesi; Elif'e henüz bağlı değil | Kerem'in LGS denemeleri; Elif'in davet koduyla bağlanır |
| Deniz Yılmaz | İlkokul 3. sınıf, bağımsız öğrenci | 3. sınıf dersleri, 3 şıklı testler, çocuk diline uygun AI öğretmenler |
| Kerem Şahin | Ortaokul 8. sınıf, LGS'ye hazırlanıyor | LGS denemesi (3 yanlış 1 doğru), 4 şıklı testler, LGS geri sayımı |
| Platform Yöneticisi | Süper admin | Okullar ve üye sayıları, dolar kuru ve komisyon ayarı; öğrenme verisi yok |

Öğrenci sayfaları:

- Tüm sınıflar (1-12): öğrenci Ayarlar'dan sınıfını seçer; dersler, konular, plan, testler ve AI öğretmenler sınıfa göre değişir. İlkokulda 3, ortaokulda (LGS) 4, lisede (YKS) 5 şıklı sorular. Lisede TYT konuları 9. sınıftan, AYT konuları 11. sınıftan itibaren açılır.
- **Bugün:** günün görevleri, LGS/YKS'ye kalan gün, okulun verdiği testler, tekrar edilecek konular, yaklaşan özel dersler.
- **Panel:** denemeler, okul izinleri, hata profili, veli davet kodu.
- **Haftalık plan** ve **Konular:** eksik konulardan ve son denemeden otomatik plan (ilkokulda 30, ortaokulda 40, lisede 50 dakikalık bloklar); sınıfa göre konu takibi.
- **Testler:** AI mini test (AI yazar, ikinci bir AI cevabı görmeden çözüp müfredata uygunluğunu denetler), okulun atadığı testler, test marketi (demo ödeme). Yanlış yapılan konular “tekrar” olur.
- **AI öğretmenlerim:** her ders için ayrı uzman AI öğretmen (Türkçe, Matematik, Hayat Bilgisi, Fen, Fizik, Kimya, Biyoloji, Sosyal Bilgiler, Tarih/İnkılap, Coğrafya, Felsefe, Din Kültürü, İngilizce, Edebiyat) ve AI Çalışma Koçu. Konuşma dili sınıfa göre: 1-2. sınıfta çok kısa ve somut, 8. sınıfta LGS tarzı, 11-12. sınıfta YKS. Başka dersin sorusu gelirse doğru öğretmene yönlendirir.
- **Canlı kamera:** kamera deftere bakar; öğrenci yeni bir şey yazıp elini çekince AI öğretmen kareyi inceler. Doğru giderken susar, hata görünce sesli ve yazılı uyarır ama cevabı söylemez. Öğrenci sesle veya yazarak soru sorabilir. Görüntü saklanmaz; oturum bitince adımlar, hata türleri ve süre hata profiline yazılır. 18 yaş altında velinin ayrıca "Canlı kamera" iznini açması gerekir (örnek: Kerem'de açık, Deniz'de kapalı). Telefon kamerası için adresin https olması gerekir; yerelde bilgisayarın kamerası kullanılır.
- **Çözümümü göster:** fotoğraftan çözüm analizi, sınıfa uygun dille (18 yaş altına veli izniyle).
- **Özel ders:** bağımsız öğretmenlerin boş saatlerinden rezervasyon (demo ödeme).
- **Ayarlar** ve **AI anahtarı:** sınıf, alan (11-12), hedef, saat, sınav tarihi; hangi anahtarın kullanıldığı ve aylık harcama.

Öğretmen, okul yöneticisi, yayınevi editörü:

- **Soru bankası ve testler:** soru ekleme, AI ile soru önerme (denetimden geçenler onaya düşer), onay, test oluşturma, şubeye atama veya fiyat verip markette yayınlama. İçinde onaysız soru olan test yayınlanamaz (veritabanı engeller).
- **Özel ders ver:** okuldan bağımsız öğretmen profili, ders saatleri, rezervasyonlar.
- **AI anahtarı ve kullanım:** okul/yayınevi anahtarı, kişi başı aylık sınır, kim ne kadar harcadı.

## AI anahtarı (kendi anahtarını getir)

AI özellikleri öncelik sırasıyla şu anahtarla çalışır: öğrencinin okulunun anahtarı, velisinin anahtarı, kendi anahtarı (öğrenci olmayanlarda: kendi anahtarı, sonra çalıştığı kurumun anahtarı). Hiçbiri yoksa `web/.env.local` içindeki `ANTHROPIC_API_KEY` (geliştirme için platform anahtarı) kullanılır. Anahtarlar AES-256-GCM ile şifrelenip saklanır; şifreleme sırrı `AIOKUL_SECRET` ortam değişkeninden (32 baytlık base64) okunur, yoksa geliştirme için `.data/secret.key` dosyası üretilir. Her AI çağrısının token ve dolar karşılığı `ai_usage` tablosuna kişi bazında yazılır.

Ödemeler (test satışı, özel ders) şimdilik **demo**: satın alma kaydı tutulur, para çekilmez. Gerçek ödeme sağlayıcısı (iyzico, PayTR vb.) sonra bağlanacak.

Yeni bir migration veya örnek veri dosyası (`lib/seeds/`) eklendiğinde mevcut geçici veritabanı silinmeden güncellenir; uygulanan dosyalar `_migrations` tablosunda tutulur.

Her sayfa isteği, seçilen kişi olarak ve satır güvenliği (RLS) açıkken çalışır. Yani "kim neyi görür" kararını uygulama kodu değil veritabanı verir.
