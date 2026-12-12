import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { SUPABASE } from "@/lib/mode";
import { currentAal, requireUser } from "@/lib/session";
import { landingFor, safeNext } from "@/lib/landing";
import { logout } from "../actions";
import { MfaClient } from "./client";

export const dynamic = "force-dynamic";

export default async function IkiAdim({ searchParams }: { searchParams: Promise<{ next?: string; kur?: string }> }) {
  if (!SUPABASE) redirect("/");
  const sp = await searchParams;
  const uid = await requireUser({ skipMfa: true });
  const next = safeNext(sp.next) || (await landingFor(uid));
  if ((await currentAal()) === "aal2" && !sp.kur) redirect(next);
  return (
    <AuthShell title="İki adımlı doğrulama">
      <MfaClient next={next} />
      <form action={logout} style={{ marginTop: 14 }}>
        <button>Çıkış yap</button>
      </form>
    </AuthShell>
  );
}
