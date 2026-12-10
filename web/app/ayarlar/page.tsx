import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/student";
import { targetExam } from "@/lib/curriculum";
import { SettingsForm } from "./client";

export const dynamic = "force-dynamic";

export default async function Ayarlar() {
  const uid = await requireUser();
  const { head, s } = await asUser(uid, async (tx) => ({ head: await headerInfo(tx, uid), s: await loadSettings(tx, uid) }));
  if (!head.student) redirect("/panel");
  const exam = targetExam(s.grade);
  const days = Math.max(0, Math.round((new Date(`${s.exam_date}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5));
  return (
    <>
      <Header head={head} active="/ayarlar" />
      <main>
        <div className="wrap">
          <h2>Ayarlar</h2>
          {exam && <p className="muted">{exam}&apos;ye {days.toLocaleString("tr-TR")} gün kaldı.</p>}
          <SettingsForm s={s} />
        </div>
      </main>
    </>
  );
}
