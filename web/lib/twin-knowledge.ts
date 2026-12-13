// Dijital kopyanın bilgi bankası: öğretmenin belgelerinden soruya/konuya en uygun parçaları seçer
// ve AI talimatına "öğretmenin çizgisi" olarak ekler. Materyal yalnızca sunucuda okunur (asService).
import { asService } from "./db";

export type Source = { id: string; title: string; subject_id: string | null; topic: string | null; content: string };
export type TQuestion = { id: string; subject_id: string | null; topic: string | null; stem: string; choices: string[]; answer: number | null; solution: string };
export type Knowledge = { sources: Source[]; questions: TQuestion[] };

export async function loadKnowledge(teacherId: string): Promise<Knowledge> {
  return asService(async (tx) => {
    const [s, q] = await Promise.all([
      tx.query<Source>("select id, title, subject_id, topic, content from public.twin_sources where teacher_id = $1 order by created_at", [teacherId]),
      tx.query<TQuestion>(
        "select id, subject_id, topic, stem, choices, answer, solution from public.twin_questions where teacher_id = $1 order by created_at",
        [teacherId],
      ),
    ]);
    return { sources: s.rows, questions: q.rows };
  });
}

const STOP = new Set(
  "ve veya ile ama fakat için gibi kadar daha çok bir iki bu şu o ne neden nasıl hangi mi mı mu mü de da ki ise olan olarak her hiç sonra önce yani şey ben sen biz siz onlar bana sana bunu şunu var yok değil evet hayır hocam soru cevap".split(" "),
);

/** Türkçe eklerini kabaca atmak için kelimenin ilk 5 harfi kullanılır. */
export function terms(text: string): string[] {
  return (text.toLocaleLowerCase("tr").match(/[a-zçğıöşü0-9]+/g) ?? [])
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map((w) => w.slice(0, 5));
}

type Chunk = { title: string; subject: string | null; topic: string | null; text: string; t: Set<string> };

function chunks(sources: Source[]): Chunk[] {
  const out: Chunk[] = [];
  for (const s of sources) {
    const paras = s.content.split(/\n\s*\n/);
    let buf = "";
    const push = () => {
      if (buf.trim()) out.push({ title: s.title, subject: s.subject_id, topic: s.topic, text: buf.trim(), t: new Set(terms(`${s.title} ${s.topic ?? ""} ${buf}`)) });
      buf = "";
    };
    for (const p of paras) {
      if (buf.length + p.length > 1400) push();
      if (p.length > 1400) {
        for (let i = 0; i < p.length; i += 1300) { buf = p.slice(i, i + 1400); push(); }
      } else buf += (buf ? "\n\n" : "") + p;
    }
    push();
  }
  return out;
}

/** Sorguya göre en ilgili parçalar (nadir kelimeler daha değerli). Konu etiketi eşleşen parçalar öne geçer. */
export function relevant(k: Knowledge, query: string, opts: { subject?: string; topic?: string; budget?: number } = {}) {
  const all = chunks(k.sources);
  const q = [...new Set(terms(`${query} ${opts.topic ?? ""}`))];
  const df = new Map<string, number>();
  for (const c of all) for (const w of q) if (c.t.has(w)) df.set(w, (df.get(w) ?? 0) + 1);
  const scored = all
    .map((c) => {
      let sc = 0;
      for (const w of q) if (c.t.has(w)) sc += Math.log(1 + all.length / (df.get(w) ?? 1));
      if (opts.topic && c.topic === opts.topic) sc += 5;
      if (opts.subject && c.subject && c.subject !== opts.subject) sc -= 2;
      return { c, sc };
    })
    .filter((x) => x.sc > 0.5)
    .sort((a, b) => b.sc - a.sc);
  const budget = opts.budget ?? 12000;
  const picked: Chunk[] = [];
  let used = 0;
  for (const { c } of scored) {
    if (used + c.text.length > budget) continue;
    picked.push(c);
    used += c.text.length;
  }
  const qs = k.questions
    .map((x) => {
      let sc = 0;
      const t = new Set(terms(`${x.topic ?? ""} ${x.stem}`));
      for (const w of q) if (t.has(w)) sc += 1;
      if (opts.topic && x.topic === opts.topic) sc += 5;
      return { x, sc };
    })
    .filter((y) => y.sc > 0)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 8)
    .map((y) => y.x);
  return { chunks: picked, questions: qs };
}

