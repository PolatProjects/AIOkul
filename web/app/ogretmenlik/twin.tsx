"use client";
// Öğretmen tarafı: dijital kopya formu, kopyaya ders hazırlatma, kopya dersleri ve paketler.
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { savePackage, saveTwin, setPackagePublished, setTwinLesson } from "../twin-actions";
import type { FormState } from "../actions";

function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

type T = { name: string; style: string; phrases: string; samples: string; rules: string; published: boolean; consent: boolean };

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
