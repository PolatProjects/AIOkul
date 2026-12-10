"use client";

import { useActionState, useState, useTransition } from "react";
import { addQuestion, assignTest, createTest, deleteQuestion, setPublished, setQuestionStatus, suggestQuestions } from "../bank-actions";
import type { FormState } from "../actions";

type Subj = { id: string; label: string; group: string; n: number; topics: string[] };

function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

function SubjectTopic({ subjects, onSubject }: { subjects: Subj[]; onSubject?: (s: Subj | undefined) => void }) {
  const [subject, setSubject] = useState(subjects[0]?.id);
  const groups = [...new Set(subjects.map((s) => s.group))];
  const topics = subjects.find((s) => s.id === subject)?.topics ?? [];
  return (
    <div className="row">
      <label style={{ flex: 1 }}>
        Ders
        <select
          name="ders"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            onSubject?.(subjects.find((s) => s.id === e.target.value));
          }}
        >
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {subjects.filter((s) => s.group === g).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label style={{ flex: 1 }}>
        Konu
        <select name="konu" key={subject}>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Difficulty() {
  return (
    <label style={{ flex: 1 }}>
      Zorluk
      <select name="zorluk" defaultValue="2">
        <option value="1">Kolay</option>
        <option value="2">Orta</option>
        <option value="3">Zor</option>
      </select>
    </label>
  );
}

export function AddQuestionForm({ bank, subjects }: { bank: string; subjects: Subj[] }) {
  const [state, action, pending] = useActionState(addQuestion, {});
  const [n, setN] = useState(subjects[0]?.n ?? 5);
  return (
    <form action={action} key={state.ok}>
      <input type="hidden" name="bank" value={bank} />
      <SubjectTopic subjects={subjects} onSubject={(s) => setN(s?.n ?? 5)} />
      <label>
        Soru
        <textarea className="full" name="soru" rows={4} required />
      </label>
      {Array.from({ length: n }, (_, i) => i).map((i) => (
        <label key={i} className="row" style={{ alignItems: "center" }}>
          <input type="radio" name="cevap" value={i} required style={{ width: "auto" }} title="Doğru şık" />
          <b style={{ width: 18 }}>{"ABCDE"[i]}</b>
          <input name={`sik${i}`} required />
        </label>
      ))}
      <p className="muted small">Doğru şıkkın solundaki yuvarlağı işaretleyin. Şık sayısı sınıfa göre: ilkokul 3, ortaokul 4 (LGS), lise 5 (YKS).</p>
      <label>
        Çözüm / açıklama
        <textarea className="full" name="aciklama" rows={3} />
      </label>
      <div className="row" style={{ alignItems: "end" }}>
        <Difficulty />
        <label style={{ flex: 1, flexDirection: "row", display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" name="onayla" style={{ width: "auto" }} /> Kontrol ettim, onaylı kaydet
        </label>
      </div>
      <button className="p" disabled={pending} style={{ marginTop: 10 }}>{pending ? "Kaydediliyor…" : "Soruyu ekle"}</button>
      <Msg s={state} />
    </form>
  );
}

export function SuggestForm({ bank, subjects }: { bank: string; subjects: Subj[] }) {
  const [state, action, pending] = useActionState(suggestQuestions, {});
  return (
    <form action={action}>
      <input type="hidden" name="bank" value={bank} />
      <SubjectTopic subjects={subjects} />
      <div className="row">
        <label style={{ flex: 1 }}>
          Kaç soru
          <select name="adet" defaultValue="5">
            {[3, 5, 8, 10].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <Difficulty />
      </div>
      <button className="p" disabled={pending} style={{ marginTop: 10 }}>
        {pending ? "Yazılıyor ve denetleniyor (1-2 dk)…" : "Soru öner"}
      </button>
      <Msg s={state} />
    </form>
  );
}

export function QuestionActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="row">
      {status !== "onayli" && (
        <button className="s p" disabled={pending} onClick={() => start(async () => setErr(await setQuestionStatus(id, "onayli")))}>Onayla</button>
      )}
      {status !== "reddedildi" && status !== "onayli" && (
        <button className="s" disabled={pending} onClick={() => start(async () => setErr(await setQuestionStatus(id, "reddedildi")))}>Reddet</button>
      )}
      {status === "onayli" && (
        <button className="s" disabled={pending} onClick={() => start(async () => setErr(await setQuestionStatus(id, "taslak")))}>Onayı kaldır</button>
      )}
      <button className="s" disabled={pending} onClick={() => start(async () => setErr(await deleteQuestion(id)))}>Sil</button>
      {err && <span className="msg-err small">{err}</span>}
    </div>
  );
}

export function CreateTestForm({ bank, paid, subjects, questions }: { bank: string; paid: boolean; subjects: { id: string; label: string }[]; questions: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(createTest, {});
  return (
    <form action={action} key={state.ok}>
      <input type="hidden" name="bank" value={bank} />
      <label>
        Test adı
        <input name="baslik" required placeholder="Örn. Problemler tarama 2" />
      </label>
      <div className="row">
        <label style={{ flex: 1 }}>
          Ders
          <select name="ders">
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>
        <label style={{ flex: 1 }}>
          Tür
          <select name="tur">
            <option value="konu">Konu testi</option>
            <option value="deneme">Deneme</option>
          </select>
        </label>
      </div>
      <div className="row">
        <label style={{ flex: 1 }}>
          Süre (dk)
          <input name="sure" type="number" min={1} max={300} defaultValue={20} />
        </label>
        {paid && (
          <label style={{ flex: 1 }}>
            Fiyat (TL, 0 = ücretsiz)
            <input name="fiyat" inputMode="decimal" defaultValue="0" />
          </label>
        )}
      </div>
      <label>
        Açıklama
        <textarea className="full" name="aciklama" rows={2} />
      </label>
      <p className="small" style={{ marginBottom: 4 }}><b>Onaylı sorular</b> (sıra seçim sırasıdır)</p>
      {!questions.length && <p className="empty">Onaylı soru yok. Önce soru ekleyin veya onaylayın.</p>}
      <div style={{ maxHeight: 280, overflow: "auto", border: "1px solid var(--line)", borderRadius: 10, padding: 8 }}>
        {questions.map((q) => (
          <label key={q.id} className="check small">
            <input type="checkbox" name="q" value={q.id} />
            <span>{q.label}</span>
          </label>
        ))}
      </div>
      <button className="p" disabled={pending} style={{ marginTop: 10 }}>{pending ? "Oluşturuluyor…" : "Testi oluştur"}</button>
      <Msg s={state} />
    </form>
  );
}

export function PublishButton({ id, published }: { id: string; published: boolean }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button className={`s ${published ? "" : "p"}`} disabled={pending} onClick={() => start(async () => setErr(await setPublished(id, !published)))}>
        {published ? "Yayından kaldır" : "Yayınla"}
      </button>
      {err && <span className="msg-err small">{err}</span>}
    </>
  );
}

export function AssignForm({ test, classes }: { test: string; classes: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(assignTest, {});
  return (
    <form action={action} className="row" style={{ alignItems: "center" }}>
      <input type="hidden" name="test" value={test} />
      <select name="sube" style={{ width: "auto" }}>
        {classes.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <input type="date" name="son" style={{ width: "auto" }} title="Son gün" />
      <button className="s" disabled={pending}>Şubeye ata</button>
      <Msg s={state} />
    </form>
  );
}
