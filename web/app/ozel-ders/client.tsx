"use client";

import { useState, useTransition } from "react";
import { bookSlot } from "../market-actions";

export function SlotButton({ id, label, detail }: { id: string; label: string; detail: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <button className="s" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <div className="note" style={{ width: "100%" }}>
      <p style={{ marginTop: 0 }}><b>{label}</b> · {detail}</p>
      <label>
        Öğretmene not (hangi konuda yardım istiyorsun?)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Örn. türevde zincir kuralı" />
      </label>
      <p className="muted small">Demo ödeme: tutar kaydedilir, para çekilmez.</p>
      <div className="row">
        <button className="p" disabled={pending} onClick={() => start(async () => setErr(await bookSlot(id, note)))}>
          {pending ? "Ayrılıyor…" : "Rezerve et"}
        </button>
        <button onClick={() => setOpen(false)}>Vazgeç</button>
      </div>
      {err && <p className="msg-err">{err}</p>}
    </div>
  );
}
