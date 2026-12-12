"use client";

import { useActionState, useState } from "react";
import { createInvitation, submitApplication } from "@/app/account-actions";
import type { FormState } from "@/app/actions";

function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

export function ApplicationForm() {
  const [state, action, pending] = useActionState(submitApplication, {});
  const [kind, setKind] = useState("okul");
  return (
    <form action={action}>
      <div className="row">
        <label><input type="radio" name="tur" value="okul" checked={kind === "okul"} onChange={() => setKind("okul")} /> Okul / dershane</label>
        <label><input type="radio" name="tur" value="yayinevi" checked={kind === "yayinevi"} onChange={() => setKind("yayinevi")} /> Yayınevi (test ve kitap satışı)</label>
      </div>
      <label>Kurumun adı<input name="ad" required minLength={2} maxLength={160} /></label>
      <label>Şehir<input name="sehir" maxLength={60} /></label>
      <label>{kind === "okul" ? "MEB kurum kodu" : "Vergi numarası"}<input name="kod" maxLength={20} /></label>
      <label>Telefon<input name="telefon" type="tel" maxLength={20} /></label>
      <label>Not (isteğe bağlı)<textarea name="not" rows={3} maxLength={1000} /></label>
      <button className="p" disabled={pending} style={{ marginTop: 8 }}>{pending ? "Gönderiliyor…" : "Başvuruyu gönder"}</button>
      <Msg s={state} />
    </form>
  );
}

export function InviteForm({ tenant, roles, emailRequired }: { tenant: string | null; roles: [string, string][]; emailRequired?: boolean }) {
  const [state, action, pending] = useActionState(createInvitation, {});
  const [copied, setCopied] = useState(false);
  const full = state.link ? `${typeof window === "undefined" ? "" : window.location.origin}${state.link}` : "";
  return (
    <form action={action}>
      {tenant && <input type="hidden" name="kurum" value={tenant} />}
      <label>
        Rol
        <select name="rol" required>
          {roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label>
        {emailRequired ? "E-posta (davet yalnızca bu adresle kabul edilir)" : "E-posta (isteğe bağlı; yazarsan davet yalnızca bu adresle kabul edilir)"}
        <input name="email" type="email" maxLength={200} required={emailRequired} />
      </label>
      <button className="p" disabled={pending} style={{ marginTop: 8 }}>{pending ? "Hazırlanıyor…" : "Davet bağlantısı oluştur"}</button>
      <Msg s={state} />
      {full && (
        <div className="row" style={{ marginTop: 8 }}>
          <input readOnly value={full} onFocus={(e) => e.currentTarget.select()} style={{ flex: 1 }} />
          <button type="button" onClick={() => navigator.clipboard.writeText(full).then(() => setCopied(true))}>{copied ? "Kopyalandı" : "Kopyala"}</button>
        </div>
      )}
    </form>
  );
}
