"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signUp } from "../auth-actions";
import { GRADES, gradeLabel } from "@/lib/curriculum";

const TYPES = [
  ["ogrenci", "Öğrenciyim", "Okulsuz, kendi başıma çalışacağım. Okulun davet koduyla sonra okula da katılabilirim."],
  ["veli", "Veliyim", "Çocuğumun ürettiği kodla ona bağlanır, gelişimini görür, AI izinlerini yönetirim."],
  ["ogretmen", "Öğretmenim", "Bağımsız özel ders veririm veya okulumun davetiyle katılırım."],
  ["koc", "Koçum", "Öğrencinin kodla bağladığı eğitim koçuyum."],
  ["kurum", "Okul veya yayınevi", "Kurumum için başvuru yapacağım. Platform onaylayınca kurum yöneticisi olurum."],
] as const;

export function SignupForm({ next, invited }: { next: string; invited: boolean }) {
  const [state, action, pending] = useActionState(signUp, {});
  const [type, setType] = useState<string>(invited ? "ogretmen" : "ogrenci");
  const [birth, setBirth] = useState("");
  const minor = type === "ogrenci" && /^\d{4}$/.test(birth) && new Date().getFullYear() - Number(birth) < 18;

  if (state.ok) {
    return (
      <div className="stack">
        <p className="note">
          <b>{state.ok}</b> adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıklayınca hesabın açılır.
          E-posta gelmezse gereksiz (spam) klasörüne bak.
        </p>
        <Link className="btn" href="/giris">Giriş ekranına dön</Link>
      </div>
    );
  }
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <fieldset className="types">
        <legend className="small"><b>Hesap türü</b></legend>
        {TYPES.map(([k, label, desc]) => (
          <label key={k} className={`typecard${type === k ? " on" : ""}`}>
            <input type="radio" name="tur" value={k} checked={type === k} onChange={() => setType(k)} />
            <span><b>{label}</b><span className="muted small">{desc}</span></span>
          </label>
        ))}
      </fieldset>
      {invited && <p className="muted small">Davet bağlantısıyla geldin; hesap türün ne olursa olsun davetteki rolü kayıttan sonra alırsın.</p>}
      <label>Ad soyad<input name="ad" autoComplete="name" required minLength={3} maxLength={120} /></label>
      <label>E-posta<input name="email" type="email" autoComplete="email" required /></label>
      <div className="row">
        <label style={{ flex: 1 }}>Şifre<input name="password" type="password" autoComplete="new-password" required minLength={10} /></label>
        <label style={{ flex: 1 }}>Şifre (tekrar)<input name="password2" type="password" autoComplete="new-password" required minLength={10} /></label>
      </div>
      <p className="muted small" style={{ marginTop: -6 }}>En az 10 karakter; harf ve rakam içersin.</p>
      {type === "ogrenci" && (
        <div className="row">
          <label style={{ flex: 1 }}>Doğum yılı
            <input name="dogum" inputMode="numeric" pattern="[0-9]{4}" placeholder="2012" required value={birth} onChange={(e) => setBirth(e.target.value)} />
          </label>
          <label style={{ flex: 1 }}>Sınıf
            <select name="sinif" defaultValue="9">
              {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
            </select>
          </label>
        </div>
      )}
      {minor && (
        <label className="check">
          <input type="checkbox" name="veli_onay" />
          <span>18 yaşından küçüğüm; velim bu kaydı biliyor ve onaylıyor. AI öğretmen ve kamera, velim kendi hesabından izin verince açılır.</span>
        </label>
      )}
      <label className="check">
        <input type="checkbox" name="kosullar" required />
        <span>
          <Link href="/kosullar" target="_blank">Kullanım koşullarını</Link> ve <Link href="/kvkk" target="_blank">KVKK aydınlatma metnini</Link> okudum, kabul ediyorum.
        </span>
      </label>
      <button className="p" disabled={pending}>{pending ? "Hesap açılıyor…" : "Kayıt ol"}</button>
      {state.error && <p className="msg-err">{state.error}</p>}
      <p>Zaten hesabın var mı? <Link href={`/giris${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Giriş yap</Link></p>
    </form>
  );
}
