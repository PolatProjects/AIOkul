// AI ile soru üretme ve üretilen soruları ikinci, bağımsız bir AI çağrısıyla denetleme.
// Denetimden geçmeyen soru atılır. Okul ve yayınevi testlerine girmeden önce ayrıca
// bir öğretmen/editör onayı gerekir (veritabanı tetikleyicisi bunu zorunlu kılar).
import { FALLBACK, MODEL, recordUsage, type AiCtx } from "./ai";
import { SUBJECTS } from "./curriculum";

export type GenQuestion = {
  stem: string;
  choices: string[];
  answer: number;
  explanation: string;
  difficulty: number;
};
export type Review = {
  verdict: "gecti" | "kaldi";
  solved_answer: number;
  single_correct: boolean;
  in_curriculum: boolean;
  level_ok: boolean;
  language_ok: boolean;
  issues: string;
};

const GEN_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          stem: { type: "string" },
          choices: { type: "array", items: { type: "string" } },
          answer: { type: "integer", enum: [0, 1, 2, 3, 4] },
          explanation: { type: "string" },
          difficulty: { type: "integer", enum: [1, 2, 3] },
        },
        required: ["stem", "choices", "answer", "explanation", "difficulty"],
        additionalProperties: false,
      },
    },
  },
  required: ["questions"],
  additionalProperties: false,
};

const REVIEW_SCHEMA = {
  type: "object",
  properties: {
    reviews: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          solved_answer: { type: "integer", enum: [0, 1, 2, 3, 4] },
          single_correct: { type: "boolean" },
          in_curriculum: { type: "boolean" },
          level_ok: { type: "boolean" },
          language_ok: { type: "boolean" },
          issues: { type: "string" },
          verdict: { type: "string", enum: ["gecti", "kaldi"] },
        },
        required: ["index", "solved_answer", "single_correct", "in_curriculum", "level_ok", "language_ok", "issues", "verdict"],
        additionalProperties: false,
      },
    },
  },
  required: ["reviews"],
  additionalProperties: false,
};

function subjectInfo(subjectId: string) {
  const s = SUBJECTS.find((x) => x.id === subjectId);
  if (!s) throw new Error("Bilinmeyen ders");
  return s;
}

const LEVEL = ["", "kolay", "orta", "zor"];

function textOf(msg: { content: { type: string }[] }) {
  const b = msg.content.find((x) => x.type === "text") as { type: "text"; text: string } | undefined;
  return b?.text ?? "";
}

/** Konuya uygun YKS tarzı çoktan seçmeli sorular üretir (denetlenmemiş). */
async function generate(uid: string, ctx: AiCtx, feature: "mini_test" | "soru_uret", subjectId: string, topic: string, count: number, difficulty: number) {
  const s = subjectInfo(subjectId);
  const system = `Sen ÖSYM tarzı YKS soruları yazan deneyimli bir ${s.name} öğretmenisin. Türkçe yazarsın.
Kurallar:
- Yalnızca MEB ortaöğretim programında ve ÖSYM'nin ${s.exam} kapsamında olan bilgiyi kullan. Konu: "${topic}". Bu dersin ${s.exam} konu listesi: ${s.topics.join(", ")}. Listenin dışına çıkma, üniversite düzeyi bilgi kullanma.
- Her soru 5 şıklıdır (A-E). Tam olarak bir doğru cevap olmalı; çeldiriciler öğrencilerin sık yaptığı hatalardan gelsin.
- Şekil, grafik veya tablo gerektiren soru yazma; soru metinle tam anlaşılmalı.
- Formülleri düz metinle yaz (x^2, √, π gibi). LaTeX kullanma. Şıkların başına harf koyma.
- Açıklama, doğru cevaba adım adım nasıl ulaşıldığını ve en sık yapılan hatayı kısaca anlatsın.
- Sorular birbirini tekrar etmesin.`;
  const stream = ctx.client.beta.messages.stream({
    ...FALLBACK,
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: { type: "json_schema", schema: GEN_SCHEMA } },
    system,
    messages: [{ role: "user", content: `${count} adet ${LEVEL[difficulty] ?? "orta"} zorlukta soru yaz.` }],
  });
  const msg = await stream.finalMessage();
  await recordUsage(uid, ctx, feature, msg.model, msg.usage);
  if (msg.stop_reason === "refusal") throw new Error("AI bu konuda soru üretmeyi reddetti.");
  const parsed = JSON.parse(textOf(msg)) as { questions: GenQuestion[] };
  return parsed.questions.filter(
    (q) => q.stem?.trim() && Array.isArray(q.choices) && q.choices.length === 5 && q.choices.every((c) => c?.trim()) && q.answer >= 0 && q.answer <= 4,
  );
}

