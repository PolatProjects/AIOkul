"use client";

import { useActionState } from "react";
import { saveSettings } from "../student-actions";
import { TRACKS } from "@/lib/curriculum";
import type { FullSettings } from "@/lib/student";

export function SettingsForm({ s }: { s: FullSettings }) {
  const [state, action, pending] = useActionState(saveSettings, {});
  return (
    <form action={action} className="card" style={{ maxWidth: 560 }}>
      <label>Alan
        <select name="track" defaultValue={s.track} style={{ width: "100%", marginTop: 4, minHeight: 42 }}>
          {Object.entries(TRACKS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </label>
      <label style={{ marginTop: 12 }}>Hedef (bölüm, üniversite veya sıralama)
        <input name="target" defaultValue={s.target} placeholder="Örn. Bilgisayar Mühendisliği, ilk 30 bin" />
      </label>
      <div className="row" style={{ marginTop: 12 }}>
        <label style={{ flex: 1 }}>Hafta içi günlük saat
          <input name="hours_weekday" type="number" step="0.5" min="0.5" max="14" defaultValue={s.hours_weekday} />
        </label>
        <label style={{ flex: 1 }}>Hafta sonu günlük saat
          <input name="hours_weekend" type="number" step="0.5" min="0.5" max="14" defaultValue={s.hours_weekend} />
        </label>
      </div>
      <label style={{ marginTop: 12 }}>Sınav tarihi
        <input name="exam_date" type="date" defaultValue={s.exam_date} />
      </label>
      <p className="muted">Varsayılan tarih Haziran 2028 için tahmindir; ÖSYM takvimi açıklanınca güncelleyin.</p>
      <button className="p" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</button>
      {state.error && <p className="msg-err">{state.error}</p>}
      {state.ok && <p className="msg-ok">{state.ok}</p>}
    </form>
  );
}
