"use client";

import Link from "next/link";
import { useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };

type LessonProp = { subject: string; topic: string; nextHref: string | null };
type Result = { status: string; note: string; asked: number; correct: number };
const RESULT: Record<string, string> = { bitti: "Konuyu öğrendin", tekrar: "Bu konuyu tekrar etmekte fayda var", calisiyor: "Ders yarıda kaldı, sonra devam edebilirsin" };

export function Chat({ teacher, starters, lesson }: { teacher: string; starters: string[]; lesson?: LessonProp }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [ending, setEnding] = useState(false);
  const [endErr, setEndErr] = useState<string | null>(null);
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
        body: JSON.stringify({ teacher, messages: history, lesson: lesson ? { subject: lesson.subject, topic: lesson.topic } : undefined }),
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

  async function finish() {
    if (!lesson) return;
    setEnding(true);
    setEndErr(null);
    try {
      const res = await fetch("/api/ders/bitir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacher, lesson: { subject: lesson.subject, topic: lesson.topic }, messages: msgs }),
      });
      const j = (await res.json()) as Result & { error?: string };
      if (!res.ok || j.error) setEndErr(j.error ?? "Değerlendirme yapılamadı.");
      else setResult(j);
    } catch {
      setEndErr("Sunucuya ulaşılamadı.");
    } finally {
      setEnding(false);
    }
  }

  if (result) {
    return (
      <section className="card">
        <h3>{RESULT[result.status] ?? "Ders kaydedildi"}</h3>
        {result.asked > 0 && <p className="muted">Kontrol soruları: {result.correct} / {result.asked} doğru</p>}
        <p className="ai-note" style={{ marginLeft: 0 }}>AI öğretmen: {result.note}</p>
        <div className="row" style={{ marginTop: 10 }}>
          <Link className="btn" href="/konular">Konulara dön</Link>
          {result.status === "bitti" && lesson?.nextHref && <Link className="btn p" href={lesson.nextHref}>Sıradaki konuya geç</Link>}
          {result.status !== "bitti" && <button onClick={() => { setResult(null); setMsgs([]); }}>Bu konuyu yeniden çalış</button>}
        </div>
      </section>
    );
  }

  const userTurns = msgs.filter((m) => m.role === "user").length;
  return (
    <section className="card chat">
      {msgs.length === 0 && (
        <div className="starters">
          {starters.map((s) => (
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
      {lesson && userTurns >= 2 && (
        <div className="row" style={{ marginTop: 8 }}>
          <button className="p" onClick={finish} disabled={ending || busy}>{ending ? "Değerlendiriliyor…" : "Dersi bitir"}</button>
          {endErr && <span className="msg-err">{endErr}</span>}
        </div>
      )}
      {msgs.length > 0 && (
        <p className="muted small">
          {lesson ? "Sohbetin kendisi kaydedilmez; ders bitince yalnızca durum ve kısa bir not Konular sayfasına yazılır." : "Sohbet kaydedilmez; sayfayı yenileyince silinir."}
        </p>
      )}
    </section>
  );
}
