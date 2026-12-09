// AI öğretmen sohbeti: cevabı parça parça (akış) düz metin olarak döndürür.
// Sohbet veritabanına yazılmaz; geçmiş tarayıcıda tutulur ve her istekte gönderilir.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { FALLBACK, GATE_TEXT, MODEL, TEACHER_PROMPT, ai, aiGate, friendlyError, studentContext } from "@/lib/ai";

export const dynamic = "force-dynamic";

type Msg = { role: "user" | "assistant"; content: string };
const MAX_TURNS = 20;
const MAX_CHARS = 4000;

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return new Response("Giriş yapın.", { status: 401 });

  const body = (await req.json().catch(() => null)) as { messages?: Msg[] } | null;
  const messages = (body?.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages.at(-1)!.role !== "user") return new Response("Mesaj boş.", { status: 400 });

  const { gate, context } = await asUser(uid, async (tx) => {
    const gate = await aiGate(tx, uid, "ai_ogretmen");
    return { gate, context: gate === "ok" ? await studentContext(tx, uid) : "" };
  });
  if (gate !== "ok") return new Response(GATE_TEXT[gate], { status: 403 });

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = false;
      const sep = () => (sent ? "\n\n" : "");
      try {
        const s = ai().beta.messages.stream({
          ...FALLBACK,
          model: MODEL,
          max_tokens: 8000,
          thinking: { type: "adaptive" },
          output_config: { effort: "medium" },
          system: [
            { type: "text", text: TEACHER_PROMPT, cache_control: { type: "ephemeral" } },
            { type: "text", text: `Öğrenci hakkında bildiklerin:\n${context}` },
          ],
          messages,
        });
        for await (const ev of s) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            controller.enqueue(enc.encode(ev.delta.text));
            sent = true;
          }
        }
        const final = await s.finalMessage();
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
