// Kampüs moderasyonu: raporlanan ve kontrol bekleyen mesajlar. Yalnızca süper admin, destek ve içerik ekibi.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { dt } from "@/lib/money";
import { ModButtons } from "../client";

export const dynamic = "force-dynamic";

const REASON: Record<string, string> = { reklam: "Reklam", flort: "Flört", kisisel_bilgi: "Kişisel bilgi", zorbalik: "Zorbalık", konu_disi: "Konu dışı", diger: "Diğer" };

export default async function Moderasyon() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const mod = (await tx.query<{ m: boolean }>("select public.campus_mod() as m")).rows[0].m;
    if (!mod) return { head, mod, posts: [] };
    const posts = (
      await tx.query<{ id: string; body: string; status: string; mod_reason: string; created_at: string; who: string; room: string; room_id: string; reasons: string[] | null }>(
        `select p.id, p.body, p.status, p.mod_reason, p.created_at::text, public.campus_name(p.author_id) as who, r.title as room, r.id as room_id,
                (select array_agg(distinct x.reason) from public.campus_reports x where x.post_id = p.id and not x.resolved) as reasons
         from public.campus_posts p join public.campus_rooms r on r.id = p.room_id
         where p.status = 'incelemede' or exists (select 1 from public.campus_reports x where x.post_id = p.id and not x.resolved)
         order by p.created_at desc limit 100`,
      )
    ).rows;
    return { head, mod, posts };
  });
  if (!d.mod) redirect("/kampus");
  return (
    <>
      <Header head={d.head} active="/kampus" />
      <main>
        <div className="wrap">
          <h2>Kampüs moderasyonu</h2>
          <p className="muted">Raporlanan ve AI&apos;ın emin olamadığı mesajlar. Gizlenen mesajı yalnızca yazarı ve moderatörler görür. Her işlem denetim kaydına yazılır.</p>
          <section className="card">
            {d.posts.length ? d.posts.map((p) => (
              <div key={p.id} className="line" style={{ alignItems: "flex-start" }}>
                <span>
                  <b>{p.who}</b> · <Link href={`/kampus/${p.room_id}`}>{p.room}</Link> · <span className="muted small">{dt(p.created_at)}</span>
                  <br />
                  {p.body}
                  <br />
                  {p.status === "incelemede" && <span className="tag ai-tekrar">Kontrol bekliyor{p.mod_reason ? `: ${p.mod_reason}` : ""}</span>}
                  {(p.reasons ?? []).map((x) => <span key={x} className="tag">{REASON[x] ?? x}</span>)}
                </span>
                <span className="row" style={{ gap: 6 }}>
                  {p.status !== "yayinda" && <ModButtons id={p.id} hidden />}
                  {p.status !== "gizli" && <ModButtons id={p.id} hidden={false} />}
                </span>
              </div>
            )) : <p className="empty">Bekleyen iş yok.</p>}
          </section>
        </div>
      </main>
    </>
  );
}
