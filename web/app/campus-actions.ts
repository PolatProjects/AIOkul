"use server";
// Dünya kampüsü: oda açma, çalışma salonunda varlık, etkinliğe katılım, rapor, "işime yaradı", moderasyon.
import { revalidatePath } from "next/cache";
import { asService, asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { moderate } from "@/lib/moderation";
import { SUBJECTS } from "@/lib/curriculum";
import type { FormState } from "./actions";

const BANDS = ["ilkokul", "ortaokul", "lise"];

/** Öğrenci tartışma odası açar (kendi kademesinde); öğretmen ve moderatör etkinlik düzenler. */
export async function createRoom(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const kind = String(fd.get("tur") ?? "tartisma");
  const title = String(fd.get("baslik") ?? "").trim().slice(0, 120);
  const description = String(fd.get("aciklama") ?? "").trim().slice(0, 1000);
  const subject = SUBJECTS.some((s) => s.id === fd.get("ders")) ? String(fd.get("ders")) : null;
  if (title.length < 3) return { error: "Başlık yazın." };
  if (!["tartisma", "calisma", "etkinlik"].includes(kind)) return { error: "Geçersiz oda türü." };
  const who = await asUser(uid, async (tx) => {
    const r = (
      await tx.query<{ student: boolean; band: string; can: boolean; teacher: boolean; mod: boolean; today: number }>(
        `select exists (select 1 from public.memberships where user_id = $1 and role = 'ogrenci' and active) as student,
                public.campus_band($1) as band, public.campus_can(public.campus_band($1)) as can,
                exists (select 1 from public.teacher_profiles where user_id = $1 and published) as teacher,
                public.campus_mod() as mod,
                (select count(*)::int from public.campus_rooms where host_id = $1 and created_at > now() - interval '1 day') as today`,
        [uid],
      )
    ).rows[0];
    return r;
  });
  if (who.today >= 3) return { error: "Bugün en fazla 3 oda açabilirsin." };
  let band = who.band;
  let startsAt: string | null = null;
  let minutes: number | null = null;
  if (kind === "etkinlik") {
    if (!who.teacher && !who.mod) return { error: "Etkinlikleri öğretmenler ve kampüs ekibi düzenler." };
    band = String(fd.get("kademe") ?? "");
    if (!BANDS.includes(band)) return { error: "Kademe seçin." };
    const t = String(fd.get("zaman") ?? "");
    const tz = String(fd.get("tz") ?? "+03:00");
    const d = new Date(`${t}:00${/^[+-]\d{2}:\d{2}$/.test(tz) ? tz : "+03:00"}`);
    if (!t || Number.isNaN(d.getTime()) || d.getTime() < Date.now()) return { error: "Etkinlik için ileri bir tarih ve saat seçin." };
    startsAt = d.toISOString();
    minutes = Math.max(15, Math.min(240, Math.round(Number(fd.get("sure") ?? 60)) || 60));
  } else if (!who.student || !who.can) {
    return { error: "Oda açmak için kampüse erişimin olmalı." };
  }
  const mod = await moderate(uid, `${title}\n${description}`, { title: "Yeni oda", kind });
  if (mod.status !== "yayinda") return { error: mod.reason || "Başlık kampüs kurallarına uymuyor." };
  const id = await asService(async (tx) =>
    (
      await tx.query<{ id: string }>(
        `insert into public.campus_rooms (kind, band, title, description, subject_id, starts_at, minutes, host_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [kind, band, title, description, subject, startsAt, minutes, uid],
      )
    ).rows[0].id,
  );
  revalidatePath("/kampus");
  return { ok: `Oda açıldı.|${id}` };
}

export async function heartbeat(room: string, focus: string): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) =>
    tx.query(
      `insert into public.campus_presence (room_id, user_id, focus, last_seen) values ($1, $2, $3, now())
       on conflict (room_id, user_id) do update set focus = excluded.focus, last_seen = now()`,
      [room, uid, focus.trim().slice(0, 120)],
    ),
  ).catch(() => {});
}

export async function leaveRoom(room: string): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("delete from public.campus_presence where room_id = $1 and user_id = $2", [room, uid]));
  revalidatePath(`/kampus/${room}`);
}

export async function rsvp(room: string, join: boolean): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) =>
    join
      ? tx.query("insert into public.campus_rsvps (room_id, user_id) values ($1, $2) on conflict do nothing", [room, uid])
      : tx.query("delete from public.campus_rsvps where room_id = $1 and user_id = $2", [room, uid]),
  );
  revalidatePath(`/kampus/${room}`);
}

export async function reportPost(post: string, reason: string): Promise<string> {
  const uid = await requireUser();
  const r = ["reklam", "flort", "kisisel_bilgi", "zorbalik", "konu_disi", "diger"].includes(reason) ? reason : "diger";
  try {
    await asUser(uid, (tx) => tx.query("insert into public.campus_reports (post_id, reporter_id, reason) values ($1, $2, $3) on conflict do nothing", [post, uid, r]));
    // Üç farklı rapor alan mesaj moderatör bakana kadar gizlenir.
    await asService((tx) =>
      tx.query(
        `update public.campus_posts set status = 'incelemede', mod_reason = 'Raporlandı'
         where id = $1 and status = 'yayinda' and (select count(*) from public.campus_reports where post_id = $1 and not resolved) >= 3`,
        [post],
      ),
    );
  } catch {
    return "Raporlanamadı.";
  }
  return "Teşekkürler, kampüs ekibine iletildi.";
}

export async function markHelpful(post: string, room: string): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("insert into public.campus_helpful (post_id, user_id) values ($1, $2) on conflict do nothing", [post, uid])).catch(() => {});
  revalidatePath(`/kampus/${room}`);
}

export async function moderatePost(post: string, hide: boolean): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("select public.campus_moderate($1, $2, $3)", [post, hide, hide ? "Moderatör gizledi" : ""]));
  revalidatePath("/kampus/moderasyon");
}
