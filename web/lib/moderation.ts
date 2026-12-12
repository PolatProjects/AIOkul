// Dünya kampüsü mesaj denetimi: önce kurallar (kişisel bilgi, bağlantı, reklam, flört), sonra platform anahtarı varsa AI.
// Reddedilen mesaj kaydedilmez; öğrenciye nedeni söylenir. AI emin değilse mesaj "incelemede" kalır (moderatör açar).
import { FALLBACK, MODEL, clientFor, hasPlatformKey, recordUsage } from "./ai";

export type ModResult = { status: "yayinda" | "incelemede" | "red"; reason: string };

const RULES: [RegExp, string][] = [
  [/(\+?90[\s-]?)?\(?0?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/, "Telefon numarası paylaşılamaz."],
  [/[\w.+-]+@[\w-]+\.[\w.]+/, "E-posta adresi paylaşılamaz."],
  [/(https?:\/\/|www\.|\.com\b|\.net\b|\.org\b|t\.me\/|bit\.ly)/i, "Kampüste bağlantı paylaşılamaz."],
  [/\b(insta(gram)?|snap(chat)?|tik ?tok|whats ?app|telegram|discord|twitter|facebook|dm at|dmden|özelden yaz|özelden konuş)\b/i, "Sosyal medya ve özel mesajlaşma yönlendirmesi yasak."],
  [/(^|\s)@[a-z0-9_.]{3,}/i, "Kullanıcı adı paylaşılamaz."],
  [/\b(sevgili|flört|flort|çıkalım|cikalim|buluşalım|bulusalim|kaç yaşındasın|kac yasindasin|adresin|nerede oturuyorsun|fotoğrafını at|resmini at|güzelsin|yakışıklısın)\b/i, "Kampüs ders ve çalışma içindir; tanışma ve flört mesajları yasak."],
  [/\b(indirim|kampanya|satılık|satilik|ucuza|takip et|abone ol|reklam|kupon|para kazan)\b/i, "Reklam ve satış mesajları yasak."],
];

const SCHEMA = {
  type: "object",
  properties: {
    allow: { type: "boolean" },
    category: { type: "string", enum: ["uygun", "reklam", "flort", "kisisel_bilgi", "zorbalik", "konu_disi", "zararli", "emin_degil"] },
    reason: { type: "string", description: "Öğrenciye gösterilecek kısa, nazik Türkçe açıklama; uygunsa boş" },
  },
  required: ["allow", "category", "reason"],
  additionalProperties: false,
};

const PROMPT = `Sen AIOkul "Dünya kampüsü"nün mesaj denetçisisin. Kampüs; ilkokul, ortaokul ve lise öğrencilerinin ders soruları sorduğu, birbirine ipucu verdiği ve etkinliklere katıldığı güvenli bir alandır.
Bir mesaj uygunsa allow = true. Uygun değilse allow = false ve kategori:
- reklam: ürün, hizmet, kanal tanıtımı, satış.
- flort: tanışma, buluşma, görünüş yorumları, romantik ifadeler, yaş/konum sorma.
- kisisel_bilgi: telefon, adres, okul adı + sınıf gibi kişiyi bulmaya yarayan bilgi, sosyal medya hesabı.
- zorbalik: hakaret, alay, dışlama, küfür.
- konu_disi: ders, çalışma, sınav, öğrenme veya etkinlikle ilgisi olmayan boş sohbet (ör. "naber", "sıkıldım", oyun konuşması).
- zararli: kendine zarar, tehlikeli davranış, uygunsuz içerik.
Kısa teşekkür, "anladım", "işime yaradı" gibi derse dair kısa tepkiler uygundur. Emin değilsen allow = false, category = emin_degil.
reason: öğrenciye kısa, suçlamayan bir açıklama yaz (ör. "Kampüs ders soruları içindir; bu mesaj konu dışı görünüyor.").`;

export async function moderate(uid: string, text: string, room: { title: string; kind: string }): Promise<ModResult> {
  for (const [re, why] of RULES) if (re.test(text)) return { status: "red", reason: why };
  if (!hasPlatformKey()) return { status: "yayinda", reason: "" };
  try {
    const client = clientFor();
    const msg = await client.beta.messages.create({
      ...FALLBACK,
      model: MODEL,
      max_tokens: 1000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: PROMPT,
      messages: [{ role: "user", content: `Oda: ${room.title} (${room.kind})\nMesaj:\n"""${text}"""` }],
    });
    await recordUsage(uid, { client, keyId: null, source: "platform" }, "moderasyon", msg.model, msg.usage);
    const block = msg.content.find((b) => b.type === "text");
    const r = JSON.parse(block && block.type === "text" ? block.text : "{}") as { allow?: boolean; category?: string; reason?: string };
    if (r.allow === true) return { status: "yayinda", reason: "" };
    if (r.allow === false && r.category === "emin_degil") return { status: "incelemede", reason: "Mesajın bir moderatör kontrolünden sonra görünecek." };
    if (r.allow === false) return { status: "red", reason: r.reason || "Bu mesaj kampüs kurallarına uymuyor." };
  } catch {
    // AI denetimi yapılamadı: kurallardan geçen mesaj yayımlanır (moderatör raporlarla düzeltir).
  }
  return { status: "yayinda", reason: "" };
}
