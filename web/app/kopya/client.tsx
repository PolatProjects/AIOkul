"use client";
// Dijital kopya: paket satın alma, sohbet, yorum.
import { useState, useTransition } from "react";
import { buyPackage, saveReview } from "../twin-actions";

export function BuyPackage({ id, label }: { id: string; label: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span>
      <button className="p s" disabled={pending} onClick={() => start(async () => setErr(await buyPackage(id)))}>
        {pending ? "Alınıyor…" : label}
      </button>
      {err && <span className="msg-err small"> {err}</span>}
    </span>
  );
}

type Msg = { role: "user" | "assistant"; content: string };

export function TwinChat({ twin, name }: { twin: string; name: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    const text = q.trim();
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setQ("");
    setBusy(true);
    try {
      const r = await fetch("/api/ogretmen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ twin, messages: next }) });
      if (!r.ok || !r.body) throw new Error((await r.text()) || "Cevap alınamadı.");
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...next, { role: "assistant", content: acc }]);
      }
    } catch (e) {
      setMsgs([...next, { role: "assistant", content: `⚠ ${e instanceof Error ? e.message : "Cevap alınamadı."}` }]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="chat" style={{ display: "grid", gap: 8, marginBottom: 8 }}>
        {msgs.length === 0 && <p className="muted small">{name} ile istediğin konuyu çalış. Sohbet kaydedilmez.</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>{m.content || "…"}</div>
        ))}
      </div>
      <textarea className="full" value={q} onChange={(e) => setQ(e.target.value)} rows={2} maxLength={2000} placeholder="Sorunu yaz…"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
      <button className="p" onClick={send} disabled={busy || !q.trim()} style={{ marginTop: 6 }}>{busy ? "Yazıyor…" : "Gönder"}</button>
    </div>
  );
}

export function ReviewForm({ teacher, mine }: { teacher: string; mine: { rating: number; comment: string } | null }) {
  const [rating, setRating] = useState(mine?.rating ?? 5);
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <div className="row" style={{ gap: 4 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="s" aria-label={`${n} yıldız`} onClick={() => setRating(n)} style={{ minWidth: 0 }}>
            {n <= rating ? "★" : "☆"}
          </button>
        ))}
      </div>
      <textarea className="full" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={1000} placeholder="Kısa yorumun (isteğe bağlı)" style={{ marginTop: 6 }} />
      <button className="s p" disabled={pending} style={{ marginTop: 6 }}
        onClick={() => start(async () => setMsg((await saveReview(teacher, rating, comment)) ?? "Teşekkürler, yorumun kaydedildi."))}>
        {mine ? "Yorumu güncelle" : "Yorum yaz"}
      </button>
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}
