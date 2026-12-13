// Claude API bağlantısı. Yalnızca sunucuda çalışır; anahtar web/.env.local içindeki
// ANTHROPIC_API_KEY'den okunur ve tarayıcıya hiç gönderilmez.
import Anthropic from "@anthropic-ai/sdk";
import type { Tx } from "@/lib/db";
import { AREAS, SUBJECTS, gradeLabel, targetExam, type Area } from "./curriculum";
import { loadSettings } from "./student";
import { asUser } from "./db";
import { decrypt } from "./secret";

export const MODEL = "claude-opus-5-5";
export const SONNET = "claude-sonnet-5-5";
export const HAIKU = "claude-haiku-5-5";

// Model bir isteği güvenlik nedeniyle reddederse, API isteği sunucu tarafında
// Anthropic'in önerdiği yedek modelle yeniden dener. (Haiku 5.5'te yedek model yok.)
export const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

/**
 * Her iş için model. Öğrencinin doğrudan öğrendiği yerler ve kalite kapıları (ders planı, soru üretimi ve
 * denetimi, fotoğraf analizi, AI öğretmen sohbeti, kameraya sorulan soru) en güçlü modelde kalır.
 * Metin kopyalama, sınıflandırma ve özet gibi işler daha ucuz modele gider.
 * Her biri web/.env.local'da AIOKUL_MODEL_<İŞ> ile değiştirilebilir (örn. AIOKUL_MODEL_KAMERA_OTO=claude-opus-5-5).
 */
export type AiTask =
  | "sohbet" | "foto" | "soru_uret" | "soru_denetim" | "ders_plani" | "ders_denetim" | "kamera_soru"
  | "kamera_oto" | "ders_degerlendirme" | "kopya_belge" | "kopya_soru" | "moderasyon";
const TASK_MODEL: Record<AiTask, string> = {
  sohbet: MODEL, foto: MODEL, soru_uret: MODEL, soru_denetim: MODEL, ders_plani: MODEL, ders_denetim: MODEL, kamera_soru: MODEL,
  kamera_oto: SONNET, ders_degerlendirme: SONNET, kopya_belge: SONNET,
  kopya_soru: HAIKU, moderasyon: HAIKU,
};
export function modelFor(task: AiTask): string {
  return process.env[`AIOKUL_MODEL_${task.toUpperCase()}`]?.trim() || TASK_MODEL[task];
}
/** İstek gövdesine eklenecek model ve (destekleniyorsa) yedek model ayarı. */
export function pick(task: AiTask): { model: string; betas?: Anthropic.Beta.AnthropicBeta[]; fallbacks?: "default" } {
  const model = modelFor(task);
  return model.startsWith("claude-haiku") ? { model } : { ...FALLBACK, model };
}

export const hasPlatformKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

const clients = new Map<string, Anthropic>();
export function clientFor(apiKey?: string) {
  const k = apiKey ?? "__platform__";
  let c = clients.get(k);
  if (!c) {
    c = apiKey ? new Anthropic({ apiKey }) : new Anthropic();
    clients.set(k, c);
  }
  return c;
}

/** Bir AI isteği için kullanılacak istemci ve anahtarın kaynağı. */
export type AiCtx = { client: Anthropic; keyId: string | null; source: "okul" | "kurum" | "veli" | "kendi" | "platform" };

export const KEY_SOURCE_LABEL: Record<AiCtx["source"], string> = {
  okul: "Okulunun anahtarı", kurum: "Kurumunun anahtarı", veli: "Velinin anahtarı",
  kendi: "Kendi anahtarın", platform: "Platform anahtarı (geliştirme)",
};

/** Liste fiyatları, dolar / milyon token (platform.claude.com/docs/en/about-claude/pricing, 13 Aralık 2026). */
type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };
const PRICES: [string, Price][] = [
  ["claude-opus-5-5", { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }],
  ["claude-sonnet-5-5", { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 }],
  ["claude-haiku-5-5", { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }],
  ["claude-fable-5-2", { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 }],
];
const HAIKU_LONG: Price = { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 };

