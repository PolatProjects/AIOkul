import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { SUPABASE } from "@/lib/mode";
import { currentUserId } from "@/lib/session";
import { NewPasswordForm } from "./form";

export const dynamic = "force-dynamic";

export default async function SifreYenile() {
  if (!SUPABASE) redirect("/");
  if (!(await currentUserId())) redirect("/giris?hata=baglanti");
  return (
    <AuthShell title="Yeni şifre belirle">
      <NewPasswordForm />
    </AuthShell>
  );
}
