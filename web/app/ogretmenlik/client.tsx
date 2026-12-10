"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { addSlots, deleteSlot, saveTeacherProfile } from "../market-actions";
import type { FormState } from "../actions";

function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

type P = { display_name: string; headline: string; bio: string; subjects: string[]; hourly_kurus: number; city: string; online: boolean; in_person: boolean; published: boolean };

export function ProfileForm({ p, subjects }: { p: P; subjects: { id: string; label: string; group: string }[] }) {
  const [state, action, pending] = useActionState(saveTeacherProfile, {});
  return (
    <form action={action}>
      <label>Görünen ad<input name="ad" defaultValue={p.display_name} required /></label>
      <label>Kısa tanım<input name="baslik" defaultValue={p.headline} placeholder="Örn. AYT Matematik · limit, türev, integral" /></label>
      <label>Hakkımda<textarea className="full" name="bio" rows={4} defaultValue={p.bio} /></label>
      <p className="small" style={{ marginBottom: 4 }}><b>Dersler</b></p>
      {[...new Set(subjects.map((s) => s.group))].map((g) => {
        const list = subjects.filter((s) => s.group === g);
        const n = list.filter((s) => p.subjects.includes(s.id)).length;
        return (
          <details key={g} open={n > 0} style={{ marginBottom: 6 }}>
            <summary className="small">{g}{n > 0 && ` · ${n} seçili`}</summary>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", margin: "6px 0 8px" }}>
              {list.map((s) => (
                <label key={s.id} className="small" style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <input type="checkbox" name="dersler" value={s.id} defaultChecked={p.subjects.includes(s.id)} style={{ width: "auto" }} />
                  {s.label}
                </label>
              ))}
            </div>
          </details>
        );
      })}
      <div className="row">
        <label style={{ flex: 1 }}>Saatlik ücret (TL)<input name="ucret" inputMode="decimal" defaultValue={(p.hourly_kurus / 100).toString()} /></label>
        <label style={{ flex: 1 }}>Şehir<input name="sehir" defaultValue={p.city} /></label>
      </div>
      <div className="row small" style={{ gap: 14, margin: "8px 0" }}>
        <label style={{ display: "flex", gap: 4 }}><input type="checkbox" name="online" defaultChecked={p.online} style={{ width: "auto" }} />Online</label>
        <label style={{ display: "flex", gap: 4 }}><input type="checkbox" name="yuzyuze" defaultChecked={p.in_person} style={{ width: "auto" }} />Yüz yüze</label>
        <label style={{ display: "flex", gap: 4 }}><input type="checkbox" name="yayinda" defaultChecked={p.published} style={{ width: "auto" }} /><b>Öğrencilere görünsün</b></label>
      </div>
      <button className="p" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</button>
      <Msg s={state} />
    </form>
  );
}

export function SlotsForm({ defaultPrice }: { defaultPrice: string }) {
  const [state, action, pending] = useActionState(addSlots, {});
  const [tz, setTz] = useState("+03:00");
  useEffect(() => {
    const m = -new Date().getTimezoneOffset();
    setTz(`${m >= 0 ? "+" : "-"}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`);
  }, []);
  return (
    <form action={action} key={state.ok}>
      <input type="hidden" name="tz" value={tz} />
      <div className="row">
        <label style={{ flex: 1 }}>Tarih<input type="date" name="tarih" required /></label>
        <label style={{ flex: 1 }}>Saatler<input name="saatler" placeholder="17:00, 19:00" required /></label>
      </div>
      <div className="row">
        <label style={{ flex: 1 }}>Süre (dk)<input type="number" name="sure" defaultValue={60} min={15} max={240} /></label>
        <label style={{ flex: 1 }}>
          Şekil
          <select name="sekil"><option value="online">Online</option><option value="yuz_yuze">Yüz yüze</option></select>
        </label>
        <label style={{ flex: 1 }}>Ücret (TL)<input name="fiyat" inputMode="decimal" defaultValue={defaultPrice} /></label>
      </div>
      <button className="p" disabled={pending} style={{ marginTop: 8 }}>{pending ? "Ekleniyor…" : "Saatleri ekle"}</button>
      <Msg s={state} />
    </form>
  );
}

export function DeleteSlot({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="s" disabled={pending} onClick={() => start(() => deleteSlot(id))}>Sil</button>;
}
