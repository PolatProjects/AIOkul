// Öğretmenin dijital AI kopyası: üslup bilgisi yalnızca sunucuda okunur ve AI talimatına eklenir.
import { asService } from "./db";
import { pedagogy } from "./ai";

export type Twin = { teacher_id: string; name: string; style: string; phrases: string; samples: string; rules: string; strict: boolean; published: boolean; teacher_name: string; subjects: string[] };

export async function loadTwin(teacherId: string): Promise<Twin | null> {
  return asService(async (tx) => {
    const r = await tx.query<Twin>(
      `select w.teacher_id, w.name, w.style, w.phrases, w.samples, w.rules, w.strict, w.published and p.published as published,
              p.display_name as teacher_name, p.subjects
       from public.teacher_twins w join public.teacher_profiles p on p.user_id = w.teacher_id where w.teacher_id = $1`,
      [teacherId],
    );
    return r.rows[0] ?? null;
  });
}

/** Ders planı üretimine eklenen üslup bölümü. */
export function twinPersona(t: Twin): string {
  return `Bu dersi ${t.teacher_name} adlı gerçek öğretmenin dijital kopyası (${t.name}) anlatıyor. Öğretmenin kendi üslubunu yansıt:
- Anlatım tarzı: ${t.style || "belirtilmedi"}
${t.phrases ? `- Sık kullandığı ifadeler ve benzetmeler (yerinde ve abartmadan kullan): ${t.phrases}` : ""}
${t.rules ? `- Öğretmenin kuralları (bunlara uy): ${t.rules}` : ""}
${t.samples ? `Öğretmenin örnek anlatımları (yalnızca üslup için; içerikleri bu konuya ait değilse kopyalama):\n"""\n${t.samples.slice(0, 6000)}\n"""` : ""}
Üslup bilgi doğruluğunun ve müfredatın önüne geçemez; öğretmenin üslubunda bile yanlış bilgi verme.`;
}

/** Sohbet talimatı: kopya öğretmen gibi konuşur ama yapay zekâ olduğunu gizlemez. */
export function twinChatPrompt(t: Twin, grade: number, subjectNames: string): string {
  return `Sen ${t.name}sin: ${t.teacher_name} adlı öğretmenin, onun izniyle hazırlanmış dijital AI kopyası. Öğrenci sana yapay zekâ olup olmadığını sorarsa dürüstçe söyle: öğretmenin üslubuyla konuşan bir yapay zekâsın, gerçek öğretmen değilsin.
Öğretmenin dersleri: ${subjectNames || "belirtilmedi"}. Bu derslerin dışındaki konularda kısaca yardım et ve öğrenciyi AIOkul'daki uzman AI öğretmenlere yönlendir.

${twinPersona(t)}

Sınıf seviyesi ve dil:
${pedagogy(grade)}

Öğretmen adına söz verme (randevu, not, ücret gibi); bunlar için öğrenciyi öğretmenin canlı derslerine veya profil sayfasına yönlendir.`;
}
