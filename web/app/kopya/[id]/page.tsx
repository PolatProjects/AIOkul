// Öğretmenin dijital kopyası: paketler, kopyanın dersleri, sohbet, video kütüphanesi, puan ve yorumlar.
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { subjectName } from "@/lib/curriculum";
import { tl } from "@/lib/money";
import { BuyPackage, ReviewForm, TwinChat } from "../client";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Kopya({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const q = <R,>(t: string, a: unknown[] = []) => tx.query<R>(t, a).then((r) => r.rows);
    const [head, card, prof, access, packages, subs, lessons, reviews, rating, canReview, mine] = await Promise.all([
      headerInfo(tx, uid),
      q<{ name: string; published: boolean; lessons: number }>("select name, published, lessons::int from public.twin_card($1)", [id]),
      q<{ display_name: string; headline: string; bio: string; subjects: string[] }>(
        "select display_name, headline, bio, subjects from public.teacher_profiles where user_id = $1",
        [id],
      ),
      q<{ ok: boolean }>("select public.has_twin_access($1) as ok", [id]),
      q<{ id: string; title: string; description: string; price_kurus: number; live_minutes: number; twin_access: boolean; videos: { title: string; url: string }[] }>(
        "select id, title, description, price_kurus, live_minutes, twin_access, videos from public.teacher_packages where teacher_id = $1 and published order by price_kurus",
        [id],
      ),
      q<{ package_id: string; ends_at: string; videos: { title: string; url: string }[]; live_minutes: number; title: string }>(
        `select s.package_id, s.ends_at::text, p.videos, p.live_minutes, p.title from public.package_subscriptions s
         join public.teacher_packages p on p.id = s.package_id
         where s.student_id = $1 and p.teacher_id = $2 and s.ends_at > now()`,
        [uid, id],
      ),
      q<{ id: string; subject_id: string; topic: string; status: string }>(
        "select id, subject_id, topic, status from public.twin_lessons where teacher_id = $1 order by subject_id, topic",
        [id],
      ),
      q<{ id: string; rating: number; comment: string; who: string | null }>(
        "select id, rating, comment, public.reviewer_name(id) as who from public.teacher_reviews where teacher_id = $1 and not hidden order by created_at desc limit 20",
        [id],
      ),
      q<{ avg: string | null; n: number }>("select avg::text, n::int from public.teacher_rating($1)", [id]),
      q<{ ok: boolean }>("select public.can_review($1) as ok", [id]),
      q<{ rating: number; comment: string }>("select rating, comment from public.teacher_reviews where teacher_id = $1 and student_id = $2", [id, uid]),
    ]);
    return { head, card: card[0], prof: prof[0], access: access[0].ok, packages, subs, lessons, reviews, rating: rating[0], canReview: canReview[0].ok, mine: mine[0] ?? null };
  });
  if (!d.prof) notFound();
  const self = id === uid;
  const twinName = d.card?.name ?? `${d.prof.display_name} (AI)`;
  const hasTwin = Boolean(d.card) && (d.card!.published || self);
  const videos = d.subs.flatMap((s) => s.videos);
  const live = d.subs.reduce((a, s) => a + s.live_minutes, 0);

  return (
    <>
      <Header head={d.head} active={d.head.student ? "/ozel-ders" : "/ogretmenlik"} />
      <main>
        <div className="wrap">
          <div className="row between">
            <div>
              <h1 style={{ margin: 0 }}>{d.prof.display_name}</h1>
              <p className="muted" style={{ margin: "4px 0" }}>
                {d.prof.headline}
                {d.rating?.n ? ` · ★ ${d.rating.avg} (${d.rating.n} yorum)` : ""}
              </p>
            </div>
            <Link className="btn s" href={d.head.student ? "/ozel-ders" : "/ogretmenlik"}>Geri</Link>
          </div>
          <p>{d.prof.bio}</p>
          <div className="row" style={{ flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
            {d.prof.subjects.map((s) => <span key={s} className="tag">{subjectName(s)}</span>)}
          </div>

          {d.subs.length > 0 && (
            <p className="note">Etkin paketin: <b>{d.subs.map((s) => s.title).join(", ")}</b> · {new Date(d.subs[0].ends_at).toLocaleDateString("tr-TR")} tarihine kadar{live ? ` · bu ay ${live} dk canlı ders hakkın var (Özel ders sayfasından saat seç)` : ""}.</p>
          )}

          <div className="grid">
            {hasTwin && d.access ? (
              <>
                <section className="card">
                  <h2>{twinName}</h2>
                  <p className="muted small">{self ? "Kopyanızı öğrenci gibi deneyin." : `${d.prof.display_name}'in üslubuyla konuşan dijital AI kopyası. Gerçek öğretmen değil, yapay zekâdır.`}</p>
                  <TwinChat twin={id} name={twinName} />
                </section>
                <section className="card">
                  <h2>Kopyanın dersleri</h2>
                  {d.lessons.length ? (
                    d.lessons.map((l) => (
                      <div key={l.id} className="line">
                        <span>
                          <b>{l.topic}</b>
                          <br />
                          <span className="muted small">{subjectName(l.subject_id)}{self && l.status !== "yayinda" ? " · onay bekliyor" : ""}</span>
                        </span>
                        <Link className="btn s p" href={`/kopya/${id}/ders/${l.id}`}>Derse gir</Link>
                      </div>
                    ))
                  ) : (
                    <p className="empty">Öğretmen henüz kopyasının dersini yayınlamadı.</p>
                  )}
                  {videos.length > 0 && (
                    <>
                      <h3 style={{ marginTop: 14 }}>Video kütüphanesi</h3>
                      {videos.map((v, i) => (
                        <p key={i} style={{ margin: "0 0 4px" }}>▶ <a href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a></p>
                      ))}
                    </>
                  )}
                </section>
              </>
            ) : (
              <section className="card">
                <h2>{hasTwin ? twinName : "Dijital kopya"}</h2>
                <p className="muted">
                  {hasTwin
                    ? `${d.prof.display_name}'in üslubuyla ders anlatan dijital AI kopyası. ${d.card!.lessons} hazır ders. Bir paket alınca kopyayla sınırsız ders ve sohbet açılır.`
                    : "Bu öğretmenin henüz yayında bir dijital kopyası yok. Paketle video kütüphanesine ve canlı derslere erişebilirsin."}
                </p>
              </section>
            )}

            {!self && (
              <section className="card">
                <h2>Paketler</h2>
                {d.packages.length ? (
                  d.packages.map((p) => {
                    const active = d.subs.some((s) => s.package_id === p.id);
                    return (
                      <div key={p.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
                        <div className="row between">
                          <b>{p.title}</b>
                          <span className="price">{tl(p.price_kurus)}<span className="muted small"> / ay</span></span>
                        </div>
                        {p.description && <p style={{ margin: "4px 0" }}>{p.description}</p>}
                        <p className="muted small" style={{ margin: "4px 0" }}>
                          {[p.twin_access && "Dijital kopyayla sınırsız ders ve sohbet", p.live_minutes > 0 && `Ayda ${p.live_minutes} dk canlı ders`, p.videos.length > 0 && `${p.videos.length} video`].filter(Boolean).join(" · ")}
                        </p>
                        {d.head.student ? (active ? <span className="tag ai-bitti">Etkin</span> : <BuyPackage id={p.id} label="Paketi al (demo ödeme)" />) : null}
                      </div>
                    );
                  })
                ) : (
                  <p className="empty">Henüz paket yok.</p>
                )}
              </section>
            )}

            <section className="card">
              <h2>Yorumlar</h2>
              {d.reviews.length ? d.reviews.map((r) => (
                <p key={r.id} style={{ margin: "0 0 8px" }}>
                  <span aria-label={`${r.rating} yıldız`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span> <b>{r.who}</b>
                  {r.comment && <><br />{r.comment}</>}
                </p>
              )) : <p className="empty">Henüz yorum yok.</p>}
              {d.head.student && d.canReview && (
                <>
                  <h3>Senin yorumun</h3>
                  <ReviewForm teacher={id} mine={d.mine} />
                </>
              )}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
