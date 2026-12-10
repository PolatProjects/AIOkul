// Haftalık plan üretici: bitmemiş konular ve son denemede zayıf çıkan dersler öne alınır.
import { SECTION_SUBJECTS, stageOf, subjectsFor, type Status, type Track } from "./curriculum";

export type PlanItem = { day: number; label: string; subject_id: string | null; topic: string | null };
export type Settings = { grade: number; track: Track; hours_weekday: number; hours_weekend: number };
type Section = { name: string; questions: number; net: number };

const key = (s: string, t: string) => `${s}|${t}`;

export function weights(grade: number, track: Track, status: Map<string, Status>, lastSections: Section[]) {
  const w = new Map<string, number>();
  for (const s of subjectsFor(grade, track)) {
    const done = s.topics.filter((t) => ["bitti", "tekrar"].includes(status.get(key(s.id, t)) ?? "yok")).length;
    w.set(s.id, 1 + (1 - done / s.topics.length));
  }
  for (const sec of lastSections) {
    const ratio = Math.max(0, sec.net / sec.questions);
    for (const id of SECTION_SUBJECTS[sec.name] ?? []) {
      if (w.has(id)) w.set(id, w.get(id)! + 1.5 * (1 - ratio));
    }
  }
  return w;
}

export function makePlan(
  settings: Settings,
  status: Map<string, Status>,
  lastSections: Section[],
  weekIndex: number,
): PlanItem[] {
  const { grade } = settings;
  const stage = stageOf(grade);
  const yks = grade >= 11;
  const w = weights(grade, settings.track, status, lastSections);
  const list = subjectsFor(grade, settings.track).sort((a, b) => w.get(b.id)! - w.get(a.id)!);
  if (!list.length) return [];
  // Blok süresi: ilkokulda 30, ortaokulda 40, lisede 50 dakika.
  const blockMin = stage === "ilkokul" ? 30 : stage === "ortaokul" ? 40 : 50;
  const per = (stage === "ilkokul" ? "konu + etkinlik" : stage === "ortaokul" ? "konu + 20 soru" : "konu + 30 soru");
  const find = (area: string) => list.find((x) => x.area === area);
  const st = (s: string, t: string) => status.get(key(s, t)) ?? "yok";
  const used = new Set<string>();
  const items: PlanItem[] = [];
  let ix = 0;
  for (let day = 0; day < 7; day++) {
    const hours = day >= 5 ? settings.hours_weekend : settings.hours_weekday;
    const blocks = Math.round((hours * 60) / blockMin);
    if (day === 6) {
      if (yks) {
        const tyt = weekIndex % 2 === 0;
        items.push({ day, label: tyt ? "TYT denemesi (165 dk)" : "AYT denemesi (180 dk)", subject_id: null, topic: null });
        items.push({ day, label: "Deneme analizi: yanlış ve boşları deftere yaz", subject_id: null, topic: null });
      } else if (grade === 8) {
        items.push({ day, label: "LGS denemesi (sözel 75 dk + sayısal 80 dk)", subject_id: null, topic: null });
        items.push({ day, label: "Deneme analizi: yanlış ve boşları deftere yaz", subject_id: null, topic: null });
      } else if (stage === "ilkokul") {
        items.push({ day, label: "Haftanın tekrarı: öğrendiklerini ailene anlat", subject_id: null, topic: null });
        items.push({ day, label: "Kitap okuma: 30 dakika", subject_id: null, topic: null });
      } else {
        items.push({ day, label: grade >= 9 ? "Haftalık karma test (TYT tarzı, 40 soru)" : "Haftalık karma tekrar testi (30 soru)", subject_id: null, topic: null });
        items.push({ day, label: "Yanlışlarını deftere yaz", subject_id: null, topic: null });
      }
      for (let b = 0; b < Math.max(0, blocks - 4); b++) {
        const s = list[ix++ % list.length];
        const t = s.topics.find((t) => st(s.id, t) === "tekrar") ?? s.topics.find((t) => st(s.id, t) === "bitti");
        if (t) items.push({ day, label: `Tekrar: ${t}`, subject_id: s.id, topic: t });
      }
      continue;
    }
    const tr = find("turkce");
    const mat = find("matematik");
    if (stage === "ilkokul") {
      items.push({ day, label: "Kitap okuma: 20 dakika", subject_id: tr?.id ?? null, topic: null });
      if (mat) items.push({ day, label: "Matematik alıştırması: 10 işlem", subject_id: mat.id, topic: null });
    } else if (stage === "ortaokul") {
      items.push({ day, label: `Paragraf: ${grade === 8 ? 15 : 10} soru`, subject_id: tr?.id ?? null, topic: null });
      if (mat) items.push({ day, label: `Soru çözümü: ${grade === 8 ? 15 : 10} soru`, subject_id: mat.id, topic: null });
    } else {
      items.push({ day, label: `Paragraf: ${yks ? 20 : 15} soru`, subject_id: "tyt-tr", topic: "Paragraf" });
      items.push(
        yks && settings.track === "SOZ"
          ? { day, label: "Tarih: 20 soru", subject_id: "tyt-tar", topic: null }
          : { day, label: `Problem: ${yks ? 15 : 10} soru`, subject_id: "tyt-tm", topic: null },
      );
    }
    const today = new Set<string>();
    for (let b = 0, guard = 0; b < Math.max(1, blocks - 2) && guard < list.length * 3; guard++) {
      const s = list[ix++ % list.length];
      if (today.has(s.id)) continue;
      const t = (["calisiyor", "yok", "tekrar"] as Status[])
        .map((o) => s.topics.find((t) => st(s.id, t) === o && !used.has(key(s.id, t))))
        .find(Boolean);
      if (!t) continue;
      used.add(key(s.id, t));
      today.add(s.id);
      items.push({ day, label: `${st(s.id, t) === "tekrar" ? "Tekrar: " : ""}${t} · ${per}`, subject_id: s.id, topic: t });
      b++;
    }
  }
  return items;
}

/** Yerel saate göre bu haftanın pazartesisi (YYYY-MM-DD) ve bugünün gün sırası (0 = pazartesi). */
export function thisWeek(now = new Date()) {
  const dow = (now.getDay() + 6) % 7;
  const m = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
  const iso = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(m.getDate()).padStart(2, "0")}`;
  return { monday: iso, today: dow, weekIndex: Math.floor(Date.UTC(m.getFullYear(), m.getMonth(), m.getDate()) / 6048e5) };
}

export const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
