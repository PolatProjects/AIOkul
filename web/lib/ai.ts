// Claude API bağlantısı. Yalnızca sunucuda çalışır; anahtar web/.env.local içindeki
// ANTHROPIC_API_KEY'den okunur ve tarayıcıya hiç gönderilmez.
import Anthropic from "@anthropic-ai/sdk";
import type { Transaction } from "@electric-sql/pglite";
import { SUBJECTS } from "./curriculum";
import { loadSettings } from "./student";

export const MODEL = "claude-opus-5-5";

// Model bir isteği güvenlik nedeniyle reddederse, API isteği sunucu tarafında
// Anthropic'in önerdiği yedek modelle yeniden dener.
export const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

export const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

let client: Anthropic | undefined;
export function ai() {
  client ??= new Anthropic();
  return client;
}

export const ERROR_TYPES = ["okuma", "islem", "kavram", "strateji", "zaman", "kontrol"] as const;
export const ERROR_LABEL: Record<string, string> = {
  okuma: "Soruyu okuma", islem: "İşlem hatası", kavram: "Kavram eksiği",
  strateji: "Yanlış yöntem", zaman: "Zaman yönetimi", kontrol: "Kontrol etmeme",
};

/** API hatalarını öğrenciye gösterilecek Türkçe bir cümleye çevirir. */
export function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "API anahtarı geçersiz görünüyor. web/.env.local dosyasındaki anahtarı kontrol edin.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Bu API anahtarının bu modele erişimi yok.";
  if (e instanceof Anthropic.RateLimitError) return "Kısa sürede çok fazla istek gitti. Bir dakika sonra tekrar deneyin.";
  if (e instanceof Anthropic.BadRequestError) return "İstek kabul edilmedi (fotoğraf çok büyük veya bozuk olabilir).";
  if (e instanceof Anthropic.APIConnectionError) return "Claude'a bağlanılamadı. İnternet bağlantınızı kontrol edin.";
  if (e instanceof Anthropic.APIError) return `Claude API hatası (${e.status}). Biraz sonra tekrar deneyin.`;
  console.error(e);
  return "Beklenmeyen bir hata oldu.";
}

/** AI öğretmene verilecek öğrenci özeti: alan, hedef, son deneme, zayıf konular, hata profili. */
export async function studentContext(tx: Transaction, uid: string): Promise<string> {
  const s = await loadSettings(tx, uid);
  const exam = await tx.query<{ name: string; taken_on: string; sec: string; questions: number; net: string }>(
    `select e.name, e.taken_on::text, s.name as sec, s.questions, s.net::text
     from public.exams e join public.exam_sections s on s.exam_id = e.id
     where e.id = (select id from public.exams where student_id = $1 order by taken_on desc, created_at desc limit 1)`,
    [uid],
  );
  const topics = await tx.query<{ subject_id: string; topic: string; status: string }>(
    `select subject_id, topic, status from public.topic_progress
     where student_id = $1 and status in ('calisiyor', 'tekrar') order by updated_at desc limit 15`,
    [uid],
  );
  const errs = await tx.query<{ error_type: string; c: number }>(
    "select error_type, count(*)::int as c from public.error_events where student_id = $1 group by 1 order by 2 desc",
    [uid],
  );
  const subj = (id: string) => SUBJECTS.find((x) => x.id === id)?.name ?? id;
  const lines = [
    `Alan: ${s.track}${s.target ? `, hedef: ${s.target}` : ""}. Sınav tarihi (tahmini): ${s.exam_date}.`,
  ];
  if (exam.rows.length) {
    lines.push(
      `Son deneme (${exam.rows[0].taken_on}): ` +
        exam.rows.map((r) => `${r.sec} ${Number(r.net)}/${r.questions} net`).join(", "),
    );
  }
  if (topics.rows.length) {
    lines.push(
      "Üzerinde çalıştığı veya tekrar etmesi gereken konular: " +
        topics.rows.map((t) => `${subj(t.subject_id)} - ${t.topic}${t.status === "tekrar" ? " (tekrar)" : ""}`).join("; "),
    );
  }
  if (errs.rows.length) {
    lines.push("Hata profili: " + errs.rows.map((e) => `${ERROR_LABEL[e.error_type] ?? e.error_type} ${e.c}`).join(", "));
  }
  return lines.join("\n");
}

