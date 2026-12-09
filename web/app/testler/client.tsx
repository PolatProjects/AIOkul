"use client";

import { useActionState, useState, useTransition } from "react";
import { buyTest, createMiniTest, startTest } from "../test-actions";

type Subj = { id: string; label: string; topics: string[] };

export function MiniTestForm({ subjects, defSubject, defTopic }: { subjects: Subj[]; defSubject?: string; defTopic?: string }) {
  const [state, action, pending] = useActionState(createMiniTest, {});
  const [subject, setSubject] = useState(subjects.some((s) => s.id === defSubject) ? defSubject! : subjects[0]?.id);
  const topics = subjects.find((s) => s.id === subject)?.topics ?? [];
  return (
    <form action={action}>
      <label>
        Ders
        <select name="ders" value={subject} onChange={(e) => setSubject(e.target.value)}>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <label>
        Konu
        <select name="konu" key={subject} defaultValue={topics.includes(defTopic ?? "") ? defTopic : topics[0]}>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <label style={{ flex: 1 }}>
          Soru sayısı
          <select name="adet" defaultValue="5">
            {[3, 5, 8, 10].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label style={{ flex: 1 }}>
          Zorluk
          <select name="zorluk" defaultValue="2">
            <option value="1">Kolay</option>
            <option value="2">Orta</option>
            <option value="3">Zor</option>
          </select>
        </label>
      </div>
      <button className="p" disabled={pending} style={{ marginTop: 10 }}>
        {pending ? "Sorular yazılıyor ve denetleniyor…" : "Mini testi oluştur"}
      </button>
      {state.error && <p className="msg-err">{state.error}</p>}
    </form>
  );
}

export function StartButton({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="s p" disabled={pending} onClick={() => start(() => startTest(id))}>
      {pending ? "Açılıyor…" : label}
    </button>
  );
}

export function BuyButton({ id, price }: { id: string; price: string }) {
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="p" onClick={() => setAsk(true)}>Satın al · {price}</button>;
  return (
    <div className="note">
      <p style={{ marginTop: 0 }}>Demo ödeme: {price} kaydedilecek, gerçek para çekilmeyecek.</p>
      <div className="row">
        <button className="p" disabled={pending} onClick={() => start(() => buyTest(id))}>{pending ? "Kaydediliyor…" : "Onayla"}</button>
        <button onClick={() => setAsk(false)}>Vazgeç</button>
      </div>
    </div>
  );
}
