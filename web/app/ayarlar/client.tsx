"use client";

import { useActionState, useState } from "react";
import { saveSettings } from "../student-actions";
import { GRADES, TRACKS, defaultExamDate, gradeLabel, targetExam } from "@/lib/curriculum";
import type { FullSettings } from "@/lib/student";

export function SettingsForm({ s }: { s: FullSettings }) {
  const [state, action, pending] = useActionState(saveSettings, {});
  const [grade, setGrade] = useState(s.grade);
  const [date, setDate] = useState(s.exam_date);
  const exam = targetExam(grade);
  return (
    <form action={action} className="card" style={{ maxWidth: 560 }}>
      <label>Sınıf
        <select
          name="grade"
          value={grade}
          onChange={(e) => {
            const g = Number(e.target.value);
            setGrade(g);
            setDate(defaultExamDate(g));
          }}
        >
          {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
        </select>
      </label>
      {grade >= 11 ? (
        <label style={{ marginTop: 12 }}>Alan
          <select name="track" defaultValue={s.track}>
            {Object.entries(TRACKS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </label>
      ) : (
        <input type="hidden" name="track" value={s.track} />
      )}
      <label style={{ marginTop: 12 }}>Hedef
        <input
          name="target"
          defaultValue={s.target}
          placeholder={grade >= 11 ? "Örn. Bilgisayar Mühendisliği, ilk 30 bin" : grade === 8 ? "Örn. Fen lisesi" : "Örn. Çarpım tablosunu ezberlemek"}
        />
      </label>
      <div className="row" style={{ marginTop: 12 }}>
        <label style={{ flex: 1 }}>Hafta içi günlük saat
          <input name="hours_weekday" type="number" step="0.5" min="0.5" max="14" defaultValue={s.hours_weekday} />
        </label>
        <label style={{ flex: 1 }}>Hafta sonu günlük saat
          <input name="hours_weekend" type="number" step="0.5" min="0.5" max="14" defaultValue={s.hours_weekend} />
        </label>
      </div>
      {grade <= 4 && <p className="muted">İlkokulda okul dışı çalışma için günde 1 saat yeterlidir; plan 30 dakikalık bloklarla yapılır.</p>}
      {exam ? (
        <>
          <label style={{ marginTop: 12 }}>{exam} tarihi
            <input name="exam_date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <p className="muted">
            Tarih tahminidir; {exam === "LGS" ? "MEB" : "ÖSYM"} takvimi açıklanınca güncelleyin.
          </p>
        </>
      ) : (
        <input type="hidden" name="exam_date" value={date} />
      )}
      <button className="p" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</button>
      {state.error && <p className="msg-err">{state.error}</p>}
      {state.ok && <p className="msg-ok">{state.ok}</p>}
    </form>
  );
}
