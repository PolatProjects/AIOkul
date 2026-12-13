// AI öğretmen sohbeti: cevabı parça parça (akış) düz metin olarak döndürür.
// Sohbet veritabanına yazılmaz; geçmiş tarayıcıda tutulur ve her istekte gönderilir.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { BASE_PROMPT, GATE_TEXT, pick, aiGate, friendlyError, recordUsage, studentContext, teacherPrompt, type TeacherKey } from "@/lib/ai";
import { areasFor } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import { findLesson, lessonPrompt, loadLesson } from "@/lib/lesson";
import { loadTwin, twinChatPrompt, type Twin } from "@/lib/twin";
import { knowledgeMaterial, knowledgeRules, loadKnowledge } from "@/lib/twin-knowledge";
import { subjectName, subjectsFor } from "@/lib/curriculum";

export const dynamic = "force-dynamic";

type Msg = { role: "user" | "assistant"; content: string };
const MAX_TURNS = 20;
const MAX_CHARS = 4000;

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return new Response("Giriş yapın.", { status: 401 });

  const body = (await req.json().catch(() => null)) as { teacher?: string; twin?: string; messages?: Msg[]; lesson?: { subject?: string; topic?: string } } | null;
  const messages = (body?.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages.at(-1)!.role !== "user") return new Response("Mesaj boş.", { status: 400 });

  const { gate, ctx, context, settings } = await asUser(uid, async (tx) => {
    const g = await aiGate(tx, uid, { studentOnly: !body?.twin });
    return { ...g, settings: await loadSettings(tx, uid), context: g.gate === "ok" ? await studentContext(tx, uid) : "" };
  });
  if (gate !== "ok" || !ctx) return new Response(GATE_TEXT[gate as Exclude<typeof gate, "ok">], { status: 403 });

  // Öğrenci yalnızca kendi sınıfının ders öğretmenleriyle ve çalışma koçuyla konuşur.
  const keys: TeacherKey[] = [...areasFor(settings.grade, settings.track), "koc"];
  // Dijital kopya: öğretmenin paketini almış öğrenci (veya öğretmenin kendisi) konuşabilir.
  let twin: Twin | null = null;
  if (body?.twin) {
    const ok = await asUser(uid, async (tx) => (await tx.query<{ ok: boolean }>("select public.has_twin_access($1) as ok", [body.twin])).rows[0]?.ok);
    twin = ok ? await loadTwin(String(body.twin)) : null;
    if (!twin || (!twin.published && twin.teacher_id !== uid)) return new Response("Bu dijital öğretmene erişimin yok.", { status: 403 });
  }
  const teacher = twin ? (subjectsFor(settings.grade, settings.track).find((x) => x.id === body?.lesson?.subject)?.area ?? "koc") : keys.find((k) => k === body?.teacher);
  if (!teacher) return new Response("Öğretmen seçin.", { status: 400 });

  // Ders modu: konu öğrencinin sınıfında ve bu öğretmenin alanında olmalı.
  let lessonText = "";
  if (body?.lesson) {
    const found = findLesson(settings.grade, settings.track, teacher, body.lesson.subject, body.lesson.topic);
    if (!found) return new Response("Bu konu bu öğretmenin dersi değil.", { status: 400 });
    lessonText = lessonPrompt(await asUser(uid, (tx) => loadLesson(tx, uid, found.subject, found.topic)));
  }

  // Kopya: öğretmenin bilgi bankasından bu soruyla ilgili bölümler (öğretmenin çizgisi).
  // Kurallar sistem talimatında (önbelleğe girer), soruya göre seçilen materyal son mesajın başında.
  let knowledge = "";
  let material = "";
  if (twin) {
    const k = await loadKnowledge(twin.teacher_id);
    const kopts = { subject: body?.lesson?.subject, topic: body?.lesson?.topic };
    const lastUser = messages.filter((m) => m.role === "user").slice(-2).map((m) => m.content).join("\n");
    knowledge = knowledgeRules(k, twin.strict, kopts);
    material = knowledgeMaterial(k, lastUser, kopts);
  }
  const last = messages.length - 1;
  const apiMessages = messages.map((m, i) =>
    i === last && material
      ? { role: m.role, content: [{ type: "text" as const, text: `<ogretmen_materyali>\n${material}\n</ogretmen_materyali>` }, { type: "text" as const, text: m.content }] }
      : m,
  );

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = false;
      const sep = () => (sent ? "\n\n" : "");
      try {
        const s = ctx.client.beta.messages.stream({
          ...pick("sohbet"),
          max_tokens: 8000,
          thinking: { type: "adaptive" },
          output_config: { effort: "medium" },
          // Otomatik önbellek: konuşma uzadıkça önceki mesajlar ucuz "önbellekten okuma" fiyatına iner.
          cache_control: { type: "ephemeral" },
          system: [
            { type: "text", text: BASE_PROMPT },
            twin
              ? { type: "text", text: twinChatPrompt(twin, settings.grade, twin.subjects.map(subjectName).join(", ")), cache_control: { type: "ephemeral" } }
              : { type: "text", text: teacherPrompt(teacher, settings.grade, keys), cache_control: { type: "ephemeral" } },
            { type: "text", text: `Öğrenci hakkında bildiklerin:\n${context}` },
            ...(knowledge ? [{ type: "text" as const, text: knowledge }] : []),
            ...(lessonText ? [{ type: "text" as const, text: lessonText }] : []),
          ],
          messages: apiMessages,
        });
        for await (const ev of s) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            controller.enqueue(enc.encode(ev.delta.text));
            sent = true;
          }
        }
        const final = await s.finalMessage();
        await recordUsage(uid, ctx, twin ? "kopya" : "sohbet", final.model, final.usage);
        if (final.stop_reason === "refusal") {
          controller.enqueue(enc.encode(sep() + "Bu soruya cevap veremiyorum. Soruyu başka şekilde sorar mısın?"));
        } else if (final.stop_reason === "max_tokens") {
          controller.enqueue(enc.encode(sep() + "(Cevap uzun olduğu için kesildi. “Devam et” yazabilirsin.)"));
        }
      } catch (e) {
        controller.enqueue(enc.encode(`${sep()}⚠ ${friendlyError(e)}`));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
