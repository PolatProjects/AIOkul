"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { resendConfirmation, signIn } from "../auth-actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, {});
  const [resend, resendAction, resending] = useActionState(resendConfirmation, {});
  const [email, setEmail] = useState("");
  return (
    <>
      <form action={action} className="stack">
        <input type="hidden" name="next" value={next} />
        <label>E-posta
          <input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Şifre
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="p" disabled={pending}>{pending ? "Giriş yapılıyor…" : "Giriş yap"}</button>
        {state.error && <p className="msg-err">{state.error}</p>}
      </form>
      {state.error?.includes("doğrulanmadı") && (
        <form action={resendAction} style={{ marginTop: 8 }}>
          <input type="hidden" name="email" value={email} />
          <button disabled={resending}>Doğrulama e-postasını yeniden gönder</button>
          {resend.ok && <p className="msg-ok">{resend.ok}</p>}
          {resend.error && <p className="msg-err">{resend.error}</p>}
        </form>
      )}
      <p style={{ marginTop: 14 }}>
        <Link href="/sifremi-unuttum">Şifremi unuttum</Link>
        <span className="muted"> · </span>
        Hesabın yok mu? <Link href={`/kayit${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Kayıt ol</Link>
      </p>
    </>
  );
}
