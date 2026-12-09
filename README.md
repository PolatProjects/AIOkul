# AIOkul

YKS'ye (TYT/AYT) hazırlanan öğrenciler için AI öğretmenli dijital okul. Öğrenci okulsuz tek başına da kullanabilir, okullar da öğretmenleri, şubeleri, velileri ve koçlarıyla katılabilir.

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

Test; öğrencinin, velinin, okul yöneticisinin, ders öğretmeninin ve başka okulun öğretmeninin neyi görüp neyi göremediğini kontrol eder.

## Sıradaki adımlar

1. Web uygulamasına prototipteki ekranların taşınması (plan, konular, AI öğretmen, fotoğrafla analiz).
2. Supabase projesi ve gerçek giriş (şimdilik geçici veritabanı).
3. AI öğretmen servisi (Claude API): sohbet, mini test, fotoğraftan çözüm analizi.
4. Expo mobil uygulama: kamera ile canlı çözüm takibi.
