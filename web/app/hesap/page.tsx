import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { SUPABASE } from "@/lib/mode";
import { currentAal, requireUser } from "@/lib/session";
import { supabaseServer } from "@/lib/supabase/server";
import { signOutEverywhere } from "../auth-actions";
import { removeFactor } from "../account-actions";
import { EmailForm, PasswordForm, ProfileForm } from "./forms";

export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { ogrenci: "Öğrenci", veli: "Veli", ogretmen: "Öğretmen", koc: "Koç", kurum: "Kurum hesabı" };

export default async function Hesap() {
  if (!SUPABASE) redirect("/panel");
  const uid = await requireUser();
  const { head, me } = await asUser(uid, async (tx) => ({
    head: await headerInfo(tx, uid),
    me: (await tx.query<{ full_name: string; birth_year: number | null; account_type: string }>(
      "select full_name, birth_year, account_type from public.profiles where id = $1", [uid],
    )).rows[0],
  }));
  const sb = await supabaseServer();
  const { data: user } = await sb.auth.getUser();
  const { data: factors } = await sb.auth.mfa.listFactors();
  const totp = factors?.totp ?? [];
  const aal = await currentAal();
  return (
    <>
      <Header head={head} active="/hesap" />
      <main>
        <div className="wrap">
          <h2>Hesabım</h2>
          <p className="muted">Hesap türü: {TYPE[me?.account_type ?? ""] ?? "-"}</p>
          <div className="grid">
            <section className="card"><h3>Profil</h3><ProfileForm name={me?.full_name ?? ""} birthYear={me?.birth_year ?? null} /></section>
            <section className="card"><h3>E-posta</h3><EmailForm email={user.user?.email ?? ""} /></section>
            <section className="card"><h3>Şifre</h3><PasswordForm /></section>
            <section className="card">
              <h3>İki adımlı doğrulama</h3>
              {totp.length ? (
                <>
                  <p className="msg-ok">Açık. Girişte doğrulama uygulamasındaki kod istenir.</p>
                  {totp.map((f) => (
                    <form key={f.id} action={removeFactor} className="line">
                      <input type="hidden" name="id" value={f.id} />
                      <span>{f.friendly_name || "Doğrulama uygulaması"}</span>
                      <button disabled={aal !== "aal2"} title={aal !== "aal2" ? "Önce kodla doğrulama yap" : undefined}>Kaldır</button>
                    </form>
                  ))}
                  <p className="muted small">Yönetici rolün varsa kaldırırsan bir sonraki girişte yeniden kurman istenir.</p>
                </>
              ) : (
                <>
                  <p>Kapalı. Hesabını şifre çalınmasına karşı korumak için açman önerilir; yönetici rollerinde zorunludur.</p>
                  <Link className="btn p" href="/iki-adim?kur=1&next=/hesap">İki adımlı doğrulamayı aç</Link>
                </>
              )}
            </section>
            <section className="card">
              <h3>Oturumlar</h3>
              <p className="muted">Telefonunu kaybettiysen veya şifrenin başkasında olduğundan şüpheleniyorsan tüm cihazlardan çık.</p>
              <form action={signOutEverywhere}><button>Tüm cihazlardan çıkış yap</button></form>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
