import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { asUser } from "@/lib/db";
import { currentUserId, LOGIN_PATH } from "@/lib/session";
import { ROLE_LABEL, STAFF_LABEL } from "@/lib/roles";
import { acceptInvitation } from "../../account-actions";
import { logout } from "../../actions";

export const dynamic = "force-dynamic";

const STATE: Record<string, string> = {
  iptal: "Bu davet iptal edilmiş.",
  kullanildi: "Bu davet daha önce kullanılmış.",
  suresi_doldu: "Bu davetin süresi dolmuş. Davet edenden yeni bir bağlantı iste.",
};

export default async function Davet({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ hata?: string }> }) {
  const { token } = await params;
  const { hata } = await searchParams;
  const uid = await currentUserId();
  const here = `/davet/${encodeURIComponent(token)}`;
  if (!uid) {
    return (
      <AuthShell title="Davet">
        <p>AIOkul&apos;a davet edildin. Daveti kabul etmek için giriş yap veya yeni hesap aç.</p>
        <div className="row" style={{ marginTop: 12 }}>
          <Link className="btn p" href={`/kayit?next=${encodeURIComponent(here)}`}>Kayıt ol</Link>
          <Link className="btn" href={`${LOGIN_PATH}?next=${encodeURIComponent(here)}`}>Giriş yap</Link>
        </div>
      </AuthShell>
    );
  }
  const info = (
    await asUser(uid, (tx) =>
      tx.query<{ tenant_name: string | null; tenant_kind: string | null; role: string | null; staff_role: string | null; email: string | null; state: string }>(
        "select * from public.invitation_info($1)",
        [token],
      ),
    )
  ).rows[0];
  if (!info) redirect("/");
  const what = info.staff_role
    ? `AIOkul platform ekibine ${STAFF_LABEL[info.staff_role] ?? info.staff_role} olarak`
    : `${info.tenant_name} ${info.tenant_kind === "yayinevi" ? "yayınevine" : "okuluna"} ${ROLE_LABEL[info.role ?? ""] ?? info.role} olarak`;
  return (
    <AuthShell title="Davet">
      <p>{what} davet edildin.</p>
      {info.email && <p className="muted small">Bu davet yalnızca {info.email} adresiyle kabul edilebilir.</p>}
      {hata && <p className="msg-err">{hata}</p>}
      {info.state === "gecerli" ? (
        <form action={acceptInvitation} style={{ marginTop: 12 }}>
          <input type="hidden" name="token" value={token} />
          <button className="p">Daveti kabul et</button>
        </form>
      ) : (
        <p className="note">{STATE[info.state]}</p>
      )}
      <form action={logout} style={{ marginTop: 12 }}>
        <span className="muted small">Başka bir hesapla mı kabul edeceksin? </span>
        <button>Çıkış yap</button>
      </form>
    </AuthShell>
  );
}
