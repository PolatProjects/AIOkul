import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { SUPABASE } from "@/lib/mode";
import { currentUserId } from "@/lib/session";
import { safeNext } from "@/lib/landing";
import { SignupForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Kayit({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!SUPABASE) redirect("/");
  const next = safeNext((await searchParams).next);
  if (await currentUserId()) redirect(next || "/panel");
  return (
    <AuthShell title="Kayıt ol" wide>
      <SignupForm next={next} invited={next.startsWith("/davet/")} />
    </AuthShell>
  );
}
