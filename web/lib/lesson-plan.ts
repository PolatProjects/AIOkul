// Sesli anlatım + dijital tahta için ders planı: üretim, bağımsız AI denetimi ve saklama.
// Plan konu başına bir kez üretilir; aynı plan tüm öğrencilere oynatılır (maliyet ve tutarlılık).
import { asService, type Tx } from "./db";
import { FALLBACK, MODEL, pedagogy, recordUsage, type AiCtx } from "./ai";
import { subjectInfo } from "./ai-questions";
import { SUBJECTS } from "./curriculum";

export type BoardItem = { type: "baslik" | "metin" | "formul" | "madde" | "vurgu"; text: string };
export type PlanStep = {
  kind: "anlatim" | "ornek" | "soru" | "ozet";
  say: string;
  board: BoardItem[];
  cizim: string;
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
};
export type PlanContent = { title: string; goals: string[]; steps: PlanStep[] };
export type LessonPlan = { id: string; subject_id: string; topic: string; version: number; content: PlanContent; created_at: string };

const STEP = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["anlatim", "ornek", "soru", "ozet"] },
    say: { type: "string", description: "Öğretmenin sesli söyleyeceği metin" },
    board: {
      type: "array",
      items: {
        type: "object",
        properties: { type: { type: "string", enum: ["baslik", "metin", "formul", "madde", "vurgu"] }, text: { type: "string" } },
        required: ["type", "text"],
        additionalProperties: false,
      },
    },
    cizim: { type: "string", description: "Gerekirse basit SVG çizim, yoksa boş" },
    question: { type: "string" },
    choices: { type: "array", items: { type: "string" } },
    answer: { type: "integer" },
    explanation: { type: "string" },
  },
  required: ["kind", "say", "board", "cizim", "question", "choices", "answer", "explanation"],
  additionalProperties: false,
};
const PLAN_SCHEMA = {
  type: "object",
  properties: { title: { type: "string" }, goals: { type: "array", items: { type: "string" } }, steps: { type: "array", items: STEP } },
  required: ["title", "goals", "steps"],
  additionalProperties: false,
};
const REVIEW_SCHEMA = {
  type: "object",
  properties: {
    solved: { type: "array", items: { type: "object", properties: { step: { type: "integer" }, answer: { type: "integer" } }, required: ["step", "answer"], additionalProperties: false } },
    factual_ok: { type: "boolean" },
    in_curriculum: { type: "boolean" },
    level_ok: { type: "boolean" },
    faithful: { type: "boolean" },
    issues: { type: "string" },
  },
  required: ["solved", "factual_ok", "in_curriculum", "level_ok", "faithful", "issues"],
  additionalProperties: false,
};

const textOf = (msg: { content: { type: string }[] }) => (msg.content.find((x) => x.type === "text") as { text: string } | undefined)?.text ?? "";