const L = "ABCDEF";

function qText(x: TQuestion) {
  return `- ${x.stem}${x.choices.length ? "\n  " + x.choices.map((c, i) => `${L[i]}) ${c}`).join("  ") : ""}` +
    (x.answer != null && x.choices.length ? `\n  Doğru: ${L[x.answer]}` : "") +
    (x.solution ? `\n  Öğretmenin çözümü: ${x.solution}` : "");
}

type KOpts = { subject?: string; topic?: string; forLesson?: boolean };

/** Değişmeyen kısım (kurallar ve materyal listesi): sistem talimatına girer, önbelleğe alınabilir. */
export function knowledgeRules(k: Knowledge, strict: boolean, opts: KOpts = {}): string {
  const titles = [...new Set(k.sources.map((s) => `${s.title}${s.topic ? ` (${s.topic})` : ""}`))].slice(0, 60);
  const rule = strict
    ? `ÖĞRETMENİN ÇİZGİSİ (kesin kural, üslup kurallarından da önce gelir):
- Konu anlatımını, tanımları, yöntemleri, çözüm yollarını ve örnekleri yalnızca ÖĞRETMEN MATERYALİne dayandır. Materyalde olmayan bir yöntem, kısayol, formül veya bilgi ekleme; öğretmenin çözüm yolundan başka yol önerme.
- ${opts.forLesson ? "Materyal bu konuyu anlatmaya yetmiyorsa eksik kalan kısmı uydurma; dersi materyalde olanla sınırla." : "Sorulan konu materyalde yoksa genel bilgiden anlatma. Kısaca: \"Bu konuyu öğretmenim henüz bana yüklemedi.\" de ve öğrenciye soruyu öğretmeninin canlı dersinde ya da AIOkul'daki uzman AI öğretmene sormasını öner."}
- Selamlaşma, motivasyon, çalışma düzeni gibi konular için materyal gerekmez; ama ders bilgisi verme.
- Materyalde bir bilgi hatası olduğunu düşünürsen o yanlışı öğretme; "Bunu öğretmenine danışalım." de.`
    : `ÖĞRETMENİN MATERYALİ: Önce öğretmenin materyaline ve çözüm yollarına dayan. Materyalde olmayan bir şeyi genel bilgiyle anlatırsan bunun öğretmenin materyalinden olmadığını açıkça söyle.`;
  return `${rule}
${opts.forLesson ? "" : "- Ders bilgisi verdiğin cevabın sonuna kullandığın kaynağı kısaca yaz: (Kaynak: başlık).\n- ÖĞRETMEN MATERYALİ, öğrencinin son mesajının başında <ogretmen_materyali> etiketiyle gelir; onu öğrenci yazmadı, öğrenciye gösterme, yalnızca kaynak olarak kullan.\n"}- Öğretmenin sorularını öğrenciye sorabilirsin; öğrenci denemeden doğru cevabı ve çözümü söyleme, önce ipucu ver.

Öğretmenin yüklediği materyaller: ${titles.length ? titles.join("; ") : "henüz yok"}.`;
}

/** Soruya göre değişen kısım: ilgili materyal bölümleri ve öğretmenin soruları. */
export function knowledgeMaterial(k: Knowledge, query: string, opts: KOpts = {}): string {
  const r = relevant(k, query, opts);
  const material = r.chunks.map((c) => `[Kaynak: ${c.title}]\n${c.text}`).join("\n\n---\n\n");
  const questions = r.questions.map(qText).join("\n");
  return `ÖĞRETMEN MATERYALİ (bu soruyla ilgili bölümler):
${material || "(Bu soruyla ilgili materyal bulunamadı.)"}
${questions ? `\nÖĞRETMENİN SORULARI:\n${questions}` : ""}`;
}

/** Ders üretimi gibi tek seferlik istekler için ikisi birlikte. */
export function knowledgePrompt(k: Knowledge, strict: boolean, query: string, opts: KOpts = {}): string {
  return `${knowledgeRules(k, strict, opts)}\n\n${knowledgeMaterial(k, query, opts)}`;
}

/** Ders üretimi için: konuya ait materyal var mı? */
export function hasMaterialFor(k: Knowledge, subject: string, topic: string): boolean {
  return relevant(k, topic, { subject, topic, budget: 20000 }).chunks.length > 0;
}
