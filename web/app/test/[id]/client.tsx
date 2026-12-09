"use client";

import { useEffect, useState, useTransition } from "react";
import { submitAttempt } from "../../test-actions";

type Q = { id: string; stem: string; choices: string[]; topic: string };

export function Runner({ attemptId, startedAt, minutes, questions }: { attemptId: string; startedAt: string; minutes: number; questions: Q[] }) {
  const key = `aiokul-cevap-${attemptId}`;
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [pending, start] = useTransition();
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setAnswers(JSON.parse(saved));
    } catch {}
  }, [key]);

  useEffect(() => {
    const end = new Date(startedAt).getTime() + minutes * 60_000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [startedAt, minutes]);

  function pick(q: string, c: number) {
    const next = { ...answers, [q]: answers[q] === c ? null : c };
    setAnswers(next);
    localStorage.setItem(key, JSON.stringify(next));
  }

  function finish() {
    start(async () => {
      await submitAttempt(attemptId, answers);
      localStorage.removeItem(key);
    });
  }

  const answered = Object.values(answers).filter((v) => v !== null && v !== undefined).length;
  const mm = left === null ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  return (
    <>
      <p className="muted">
        {questions.length} soru · önerilen süre {minutes} dk. Seçtiğin şıkka tekrar basarsan boş bırakırsın. Yanlış cevap 4 yanlış 1 doğruyu götürür kuralıyla hesaplanır.
      </p>
      {questions.map((q, i) => (
        <div key={q.id} className="q card">
          <div className="muted small">{i + 1}. soru · {q.topic}</div>
          <div className="stem">{q.stem}</div>
          {q.choices.map((c, j) => (
            <label key={j} className="choice">
              <input type="radio" name={q.id} checked={answers[q.id] === j} onChange={() => pick(q.id, j)} onClick={() => answers[q.id] === j && pick(q.id, j)} />
              <span className="letter">{"ABCDE"[j]}</span>
              <span>{c}</span>
            </label>
          ))}
        </div>
      ))}
      <div className="sticky row between">
        <span>
          {answered} / {questions.length} cevaplandı{left !== null && <> · <b className={left === 0 ? "badge-bad" : ""}>{left === 0 ? "Süre doldu" : mm}</b></>}
        </span>
        <button className="p" disabled={pending} onClick={finish}>{pending ? "Değerlendiriliyor…" : "Testi bitir"}</button>
      </div>
    </>
  );
}
