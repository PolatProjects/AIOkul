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
| Platform Yöneticisi | Süper admin | Okullar ve üye sayıları; öğrenme verisi yok |

Sayfalar: **Panel** (denemeler, okul izinleri, hata profili), **Haftalık plan** (eksik konular ve son denemede zayıf çıkan derslerden otomatik), **Konular** (TYT/AYT konu takibi), **Ayarlar** (alan, hedef, günlük saat, sınav tarihi). Plan, konular ve ayarlar yalnızca öğrencilere görünür.

Yeni bir migration eklendiğinde mevcut geçici veritabanı silinmeden güncellenir; uygulanan dosyalar `_migrations` tablosunda tutulur.

Her sayfa isteği, seçilen kişi olarak ve satır güvenliği (RLS) açıkken çalışır. Yani "kim neyi görür" kararını uygulama kodu değil veritabanı verir.
