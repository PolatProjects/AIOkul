import { AuthShell } from "@/components/AuthShell";

export const metadata = { title: "Kullanım koşulları · AIOkul" };

export default function Kosullar() {
  return (
    <AuthShell title="Kullanım koşulları" wide>
      <p className="note">Taslak metindir. Yayına almadan önce bir hukukçuya kontrol ettirilmelidir.</p>
      <h3>1. Hizmet</h3>
      <p>AIOkul; öğrenciler, veliler, öğretmenler, koçlar, okullar ve yayınevleri için yapay zekâ destekli bir öğrenme platformudur. AI öğretmenlerin yanıtları yardımcı niteliktedir; hata yapabilir ve öğretmenin yerini tutmaz.</p>
      <h3>2. Hesap</h3>
      <p>Kayıt olurken doğru bilgi verirsin ve şifreni kimseyle paylaşmazsın. 18 yaşından küçük öğrencilerin hesabı veli izniyle kullanılır; AI ve kamera özellikleri veli onayı olmadan açılmaz. Okul ve yayınevi hesapları platform ekibinin onayıyla açılır; kurum çalışanları yalnızca davetle eklenir.</p>
      <h3>3. Kullanım kuralları</h3>
      <p>Platformu başkasının hesabına girmek, zararlı içerik yaymak, reklam, flört veya taciz amacıyla kullanmak yasaktır. Bu kurallara uymayan hesaplar askıya alınabilir.</p>
      <h3>4. İçerik ve satışlar</h3>
      <p>Yayınevlerinin ve öğretmenlerin sattığı test ve içeriklerin hakları sahiplerine aittir. Satın alınan içerik yalnızca alan kişinin kişisel kullanımı içindir.</p>
      <h3>5. Değişiklikler</h3>
      <p>Koşullar değişirse kayıtlı e-posta adresine bildirilir.</p>
    </AuthShell>
  );
}