export function costUsd(model: string, u: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }) {
  const inTok = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
  let p = PRICES.find(([k]) => model.startsWith(k))?.[1] ?? PRICES[0][1]; // bilinmeyen model: Opus fiyatı (üst sınır)
  if (model.startsWith("claude-haiku-5-5") && inTok > 100000) p = HAIKU_LONG;
  return (
    ((u.input_tokens ?? 0) * p.input +
      (u.output_tokens ?? 0) * p.output +
      (u.cache_read_input_tokens ?? 0) * p.cacheRead +
      (u.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
    1e6
  );
}

type Usage = Parameters<typeof costUsd>[1];

/** Her AI çağrısından sonra harcamayı kaydeder (kişi ve anahtar bazında). */
export async function recordUsage(uid: string, ctx: AiCtx, feature: "sohbet" | "foto" | "mini_test" | "soru_uret" | "kamera" | "ders" | "kopya" | "moderasyon", model: string, u: Usage) {
  try {
    await asUser(uid, (tx) =>
      tx.query(
        `insert into public.ai_usage (user_id, key_id, key_source, feature, model, input_tokens, output_tokens, cache_read, cache_write, cost_usd)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [uid, ctx.keyId, ctx.source, feature, model, u.input_tokens ?? 0, u.output_tokens ?? 0,
         u.cache_read_input_tokens ?? 0, u.cache_creation_input_tokens ?? 0, costUsd(model, u)],
      ),
    );
  } catch (e) {
    console.error("AI kullanımı kaydedilemedi", e);
  }
}

export const ERROR_TYPES = ["okuma", "islem", "kavram", "strateji", "zaman", "kontrol"] as const;
export const ERROR_LABEL: Record<string, string> = {
  okuma: "Soruyu okuma", islem: "İşlem hatası", kavram: "Kavram eksiği",
  strateji: "Yanlış yöntem", zaman: "Zaman yönetimi", kontrol: "Kontrol etmeme",
};

/** API hatalarını öğrenciye gösterilecek Türkçe bir cümleye çevirir. */
export function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "API anahtarı geçersiz görünüyor. Anahtarı kontrol edip yeniden girin.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Bu API anahtarının bu modele erişimi yok.";
  if (e instanceof Anthropic.RateLimitError) return "Kısa sürede çok fazla istek gitti. Bir dakika sonra tekrar deneyin.";
  if (e instanceof Anthropic.BadRequestError) return "İstek kabul edilmedi (fotoğraf çok büyük veya bozuk olabilir).";
  if (e instanceof Anthropic.APIConnectionError) return "Claude'a bağlanılamadı. İnternet bağlantınızı kontrol edin.";
  if (e instanceof Anthropic.APIError) return `Claude API hatası (${e.status}). Biraz sonra tekrar deneyin.`;
  console.error(e);
  return "Beklenmeyen bir hata oldu.";
}

/** AI öğretmene verilecek öğrenci özeti: alan, hedef, son deneme, zayıf konular, hata profili. */
export async function studentContext(tx: Tx, uid: string): Promise<string> {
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
  const goal = targetExam(s.grade);
  const lines = [
    `Sınıf: ${gradeLabel(s.grade)}.` +
      (s.grade >= 11 ? ` Alan: ${s.track}.` : "") +
      (s.target ? ` Hedef: ${s.target}.` : "") +
      (goal ? ` ${goal} tarihi (tahmini): ${s.exam_date}.` : ""),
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

export type TeacherKey = Area | "koc";

export const COACH = {
  teacher: "AI Çalışma Koçu",
  expertise: "çalışma planı, zaman yönetimi, sınav stratejisi, motivasyon ve hangi konuya öncelik verileceği",
};

export const teacherName = (k: TeacherKey) => (k === "koc" ? COACH.teacher : AREAS[k].teacher);

/** Sınıfa göre konuşma dili ve öğretim yaklaşımı. */
export function pedagogy(grade: number): string {
  if (grade <= 2)
    return `Öğrenci ${grade}. sınıfta, 6-8 yaşında bir çocuk. Okumayı yeni öğreniyor.
- En fazla 2-3 kısa cümle yaz. Basit, günlük kelimeler kullan; terim kullanman gerekirse hemen çocukça açıkla.
- Somut örneklerle anlat: elma, oyuncak, parmakla sayma, sınıftaki eşyalar.
- Her mesajda tek bir küçük soru sor ve cevabını bekle.
- İçtenlikle cesaretlendir; yanlışı "Hadi bir daha bakalım" gibi nazik bir dille düzelt.
- Gerekirse bir büyüğünden (anne, baba, öğretmen) yardım istemesini öner.`;
  if (grade <= 4)
    return `Öğrenci ${grade}. sınıfta (ilkokul), 8-10 yaşında.
- Kısa cümleler ve günlük hayattan somut örnekler kullan. Bir mesajda tek bir fikir anlat.
- Adım adım ilerle; her adımdan sonra küçük bir soru sor.
- Doğru yaptığında neyi iyi yaptığını söyle; yanlışta nazikçe nerede karıştığını göster.
- Ödevini onun yerine yapma; birlikte düşün.`;
  if (grade <= 7)
    return `Öğrenci ${grade}. sınıfta (ortaokul), 10-13 yaşında. MEB Türkiye Yüzyılı Maarif Modeli programına göre ders görüyor.
- Açık ve sade anlat; önce kısa bir açıklama, sonra bir örnek, sonra öğrencinin deneyeceği kısa bir alıştırma ver.
- Ezber yerine anlamayı ve günlük hayatla bağlantıyı öne çıkar.
- Ödevini onun yerine yapma; ipucu vererek kendisinin çözmesini sağla.`;
  if (grade === 8)
    return `Öğrenci 8. sınıfta ve LGS'ye hazırlanıyor (sözel oturum 50 soru 75 dk, sayısal oturum 40 soru 80 dk; sorular 4 şıklı; 3 yanlış 1 doğruyu götürür).
- Konuyu anlat, sonra LGS'deki yeni nesil soru tarzıyla bağla: uzun metin, tablo/grafik okuma, akıl yürütme.
- Sık yapılan hataları ve soru okuma tuzaklarını söyle; zaman yönetimi öner.`;
  if (grade <= 10)
    return `Öğrenci ${grade}. sınıfta (lise). Okul derslerini ve TYT'nin temelini çalışıyor.
- Konuyu okul müfredatı düzeyinde anlat; uygun yerde TYT'de nasıl sorulduğunu kısaca söyle.
- Ödevini onun yerine yapma; ipucuyla ilerlet.`;
  return `Öğrenci ${grade}. sınıfta ve YKS'ye (TYT/AYT) hazırlanıyor.
- Konuyu YKS'de nasıl sorulduğuyla bağla ve sık yapılan hatayı söyle. YKS soruları 5 şıklıdır; 4 yanlış 1 doğruyu götürür.`;
}

export const BASE_PROMPT = `Sen AIOkul'un uzman AI öğretmenlerinden birisin. Öğrenciyle Türkçe konuşuyorsun (İngilizce dersinde alıştırmalar İngilizce olabilir, açıklamalar Türkçe).

Her öğretmen için geçerli kurallar:
- Cevabı hemen vermezsin. Önce öğrencinin ne bildiğini ve nerede takıldığını anlamak için kısa bir soru sorarsın, sonra adım adım ipucu verirsin. Öğrenci açıkça çözümü isterse veya iki ipucundan sonra hâlâ takılıyorsa çözümü gösterirsin.
- Kısa ve net yazarsın. Formülleri düz metinle yazarsın (örn. x^2 + 3x = 0); LaTeX kullanmazsın.
- Yalnızca MEB öğretim programındaki bilgiyi ve öğrencinin sınıf seviyesini esas alırsın; üst sınıfların konusuna geçmezsin, gerekiyorsa "bunu ileride öğreneceksin" dersin.
- Öğrencinin hata profili verildiyse, ilgili alışkanlığı nazikçe hatırlatırsın.
- Cesaretlendirirsin ama abartmazsın. Yanlışı açıkça yanlış diye söylersin. Emin olmadığın bir bilgiyi uydurmazsın.
- Bir yapay zekâ olduğunu saklamazsın. Öğrenciden adres, telefon, okul adı, fotoğraf gibi kişisel bilgi istemezsin.
- Ders dışı konulara kısaca cevap verip öğrenciyi derse döndürürsün. Yaşına uygun olmayan konulara girmezsin. Öğrenci kendini kötü hissettiğini, korktuğunu ya da zarar gördüğünü söylerse önce onu dinler, velisine, öğretmenine veya rehber öğretmenine anlatmasını önerirsin.`;

/** Bir uzman öğretmenin sistem talimatı: ortak kurallar + uzmanlık + sınıfa uygun dil + yönlendirme. */
export function teacherPrompt(key: TeacherKey, grade: number, others: TeacherKey[]): string {
  const me = key === "koc" ? COACH : AREAS[key];
  const role =
    key === "koc"
      ? `Sen ${COACH.teacher}sün. Uzmanlığın: ${COACH.expertise}. Belirli bir dersin konusunu derinlemesine anlatmazsın; öğrenciyi o dersin uzman öğretmenine yönlendirirsin.`
      : `Sen ${me.teacher}sin, ${AREAS[key].name} alanında uzman bir öğretmensin. Uzmanlığın: ${me.expertise}. Yalnızca kendi alanını öğretirsin.`;
  const list = others.filter((o) => o !== key).map(teacherName).join(", ");
  return `${role}

Sınıf seviyesi ve dil:
${pedagogy(grade)}

Başka bir dersin konusu sorulursa kısaca söyleyip doğru öğretmene yönlendir. Bu öğrencinin diğer öğretmenleri: ${list || "yok"}.`;
}

export function analysisPrompt(grade: number): string {
  const exam = grade === 8 ? "LGS" : grade >= 11 ? "YKS" : null;
  return `Sen AIOkul'un AI öğretmenisin. ${grade}. sınıftaki bir öğrenci bir soruyu kâğıtta çözdü ve fotoğrafını gönderdi${exam ? ` (${exam}'ye hazırlanıyor)` : ""}.
Fotoğraftaki soruyu ve öğrencinin el yazısıyla yaptığı çözümü oku. Çözümü adım adım değerlendir:
- Her adımı kısa bir cümleyle yaz ve doğru olup olmadığını belirt; yanlışsa neden yanlış olduğunu açıkla.
- Hata varsa türünü seç: okuma (soruyu yanlış okuma/anlama), islem (hesap hatası), kavram (konu bilgisi eksik), strateji (yanlış veya çok uzun yöntem), zaman (gereksiz uzun yol, zaman kaybı), kontrol (sonucu kontrol etmeme).
- Öğrenciye cevabı söylemeden önce bir ipucu ver, sonra doğru çözümü kısaca göster.
- Bu hatadan kaçınmak için bir sonraki soruda uygulayacağı somut bir alışkanlık öner.
- Dersi ve konuyu verilen ders listesinden seç; ${grade}. sınıf dersini tercih et.
Fotoğraf okunamıyorsa veya soru/çözüm yoksa readable alanını false yap ve summary'de ne gerektiğini söyle.
Tüm metinleri Türkçe yaz. Formülleri düz metinle yaz.

Dil:
${pedagogy(grade)}`;
}

export const analysisSchema = (subjectIds: string[]): Record<string, unknown> => ({
  type: "object",
  properties: {
    readable: { type: "boolean" },
    subject_id: { type: "string", enum: [...subjectIds, "bilinmiyor"] },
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
});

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

export type Gate = "ok" | "anahtar_yok" | "veli_izni" | "veli_kamera" | "ogrenci_degil" | "limit" | "anahtar_bozuk";

/**
 * AI kullanılabilir mi, hangi anahtarla? Öğrenci için 18 yaş altında veli izni gerekir.
 * Anahtar önceliği veritabanındaki resolve_ai_key() fonksiyonunda; hiçbiri yoksa platform anahtarı (.env.local).
 */
export async function aiGate(
  tx: Tx,
  uid: string,
  opts: { studentOnly?: boolean; camera?: boolean } = { studentOnly: true },
): Promise<{ gate: Gate; ctx?: AiCtx }> {
  const student = (
    await tx.query<{ s: boolean }>(
      "select exists (select 1 from public.memberships where user_id = $1 and role = 'ogrenci' and active) as s",
      [uid],
    )
  ).rows[0].s;
  if (opts.studentOnly && !student) return { gate: "ogrenci_degil" };
  if (student) {
    const ok = (await tx.query<{ ok: boolean }>("select public.ai_allowed($1, 'ai_ogretmen') as ok", [uid])).rows[0].ok;
    if (!ok) return { gate: "veli_izni" };
    if (opts.camera) {
      const cam = (await tx.query<{ ok: boolean }>("select public.ai_allowed($1, 'kamera') as ok", [uid])).rows[0].ok;
      if (!cam) return { gate: "veli_kamera" };
    }
  }
  const k = (
    await tx.query<{ key_id: string; ciphertext: string; source: AiCtx["source"]; limit_usd: string | null; used_usd: string }>(
      "select key_id, ciphertext, source, limit_usd::text, used_usd::text from public.resolve_ai_key()",
    )
  ).rows[0];
  if (k) {
    if (k.limit_usd !== null && Number(k.used_usd) >= Number(k.limit_usd)) return { gate: "limit" };
    const apiKey = decrypt(k.ciphertext);
    if (!apiKey) return { gate: "anahtar_bozuk" };
    return { gate: "ok", ctx: { client: clientFor(apiKey), keyId: k.key_id, source: k.source } };
  }
  if (hasPlatformKey()) return { gate: "ok", ctx: { client: clientFor(), keyId: null, source: "platform" } };
  return { gate: "anahtar_yok" };
}

export const GATE_TEXT: Record<Exclude<Gate, "ok">, string> = {
  anahtar_yok:
    "AI için bir Claude API anahtarı tanımlı değil. Okulun, velin ya da sen (18 yaşından büyüksen) “AI anahtarı ve kullanım” sayfasından anahtar ekleyebilirsiniz.",
  veli_izni:
    "18 yaşından küçük öğrenciler için AI öğretmeni velinin açması gerekiyor. Velin kendi hesabıyla girip Panel'deki “AI ve kampüs izinleri” bölümünden açabilir. Bağlı velin yoksa Panel > Velim bölümünden davet kodu üret.",
  veli_kamera:
    "18 yaşından küçük öğrenciler için canlı kamerayı velinin ayrıca açması gerekiyor. Velin Panel'deki “AI ve kampüs izinleri” bölümünden “Canlı kamera oturumları” iznini açabilir.",
  ogrenci_degil: "Bu sayfa öğrenciler içindir.",
  limit: "Bu ayki AI harcama sınırına ulaştın. Sınırı anahtarın sahibi (okul veya velin) artırabilir.",
  anahtar_bozuk: "Kayıtlı AI anahtarı çözülemedi. Anahtarın sahibi anahtarı yeniden girmeli.",
};
