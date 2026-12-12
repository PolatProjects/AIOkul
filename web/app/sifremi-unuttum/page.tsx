"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { forgotPassword } from "../auth-actions";

export default function SifremiUnuttum() {
  const [state, action, pending] = useActionState(forgotPassword, {});
  return (
    <AuthShell title="Şifremi unuttum">
      {state.ok ? (
        <p className="note">{state.ok}</p>
      ) : (
        <form action={action} className="stack">
          <p className="muted">Hesabının e-posta adresini yaz; şifreni yenilemen için bir bağlantı gönderelim.</p>
          <label>E-posta<input name="email" type="email" autoComplete="email" required /></label>
          <button className="p" disabled={pending}>{pending ? "Gönderiliyor…" : "Bağlantı gönder"}</button>
          {state.error && <p className="msg-err">{state.error}</p>}
        </form>
      )}
      <p style={{ marginTop: 14 }}><Link href="/giris">Giriş ekranına dön</Link></p>
    </AuthShell>
  );
}