/** Tahtadaki çizim yalnızca basit SVG olabilir; betik, bağlantı ve olay öznitelikleri reddedilir. */
export function safeSvg(s: string): string {
  const v = (s ?? "").trim();
  if (!v.startsWith("<svg") || !v.endsWith("</svg>") || v.length > 8000) return "";
  if (/<script|<foreignObject|<iframe|<image|href\s*=|\son[a-z]+\s*=|javascript:|url\(/i.test(v)) return "";
  return v;
}

function clean(c: PlanContent, n: number): PlanContent {
  return {
    title: String(c.title ?? "").slice(0, 200),
    goals: (c.goals ?? []).map((g) => String(g).slice(0, 300)).slice(0, 6),
    steps: (c.steps ?? [])
      .filter((s) => s && typeof s.say === "string" && s.say.trim())
      .slice(0, 30)
      .map((s) => {
        const isQ = s.kind === "soru" && s.question?.trim() && s.choices?.length === n && s.answer >= 0 && s.answer < n;
        return {
          kind: isQ ? "soru" : s.kind === "soru" ? "anlatim" : s.kind,
          say: s.say.slice(0, 2500),
          board: (s.board ?? []).slice(0, 12).map((b) => ({ type: b.type, text: String(b.text ?? "").slice(0, 600) })),
          cizim: safeSvg(s.cizim),
          question: isQ ? s.question.slice(0, 1000) : "",
          choices: isQ ? s.choices.map((x) => String(x).slice(0, 300)) : [],
          answer: isQ ? s.answer : -1,
          explanation: isQ ? String(s.explanation ?? "").slice(0, 1500) : "",
        } as PlanStep;
      }),
  };
}

function genPrompt(subjectId: string, topic: string, persona?: string) {
  const s = subjectInfo(subjectId);
  const subj = SUBJECTS.find((x) => x.id === subjectId)!;
  const grade = Math.min(...subj.grades);
  return `Sen ${s.level} öğrencilerine ders anlatan deneyimli bir ${s.name} öğretmenisin. "${topic}" konusunun 10-15 dakikalık sesli dersini, bir dijital tahta üzerinde anlatacak şekilde hazırla.
Kapsam: ${s.scope}. Bu dersin konu sırası: ${s.topics.join(", ")}. Yalnızca bu konuyu anlat; önceki konulardan gerekeni bir cümleyle hatırlat, sonraki konulara geçme.

Dil:
${pedagogy(grade)}

Ders 12-16 adımdan oluşsun. Sıra:
1. Isınma: konuya bağlanan bir günlük hayat örneği veya kısa bir merak sorusu (kind "anlatim").
2. Anlatım: konuyu küçük parçalara böl; her parça bir adım (kind "anlatim"). Kuralları ve tanımları tahtaya yaz.
3. Örnekler: en az 2 çözümlü örnek (kind "ornek"); çözümü tahtada adım adım göster, sık yapılan hatayı söyle.
4. Kontrol: 3 soru (kind "soru"), kolaydan zora; anlatımın arasına da yerleştirilebilir. Her soru tam ${s.n} şıklı, tek doğru cevaplı; answer doğru şıkkın 0'dan başlayan sırası; explanation doğru cevaba nasıl ulaşıldığını kısaca anlatsın.
5. Özet (kind "ozet"): 3-4 maddede toparla ve sıradaki konuyu söyle.

Her adımda:
- say: öğretmenin sesli söyleyeceği, konuşma dilinde, sıcak ve net metin (60-150 kelime). Sesli okunacağı için formülleri okunuşuyla yaz (örn. "iki üssü üç"), sembol, emoji, madde işareti kullanma. Tahtaya bakmasını isteyebilirsin ("tahtaya bak").
- board: o adımda tahtaya yazılanlar (1-6 öğe). baslik: kısa başlık; metin: kısa açıklama; formul: işlem/formül düz metin (2^3 = 8, √16 = 4, a/b gibi; LaTeX yok); madde: liste satırı; vurgu: dikkat edilecek kural veya sık hata.
- cizim: yalnızca şekil gerçekten gerekiyorsa (geometri, sayı doğrusu, grafik, basit şema) 320x200 boyutlu, sade, siyah çizgili bir SVG; içinde metin Türkçe; betik, bağlantı, resim kullanma. Gerekmiyorsa "".
- Soru olmayan adımlarda question "", choices [], answer -1, explanation "".
Bilgi doğru olmalı; emin olmadığın bilgiyi yazma.${persona ? `

${persona}` : ""}`;
}

async function generate(uid: string, ctx: AiCtx, subjectId: string, topic: string, fix?: string, persona?: string): Promise<PlanContent> {
  const stream = ctx.client.beta.messages.stream({
    ...FALLBACK,
    model: MODEL,
    max_tokens: 32000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema: PLAN_SCHEMA } },
    system: genPrompt(subjectId, topic, persona),
    messages: [{ role: "user", content: fix ? `Dersi hazırla. Önceki taslakta denetçi şu sorunları buldu, bunları düzelt:\n${fix}` : "Dersi hazırla." }],
  });
  const msg = await stream.finalMessage();
  await recordUsage(uid, ctx, persona ? "kopya" : "ders", msg.model, msg.usage);
  if (msg.stop_reason !== "end_turn") throw new Error("Ders planı tamamlanamadı.");
  return clean(JSON.parse(textOf(msg)) as PlanContent, subjectInfo(subjectId).n);
}

