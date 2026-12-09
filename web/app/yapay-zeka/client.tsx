"use client";

import { useActionState, useTransition } from "react";
import { deleteKey, saveKey, savePlatform } from "../ai-key-actions";
import type { FormState } from "../actions";

function Msg({ s }: { s: FormState }) {
  if (s.error) return <p className="msg-err">{s.error}</p>;
  if (s.ok) return <p className="msg-ok">{s.ok}</p>;
  return null;
}

export function KeyForm({ scope, hasKey, withLimit, defaultLimit }: { scope: string; hasKey: boolean; withLimit?: boolean; defaultLimit?: string }) {
  const [state, action, pending] = useActionState(saveKey, {});
  return (
    <form action={action} key={state.ok}>
      <input type="hidden" name="scope" value={scope} />
      <label>
        {hasKey ? "Yeni anahtar (eskisinin yerine geçer)" : "Claude API anahtarı"}
        <input name="key" type="password" autoComplete="off" placeholder="sk-ant-..." required />
      </label>
      {withLimit && (
        <label>
          Kişi başı aylık sınır ($, boş = sınırsız)
          <input name="limit" inputMode="decimal" defaultValue={defaultLimit} placeholder="Örn. 2" />
        </label>
      )}
      <button className="p" disabled={pending} style={{ marginTop: 8 }}>{pending ? "Doğrulanıyor…" : "Doğrula ve kaydet"}</button>
      <Msg s={state} />
    </form>
  );
}

export function DeleteKey({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="s" disabled={pending} onClick={() => start(() => deleteKey(id))}>Kaldır</button>;
}

export function PlatformForm({ rate, pct }: { rate: string; pct: string }) {
  const [state, action, pending] = useActionState(savePlatform, {});
  return (
    <form action={action}>
      <div className="row">
        <label style={{ flex: 1 }}>1 $ kaç TL<input name="kur" inputMode="decimal" defaultValue={rate} /></label>
        <label style={{ flex: 1 }}>Satış komisyonu (%)<input name="komisyon" inputMode="decimal" defaultValue={pct} /></label>
      </div>
      <button className="p" disabled={pending} style={{ marginTop: 8 }}>Kaydet</button>
      <Msg s={state} />
    </form>
  );
}
