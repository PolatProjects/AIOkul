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
| Mehmet Yılmaz | Ayşe'nin velisi | Ayşe'nin denemeleri |
| Ali Demir | Matematik öğretmeni, 11-A | Ayşe'nin denemeleri (Ayşe izin verdiği sürece) |
| Zeynep Kaya | Okul yöneticisi | İzin veren okul öğrencileri, okul üyeleri |
| Elif Şahin | Bağımsız öğrenci | Kendi verisi; PILOT1 koduyla okula katılabilir |
| Can Öztürk | Elif'in koçu | Elif'in denemeleri |
| Burak Arslan | Diğer Lise öğrencisi | Pilot Lise'den kimse onu göremez |
| Derya Koç | Demo Yayınevi editörü | Yayınevi soru bankası, ücretli/ücretsiz testler, satışlar |
| Selin Aydın | Bağımsız matematik öğretmeni | Özel ders profili, ders saatleri, rezervasyonlar; kendi testleri |
| Ayten Şahin | Elif'in annesi (henüz bağlı değil) | Elif'in ürettiği davet koduyla bağlanır |
| Platform Yöneticisi | Süper admin | Okullar ve üye sayıları, dolar kuru ve komisyon ayarı; öğrenme verisi yok |

Öğrenci sayfaları:

- **Bugün:** günün görevleri, sınava kalan gün, okulun verdiği testler, tekrar edilecek konular, yaklaşan özel dersler.
- **Panel:** denemeler, okul izinleri, hata profili, veli davet kodu.
- **Haftalık plan** ve **Konular:** eksik konulardan ve son denemeden otomatik plan; TYT/AYT konu takibi.
- **Testler:** AI mini test (AI yazar, ikinci bir AI cevabı görmeden çözüp müfredata uygunluğunu denetler), okulun atadığı testler, test marketi (demo ödeme). Yanlış yapılan konular “tekrar” olur.
- **AI öğretmen** ve **Çözümümü göster:** sohbet ve fotoğraftan çözüm analizi (18 yaş altına veli izniyle).
- **Özel ders:** bağımsız öğretmenlerin boş saatlerinden rezervasyon (demo ödeme).
- **Ayarlar** ve **AI anahtarı:** alan/hedef/saat; hangi anahtarın kullanıldığı ve aylık harcama.

Öğretmen, okul yöneticisi, yayınevi editörü:

- **Soru bankası ve testler:** soru ekleme, AI ile soru önerme (denetimden geçenler onaya düşer), onay, test oluşturma, şubeye atama veya fiyat verip markette yayınlama. İçinde onaysız soru olan test yayınlanamaz (veritabanı engeller).
- **Özel ders ver:** okuldan bağımsız öğretmen profili, ders saatleri, rezervasyonlar.
- **AI anahtarı ve kullanım:** okul/yayınevi anahtarı, kişi başı aylık sınır, kim ne kadar harcadı.

## AI anahtarı (kendi anahtarını getir)

AI özellikleri öncelik sırasıyla şu anahtarla çalışır: öğrencinin okulunun anahtarı, velisinin anahtarı, kendi anahtarı (öğrenci olmayanlarda: kendi anahtarı, sonra çalıştığı kurumun anahtarı). Hiçbiri yoksa `web/.env.local` içindeki `ANTHROPIC_API_KEY` (geliştirme için platform anahtarı) kullanılır. Anahtarlar AES-256-GCM ile şifrelenip saklanır; şifreleme sırrı `AIOKUL_SECRET` ortam değişkeninden (32 baytlık base64) okunur, yoksa geliştirme için `.data/secret.key` dosyası üretilir. Her AI çağrısının token ve dolar karşılığı `ai_usage` tablosuna kişi bazında yazılır.

Ödemeler (test satışı, özel ders) şimdilik **demo**: satın alma kaydı tutulur, para çekilmez. Gerçek ödeme sağlayıcısı (iyzico, PayTR vb.) sonra bağlanacak.

Yeni bir migration veya örnek veri dosyası (`lib/seeds/`) eklendiğinde mevcut geçici veritabanı silinmeden güncellenir; uygulanan dosyalar `_migrations` tablosunda tutulur.

Her sayfa isteği, seçilen kişi olarak ve satır güvenliği (RLS) açıkken çalışır. Yani "kim neyi görür" kararını uygulama kodu değil veritabanı verir.
