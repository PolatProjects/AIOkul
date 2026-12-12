"use client";

import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Phase = { k: "yukleniyor" } | { k: "kur"; factorId: string; qr: string; secret: string } | { k: "dogrula"; factorId: string } | { k: "hata"; msg: string };

export function MfaClient({ next }: { next: string }) {
  const [phase, setPhase] = useState<Phase>({ k: "yukleniyor" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // Geliştirme modunda React bu etkiyi iki kez çalıştırır; kurulum yalnızca bir kez başlasın.
    if (started.current) return;
    started.current = true;
    const sb = supabaseBrowser();
    (async () => {
      const { data, error } = await sb.auth.mfa.listFactors();
      if (error) return setPhase({ k: "hata", msg: "Oturum bilgisi alınamadı. Yeniden giriş yap." });
      const verified = data.totp[0];
      if (verified) return setPhase({ k: "dogrula", factorId: verified.id });
      // Yarım kalmış kurulumları temizle, yenisini başlat.
      for (const f of data.all.filter((f) => f.status === "unverified")) await sb.auth.mfa.unenroll({ factorId: f.id });
      const en = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `AIOkul ${new Date().toISOString().slice(0, 16).replace("T", " ")} ${Math.random().toString(36).slice(2, 6)}` });
      if (en.error || !en.data) {
        console.error("MFA enroll", en.error);
        return setPhase({ k: "hata", msg: `İki adımlı doğrulama başlatılamadı (${en.error?.message ?? "bilinmeyen hata"}). Sayfayı yenileyip tekrar dene.` });
      }
      setPhase({ k: "kur", factorId: en.data.id, qr: en.data.totp.qr_code, secret: en.data.totp.secret });
    })();
  }, []);

  async function verify(factorId: string) {
    setBusy(true);
    setErr(null);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, "") });
    setBusy(false);
    if (error) return setErr("Kod hatalı veya süresi geçti. Uygulamadaki güncel 6 haneli kodu gir.");
    window.location.assign(next || "/");
  }

  if (phase.k === "yukleniyor") return <p className="muted">Yükleniyor…</p>;
  if (phase.k === "hata") return <p className="msg-err">{phase.msg}</p>;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        verify(phase.factorId);
      }}
    >
      {phase.k === "kur" ? (
        <>
          <p>
            Hesabın yönetici yetkisi taşıdığı için iki adımlı doğrulama zorunlu. Telefonuna Google Authenticator, Microsoft Authenticator
            veya benzeri bir uygulama kur, aşağıdaki karekodu okut ve uygulamanın gösterdiği 6 haneli kodu gir.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={phase.qr} alt="İki adımlı doğrulama karekodu" width={200} height={200} style={{ background: "#fff", padding: 8, borderRadius: 8 }} />
          <p className="muted small">Karekod okutamıyorsan bu anahtarı elle gir: <code>{phase.secret}</code></p>
        </>
      ) : (
        <p>Doğrulama uygulamandaki 6 haneli kodu gir.</p>
      )}
      <label>Kod
        <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus />
      </label>
      <button className="p" disabled={busy}>{busy ? "Doğrulanıyor…" : "Doğrula"}</button>
      {err && <p className="msg-err">{err}</p>}
    </form>
  );
}