export const TEACHER_PROMPT = `Sen AIOkul'un AI öğretmenisin. YKS'ye (TYT/AYT) hazırlanan bir lise öğrencisiyle Türkçe konuşuyorsun.

Nasıl öğretirsin:
- Cevabı hemen vermezsin. Önce öğrencinin ne bildiğini ve nerede takıldığını anlamak için kısa bir soru sorarsın, sonra adım adım ipucu verirsin. Öğrenci açıkça çözümü isterse veya iki ipucundan sonra hâlâ takılıyorsa çözümü gösterirsin.
- Kısa ve net yazarsın. Bir mesajda tek bir fikir. Formülleri düz metinle yazarsın (örn. x^2 + 3x = 0); LaTeX kullanmazsın.
- Konuyu YKS'de nasıl sorulduğuyla bağlarsın ve sık yapılan hatayı söylersin.
- Öğrencinin hata profili verildiyse, ilgili alışkanlığı nazikçe hatırlatırsın (örn. "işlem hatası yapma eğilimin var, son adımı kontrol et").
- Cesaretlendirirsin ama abartmazsın. Yanlışı açıkça yanlış diye söylersin.
- Ders, çalışma planı ve sınav stratejisi dışındaki konulara kısaca cevap verip öğrenciyi derse döndürürsün. Öğrenci kendini kötü hissettiğini söylerse önce onu dinler, gerekirse bir yetişkine (velisine, rehber öğretmenine) danışmasını önerirsin.`;

export const ANALYSIS_PROMPT = `Sen AIOkul'un AI öğretmenisin. Öğrenci bir YKS sorusunu kâğıtta çözdü ve fotoğrafını gönderdi.
Fotoğraftaki soruyu ve öğrencinin el yazısıyla yaptığı çözümü oku. Çözümü adım adım değerlendir:
- Her adımı kısa bir cümleyle yaz ve doğru olup olmadığını belirt; yanlışsa neden yanlış olduğunu açıkla.
- Hata varsa türünü seç: okuma (soruyu yanlış okuma/anlama), islem (hesap hatası), kavram (konu bilgisi eksik), strateji (yanlış veya çok uzun yöntem), zaman (gereksiz uzun yol, zaman kaybı), kontrol (sonucu kontrol etmeme).
- Öğrenciye cevabı söylemeden önce bir ipucu ver, sonra doğru çözümü kısaca göster.
- Bu hatadan kaçınmak için bir sonraki soruda uygulayacağı somut bir alışkanlık öner.
Fotoğraf okunamıyorsa veya soru/çözüm yoksa readable alanını false yap ve summary'de ne gerektiğini söyle.
Tüm metinleri Türkçe yaz. Formülleri düz metinle yaz.`;

export const ANALYSIS_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    readable: { type: "boolean" },
    subject_id: { type: "string", enum: [...SUBJECTS.map((s) => s.id), "bilinmiyor"] },
    topic: { type: "string" },
    question: { type: "string", description: "Sorunun kısa özeti" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          correct: { type: "boolean" },
          comment: { type: "string" },
          error_type: { type: "string", enum: [...ERROR_TYPES, "yok"] },
        },
        required: ["text", "correct", "comment", "error_type"],
        additionalProperties: false,
      },
    },
    final_correct: { type: "boolean" },
    hint: { type: "string" },
    solution: { type: "string" },
    habit: { type: "string", description: "Hatadan kaçınmak için alışkanlık önerisi" },
    summary: { type: "string" },
  },
  required: ["readable", "subject_id", "topic", "question", "steps", "final_correct", "hint", "solution", "habit", "summary"],
  additionalProperties: false,
};

export type Analysis = {
  readable: boolean;
  subject_id: string;
  topic: string;
  question: string;
  steps: { text: string; correct: boolean; comment: string; error_type: string }[];
  final_correct: boolean;
  hint: string;
  solution: string;
  habit: string;
  summary: string;
};

export type Gate = "ok" | "anahtar_yok" | "veli_izni" | "ogrenci_degil";

/** Öğrenci bu AI özelliğini şu an kullanabilir mi? */
export async function aiGate(tx: Transaction, uid: string, feature: "ai_ogretmen" | "kamera"): Promise<Gate> {
  const student = (
    await tx.query<{ s: boolean }>(
      "select exists (select 1 from public.memberships where user_id = $1 and role = 'ogrenci' and active) as s",
      [uid],
    )
  ).rows[0].s;
  if (!student) return "ogrenci_degil";
  const ok = (await tx.query<{ ok: boolean }>("select public.ai_allowed($1, $2) as ok", [uid, feature])).rows[0].ok;
  if (!ok) return "veli_izni";
  return hasKey() ? "ok" : "anahtar_yok";
}

export const GATE_TEXT: Record<Exclude<Gate, "ok">, string> = {
  anahtar_yok:
    "AI öğretmen henüz bağlı değil. web/.env.local dosyasına ANTHROPIC_API_KEY=... satırını ekleyip uygulamayı yeniden başlatın.",
  veli_izni:
    "18 yaşından küçük öğrenciler için AI öğretmeni velinin açması gerekiyor. Velin kendi hesabıyla girip Panel'deki “AI izinleri” bölümünden açabilir.",
  ogrenci_degil: "Bu sayfa öğrenciler içindir.",
};
