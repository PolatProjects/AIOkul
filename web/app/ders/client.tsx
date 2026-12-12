"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardItem, PlanContent } from "@/lib/lesson-plan";
import { speakTr, stopSpeaking, useTurkishVoice, voiceLabel } from "@/lib/voice";
import { BROWSER, prefetchServer, speakServer, stopServer, useServerVoice } from "@/lib/server-voice";

const LETTERS = "ABCDE";

export function Prepare({ teacher, subject, topic }: { teacher: string; subject: string; topic: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/ders/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacher, subject, topic }) });
      const j = (await r.json()) as { id?: string; error?: string };
      if (!r.ok || !j.id) throw new Error(j.error ?? "Ders hazırlanamadı.");
      window.location.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ders hazırlanamadı.");
      setBusy(false);
    }
  }
  return (
    <section className="card">
      <h3>Bu konunun anlatımı henüz hazır değil</h3>
      <p className="muted">
        AI öğretmen bu konu için sesli anlatım, tahta adımları, çözümlü örnekler ve kontrol soruları hazırlayacak. Hazırlanan ders ikinci bir AI
        tarafından denetlenir ve saklanır; sonra bu konuyu çalışan herkes aynı dersi dinler. Hazırlık 1-3 dakika sürebilir.
      </p>
      <button className="p" onClick={go} disabled={busy}>{busy ? "Ders hazırlanıyor, sayfadan ayrılma…" : "Dersi hazırla"}</button>
      {err && <p className="msg-err">{err}</p>}
    </section>
  );
}

function Board({ items, svg, faded }: { items: BoardItem[]; svg: string; faded?: boolean }) {
  return (
    <div className={`board-step${faded ? " faded" : ""}`}>
      {items.map((b, i) => (
        <div key={i} className={`b-${b.type}`}>{b.text}</div>
      ))}
      {svg && (
        // Çizim veri adresiyle <img> olarak gösterilir; böylece SVG içinde betik çalışamaz.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="b-cizim" alt="Tahtadaki çizim" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
      )}
    </div>
  );
}

type Answer = { step: number; chosen: number; correct: boolean };
type QA = { q: string; a: string };
type Result = { status: string; note: string; asked: number; correct: number };
const RESULT: Record<string, string> = { bitti: "Konuyu öğrendin", tekrar: "Bu konuyu tekrar etmekte fayda var", calisiyor: "Ders yarıda kaldı, sonra devam edebilirsin" };

