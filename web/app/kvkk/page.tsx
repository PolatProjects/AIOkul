import { AuthShell } from "@/components/AuthShell";

export const metadata = { title: "KVKK aydınlatma metni · AIOkul" };

export default function Kvkk() {
  return (
    <AuthShell title="KVKK aydınlatma metni" wide>
      <p className="note">Taslak metindir. Yayına almadan önce bir hukukçuya kontrol ettirilmelidir.</p>
      <h3>Hangi verileri işliyoruz?</h3>
      <p>Ad soyad, e-posta, doğum yılı, sınıf, hesap türü; çalışma planı, konu durumu, deneme ve test sonuçları; AI öğretmenle çalışırken oluşan yapılandırılmış sonuçlar (adım, hata türü, süre). Kamera görüntüsü ve fotoğraflar saklanmaz, yalnızca analiz için anlık işlenir.</p>
      <h3>Neden işliyoruz?</h3>
      <p>Hesabını açmak ve güvenliğini sağlamak, sana uygun çalışma planı ve geri bildirim üretmek, veline, koçuna ve okuluna yalnızca senin izin verdiğin kadarını göstermek için.</p>
      <h3>Kimler görebilir?</h3>
      <p>Öğrenci verisi öğrenciye aittir. Veli, koç, öğretmen ve rehber öğretmen yalnızca bağlı oldukları ve izin verilen kapsamda görür. Platform destek ekibi öğrenme verisini göremez. AI yanıtları için içerik, yapay zekâ sağlayıcısına (Anthropic) iletilir.</p>
      <h3>Saklama ve haklar</h3>
      <p>Verilerin hesabın açık olduğu sürece saklanır. KVKK 11. madde kapsamında verilerine erişme, düzeltme ve silinmesini isteme hakkın vardır; bunun için hesabındaki e-posta adresinden bize yazabilirsin.</p>
    </AuthShell>
  );
}
