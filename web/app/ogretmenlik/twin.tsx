"use client";
// Öğretmen tarafı: dijital kopya formu, kopyaya ders hazırlatma, kopya dersleri ve paketler.
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addQuestion, deleteQuestion, deleteSource, savePackage, saveTwin, setPackagePublished, setQuestionAnswer, setTwinLesson } from "../twin-actions";
import type { FormState } from "../actions";

function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

type T = { name: string; style: string; phrases: string; samples: string; rules: string; strict: boolean; published: boolean; consent: boolean };

export function TwinForm({ t }: { t: T }) {
  const [state, action, pending] = useActionState(saveTwin, {});
  return (
    <form action={action}>
      <label>Kopyanın adı<input name="ad" defaultValue={t.name} placeholder="Örn. Selin Hoca (AI)" required /></label>
      <label>
        Anlatım tarzınız
        <textarea className="full" name="uslup" rows={3} defaultValue={t.style}
          placeholder="Örn. Önce sezgiyle başlarım, günlük hayattan örnek veririm; formülü en son yazarım. Öğrenciye “sen” diye hitap ederim, esprili ama net konuşurum." />
      </label>
      <label>
        Sık kullandığınız ifadeler ve benzetmeler
        <textarea className="full" name="ifadeler" rows={2} defaultValue={t.phrases} placeholder="Örn. “Türev bir anlık hızdır.” “Önce resmi çiz, sonra işlem.”" />
      </label>
      <label>
        Örnek anlatımlarınız
        <textarea className="full" name="ornekler" rows={6} defaultValue={t.samples}
          placeholder="Bir konuyu sınıfta nasıl anlatıyorsanız öyle yazın ya da ders kaydınızın yazıya dökülmüş hâlini yapıştırın. Kopya bu metinlerden üslubunuzu öğrenir." />
      </label>
      <label>
        Kurallarınız
        <textarea className="full" name="kurallar" rows={2} defaultValue={t.rules} placeholder="Örn. Cevabı hemen söyleme, önce ipucu ver. Ezber kısayol öğretme." />
      </label>
      <div className="small" style={{ display: "grid", gap: 6, margin: "8px 0" }}>
        <label style={{ display: "flex", gap: 6 }}>
          <input type="checkbox" name="onay" defaultChecked={t.consent} style={{ width: "auto" }} />
          Bu AI kopyanın benim adımla ve üslubumla öğrencilerle konuşmasına ve ders anlatmasına onay veriyorum. Kopya, öğrencilere yapay zekâ olduğunu söyler.
        </label>
        <label style={{ display: "flex", gap: 6 }}>
          <input type="checkbox" name="yayinda" defaultChecked={t.published} style={{ width: "auto" }} />
          <b>Paket alan öğrencilere açık</b>
        </label>
        <label style={{ display: "flex", gap: 6 }}>
          <input type="checkbox" name="siki" defaultChecked={t.strict} style={{ width: "auto" }} />
          <span><b>Kopyam yalnızca benim materyalime dayansın</b> (önerilir): bilgi bankanızda olmayan konuyu anlatmaz, sizin çözüm yolunuzdan başka yol önermez.</span>
        </label>
      </div>
      <button className="p" disabled={pending}>{pending ? "Kaydediliyor…" : "Kopyayı kaydet"}</button>
      <Msg s={state} />
    </form>
  );
}

export function TwinLessonMaker({ subjects }: { subjects: { id: string; label: string; topics: string[] }[] }) {
  const [sub, setSub] = useState(subjects[0]?.id ?? "");
  const topics = subjects.find((s) => s.id === sub)?.topics ?? [];
  const [topic, setTopic] = useState(topics[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function make() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/kopya/ders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: sub, topic }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Hazırlanamadı.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Hazırlanamadı.");
    } finally {
      setBusy(false);
    }
  }
  if (!subjects.length) return <p className="empty">Profilinizde ders seçin.</p>;
  return (
    <div>
      <div className="row">
        <label style={{ flex: 1 }}>
          Ders
          <select value={sub} onChange={(e) => { setSub(e.target.value); setTopic(subjects.find((s) => s.id === e.target.value)?.topics[0] ?? ""); }}>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label style={{ flex: 1 }}>
          Konu
          <select value={topic} onChange={(e) => setTopic(e.target.value)}>
            {topics.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <button className="p" onClick={make} disabled={busy || !topic} style={{ marginTop: 8 }}>
        {busy ? "Kopyanız dersi hazırlıyor… (1-3 dk)" : "Kopyam bu konuyu anlatsın"}
      </button>
      {err && <p className="msg-err">{err}</p>}
    </div>
  );
}

