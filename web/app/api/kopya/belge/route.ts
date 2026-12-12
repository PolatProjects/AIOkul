// Öğretmen, dijital kopyasının bilgi bankasına belge ekler: dosya (PDF, Word, metin, fotoğraf) veya yapıştırılmış metin.
// Dosyanın kendisi saklanmaz; yalnızca çıkarılan metin kaydedilir.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { GATE_TEXT, aiGate, friendlyError } from "@/lib/ai";
import { SUBJECTS } from "@/lib/curriculum";
import { MAX_FILE, MAX_TEXT, aiTranscribe, kindOf, localText } from "@/lib/twin-ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const json = (b: unknown, status = 200) => Response.json(b, { status });

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);
  const fd = await req.formData().catch(() => null);
  if (!fd) return json({ error: "Form okunamadı." }, 400);

  const has = await asUser(uid, async (tx) => (await tx.query("select 1 from public.teacher_twins where teacher_id = $1", [uid])).rows.length > 0);
  if (!has) return json({ error: "Önce dijital kopyanızı kaydedin." }, 400);

  const subjectId = String(fd.get("ders") ?? "") || null;
  const subject = subjectId ? SUBJECTS.find((s) => s.id === subjectId) : null;
  if (subjectId && !subject) return json({ error: "Ders geçersiz." }, 400);
  const topicRaw = String(fd.get("konu") ?? "").trim();
  const topic = topicRaw && subject?.topics.includes(topicRaw) ? topicRaw : null;
  const file = fd.get("dosya");
  const pasted = String(fd.get("metin") ?? "").trim();
  let title = String(fd.get("baslik") ?? "").trim().slice(0, 160);

  let text = pasted;
  let fileName = "";
  let aiUsed = false;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE) return json({ error: "Dosya en fazla 15 MB olabilir." }, 400);
    const kind = kindOf(file.name, file.type);
    if (!kind) return json({ error: "Desteklenen dosyalar: PDF, Word (.docx), metin (.txt, .md) ve fotoğraf (JPG, PNG)." }, 400);
    fileName = file.name.slice(0, 200);
    const buf = Buffer.from(await file.arrayBuffer());
    try {
      text = kind === "resim" ? "" : await localText(kind, buf);
    } catch {
      return json({ error: "Dosya okunamadı. Bozuk ya da şifreli olabilir." }, 400);
    }
    if (text.replace(/\s/g, "").length < 50 && (kind === "pdf" || kind === "resim")) {
      // Taranmış PDF veya fotoğraf: öğretmenin AI anahtarıyla yazıya dökülür.
      const { gate, ctx } = await asUser(uid, (tx) => aiGate(tx, uid, { studentOnly: false }));
      if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);
      try {
        text = await aiTranscribe(uid, ctx, kind, buf, file.type);
        aiUsed = true;
      } catch (e) {
        return json({ error: friendlyError(e) }, 502);
      }
    }
    if (!title) title = file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 160);
  }
  text = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 20) return json({ error: "Belgeden metin çıkmadı. Bir dosya seçin veya metni yapıştırın." }, 400);
  if (title.length < 2) return json({ error: "Belgeye bir başlık verin." }, 400);
  const cut = text.length > MAX_TEXT;
  text = text.slice(0, MAX_TEXT);

  const id = await asUser(uid, async (tx) =>
    (
      await tx.query<{ id: string }>(
        "insert into public.twin_sources (teacher_id, title, subject_id, topic, file_name, content) values ($1, $2, $3, $4, $5, $6) returning id",
        [uid, title, subjectId, topic, fileName, text],
      )
    ).rows[0].id,
  );
  return json({ id, chars: text.length, cut, aiUsed });
}
