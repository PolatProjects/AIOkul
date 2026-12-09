"use client";

import { useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };

const STARTERS = [
  "Türev konusunda limitle bağlantısını anlamadım.",
  "Paragraf sorularında çok zaman kaybediyorum, ne yapmalıyım?",
  "Bu hafta hangi konulara öncelik vermeliyim?",
];

export function Chat() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  async function send(content: string) {
    content = content.trim();
    if (!content || busy) return;
    const history: Msg[] = [...msgs, { role: "user", content }];
    setMsgs([...history, { role: "assistant", content: "" }]);
    setText("");
    setBusy(true);
    try {
      const res = await fetch("/api/ogretmen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (!res.ok || !res.body) {
        const err = await res.text();
        setMsgs([...history, { role: "assistant", content: `⚠ ${err || "Bir hata oldu."}` }]);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...history, { role: "assistant", content: acc }]);
        end.current?.scrollIntoView({ block: "end" });
      }
    } catch {
      setMsgs([...history, { role: "assistant", content: "⚠ Sunucuya ulaşılamadı." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card chat">
      {msgs.length === 0 && (
        <div className="starters">
          {STARTERS.map((s) => (
            <button key={s} className="s" onClick={() => send(s)}>{s}</button>
          ))}
        </div>
      )}
      {msgs.map((m, i) => (
        <div key={i} className={`bubble ${m.role}`}>
          {m.content || <span className="muted">Düşünüyor…</span>}
        </div>
      ))}
      <div ref={end} />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          placeholder="Sorunu yaz (Enter gönderir, Shift+Enter yeni satır)"
          rows={2}
          maxLength={4000}
        />
        <button className="p" disabled={busy || !text.trim()}>{busy ? "Yazıyor…" : "Gönder"}</button>
      </form>
      {msgs.length > 0 && (
        <p className="muted small">Sohbet kaydedilmez; sayfayı yenileyince silinir.</p>
      )}
    </section>
  );
}