export function TwinLessonButtons({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <span className="row" style={{ gap: 6 }}>
      {status !== "yayinda" ? (
        <button className="s p" disabled={pending} onClick={() => start(() => setTwinLesson(id, "yayinda"))}>Onayla ve yayınla</button>
      ) : (
        <button className="s" disabled={pending} onClick={() => start(() => setTwinLesson(id, "geri_cekildi"))}>Geri çek</button>
      )}
      <button className="s" disabled={pending} onClick={() => start(() => setTwinLesson(id, "sil"))}>Sil</button>
    </span>
  );
}

export function PackageForm() {
  const [state, action, pending] = useActionState(savePackage, {});
  return (
    <form action={action} key={state.ok}>
      <label>Paket adı<input name="baslik" placeholder="Örn. AYT Matematik aylık paket" required /></label>
      <label>Açıklama<textarea className="full" name="aciklama" rows={2} placeholder="Pakette neler var, kimler için uygun?" /></label>
      <div className="row">
        <label style={{ flex: 1 }}>Aylık ücret (TL)<input name="ucret" inputMode="decimal" defaultValue="499" /></label>
        <label style={{ flex: 1 }}>Aylık canlı ders (dk)<input type="number" name="canli" defaultValue={60} min={0} max={1200} /></label>
      </div>
      <label>
        Video kütüphanesi (her satır: Başlık | https://bağlantı)
        <textarea className="full" name="videolar" rows={3} placeholder={"Limit giriş | https://www.youtube.com/watch?v=...\nTürev kuralları | https://..."} />
      </label>
      <div className="row small" style={{ gap: 14, margin: "8px 0" }}>
        <label style={{ display: "flex", gap: 4 }}><input type="checkbox" name="kopya" defaultChecked style={{ width: "auto" }} />Dijital kopyayla sınırsız ders ve sohbet</label>
        <label style={{ display: "flex", gap: 4 }}><input type="checkbox" name="yayinda" defaultChecked style={{ width: "auto" }} /><b>Satışta</b></label>
      </div>
      <button className="p" disabled={pending}>{pending ? "Ekleniyor…" : "Paketi ekle"}</button>
      <Msg s={state} />
    </form>
  );
}

export function PackageToggle({ id, published }: { id: string; published: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className="s" disabled={pending} onClick={() => start(() => setPackagePublished(id, !published))}>
      {published ? "Satıştan kaldır" : "Satışa çıkar"}
    </button>
  );
}

type Subj = { id: string; label: string; topics: string[] };

function SubjectTopic({ subjects, required }: { subjects: Subj[]; required?: boolean }) {
  const [sub, setSub] = useState(subjects[0]?.id ?? "");
  const topics = subjects.find((s) => s.id === sub)?.topics ?? [];
  return (
    <div className="row">
      <label style={{ flex: 1 }}>
        Ders
        <select name="ders" value={sub} onChange={(e) => setSub(e.target.value)}>
          {!required && <option value="">Genel</option>}
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <label style={{ flex: 1 }}>
        Konu
        <select name="konu" key={sub}>
          <option value="">Birden çok konu / genel</option>
          {topics.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
    </div>
  );
}

export function KnowledgeUpload({ subjects }: { subjects: Subj[] }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<FormState>({});
  const [n, setN] = useState(0);
  const router = useRouter();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg({});
    try {
      const r = await fetch("/api/kopya/belge", { method: "POST", body: new FormData(e.currentTarget) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Yüklenemedi.");
      setMsg({ ok: `Eklendi: ${j.chars.toLocaleString("tr-TR")} karakter${j.aiUsed ? " (taranmış belge AI ile yazıya döküldü)" : ""}${j.cut ? ". Belge uzun olduğu için ilk 200.000 karakter alındı" : ""}.` });
      setN((x) => x + 1);
      router.refresh();
    } catch (err) {
      setMsg({ error: err instanceof Error ? err.message : "Yüklenemedi." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} key={n}>
      <label>Başlık<input name="baslik" placeholder="Örn. Limit konu anlatımım (boş bırakırsanız dosya adı)" /></label>
      <SubjectTopic subjects={subjects} />
      <label>
        Dosya (PDF, Word, metin ya da not fotoğrafı)
        <input type="file" name="dosya" accept=".pdf,.docx,.txt,.md,image/jpeg,image/png,image/webp" />
      </label>
      <label>
        ya da metni yapıştırın
        <textarea className="full" name="metin" rows={4} placeholder="Konu anlatımınız, ders notunuz, çözüm yöntemleriniz…" />
      </label>
      <button className="p" disabled={busy}>{busy ? "Okunuyor… (taranmış belgede 1-2 dk)" : "Bilgi bankasına ekle"}</button>
      <Msg s={msg} />
    </form>
  );
}

export function SourceButtons({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<FormState>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  async function extract() {
    setBusy(true);
    setMsg({});
    try {
      const r = await fetch("/api/kopya/sorular", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Ayıklanamadı.");
      setMsg({ ok: j.count ? `${j.count} soru eklendi${j.noAnswer ? `; ${j.noAnswer} sorunun cevabını siz işaretleyin` : ""}.` : "Bu belgede soru bulunamadı." });
      router.refresh();
    } catch (e) {
      setMsg({ error: e instanceof Error ? e.message : "Ayıklanamadı." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <span style={{ textAlign: "right" }}>
      <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
        <button className="s" disabled={busy} onClick={extract}>{busy ? "Ayıklanıyor…" : "Sorularını ayıkla"}</button>
        <button className="s" disabled={pending} onClick={() => start(() => deleteSource(id))}>Sil</button>
      </span>
      <Msg s={msg} />
    </span>
  );
}

export function QuestionForm({ subjects }: { subjects: Subj[] }) {
  const [state, action, pending] = useActionState(addQuestion, {});
  return (
    <form action={action} key={state.ok}>
      <SubjectTopic subjects={subjects} required />
      <label>Soru<textarea className="full" name="soru" rows={3} required /></label>
      <label>Şıklar (her satıra bir şık; açık uçlu soruda boş bırakın)<textarea className="full" name="siklar" rows={4} placeholder={"A) 6\nB) 8\nC) 9"} /></label>
      <label style={{ maxWidth: 200 }}>
        Doğru şık
        <select name="dogru" defaultValue="">
          <option value="">-</option>
          {"ABCDEF".split("").map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      <label>Sizin çözüm yolunuz (kopya öğrenciye bu yolu gösterir)<textarea className="full" name="cozum" rows={3} /></label>
      <button className="p" disabled={pending}>{pending ? "Ekleniyor…" : "Soruyu ekle"}</button>
      <Msg s={state} />
    </form>
  );
}

export function QuestionButtons({ id, answer, choices }: { id: string; answer: number | null; choices: number }) {
  const [pending, start] = useTransition();
  return (
    <span className="row" style={{ gap: 6 }}>
      {answer == null && choices > 0 && (
        <select defaultValue="" disabled={pending} onChange={(e) => e.target.value !== "" && start(() => setQuestionAnswer(id, Number(e.target.value)))} style={{ width: "auto" }}>
          <option value="">Cevabı işaretle</option>
          {Array.from({ length: choices }, (_, i) => <option key={i} value={i}>{"ABCDEF"[i]}</option>)}
        </select>
      )}
      <button className="s" disabled={pending} onClick={() => start(() => deleteQuestion(id))}>Sil</button>
    </span>
  );
}
