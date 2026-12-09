import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { ensurePlan } from "@/lib/student";
import { DAYS, thisWeek } from "@/lib/plan";
import { SUBJECTS } from "@/lib/curriculum";
import { PlanCheck, RegenerateButton } from "./client";

export const dynamic = "force-dynamic";

export default async function Plan() {
  const uid = await requireUser();
  const { head, items } = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    return { head, items: head.student ? await ensurePlan(tx, uid) : [] };
  });
  if (!head.student) redirect("/panel");
  const { today } = thisWeek();
  const name = (id: string | null) => {
    const s = SUBJECTS.find((x) => x.id === id);
    return s ? `${s.exam} ${s.name}` : null;
  };
  const doneCount = items.filter((i) => i.done).length;
  return (
    <>
      <Header title={head.name} sub={head.sub} active="/plan" student />
      <main>
        <div className="wrap">
          <div className="row between" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Bu hafta</h2>
            <RegenerateButton />
          </div>
          <p className="muted">
            Plan, bitmemiş konulardan ve son TYT denemesinde zayıf çıkan derslerden otomatik oluşur. {doneCount} / {items.length} görev tamam.
          </p>
          <div className="week">
            {DAYS.map((d, i) => (
              <section key={d} className={`card day ${i === today ? "today" : ""}`}>
                <h3>{d}{i === today ? " · bugün" : ""}</h3>
                {items.filter((it) => it.day === i).map((it) => (
                  <PlanCheck key={it.id} id={it.id} label={it.label} done={it.done} tag={name(it.subject_id)} />
                ))}
              </section>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