/** Soruları cevap anahtarını görmeden bağımsız olarak çözer ve müfredata uygunluğunu denetler. */
async function review(uid: string, ctx: AiCtx, feature: "mini_test" | "soru_uret", subjectId: string, topic: string, qs: GenQuestion[]) {
  const s = subjectInfo(subjectId);
  const system = `Sen YKS soru denetleme kurulunda görevli titiz bir ${s.name} öğretmenisin. Sana verilen her soruyu:
1. Kendin baştan çöz ve doğru şıkkın indeksini (0-4) solved_answer'a yaz.
2. Birden fazla doğru şık veya hiç doğru şık yoksa single_correct = false.
3. Soru MEB programında ve ÖSYM ${s.exam} kapsamında, "${topic}" konusuyla ilgiliyse in_curriculum = true. Bu dersin konu listesi: ${s.topics.join(", ")}.
4. 11-12. sınıf YKS seviyesine uygunsa level_ok = true.
5. Türkçe dilbilgisi ve anlatım açık, soru tek başına anlaşılırsa language_ok = true.
6. Sorunları issues alanına kısaca yaz.
Hepsi uygunsa verdict = "gecti", herhangi biri değilse "kaldi". Şüphedeysen "kaldi" de.`;
  const body = qs
    .map((q, i) => `#${i}\n${q.stem}\n${q.choices.map((c, j) => `${"ABCDE"[j]}) ${c}`).join("\n")}`)
    .join("\n\n");
  const stream = ctx.client.beta.messages.stream({
    ...FALLBACK,
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema: REVIEW_SCHEMA } },
    system,
    messages: [{ role: "user", content: `Şu ${qs.length} soruyu denetle (yazarın cevap anahtarı sende yok):\n\n${body}` }],
  });
  const msg = await stream.finalMessage();
  await recordUsage(uid, ctx, feature, msg.model, msg.usage);
  if (msg.stop_reason === "refusal") throw new Error("AI denetimi tamamlanamadı.");
  const parsed = JSON.parse(textOf(msg)) as { reviews: (Review & { index: number })[] };
  return parsed.reviews;
}

/**
 * Üretir ve denetler. Denetimde yazarın cevabıyla aynı sonuca ulaşılmayan veya kuralı
 * geçemeyen sorular "kalanlar" listesine düşer.
 */
export async function generateChecked(
  uid: string, ctx: AiCtx, feature: "mini_test" | "soru_uret",
  subjectId: string, topic: string, count: number, difficulty: number,
) {
  // Denetimde elenenleri telafi etmek için biraz fazla üret.
  const raw = await generate(uid, ctx, feature, subjectId, topic, Math.min(count + 2, 20), difficulty);
  if (!raw.length) throw new Error("AI soru üretemedi.");
  const reviews = await review(uid, ctx, feature, subjectId, topic, raw);
  const passed: (GenQuestion & { review: Review })[] = [];
  const failed: (GenQuestion & { review: Review })[] = [];
  raw.forEach((q, i) => {
    const r = reviews.find((x) => x.index === i);
    const rv: Review = r
      ? { ...r, verdict: r.verdict === "gecti" && r.solved_answer === q.answer ? "gecti" : "kaldi" }
      : { verdict: "kaldi", solved_answer: -1, single_correct: false, in_curriculum: false, level_ok: false, language_ok: false, issues: "Denetlenemedi" };
    if (r && r.solved_answer !== q.answer) rv.issues = `Denetçi farklı cevap buldu (${"ABCDE"[r.solved_answer]}). ${rv.issues}`;
    (rv.verdict === "gecti" ? passed : failed).push({ ...q, review: rv });
  });
  return { passed: passed.slice(0, count), failed };
}
