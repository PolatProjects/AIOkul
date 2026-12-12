"use client";

import { useActionState } from "react";
import { changeEmail, updatePassword, updateProfile } from "../auth-actions";
import type { FormState } from "../actions";

function Msg({ s }: { s: FormState }) {
  return s.error ? <p className="msg-err">{s.error}</p> : s.ok ? <p className="msg-ok">{s.ok}</p> : null;
}

export function ProfileForm({ name, birthYear }: { name: string; birthYear: number | null }) {
  const [s, a, p] = useActionState(updateProfile, {});
  return (
    <form action={a} className="stack">
      <label>Ad soyad<input name="ad" defaultValue={name} required minLength={3} /></label>
      {birthYear ? (
        <p className="muted small">Doğum yılı: {birthYear} (değiştirmek için destekle iletişime geç)</p>
      ) : (
        <label>Doğum yılı<input name="dogum" inputMode="numeric" pattern="[0-9]{4}" /></label>
      )}
      <button disabled={p}>Kaydet</button>
      <Msg s={s} />
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const [s, a, p] = useActionState(changeEmail, {});
  return (
    <form action={a} className="stack">
      <p className="muted small">Şu anki e-posta: <b>{email}</b></p>
      <label>Yeni e-posta<input name="email" type="email" required /></label>
      <button disabled={p}>E-postayı değiştir</button>
      <Msg s={s} />
    </form>
  );
}

export function PasswordForm() {
  const [s, a, p] = useActionState(updatePassword, {});
  return (
    <form action={a} className="stack" key={s.ok}>
      <label>Yeni şifre<input name="password" type="password" autoComplete="new-password" required minLength={10} /></label>
      <label>Yeni şifre (tekrar)<input name="password2" type="password" autoComplete="new-password" required minLength={10} /></label>
      <button disabled={p}>Şifreyi değiştir</button>
      <Msg s={s} />
    </form>
  );
}
