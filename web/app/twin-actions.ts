"use server";
// Dijital kopya, öğretmen paketleri ve yorumlar.
import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import type { FormState } from "./actions";

const txt = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

export async function saveTwin(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const name = txt(fd, "ad", 80);
  if (name.length < 2) return { error: "Kopyanıza bir ad verin (örn. “Selin Hoca (AI)”)." };
  const consent = fd.get("onay") === "on";
  const published = fd.get("yayinda") === "on";
  const strict = fd.get("siki") === "on";
  if (published && !consent) return { error: "Yayına almak için, kopyanın sizin adınızla ve üslubunuzla konuşmasına onay vermelisiniz." };
  try {
    await asUser(uid, async (tx) => {
      const has = (await tx.query("select 1 from public.teacher_profiles where user_id = $1", [uid])).rows.length;
      if (!has) throw new Error("profil");
      await tx.query(
        `insert into public.teacher_twins (teacher_id, name, style, phrases, samples, rules, published, consent_at, updated_at, strict)
         values ($1, $2, $3, $4, $5, $6, $7, case when $8 then now() end, now(), $9)
         on conflict (teacher_id) do update set name = excluded.name, style = excluded.style, phrases = excluded.phrases,
           samples = excluded.samples, rules = excluded.rules, published = excluded.published, strict = excluded.strict,
           consent_at = case when $8 then coalesce(teacher_twins.consent_at, now()) end, updated_at = now()`,
        [uid, name, txt(fd, "uslup", 3000), txt(fd, "ifadeler", 1500), txt(fd, "ornekler", 8000), txt(fd, "kurallar", 1500), published, consent, strict],
      );
    });
  } catch (e) {
    return { error: e instanceof Error && e.message === "profil" ? "Önce öğretmen profilinizi kaydedin." : "Kaydedilemedi." };
  }
  revalidatePath("/ogretmenlik");
  return { ok: published ? "Kopyanız kaydedildi ve paket alan öğrencilere açık." : "Kopyanız kaydedildi (yayında değil)." };
}

export async function setTwinLesson(id: string, status: "yayinda" | "geri_cekildi" | "sil"): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) =>
    status === "sil"
      ? tx.query("delete from public.twin_lessons where id = $1 and teacher_id = $2", [id, uid])
      : tx.query(
          "update public.twin_lessons set status = $2, published_at = case when $2 = 'yayinda' then now() end where id = $1 and teacher_id = $3",
          [id, status, uid],
        ),
  );
  revalidatePath("/ogretmenlik");
}

/** "Başlık | https://..." satırları; yalnızca https bağlantıları. */
function parseVideos(raw: string) {
  return raw
    .split("\n")
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter(([t, u]) => t && u && /^https:\/\/[^\s]+$/.test(u))
    .slice(0, 30)
    .map(([title, url]) => ({ title: title.slice(0, 120), url: url.slice(0, 500) }));
}

export async function savePackage(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const title = txt(fd, "baslik", 120);
  if (title.length < 3) return { error: "Paket adı yazın." };
  const price = Math.max(0, Math.round(Number(String(fd.get("ucret") ?? "0").replace(",", ".")) * 100) || 0);
  const live = Math.max(0, Math.min(1200, Math.round(Number(fd.get("canli") ?? 0)) || 0));
  try {
    await asUser(uid, (tx) =>
      tx.query(
        `insert into public.teacher_packages (teacher_id, title, description, price_kurus, twin_access, live_minutes, videos, published)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [uid, title, txt(fd, "aciklama", 2000), price, fd.get("kopya") === "on", live, JSON.stringify(parseVideos(String(fd.get("videolar") ?? ""))), fd.get("yayinda") === "on"],
      ),
    );
  } catch {
    return { error: "Paket kaydedilemedi. Önce öğretmen profilinizi kaydedin." };
  }
  revalidatePath("/ogretmenlik");
  return { ok: "Paket eklendi." };
}

export async function setPackagePublished(id: string, published: boolean): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("update public.teacher_packages set published = $2 where id = $1 and teacher_id = $3", [id, published, uid]));
  revalidatePath("/ogretmenlik");
}

export async function buyPackage(id: string): Promise<string | null> {
  const uid = await requireUser();
  try {
    await asUser(uid, (tx) => tx.query("select public.buy_package($1)", [id]));
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return /zaten etkin/.test(m) ? "Bu paket zaten etkin." : /Kendi/.test(m) ? "Kendi paketinizi alamazsınız." : "Satın alınamadı.";
  }
  revalidatePath("/ozel-ders");
  revalidatePath("/kopya");
  return null;
}

export async function saveReview(teacherId: string, rating: number, comment: string): Promise<string | null> {
  const uid = await requireUser();
  const r = Math.max(1, Math.min(5, Math.round(rating)));
  try {
    await asUser(uid, (tx) =>
      tx.query(
        `insert into public.teacher_reviews (teacher_id, student_id, rating, comment) values ($1, $2, $3, $4)
         on conflict (teacher_id, student_id) do update set rating = excluded.rating, comment = excluded.comment, created_at = now()`,
        [teacherId, uid, r, comment.trim().slice(0, 1000)],
      ),
    );
  } catch {
    return "Yorum yalnızca bu öğretmenden ders veya paket aldıysan yazılabilir.";
  }
  revalidatePath(`/kopya/${teacherId}`);
  revalidatePath("/ozel-ders");
  return null;
}

// Bilgi bankası: belge silme, elle soru ekleme, soru silme ve cevap anahtarı.
export async function deleteSource(id: string): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("delete from public.twin_sources where id = $1 and teacher_id = $2", [id, uid]));
  revalidatePath("/ogretmenlik");
}

export async function addQuestion(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const stem = txt(fd, "soru", 4000);
  if (stem.length < 5) return { error: "Soru metnini yazın." };
  const choices = String(fd.get("siklar") ?? "")
    .split("\n")
    .map((x) => x.replace(/^\s*[A-Fa-f][\).:-]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((x) => x.slice(0, 500));
  if (choices.length === 1) return { error: "En az iki şık yazın ya da şık alanını boş bırakın (açık uçlu soru)." };
  const letter = String(fd.get("dogru") ?? "").trim().toUpperCase();
  const answer = letter ? "ABCDEF".indexOf(letter) : -1;
  if (choices.length && (answer < 0 || answer >= choices.length)) return { error: "Doğru şıkkı seçin." };
  const subject = String(fd.get("ders") ?? "") || null;
  const topic = String(fd.get("konu") ?? "").trim().slice(0, 200) || null;
  try {
    await asUser(uid, (tx) =>
      tx.query(
        `insert into public.twin_questions (teacher_id, subject_id, topic, stem, choices, answer, solution) values ($1, $2, $3, $4, $5, $6, $7)`,
        [uid, subject, topic, stem, JSON.stringify(choices), choices.length ? answer : null, txt(fd, "cozum", 5000)],
      ),
    );
  } catch {
    return { error: "Soru kaydedilemedi. Önce dijital kopyanızı kaydedin." };
  }
  revalidatePath("/ogretmenlik");
  return { ok: "Soru eklendi." };
}

export async function deleteQuestion(id: string): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("delete from public.twin_questions where id = $1 and teacher_id = $2", [id, uid]));
  revalidatePath("/ogretmenlik");
}

export async function setQuestionAnswer(id: string, answer: number): Promise<void> {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("update public.twin_questions set answer = $2 where id = $1 and teacher_id = $3", [id, answer, uid]));
  revalidatePath("/ogretmenlik");
}
