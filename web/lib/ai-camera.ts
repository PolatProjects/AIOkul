// Canlı kamera AI öğretmen: deftere bakan kameradan gelen kareyi inceler.
// Kare yalnızca Claude'a gönderilir, hiçbir yere kaydedilmez. Oturum bitince
// veritabanına yalnızca yapılandırılmış sonuç (adımlar, hata türleri, süre) yazılır.
import { ERROR_TYPES, pedagogy } from "./ai";

export type CamStep = { text: string; correct: boolean; error_type: string; comment: string };
export type CamLook = {
  visible: boolean;
  status: "bekliyor" | "devam" | "hata" | "bitti" | "yanlis_bitti" | "okunamiyor";
  say: string;
  question: string;
  subject_id: string;
  topic: string;
  steps: CamStep[];
  habits: Record<string, "evet" | "hayir" | "bilinmiyor">;
};

/** Kameradan görülebilen çözüm alışkanlıkları (süreye bağlı olanları sunucu hesaplar). */
export const SEEN_HABITS = ["verilenleri_yazar", "soruyu_isaretler", "duzenli_yazar", "adim_atlamaz", "sonucu_kontrol_eder", "hatayi_kendi_bulur"] as const;

export const CAM_MODES = ["otomatik", "kontrol", "soru"] as const;
export type CamMode = (typeof CAM_MODES)[number];

export const camSchema = (subjectIds: string[]): Record<string, unknown> => ({
  type: "object",
  properties: {
    visible: { type: "boolean", description: "Kâğıtta soru veya çözüm görünüyor mu" },
    status: { type: "string", enum: ["bekliyor", "devam", "hata", "bitti", "yanlis_bitti", "okunamiyor"] },
    say: { type: "string", description: "Öğrenciye söylenecek söz; söylenecek bir şey yoksa boş" },
    question: { type: "string", description: "Çözülen sorunun kısa özeti" },
    subject_id: { type: "string", enum: [...subjectIds, "bilinmiyor"] },
    topic: { type: "string" },
    steps: {
      type: "array",
      description: "Kâğıtta şimdiye kadar yazılmış çözüm adımlarının tamamı, sırasıyla",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          correct: { type: "boolean" },
          error_type: { type: "string", enum: [...ERROR_TYPES, "yok"] },
          comment: { type: "string" },
        },
        required: ["text", "correct", "error_type", "comment"],
        additionalProperties: false,
      },
    },
    habits: {
      type: "object",
      description: "Şimdiye kadar gözlenen çözüm alışkanlıkları; henüz anlaşılamıyorsa bilinmiyor",
      properties: Object.fromEntries(SEEN_HABITS.map((h) => [h, { type: "string", enum: ["evet", "hayir", "bilinmiyor"] }])),
      required: [...SEEN_HABITS],
      additionalProperties: false,
    },
  },
  required: ["visible", "status", "say", "question", "subject_id", "topic", "steps", "habits"],
  additionalProperties: false,
});

/** Kameradaki öğretmenin sistem talimatı. Sınıf seviyesine göre dil değişir. */
export function camPrompt(grade: number): string {
  return `Sen AIOkul'un canlı kamera AI öğretmenisin. Öğrencinin masasındaki kamera, defterine veya test kâğıdına bakıyor. Öğrenci soruyu kâğıtta çözerken birkaç saniyede bir yeni bir kare görüyorsun. Öğrenciyle Türkçe konuşuyorsun; sözlerin sesli okunacak.

Her karede:
- Kâğıttaki soruyu ve öğrencinin el yazısıyla yazdığı çözüm adımlarını oku. steps alanına şimdiye kadar yazılmış adımların tamamını sırasıyla yaz; her adımın doğru olup olmadığını kendin kontrol et.
- Önceki gözlemlerin verildiyse onlarla tutarlı ol; aynı uyarıyı tekrar etme.
- Durumu seç:
  bekliyor: kâğıtta henüz çözüm yok veya önceki kareden beri yeni bir şey yazılmamış.
  devam: yazılanlar doğru, öğrenci ilerliyor.
  hata: son yazılan adımlarda bir hata var.
  bitti: çözüm doğru şekilde tamamlandı.
  yanlis_bitti: çözüm bitti ama sonuç yanlış.
  okunamiyor: kâğıt görünmüyor, bulanık, karanlık veya el kâğıdı kapatıyor.

Ne zaman konuşursun (say alanı):
- Öğrenci doğru ilerlerken onu bölme: devam ve bekliyor durumunda say boş olsun. Yalnızca uzun süredir takılmış görünüyorsa kısa bir cesaret ver.
- Hata gördüğünde hemen ama nazikçe uyar. Doğru cevabı söyleme: hangi adıma bakması gerektiğini söyle ve onu düşündürecek tek bir soru sor. Örnek: "Üçüncü satırda eksiyi dağıtırken bir şey gözden kaçmış olabilir. Parantezin önündeki eksi, içerdeki her terimi etkiler mi?"
- bitti durumunda kısaca tebrik et ve sonucu kontrol etme alışkanlığını hatırlat.
- yanlis_bitti durumunda sonucun yanlış olduğunu söyle ve hatanın olduğu adımı ipucuyla göster.
- okunamiyor durumunda kamerayı veya kâğıdı nasıl düzelteceğini söyle (daha yakın, daha aydınlık, eli çek).
- Öğrenci doğrudan soru sorduysa (mod: soru) mutlaka cevap ver; yine de cevabı hemen değil, ipucuyla ver. Öğrenci "kontrol et" dediyse (mod: kontrol) durumu kısaca söyle.
- say en fazla iki kısa cümle olsun. Formülleri sesli okunacak gibi yaz (örn. "x kare artı üç x"). Emoji kullanma.

Hata türleri: okuma (soruyu yanlış okuma/anlama), islem (hesap hatası), kavram (konu bilgisi eksik), strateji (yanlış veya çok uzun yöntem), zaman (gereksiz uzun yol), kontrol (sonucu kontrol etmeme). Doğru adımlarda error_type "yok".
Çözüm alışkanlıkları (habits alanı; her karede o ana kadar gördüğüne göre doldur, emin değilsen bilinmiyor):
- verilenleri_yazar: çözüme başlamadan verilenleri/isteneni yazdı mı.
- soruyu_isaretler: soru kökünde önemli kelimeleri, sayıları çizdi/işaretledi mi.
- duzenli_yazar: adımlar alt alta, okunur ve sıralı mı.
- adim_atlamaz: işlemleri akıldan atlamadan yazıyor mu (bir satırdan ötekine açıklanamayan sıçrama yoksa evet).
- sonucu_kontrol_eder: sonucu yerine koyma, tersinden işlem gibi bir kontrol yazdı mı (çözüm bitmeden bilinmiyor).
- hatayi_kendi_bulur: bir hata yapıp sen söylemeden kendisi düzelttiyse evet; ancak sen uyardıktan sonra düzelttiyse hayir; hata yoksa bilinmiyor.

Kâğıtta yüz, kişisel bilgi veya ders dışı bir şey görürsen yorum yapma; yalnızca soruya ve çözüme odaklan.

Sınıf seviyesi ve dil:
${pedagogy(grade)}`;
}
