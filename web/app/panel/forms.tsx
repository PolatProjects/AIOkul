"use client";

import { useActionState } from "react";
import { EXAM_SECTIONS, type ExamKind } from "@/lib/curriculum";
import { acceptGuardianInvite, addExam, createGuardianInvite, joinSchool, type FormState } from "../actions";


function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

export function ExamForm({ today, kind }: { today: string; kind: ExamKind }) {
  const [state, action, pending] = useActionState(addExam, {});
  const { sections, wrongPer } = EXAM_SECTIONS[kind];
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <div className="row" style={{ marginBottom: 10 }}>
        <label style={{ flex: 2 }}>
          Ad
          <input name="name" placeholder="Örn. Türkiye geneli 2" />
        </label>
        <label style={{ flex: 1 }}>
          Tarih
          <input type="date" name="taken_on" defaultValue={today} />
        </label>
      </div>
      <div className="netin muted">
        <span>{kind} dersi</span>
        <span>Doğru</span>
        <span>Yanlış</span>
      </div>
      {sections.map(([n, q, k]) => (
        <div className="netin" key={k}>
          <span>
            {n} <span className="muted">({q})</span>
          </span>
          <input name={`${k}_d`} type="number" min={0} max={q} inputMode="numeric" aria-label={`${n} doğru`} />
          <input name={`${k}_y`} type="number" min={0} max={q} inputMode="numeric" aria-label={`${n} yanlış`} />
        </div>
      ))}
      <p className="muted small">Net = doğru − yanlış / {wrongPer}</p>
      <button className="p" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Denemeyi kaydet"}
      </button>
      <Msg s={state} />
    </form>
  );
}

export function JoinForm() {
  const [state, action, pending] = useActionState(joinSchool, {});
  return (
    <form action={action}>
      <div className="row">
        <input name="code" placeholder="Davet kodu (örn. PILOT1)" style={{ flex: 1 }} />
        <button disabled={pending}>Katıl</button>
      </div>
      <Msg s={state} />
    </form>
  );
}

export function InviteButton({ again }: { again: boolean }) {
  const [state, action, pending] = useActionState(createGuardianInvite, {});
  return (
    <form action={action}>
      <button className="s" disabled={pending}>{again ? "Yeni kod üret" : "Veli davet kodu üret"}</button>
      <Msg s={state} />
    </form>
  );
}

export function GuardianCodeForm() {
  const [state, action, pending] = useActionState(acceptGuardianInvite, {});
  return (
    <form action={action} className="row">
      <input name="code" placeholder="Örn. K7M2QX" maxLength={12} style={{ textTransform: "uppercase" }} />
      <button className="p" disabled={pending}>Bağla</button>
      <Msg s={state} />
    </form>
  );
}
