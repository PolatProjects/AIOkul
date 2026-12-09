"use server";

import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import type { FormState } from "./actions";

export async function bookSlot(slotId: string, note: string): Promise<string | null> {
  const uid = await requireUser();
  try {
    await asUser(uid, (tx) => tx.query("select public.book_slot($1, $2)", [slotId, note.slice(0, 500)]));
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return /boş değil/.test(m) ? "Bu saat az önce doldu, başka bir saat seçin." : "Rezervasyon yapılamadı.";
  }
  revalidatePath("/ozel-ders");
  revalidatePath("/bugun");
  return null;
}

export async function saveTeacherProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const name = String(fd.get("ad") ?? "").trim();
  if (!name) return { error: "Görünen adınızı yazın." };
  const subjects = fd.getAll("dersler").map(String).filter((s) => SUBJECTS.some((x) => x.id === s));
  const hourly = Math.max(0, Math.round(Number(String(fd.get("ucret") ?? "0").replace(",", ".")) * 100) || 0);
  await asUser(uid, (tx) =>
    tx.query(
      `insert into public.teacher_profiles (user_id, display_name, headline, bio, subjects, hourly_kurus, city, online, in_person, published)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (user_id) do update set display_name = excluded.display_name, headline = excluded.headline, bio = excluded.bio,
         subjects = excluded.subjects, hourly_kurus = excluded.hourly_kurus, city = excluded.city, online = excluded.online,
         in_person = excluded.in_person, published = excluded.published`,
      [uid, name, String(fd.get("baslik") ?? "").trim(), String(fd.get("bio") ?? "").trim(), subjects, hourly,
       String(fd.get("sehir") ?? "").trim(), fd.get("online") === "on", fd.get("yuzyuze") === "on", fd.get("yayinda") === "on"],
    ),
  );
  revalidatePath("/ogretmenlik");
  return { ok: "Profil kaydedildi." };
}

export async function addSlots(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const date = String(fd.get("tarih") ?? "");
  const times = String(fd.get("saatler") ?? "").split(/[,\s]+/).filter(Boolean);
  const minutes = Math.min(240, Math.max(15, Number(fd.get("sure") ?? 60)));
  const mode = fd.get("sekil") === "yuz_yuze" ? "yuz_yuze" : "online";
  const price = Math.max(0, Math.round(Number(String(fd.get("fiyat") ?? "0").replace(",", ".")) * 100) || 0);
  const tz = String(fd.get("tz") ?? "+03:00");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !times.length || !times.every((t) => /^\d{1,2}:\d{2}$/.test(t))) {
    return { error: "Tarih seçin ve saatleri 17:00, 19:00 gibi yazın." };
  }
  if (!/^[+-]\d{2}:\d{2}$/.test(tz)) return { error: "Saat dilimi okunamadı." };
  try {
    await asUser(uid, async (tx) => {
      for (const t of times) {
        await tx.query(
          "insert into public.lesson_slots (teacher_id, starts_at, minutes, mode, price_kurus) values ($1, $2::timestamptz, $3, $4, $5)",
          [uid, `${date}T${t.padStart(5, "0")}:00${tz}`, minutes, mode, price],
        );
      }
    });
  } catch {
    return { error: "Saatler eklenemedi." };
  }
  revalidatePath("/ogretmenlik");
  return { ok: `${times.length} ders saati eklendi.` };
}

export async function deleteSlot(id: string) {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("delete from public.lesson_slots where id = $1 and student_id is null", [id]));
  revalidatePath("/ogretmenlik");
}
