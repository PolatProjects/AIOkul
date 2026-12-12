# Supabase kurulumu (gerçek kayıt ve giriş)

Bu rehber AIOkul'u örnek kişiler yerine gerçek hesaplarla çalıştırmak içindir.
Proje: `jrnnlmkfjkahtgekothd` (https://supabase.com/dashboard/project/jrnnlmkfjkahtgekothd).

> Şifreleri ve anahtarları sohbete veya GitHub'a yazmayın. Hepsi yalnızca
> bilgisayarınızdaki `web/.env.local` dosyasına girer (bu dosya GitHub'a gitmez).

## 1. Veritabanı şeması

Supabase ile GitHub bağlı ve **Deploy to production** açıksa, `main` dalına gelen
`supabase/migrations` dosyaları otomatik uygulanır. Kontrol:

1. Dashboard > **Integrations** > GitHub: "Deploy to production" açık olsun, **Working directory** `.` olsun (supabase klasörü deponun kökünde).
2. Dashboard > **Database** > **Migrations**: `0001` ile `0009` arası listede görünmeli.

Görünmüyorsa: Dashboard > **SQL Editor**'de `supabase/migrations` klasöründeki dosyaları
sırayla (0001, 0002, ... 0009) açıp içeriğini yapıştırın ve **Run** deyin.

Örnek kişiler (Ayşe, Zeynep, ...) gerçek veritabanına **yüklenmez**; yalnızca yerel test içindir.

## 2. `web/.env.local` dosyası

Dosyayı Not Defteri ile açın (`notepad %USERPROFILE%\AIOkul\web\.env.local`) ve şu satırları ekleyin.
Var olan `ANTHROPIC_API_KEY` satırına dokunmayın.

```
NEXT_PUBLIC_SUPABASE_URL=https://jrnnlmkfjkahtgekothd.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
DATABASE_URL=postgresql://postgres.jrnnlmkfjkahtgekothd:SIFRENIZ@aws-...pooler.supabase.com:6543/postgres
NEXT_PUBLIC_SITE_URL=http://localhost:3001
```

Nereden bulunur:

- **Publishable key:** Dashboard > **Project Settings** > **API Keys** > "Publishable key" (`sb_publishable_` ile başlar). *Secret key'i kullanmayın.*
- **DATABASE_URL:** Dashboard üstündeki **Connect** düğmesi > **Transaction pooler** seçin, **Use IPv4 connection** düğmesini açın ve `pooler.supabase.com:6543` içeren adresi kopyalayın, `[YOUR-PASSWORD]` yerine proje açarken belirlediğiniz veritabanı şifresini yazın. Şifreyi unuttuysanız: **Project Settings** > **Database** > **Reset database password**.

Bu satırlar varken uygulama gerçek giriş ile açılır. Silerseniz (veya başına `#` koyarsanız) örnek kişili test sürümüne döner.

## 3. Adresler (Authentication > URL Configuration)

- **Site URL:** `http://localhost:3001` (internete açınca gerçek adres yazılır)
- **Redirect URLs:** `http://localhost:3001/**` ekleyin (internete açınca `https://alanadi/**` de eklenir)

## 4. Giriş ayarları (Authentication > Sign In / Providers)

- **Email** açık, **Confirm email** açık (e-posta doğrulanmadan giriş yok).
- Şifre: **Minimum length** 10, **Password requirements** "Letters and digits".
- **Authentication** > **Multi-Factor**: **TOTP** açık olsun. Platform ekibi ile okul ve yayınevi yöneticileri iki adımlı doğrulama olmadan yönetim ekranlarına giremez.

## 5. E-posta (Authentication > Emails)

Supabase'in kendi e-posta sunucusu saatte birkaç e-postayla sınırlıdır; denemek için yeter.
Gerçek kullanıcılar gelmeden önce **SMTP Settings**'ten kendi e-posta servisinizi (ör. Resend, Brevo, Amazon SES) girin.

**Templates** sekmesinde şablonları Türkçe yapın. Bağlantıları aşağıdaki gibi yazın; böylece e-posta başka bir cihazda açılsa da çalışır:

**Confirm signup** — Konu: `AIOkul hesabını doğrula`
```html
<h2>AIOkul'a hoş geldin</h2>
<p>Hesabını açmak için e-posta adresini doğrula:</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">E-postamı doğrula</a></p>
<p>Bu kaydı sen yapmadıysan bu e-postayı yok sayabilirsin.</p>
```

**Reset password** — Konu: `AIOkul şifre yenileme`
```html
<h2>Şifre yenileme</h2>
<p>Yeni şifre belirlemek için:</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Şifremi yenile</a></p>
<p>Bu isteği sen yapmadıysan şifren değişmez; bu e-postayı yok sayabilirsin.</p>
```

**Change email address** — Konu: `AIOkul e-posta değişikliği`
```html
<h2>E-posta değişikliği</h2>
<p>{{ .Email }} yerine {{ .NewEmail }} adresini kullanmak için:</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email_change">Değişikliği onayla</a></p>
```

(Şablonları değiştirmezseniz de çalışır; o zaman bağlantı kaydın yapıldığı tarayıcıda açılmalıdır.)

## 6. İlk süper admin

1. Uygulamada `http://localhost:3001/kayit` adresinden kendinize normal bir hesap açın (ör. "Veliyim") ve e-postanızı doğrulayın.
2. Dashboard > **SQL Editor**'de şunu çalıştırın (e-postayı kendinizinkiyle değiştirin):

```sql
select public.make_first_superadmin('sizin@epostaniz.com');
```

Bu komut yalnızca hiç süper admin yokken çalışır. Sonra girişte iki adımlı doğrulamayı
(Google Authenticator, Microsoft Authenticator vb.) kurmanız istenir. Diğer çalışanları
**Platform yönetimi** ekranından e-posta ile davet edersiniz.

## Roller nasıl açılır?

| Kim | Nasıl |
|---|---|
| Öğrenci, veli, öğretmen, koç | Kendisi kayıt olur (yetkisi yoktur, yalnızca kendi alanı) |
| Okul / yayınevi yöneticisi | Kayıtta "Okul veya yayınevi" seçer, başvuru yapar, süper admin onaylar |
| Okul öğretmeni, sınıf öğretmeni, rehber öğretmen, okul koçu, okul öğrencisi | Okul yöneticisinin davet bağlantısıyla |
| Yayınevi editörü, satış sorumlusu | Yayınevi yöneticisinin davet bağlantısıyla |
| Veli ve bağımsız koç | Öğrencinin ürettiği kodla öğrenciye bağlanır |
| Platform çalışanı (destek, finans, içerik) | Yalnızca süper adminin e-postalı davetiyle |

Kayıt formuna kimse rol yazarak yetki alamaz; yetkiler veritabanında kontrol edilir ve her işlem kayıt altına alınır.
