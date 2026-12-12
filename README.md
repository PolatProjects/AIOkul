# AIOkul

İlkokul, ortaokul ve lise (1-12. sınıf) öğrencileri için, her dersin uzman AI öğretmeni olan dijital okul; 8. sınıfta LGS'ye, 11-12. sınıfta YKS'ye (TYT/AYT) hazırlık. Öğrenci okulsuz tek başına da kullanabilir, okullar da öğretmenleri, şubeleri, velileri ve koçlarıyla katılabilir.

**Tasarım dokümanı:** [AI Okul: Çok kiracılı yapı ve kameralı AI öğretmen](https://claude.ai/artifact/DfyQnw87GcfpP4gPsSnuiG) · özeti [docs/tasarim.md](docs/tasarim.md)

## Depoda neler var

| Klasör | İçerik |
| --- | --- |
| `web/` | Next.js web uygulaması. Şimdilik geçici gömülü veritabanıyla çalışır, örnek kişilerle giriş yapılır. Ayrıntı: [web/README.md](web/README.md) |
| `prototype/` | Tek dosyalık çalışan prototip (plan, konu takibi, deneme, AI öğretmen, fotoğrafla çözüm analizi, mini test). claude.ai Artifact olarak çalışır; AI ve kayıt özellikleri orada açılır. |
| `supabase/migrations/` | Çok kiracılı PostgreSQL şeması ve satır seviyesinde güvenlik (RLS) kuralları |
| `supabase/tests/` | Yetki kurallarını gerçek bir PostgreSQL üzerinde deneyen test |
| `docs/` | Ürün ve mimari notları |

## Şema testini çalıştırma

PostgreSQL 14+ kurulu bir makinede (root olmayan kullanıcıyla):

```bash
bash supabase/tests/run.sh
```

Test (65 kontrol); öğrencinin, velinin, okul yöneticisinin, öğretmenlerin, yayınevinin ve bağımsız öğretmenin neyi görüp neyi göremediğini; soru cevaplarının çözüm bitmeden gizli kaldığını, puanı öğrencinin değiştiremediğini, ücretli testin satın almadan çözülemediğini ve AI anahtarlarının kimde görünür olduğunu kontrol eder.

## Gerçek kayıt ve giriş (Supabase)

`web/.env.local` içinde Supabase ayarları varsa uygulama gerçek hesaplarla (kayıt, giriş, e-posta doğrulama, şifremi unuttum, iki adımlı doğrulama, davet ve kurum başvurusu) çalışır; yoksa örnek kişilerle açılır. Kurulum: [docs/supabase-kurulum.md](docs/supabase-kurulum.md).

## Sıradaki adımlar

1. Gerçek ödeme sağlayıcısı (test satışı ve özel ders; şimdilik demo).
2. Expo mobil uygulama: kamera ile canlı çözüm takibi.
3. Öğretmenin dijital AI kopyası ve canlı ders (görüntülü görüşme).
4. Dünya kampüsü (moderasyonlu öğrenci topluluğu).
5. Yayınevleri için kitap satışı (şimdilik yalnızca test satışı var).
