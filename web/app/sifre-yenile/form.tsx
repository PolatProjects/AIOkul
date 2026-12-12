"use client";

import Link from "next/link";
import { useActionState } from "react";
import { updatePassword } from "../auth-actions";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, {});
  if (state.ok) {
    return (
      <div className="stack">
        <p className="msg-ok">{state.ok}</p>
        <Link className="btn p" href="/">Devam et</Link>
      </div>
    );
  }
  return (
    <form action={action} className="stack">
      <label>Yeni şifre<input name="password" type="password" autoComplete="new-password" required minLength={10} /></label>
      <label>Yeni şifre (tekrar)<input name="password2" type="password" autoComplete="new-password" required minLength={10} /></label>
      <p className="muted small">En az 10 karakter; harf ve rakam içersin.</p>
      <button className="p" disabled={pending}>{pending ? "Kaydediliyor…" : "Şifreyi değiştir"}</button>
      {state.error && <p className="msg-err">{state.error}</p>}
    </form>
  );
}