async function review(uid: string, ctx: AiCtx, subjectId: string, topic: string, c: PlanContent, material?: string) {
  const s = subjectInfo(subjectId);
  const body = c.steps
    .map((st, i) =>
      `#${i} [${st.kind}]\nSÖZ: ${st.say}\nTAHTA: ${st.board.map((b) => `${b.type}: ${b.text}`).join(" | ")}` +
      (st.kind === "soru" ? `\nSORU: ${st.question}\n${st.choices.map((ch, j) => `${j}) ${ch}`).join("\n")}` : ""),
    )
    .join("\n\n");
  const stream = ctx.client.beta.messages.stream({
    ...FALLBACK,
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema: REVIEW_SCHEMA } },
    system: `Sen ders içeriği denetleme kurulunda titiz bir ${s.name} öğretmenisin. "${topic}" konusundaki bir ders planını denetliyorsun.
1. "soru" adımlarının her birini kendin çöz; adım numarasını ve doğru şıkkın 0'dan başlayan indeksini solved'a yaz (cevap anahtarı sende yok).
2. Anlatımda ve tahtada bilgi hatası yoksa factual_ok = true.
3. İçerik ${s.scope} içinde ve konuyla ilgiliyse in_curriculum = true.
4. Dil ve zorluk ${s.level} seviyesine uygunsa level_ok = true.
5. ${material ? "Ders, aşağıdaki ÖĞRETMEN MATERYALİne sadıksa (materyalde olmayan yöntem, kısayol veya bilgi eklenmemiş, öğretmenin çözüm yolu izlenmişse) faithful = true." : "faithful = true yaz."}
6. Bulduğun her sorunu adım numarasıyla issues alanına kısaca yaz; sorun yoksa "".${material ? `\n\nÖĞRETMEN MATERYALİ:\n"""\n${material}\n"""` : ""}`,
    messages: [{ role: "user", content: body }],
  });
  const msg = await stream.finalMessage();
  await recordUsage(uid, ctx, "ders", msg.model, msg.usage);
  if (msg.stop_reason !== "end_turn") throw new Error("Ders planı denetlenemedi.");
  const r = JSON.parse(textOf(msg)) as { solved: { step: number; answer: number }[]; factual_ok: boolean; in_curriculum: boolean; level_ok: boolean; faithful: boolean; issues: string };
  const wrong = c.steps
    .map((st, i) => ({ st, i }))
    .filter(({ st }) => st.kind === "soru")
    .filter(({ st, i }) => r.solved.find((x) => x.step === i)?.answer !== st.answer)
    .map(({ i }) => `#${i}: denetçi farklı cevap buldu veya soru tek doğru cevaplı değil`);
  if (r.faithful === false) wrong.push("Ders öğretmenin materyalinin dışına çıkıyor (materyalde olmayan yöntem veya bilgi var).");
  const ok = r.factual_ok && r.in_curriculum && r.level_ok && r.faithful !== false && !wrong.length && c.steps.filter((x) => x.kind === "soru").length >= 2;
  return { ok, issues: [r.issues, ...wrong].filter(Boolean).join("\n") };
}

export async function latestPlan(tx: Tx, subjectId: string, topic: string): Promise<LessonPlan | null> {
  const r = await tx.query<LessonPlan>(
    "select id, subject_id, topic, version, content, created_at::text from public.lesson_plans where subject_id = $1 and topic = $2 order by version desc limit 1",
    [subjectId, topic],
  );
  return r.rows[0] ?? null;
}

/** Konunun ders planını üretir, denetler (gerekirse bir kez düzelttirir) ve saklar. */
export async function createPlan(uid: string, ctx: AiCtx, subjectId: string, topic: string): Promise<string> {
  let content = await generate(uid, ctx, subjectId, topic);
  let rev = await review(uid, ctx, subjectId, topic, content);
  if (!rev.ok) {
    content = await generate(uid, ctx, subjectId, topic, rev.issues);
    rev = await review(uid, ctx, subjectId, topic, content);
  }
  if (!rev.ok) throw new Error("Ders planı AI denetiminden geçemedi. Biraz sonra tekrar dene.");
  return asService(async (tx) => {
    const ins = await tx.query<{ id: string }>(
      `insert into public.lesson_plans (subject_id, topic, version, content, ai_review, created_by)
       values ($1, $2, coalesce((select max(version) from public.lesson_plans where subject_id = $1 and topic = $2), 0) + 1, $3, $4, $5)
       on conflict do nothing returning id`,
      [subjectId, topic, JSON.stringify(content), rev.issues || "Denetimden geçti.", uid],
    );
    return ins.rows[0]?.id ?? (await latestPlan(tx, subjectId, topic))!.id;
  });
}

/** Öğretmenin dijital kopyasının üslubuyla ders planı: aynı denetimden geçer, öğretmen onaylayana kadar taslak kalır. */
export async function createTwinPlan(uid: string, ctx: AiCtx, teacherId: string, persona: string, subjectId: string, topic: string, material?: string): Promise<string> {
  let content = await generate(uid, ctx, subjectId, topic, undefined, persona);
  let rev = await review(uid, ctx, subjectId, topic, content, material);
  if (!rev.ok) {
    content = await generate(uid, ctx, subjectId, topic, rev.issues, persona);
    rev = await review(uid, ctx, subjectId, topic, content, material);
  }
  if (!rev.ok) throw new Error("Ders planı AI denetiminden geçemedi. Biraz sonra tekrar dene.");
  return asService(async (tx) => {
    const r = await tx.query<{ id: string }>(
      `insert into public.twin_lessons (teacher_id, subject_id, topic, content, ai_review, status)
       values ($1, $2, $3, $4, $5, 'taslak')
       on conflict (teacher_id, subject_id, topic) do update set content = excluded.content, ai_review = excluded.ai_review,
         status = 'taslak', created_at = now(), published_at = null
       returning id`,
      [teacherId, subjectId, topic, JSON.stringify(content), rev.issues || "Denetimden geçti."],
    );
    return r.rows[0].id;
  });
}
