import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { SUPABASE } from "@/lib/mode";
import { currentUserId } from "@/lib/session";
import { landingFor, safeNext } from "@/lib/landing";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Giris({ searchParams }: { searchParams: Promise<{ next?: string; hata?: string }> }) {
  if (!SUPABASE) redirect("/");
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const uid = await currentUserId();
  if (uid) redirect(next || (await landingFor(uid)));
  return (
    <AuthShell title="Giriş yap">
      {sp.hata === "baglanti" && <p className="note">Bağlantı geçersiz veya süresi dolmuş. Yeniden giriş yapmayı ya da şifre yenilemeyi dene.</p>}
      <LoginForm next={next} />
    </AuthShell>
  );
}