export function Player({ teacher, subject, topic, content, nextHref, twin }: { teacher: string; subject: string; topic: string; content: PlanContent; nextHref: string | null; twin?: string }) {
  const steps = content.steps;
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [spoken, setSpoken] = useState(false); // bu adımın anlatımı bitti mi
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [rate, setRate] = useState(1);
  const [asking, setAsking] = useState(false);
  const [q, setQ] = useState("");
  const [reply, setReply] = useState("");
  const [qBusy, setQBusy] = useState(false);
  const [qa, setQa] = useState<QA[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [ending, setEnding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tts = useTurkishVoice();
  const nat = useServerVoice();
  const [natErr, setNatErr] = useState<string | null>(null);
  const token = useRef(0); // eski konuşmaların bitiş olayları yok sayılır
  const boardEnd = useRef<HTMLDivElement>(null);

  const step = steps[idx];
  const answered = answers.find((a) => a.step === idx);
  const last = idx === steps.length - 1;

  const speak = useCallback(
    (text: string, then?: () => void) => {
      const my = ++token.current;
      const done = () => my === token.current && then?.();
      if (nat.active) {
        speakServer(text, nat.chosen, {
          rate,
          onEnd: done,
          onFail: (m) => {
            if (my !== token.current) return;
            setNatErr(m);
            speakTr(text, tts.voice, { rate, onEnd: done });
          },
        });
      } else {
        speakTr(text, tts.voice, { rate, onEnd: done });
      }
    },
    [tts.voice, rate, nat.active, nat.chosen],
  );

  // Oynatılırken adımı seslendir; soru adımı değilse bitince sonrakine geç.
  useEffect(() => {
    if (!playing || asking || !step) return;
    setSpoken(false);
    speak(step.say, () => {
      setSpoken(true);
      if (step.kind !== "soru" && !last) setIdx((i) => i + 1);
      if (step.kind !== "soru" && last) setPlaying(false);
    });
    // Sonraki adımın sesini önceden hazırla; geçişte bekleme olmasın.
    if (nat.active && steps[idx + 1]) prefetchServer(steps[idx + 1].say, nat.chosen);
    boardEnd.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, playing, asking]);

  useEffect(() => () => { stopSpeaking(); stopServer(); }, []);

  function pause() {
    token.current++;
    stopSpeaking();
    stopServer();
    setPlaying(false);
  }
  function go(i: number) {
    token.current++;
    stopSpeaking();
    stopServer();
    setIdx(Math.max(0, Math.min(steps.length - 1, i)));
    setSpoken(!playing);
  }
  function choose(c: number) {
    if (answered || !step) return;
    const correct = c === step.answer;
    setAnswers((a) => [...a, { step: idx, chosen: c, correct }]);
    const msg = `${correct ? "Doğru!" : `Olmadı. Doğru cevap ${LETTERS[step.answer]} şıkkı.`} ${step.explanation}`;
    if (playing) speak(msg);
  }

  async function ask() {
    const text = q.trim();
    if (!text || qBusy) return;
    setQBusy(true);
    setReply("");
    const board = step ? step.board.map((b) => b.text).join(" | ") : "";
    try {
      const res = await fetch("/api/ogretmen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacher,
          twin,
          lesson: { subject, topic },
          messages: [{ role: "user", content: `(Tahtalı anlatımı dinlerken araya girip soruyorum. Şu an tahtada: ${board})\n${text}\nKısa cevap ver; derse döneceğiz.` }],
        }),
      });
      if (!res.ok || !res.body) throw new Error(await res.text());
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setReply(acc);
      }
      setQa((x) => [...x, { q: text, a: acc }]);
      setQ("");
      speak(acc);
    } catch (e) {
      setReply(`⚠ ${e instanceof Error && e.message ? e.message : "Cevap alınamadı."}`);
    } finally {
      setQBusy(false);
    }
  }

  async function finish() {
    pause();
    setEnding(true);
    setErr(null);
    const messages: { role: "user" | "assistant"; content: string }[] = [
      { role: "assistant", content: `Tahtalı anlatım: ${content.title}. Öğrenci ${idx + 1}/${steps.length} adıma kadar dinledi.` },
      { role: "user", content: "Anlatımı dinledim." },
    ];
    for (const a of answers) {
      const st = steps[a.step];
      messages.push({ role: "assistant", content: `Kontrol sorusu: ${st.question}\n${st.choices.map((c, j) => `${LETTERS[j]}) ${c}`).join("\n")}` });
      messages.push({ role: "user", content: `Cevabım: ${LETTERS[a.chosen]}` });
      messages.push({ role: "assistant", content: a.correct ? "Doğru." : `Yanlış; doğru cevap ${LETTERS[st.answer]}.` });
    }
    for (const x of qa) {
      messages.push({ role: "user", content: x.q });
      messages.push({ role: "assistant", content: x.a });
    }
    if (messages.filter((m) => m.role === "user").length < 2) messages.push({ role: "user", content: "Kontrol sorularına gelmeden bitirdim." });
    try {
      const res = await fetch("/api/ders/bitir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacher, lesson: { subject, topic }, messages }) });
      const j = (await res.json()) as Result & { error?: string };
      if (!res.ok || j.error) setErr(j.error ?? "Değerlendirme yapılamadı.");
      else setResult(j);
    } catch {
      setErr("Sunucuya ulaşılamadı.");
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
          {result.status === "bitti" && nextHref && <Link className="btn p" href={nextHref}>Sıradaki konuya geç</Link>}
          {result.status !== "bitti" && <button onClick={() => { setResult(null); setAnswers([]); setQa([]); go(0); }}>Dersi baştan dinle</button>}
        </div>
      </section>
    );
  }

  const shown = steps.slice(Math.max(0, idx - 2), idx + 1);
  const firstShown = Math.max(0, idx - 2);
  const qCount = steps.filter((s) => s.kind === "soru").length;

  return (
    <div className="lesson">
      <section className="board" aria-label="Tahta">
        <div className="board-head">
          <b>{content.title}</b>
          <span>{idx + 1} / {steps.length}</span>
        </div>
        {idx === 0 && content.goals.length > 0 && (
          <div className="board-step faded">
            <div className="b-baslik">Bu derste</div>
            {content.goals.map((g) => <div key={g} className="b-madde">{g}</div>)}
          </div>
        )}
        {shown.map((s, i) => (
          <Board key={firstShown + i} items={s.board} svg={s.cizim} faded={firstShown + i !== idx} />
        ))}
        {step?.kind === "soru" && (spoken || !playing) && (
          <div className="board-q">
            <div className="b-metin"><b>Soru:</b> {step.question}</div>
            <div className="choices-row">
              {step.choices.map((c, j) => {
                const cls = answered ? (j === step.answer ? " ok" : j === answered.chosen ? " no" : "") : "";
                return (
                  <button key={j} className={`bchoice${cls}`} onClick={() => choose(j)} disabled={Boolean(answered)}>
                    <b>{LETTERS[j]})</b> {c}
                  </button>
                );
              })}
            </div>
            {answered && <p className="b-vurgu">{answered.correct ? "Doğru! " : `Doğru cevap ${LETTERS[step.answer]}. `}{step.explanation}</p>}
          </div>
        )}
        <div ref={boardEnd} />
      </section>

      <section className="card lesson-side">
        <p className="say">{step?.say}</p>
        <div className="row">
          {playing ? (
            <button onClick={pause}>⏸ Duraklat</button>
          ) : (
            <button className="p" onClick={() => setPlaying(true)}>{idx === 0 && !spoken ? "▶ Derse başla" : "▶ Devam"}</button>
          )}
          <button className="s" onClick={() => go(idx - 1)} disabled={idx === 0}>⏮ Geri</button>
          <button
            className="s"
            onClick={() => go(idx + 1)}
            disabled={last || (step?.kind === "soru" && !answered)}
            title={step?.kind === "soru" && !answered ? "Önce soruyu cevapla" : undefined}
          >
            İleri ⏭
          </button>
        </div>
        {step?.kind === "soru" && !answered && <p className="muted small">Soruyu cevaplayınca ders devam eder.</p>}
        {step?.kind === "soru" && answered && playing && !last && (
          <button className="p" style={{ marginTop: 8 }} onClick={() => go(idx + 1)}>Derse devam</button>
        )}
        <div className="row small" style={{ marginTop: 10 }}>
          {nat.available && (
            <label>
              Öğretmen sesi
              <select value={nat.chosen} onChange={(e) => { setNatErr(null); nat.choose(e.target.value); }}>
                {nat.voices.map((v) => <option key={v.id} value={v.id}>{v.name}{v.note ? ` (${v.note})` : ""}</option>)}
                <option value={BROWSER}>Tarayıcı sesi (ücretsiz)</option>
              </select>
            </label>
          )}
          {tts.voices.length > 0 && !nat.active && (
            <label>
              Ses
              <select value={tts.chosen} onChange={(e) => tts.choose(e.target.value)}>
                {tts.voices.map((v) => <option key={v.name} value={v.name}>{voiceLabel(v)}</option>)}
              </select>
            </label>
          )}
          <label>
            Hız
            <select value={rate} onChange={(e) => setRate(Number(e.target.value))}>
              <option value={0.85}>Yavaş</option>
              <option value={1}>Normal</option>
              <option value={1.15}>Hızlı</option>
            </select>
          </label>
        </div>
        {!nat.available && nat.error && <p className="muted small">⚠ Doğal ses açılamadı: {nat.error} (ElevenLabs anahtarında Text to Speech ve Voices okuma izni olmalı.)</p>}
        {natErr && <p className="muted small">⚠ Doğal ses: {natErr} Tarayıcı sesiyle devam ediliyor.</p>}
        {nat.active && <p className="muted small">Doğal ses ElevenLabs ile üretilir; aynı ders ikinci kez dinlenince ücret çıkmaz.</p>}
        {!nat.active && tts.voices.length === 0 && <p className="muted small">Bu tarayıcıda Türkçe ses yok; anlatımı yazılı takip edebilirsin. Sesli dinlemek için Microsoft Edge veya Chrome kullan.</p>}
        {!nat.active && tts.voices.length > 0 && !tts.natural && <p className="muted small">Daha doğal bir ses için Microsoft Edge&apos;de “Emel” veya “Ahmet” sesini seç.</p>}

        <hr />
        {asking ? (
          <div>
            <textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} maxLength={1000} placeholder="Takıldığın yeri sor…" autoFocus />
            <div className="row" style={{ marginTop: 6 }}>
              <button className="p" onClick={ask} disabled={qBusy || !q.trim()}>{qBusy ? "Cevaplıyor…" : "Sor"}</button>
              <button onClick={() => { setAsking(false); setReply(""); token.current++; stopSpeaking(); stopServer(); }}>Derse dön</button>
            </div>
            {reply && <div className="bubble assistant" style={{ marginTop: 8 }}>{reply}</div>}
          </div>
        ) : (
          <button onClick={() => { pause(); setAsking(true); }}>✋ Dur, bir şey soracağım</button>
        )}

        <hr />
        <p className="muted small">Kontrol soruları: {answers.filter((a) => a.correct).length} doğru / {answers.length} cevaplandı ({qCount} soru)</p>
        <button className={last ? "p" : ""} onClick={finish} disabled={ending}>{ending ? "Değerlendiriliyor…" : "Dersi bitir"}</button>
        {err && <p className="msg-err">{err}</p>}
      </section>
    </div>
  );
}
