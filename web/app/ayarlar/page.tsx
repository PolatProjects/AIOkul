import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/student";
import { SettingsForm } from "./client";

export const dynamic = "force-dynamic";

export default async function Ayarlar() {
  const uid = await requireUser();
  const { head, s } = await asUser(uid, async (tx) => ({ head: await headerInfo(tx, uid), s: await loadSettings(tx, uid) }));
  if (!head.student) redirect("/panel");
  const days = Math.max(0, Math.round((new Date(`${s.exam_date}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5));
  return (
    <>
      <Header title={head.name} sub={head.sub} active="/ayarlar" student />
      <main>
        <div className="wrap">
          <h2>Ayarlar</h2>
          <p className="muted">Sınava {days.toLocaleString("tr-TR")} gün kaldı.</p>
          <SettingsForm s={s} />
        </div>
      </main>
    </>
  );
}
