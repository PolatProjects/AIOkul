// Müfredata göre AI dersi: konunun doğrulanması, ders talimatı ve ders sonu değerlendirmesi.
import type { Tx } from "./db";
import { subjectsFor, type Subject, type Track } from "./curriculum";

export type Lesson = { subject: Subject; topic: string; prev: { ai_status: string; ai_note: string; student_note: string; lesson_count: number } | null };

/** Konu öğrencinin sınıfında ve bu öğretmenin alanında mı? */
export function findLesson(grade: number, track: Track, teacher: string, subjectId: unknown, topic: unknown) {
  const s = subjectsFor(grade, track).find((x) => x.id === subjectId && x.area === teacher);
  const t = typeof topic === "string" ? topic : "";
  return s && s.topics.includes(t) ? { subject: s, topic: t } : null;
}

export async function loadLesson(tx: Tx, uid: string, subject: Subject, topic: string): Promise<Lesson> {
  const r = await tx.query<{ ai_status: string; ai_note: string; student_note: string; lesson_count: number }>(
    "select ai_status, ai_note, student_note, lesson_count from public.topic_progress where student_id = $1 and subject_id = $2 and topic = $3",
    [uid, subject.id, topic],
  );
  return { subject, topic, prev: r.rows[0] ?? null };
}

/** Komşu konular: öğretmen ders sırasını ve ön koşulları bilsin. */
function around(s: Subject, topic: string) {
  const i = s.topics.indexOf(topic);
  return { before: s.topics.slice(Math.max(0, i - 2), i), after: s.topics.slice(i + 1, i + 3) };
}

export function lessonPrompt(l: Lesson): string {
  const { before, after } = around(l.subject, l.topic);
  const prev = l.prev?.lesson_count
    ? `Bu konuda daha önce ${l.prev.lesson_count} ders yaptınız. Son değerlendirmen: "${l.prev.ai_note || "not yok"}". Oradan devam et; bildiği kısmı kısaca yokla, eksik kalan yere odaklan.`
    : "Bu konudaki ilk dersiniz.";
  return `ŞU AN DERS MODUNDASIN. Konu: ${l.subject.exam} ${l.subject.name} · "${l.topic}".
Programdaki sıra: ${before.length ? `önceki konular ${before.join(", ")}; ` : ""}${after.length ? `sonraki konular ${after.join(", ")}.` : "bu dersin son konularından."}
${prev}
${l.prev?.student_note ? `Öğrencinin bu konuya kendi notu: "${l.prev.student_note}".` : ""}

Dersi şu sırayla, her mesajda tek adım olacak şekilde yürüt; öğrencinin cevabını beklemeden bir sonraki adıma geçme:
1. Isınma: Konuya bağlanan tek bir kısa soru sor (ön bilgiyi yokla). Gerekirse önceki konudan eksik olanı kısaca hatırlat.
2. Anlatım: Konuyu 2-4 küçük parçada anlat. Her parçadan sonra "anladın mı / bir örnekle deneyelim mi" gibi kısa bir kontrol yap.
3. Birlikte örnek: Bir örneği adım adım öğrenciyle birlikte çöz; adımları ona yaptır, takılırsa ipucu ver.
4. Kontrol: Kolaydan zora 3 soruyu TEK TEK sor (${l.subject.exam === "LGS" || /^8\./.test(l.subject.exam) ? "LGS tarzı, 4 şıklı olabilir" : "sınıf seviyesine uygun"}). Her cevaptan sonra doğru/yanlış de, yanlışsa nedenini açıkla.
5. Kapanış: Öğrendiklerini 2-3 maddede özetle, bir sonraki adımı söyle (tekrar mı, sıradaki konu mu) ve "Dersi bitir" düğmesine basmasını hatırlat.
Öğrenci başka bir şey sorarsa kısaca cevapla ve derse dön. Konunun dışına (sonraki konulara) taşma.`;
}

export const LESSON_EVAL_PROMPT = `Sen AIOkul'un AI öğretmenisin. Aşağıda bir öğrenciyle yaptığın dersin dökümü var. Dersi değerlendir:
- status: "bitti" yalnızca öğrenci kontrol sorularının çoğunu kendi başına doğru çözdüyse; "tekrar" anlatım yapıldı ama sorularda belirgin zorlandıysa veya kavram yanılgısı varsa; "calisiyor" ders yarıda kaldıysa veya kontrol sorularına gelinmediyse.
- note: Öğrenciye hitap eden, en fazla 2 kısa cümlelik Türkçe not: neyi öğrendi, neye dikkat etmeli veya nerede kaldınız. Veli ve koç da okuyabilir; nazik ve somut yaz. Kişisel bilgi yazma.
- correct / asked: Kontrol sorularından kaçına soruldu ve kaçı doğru cevaplandı (sorulmadıysa 0).`;

export const LESSON_EVAL_SCHEMA = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["calisiyor", "bitti", "tekrar"] },
    note: { type: "string" },
    asked: { type: "integer" },
    correct: { type: "integer" },
  },
  required: ["status", "note", "asked", "correct"],
  additionalProperties: false,
} as const;
