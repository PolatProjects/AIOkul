// Öğretmenin yüklediği belgeden metin çıkarma ve belgedeki soruları ayıklama.
// Dosyanın kendisi saklanmaz. Metni olan PDF/Word/metin dosyaları yerelde okunur; taranmış PDF ve fotoğraflar
// (el yazısı notlar dahil) öğretmenin AI anahtarıyla yazıya dökülür.
import { FALLBACK, MODEL, recordUsage, type AiCtx } from "./ai";

export const MAX_FILE = 15 * 1024 * 1024;
export const MAX_TEXT = 200000;
const IMG = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type Img = (typeof IMG)[number];

const textOf = (msg: { content: { type: string }[] }) => (msg.content.find((x) => x.type === "text") as { text: string } | undefined)?.text ?? "";

export function kindOf(name: string, type: string): "metin" | "pdf" | "docx" | "resim" | null {
  const n = name.toLowerCase();
  if (/\.(txt|md)$/.test(n) || type === "text/plain" || type === "text/markdown") return "metin";
  if (n.endsWith(".pdf") || type === "application/pdf") return "pdf";
  if (n.endsWith(".docx")) return "docx";
  if ((IMG as readonly string[]).includes(type)) return "resim";
  return null;
}

/** Metin katmanı olan dosyalar: AI gerekmez. PDF'te metin yoksa "" döner (taranmış). */
export async function localText(kind: "metin" | "pdf" | "docx", buf: Buffer): Promise<string> {
  if (kind === "metin") return buf.toString("utf8");
  if (kind === "docx") {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ buffer: buf })).value;
  }
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((t) => t.trim()).filter(Boolean).join("\n\n");
}

const TRANSCRIBE = `Sana bir öğretmenin ders notu, kitap sayfası veya soru kâğıdı veriliyor (taranmış ya da fotoğraf, el yazısı olabilir).
Metni olduğu gibi, eksiksiz Türkçe yazıya dök. Yorum ekleme, düzeltme yapma, özetleme. Formülleri düz metinle yaz (x^2, √x, a/b). Şekilleri [Şekil: kısa tarif] olarak belirt.
Başlıkları ve paragrafları boş satırla ayır. Okunamayan yere [okunamadı] yaz.`;

export async function aiTranscribe(uid: string, ctx: AiCtx, kind: "pdf" | "resim", buf: Buffer, type: string): Promise<string> {
  const data = buf.toString("base64");
  const block =
    kind === "pdf"
      ? ({ type: "document", source: { type: "base64", media_type: "application/pdf", data } } as const)
      : ({ type: "image", source: { type: "base64", media_type: type as Img, data } } as const);
  const s = ctx.client.beta.messages.stream({
    ...FALLBACK,
    model: MODEL,
    max_tokens: 32000,
    output_config: { effort: "low" },
    system: TRANSCRIBE,
    messages: [{ role: "user", content: [block, { type: "text", text: "Bu belgeyi yazıya dök." }] }],
  });
  const msg = await s.finalMessage();
  await recordUsage(uid, ctx, "kopya", msg.model, msg.usage);
  return textOf(msg);
}

const Q_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          stem: { type: "string" },
          choices: { type: "array", items: { type: "string" } },
          answer: { type: "integer", description: "Doğru şıkkın 0'dan başlayan sırası; belgede cevap yoksa -1" },
          solution: { type: "string", description: "Belgedeki çözüm; yoksa boş" },
        },
        required: ["stem", "choices", "answer", "solution"],
        additionalProperties: false,
      },
    },
  },
  required: ["questions"],
  additionalProperties: false,
};

export type ExtractedQ = { stem: string; choices: string[]; answer: number | null; solution: string };

/** Belgedeki soruları ayıklar. Cevap ve çözüm yalnızca belgede yazıyorsa alınır; AI kendisi çözmez. */
export async function aiExtractQuestions(uid: string, ctx: AiCtx, text: string): Promise<ExtractedQ[]> {
  const s = ctx.client.beta.messages.stream({
    ...FALLBACK,
    model: MODEL,
    max_tokens: 32000,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: { type: "json_schema", schema: Q_SCHEMA } },
    system: `Bir öğretmenin belgesindeki soruları ayıklıyorsun. Belgede soru olarak yazılmış her soruyu, kökü ve şıklarıyla olduğu gibi al (en fazla 40).
- Soru metnini değiştirme, yeni soru üretme. Açık uçlu sorularda choices [] olsun.
- answer: yalnızca belgede cevap anahtarı veya işaretli cevap varsa doğru şıkkın 0'dan başlayan sırası; yoksa -1. Soruyu kendin çözüp cevap yazma.
- solution: yalnızca belgede öğretmenin çözümü varsa onu yaz; yoksa "".
Belgede soru yoksa questions [] döndür.`,
    messages: [{ role: "user", content: text.slice(0, 80000) }],
  });
  const msg = await s.finalMessage();
  await recordUsage(uid, ctx, "kopya", msg.model, msg.usage);
  if (msg.stop_reason !== "end_turn") throw new Error("Sorular ayıklanamadı.");
  const r = JSON.parse(textOf(msg)) as { questions: { stem: string; choices: string[]; answer: number; solution: string }[] };
  return r.questions
    .filter((q) => q.stem?.trim().length >= 5)
    .slice(0, 40)
    .map((q) => {
      const choices = (q.choices ?? []).slice(0, 6).map((c) => String(c).slice(0, 500));
      return {
        stem: q.stem.slice(0, 4000),
        choices,
        answer: q.answer >= 0 && q.answer < choices.length ? q.answer : null,
        solution: String(q.solution ?? "").slice(0, 5000),
      };
    });
}
