import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import type { PlanContent } from "@/lib/lesson-plan";
import { decideLesson, setLessonApproval } from "../account-actions";

export const dynamic = "force-dynamic";

const LETTERS = "ABCDE";
type Scope = { id: string | null; name: string; required: boolean; canToggle: boolean };
type Plan = { id: string; subject_id: string; topic: string; version: number; content: PlanContent; ai_review: string; created_at: string };
type Approval = { plan_id: string; tenant_id: string | null; approved: boolean; note: string; by: string | null };

export default async function DersOnay() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const [tenants, platform, plans, approvals] = await Promise.all([
      tx.query<{ id: string; name: string; lesson_approval: boolean; admin: boolean }>(
        `select t.id, t.name, t.lesson_approval, bool_or(m.role = 'okul_yoneticisi') as admin
         from public.memberships m join public.tenants t on t.id = m.tenant_id
         where m.user_id = $1 and m.active and t.kind = 'okul' and m.role in ('ogretmen', 'sinif_ogretmeni', 'okul_yoneticisi')
         group by t.id order by t.name`,
        [uid],
      ),
      tx.query<{ lesson_approval: boolean }>("select lesson_approval from public.platform_settings"),
      tx.query<Plan>(
        `select distinct on (subject_id, topic) id, subject_id, topic, version, content, ai_review, created_at::text
         from public.lesson_plans order by subject_id, topic, version desc limit 200`,
      ),
      tx.query<Approval>(
        `select a.plan_id, a.tenant_id, a.approved, a.note, p.full_name as by from public.lesson_approvals a
         left join public.profiles p on p.id = a.decided_by`,
      ),
    ]);
    return { head, tenants: tenants.rows, platform: platform.rows[0], plans: plans.rows, approvals: approvals.rows };
  });
  const platformScope = d.head.admin || d.head.staff === "icerik";
  if (!platformScope && !d.tenants.length) redirect("/panel");
  const scopes: Scope[] = [
    ...(platformScope ? [{ id: null, name: "Bireysel öğrenciler (platform)", required: d.platform.lesson_approval, canToggle: d.head.admin }] : []),
    ...d.tenants.map((t) => ({ id: t.id, name: t.name, required: t.lesson_approval, canToggle: t.admin })),
  ];
  const appr = (p: string, t: string | null) => d.approvals.find((a) => a.plan_id === p && a.tenant_id === t);
  const subj = (id: string) => SUBJECTS.find((s) => s.id === id);
  const plans = [...d.plans].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <>
      <Header head={d.head} active="/ders-onay" />
      <main>
        <div className="wrap">
          <h2>Ders anlatımları</h2>
          <p className="muted">
            AI öğretmenin tahtalı anlatımları konu başına bir kez hazırlanır ve ikinci bir AI tarafından denetlenir. İsterseniz öğrencilere
            açılmadan önce öğretmen onayı da istenebilir. Onay zorunlu değilse, AI denetiminden geçen anlatım hemen kullanılır.
          </p>
          <section className="card">
            <h3>Onay ayarı</h3>
            {scopes.map((s) => (
              <div key={s.id ?? "platform"} className="row between" style={{ padding: "6px 0" }}>
                <span>
                  <b>{s.name}</b>: {s.required ? "öğretmen onayı zorunlu" : "AI denetimi yeterli"}
                </span>
                {s.canToggle && (
                  <form action={setLessonApproval}>
                    {s.id && <input type="hidden" name="kurum" value={s.id} />}
                    <input type="hidden" name="zorunlu" value={String(!s.required)} />
                    <button className="s">{s.required ? "Onayı kapat" : "Öğretmen onayını zorunlu yap"}</button>
                  </form>
                )}
              </div>
            ))}
          </section>

          <h3 style={{ marginTop: 18 }}>Hazırlanan anlatımlar</h3>
          {plans.length === 0 && <p className="empty">Henüz hazırlanmış ders anlatımı yok. Öğrenciler bir konunun dersini açtığında burada görünür.</p>}
          {plans.map((p) => {
            const s = subj(p.subject_id);
            return (
              <details key={p.id} className="card" style={{ marginBottom: 10 }}>
                <summary className="row between">
                  <span>
                    <span className="muted small">{s?.exam} {s?.name}</span> <b>{p.topic}</b>{" "}
                    <span className="muted small">· {p.content.steps.length} adım · {new Date(p.created_at).toLocaleDateString("tr-TR")}</span>
                  </span>
                  <span className="row">
                    {scopes.map((sc) => {
                      const a = appr(p.id, sc.id);
                      return (
                        <span key={sc.id ?? "p"} className={`tag ${a ? (a.approved ? "ai-bitti" : "ai-tekrar") : ""}`} title={sc.name}>
                          {scopes.length > 1 ? `${sc.name}: ` : ""}{a ? (a.approved ? "Onaylandı" : "Reddedildi") : "Onay yok"}
                        </span>
                      );
                    })}
                  </span>
                </summary>
                <p className="muted small">AI denetimi: {p.ai_review}</p>
                <ol className="plan-preview">
                  {p.content.steps.map((st, i) => (
                    <li key={i}>
                      <span className="tag">{st.kind}</span> {st.say}
                      {st.board.length > 0 && <div className="muted small">Tahta: {st.board.map((b) => b.text).join(" · ")}</div>}
                      {st.cizim && <div className="muted small">(çizim var)</div>}
                      {st.kind === "soru" && (
                        <div className="small">
                          <b>Soru:</b> {st.question} — {st.choices.map((c, j) => `${LETTERS[j]}) ${c}`).join("  ")} — <b>Cevap: {LETTERS[st.answer]}</b>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
                {scopes.map((sc) => {
                  const a = appr(p.id, sc.id);
                  return (
                    <form key={sc.id ?? "p"} action={decideLesson} className="row" style={{ marginTop: 6 }}>
                      <input type="hidden" name="id" value={p.id} />
                      {sc.id && <input type="hidden" name="kurum" value={sc.id} />}
                      <span className="small" style={{ minWidth: 160 }}>{sc.name}</span>
                      <input name="not" placeholder="Not (isteğe bağlı)" defaultValue={a?.note ?? ""} maxLength={1000} style={{ flex: 1 }} />
                      <button className="p s" name="karar" value="onay">Onayla</button>
                      <button className="s" name="karar" value="ret">Reddet</button>
                      {a?.by && <span className="muted small">Son karar: {a.by}</span>}
                    </form>
                  );
                })}
              </details>
            );
          })}
        </div>
      </main>
    </>
  );
}
