// Canlı kamera: tek bir kareyi inceler. Kare yalnızca Claude'a gönderilir, hiçbir yere kaydedilmez.
// Oturumun durumu (önceki gözlemler) tarayıcıda tutulur ve her istekte kısaca geri gönderilir.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { SUBJECTS, subjectsFor } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import { GATE_TEXT, pick, aiGate, friendlyError, recordUsage } from "@/lib/ai";
import { CAM_MODES, camPrompt, camSchema, type CamLook, type CamMode } from "@/lib/ai-camera";

export const dynamic = "force-dynamic";

const MAX_BYTES = 3 * 1024 * 1024;
const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);

  const form = await req.formData().catch(() => null);
  const file = form?.get("kare");
  const mode = (CAM_MODES as readonly string[]).includes(String(form?.get("mod"))) ? (String(form?.get("mod")) as CamMode) : "otomatik";
  const ask = String(form?.get("soru") ?? "").slice(0, 600);
  const subjectHint = String(form?.get("ders") ?? "");
  const history = String(form?.get("gecmis") ?? "").slice(0, 3000);
  const elapsed = Math.max(0, Math.min(36000, Number(form?.get("sure") ?? 0) || 0));
  if (!(file instanceof File) || file.type !== "image/jpeg") return json({ error: "Kamera karesi alınamadı." }, 400);
  if (file.size > MAX_BYTES) return json({ error: "Kare çok büyük." }, 400);

  const { gate, ctx, settings } = await asUser(uid, async (tx) => ({
    ...(await aiGate(tx, uid, { studentOnly: true, camera: true })),
    settings: await loadSettings(tx, uid),
  }));
  if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);

  const own = subjectsFor(settings.grade, settings.track);
  const ids = [...new Set([...own.map((s) => s.id), ...SUBJECTS.map((s) => s.id)])];
  const hint = SUBJECTS.find((s) => s.id === subjectHint);
  const text = [
    `Mod: ${mode}.${mode === "soru" ? ` Öğrencinin sorusu: "${ask}"` : ""}`,
    `Oturum süresi: ${Math.round(elapsed / 60)} dakika.`,
    hint ? `Öğrencinin seçtiği ders: ${hint.exam} ${hint.name} (${hint.id}).` : "Ders seçilmedi, kâğıttan anla.",
    history ? `Önceki gözlemlerin (eskiden yeniye):\n${history}` : "Bu oturumun ilk karesi.",
  ].join("\n");

  try {
    const msg = await ctx.client.beta.messages.create({
      ...pick(mode === "otomatik" ? "kamera_oto" : "kamera_soru"),
      max_tokens: 6000,
      thinking: { type: "adaptive" },
      // Otomatik bakışlar sık olduğu için düşük çaba; öğrenci soru sorunca daha dikkatli.
      output_config: { effort: mode === "otomatik" ? "low" : "medium", format: { type: "json_schema", schema: camSchema(ids) } },
      system: [{ type: "text", text: camPrompt(settings.grade), cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(await file.arrayBuffer()).toString("base64") } },
            { type: "text", text },
          ],
        },
      ],
    });
    await recordUsage(uid, ctx, "kamera", msg.model, msg.usage);
    if (msg.stop_reason === "refusal") return json({ error: "Bu kare incelenemedi." }, 422);
    if (msg.stop_reason === "max_tokens") return json({ error: "İnceleme yarıda kaldı. Kamerayı tek bir soruya yaklaştır." }, 422);
    const out = msg.content.find((b) => b.type === "text");
    if (!out || out.type !== "text") return json({ error: "Claude boş cevap verdi." }, 502);
    return json({ look: JSON.parse(out.text) as CamLook });
  } catch (e) {
    return json({ error: friendlyError(e) }, 502);
  }
}
