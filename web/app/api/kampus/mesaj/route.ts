// Kampüs mesajı: yetki ve hız sınırı, denetim (kural + AI), sonra sunucudan yazma. Doğrudan tabloya yazma yoktur.
import { asService, asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { moderate } from "@/lib/moderation";

export const dynamic = "force-dynamic";

const json = (b: unknown, status = 200) => Response.json(b, { status });
const hits = new Map<string, number[]>();
function allow(uid: string) {
  const now = Date.now();
  const list = (hits.get(uid) ?? []).filter((t) => now - t < 60_000);
  if (list.length >= 6) return false;
  list.push(now);
  hits.set(uid, list);
  return true;
}

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);
  const b = (await req.json().catch(() => null)) as { room?: string; body?: string; parent?: string; kind?: string } | null;
  const body = String(b?.body ?? "").trim().replace(/\n{3,}/g, "\n\n");
  if (body.length < 2) return json({ error: "Mesaj boş." }, 400);
  if (body.length > 2000) return json({ error: "Mesaj en fazla 2000 karakter olabilir." }, 400);

  // Odayı kullanıcının kendi yetkisiyle oku: göremediği odaya yazamaz.
  const room = await asUser(uid, async (tx) => {
    const r = (
      await tx.query<{ id: string; kind: string; title: string; status: string; host_id: string | null; can: boolean }>(
        "select id, kind, title, status, host_id, public.campus_can(band) as can from public.campus_rooms where id = $1",
        [b?.room],
      )
    ).rows[0];
    const parent = b?.parent
      ? (await tx.query<{ id: string }>("select id from public.campus_posts where id = $1 and room_id = $2 and parent_id is null and status = 'yayinda'", [b.parent, b?.room])).rows[0]
      : null;
    return r ? { ...r, parentOk: !b?.parent || Boolean(parent) } : null;
  });
  if (!room || !(room.can || room.host_id === uid)) return json({ error: "Bu odaya yazamazsın." }, 403);
  if (room.status !== "acik") return json({ error: "Oda kapalı." }, 400);
  if (room.kind === "calisma") return json({ error: "Çalışma salonunda yazışma yok; sessizce birlikte çalışılır." }, 400);
  if (!room.parentOk) return json({ error: "Cevap verilen soru bulunamadı." }, 400);
  if (!allow(uid)) return json({ error: "Çok hızlı yazıyorsun; biraz bekle." }, 429);

  const mod = await moderate(uid, body, room);
  if (mod.status === "red") return json({ error: mod.reason, rejected: true }, 422);
  const kind = b?.parent ? "cevap" : b?.kind === "soru" ? "soru" : "mesaj";
  const id = await asService(async (tx) =>
    (
      await tx.query<{ id: string }>(
        `insert into public.campus_posts (room_id, author_id, parent_id, kind, body, status, mod_reason) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [room.id, uid, b?.parent || null, kind, body, mod.status, mod.reason],
      )
    ).rows[0].id,
  );
  return json({ id, status: mod.status, note: mod.reason });
}
