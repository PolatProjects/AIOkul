// Kampüs odası: çalışma salonu (ortak saat + çalışanlar), soru tartışması veya etkinlik.
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { subjectName } from "@/lib/curriculum";
import { dt } from "@/lib/money";
import { AutoRefresh, ModButtons, PostForm, PostTools, Rsvp, StudyRoom } from "../client";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Post = { id: string; parent_id: string | null; kind: string; body: string; status: string; helpful: number; created_at: string; who: string; mine: boolean; liked: boolean };

export default async function Oda({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const q = <R,>(t: string, a: unknown[] = []) => tx.query<R>(t, a).then((r) => r.rows);
    // RLS: başka kademenin veya izni olmayanın odası boş döner.
    const [room] = await q<{ id: string; kind: string; band: string; title: string; description: string; subject_id: string | null; starts_at: string | null; minutes: number | null; status: string; host: string | null; hosting: boolean }>(
      `select id, kind, band, title, description, subject_id, starts_at::text, minutes, status,
              case when host_id is not null then public.campus_name(host_id) end as host, host_id = $2 as hosting
       from public.campus_rooms where id = $1`,
      [id, uid],
    );
    if (!room) return { head, room: null };
    const [posts, people, going, mod] = await Promise.all([
      q<Post>(
        `select p.id, p.parent_id, p.kind, p.body, p.status, p.helpful, p.created_at::text, public.campus_name(p.author_id) as who,
                p.author_id = $2 as mine, exists (select 1 from public.campus_helpful h where h.post_id = p.id and h.user_id = $2) as liked
         from public.campus_posts p where p.room_id = $1 order by p.created_at`,
        [id, uid],
      ),
      q<{ name: string; focus: string; me: boolean }>(
        `select public.campus_name(user_id) as name, focus, user_id = $2 as me from public.campus_presence
         where room_id = $1 and last_seen > now() - interval '2 minutes' order by last_seen desc`,
        [id, uid],
      ),
      q<{ me: boolean; n: number }>(
        "select exists (select 1 from public.campus_rsvps where room_id = $1 and user_id = $2) as me, (select count(*)::int from public.campus_rsvps where room_id = $1) as n",
        [id, uid],
      ),
      q<{ m: boolean }>("select public.campus_mod() as m"),
    ]);
    return { head, room, posts, people, going: going[0], mod: mod[0].m };
  });
  if (!d.room) {
    return (
      <>
        <Header head={d.head} active="/kampus" />
        <main><div className="wrap"><section className="card"><h2>Oda bulunamadı</h2><p className="empty">Bu oda kapanmış olabilir ya da senin kademende değil.</p><Link className="btn s" href="/kampus">Kampüse dön</Link></section></div></main>
      </>
    );
  }
  const r = d.room;
  const posts = d.posts!;
  const tops = posts.filter((p) => !p.parent_id);
  const answers = (pid: string) => posts.filter((p) => p.parent_id === pid).sort((a, b) => b.helpful - a.helpful || a.created_at.localeCompare(b.created_at));
  const canWrite = r.status === "acik" && (d.head.student || r.hosting || d.mod);

  const PostView = ({ p }: { p: Post }) => (
    <div className={`post ${p.kind}${p.status !== "yayinda" ? " hiddenpost" : ""}`}>
      <div className="row between small">
        <span><b>{p.who}</b> · <span className="muted">{dt(p.created_at)}</span>{p.kind === "soru" && <span className="tag">Soru</span>}{p.helpful > 0 && <span className="tag ai-bitti">👍 {p.helpful}</span>}</span>
        {p.status !== "yayinda" && <span className="tag ai-tekrar">{p.status === "incelemede" ? "Moderatör kontrolünde" : "Gizlendi"}</span>}
      </div>
      <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{p.body}</p>
      <div className="row" style={{ gap: 10 }}>
        {!p.mine && p.status === "yayinda" && d.head.student && <PostTools id={p.id} room={r.id} canHelpful={!p.liked && p.kind === "cevap"} />}
        {d.mod && <ModButtons id={p.id} hidden={p.status !== "yayinda"} />}
      </div>
    </div>
  );

  return (
    <>
      <Header head={d.head} active="/kampus" />
      <main>
        <div className="wrap">
          <AutoRefresh seconds={r.kind === "calisma" ? 60 : 30} />
          <div className="row between">
            <div>
              <span className="muted small">
                {r.kind === "calisma" ? "Çalışma salonu" : r.kind === "tartisma" ? "Soru tartışması" : "Etkinlik"}
                {r.subject_id ? ` · ${subjectName(r.subject_id)}` : ""}{r.host ? ` · açan: ${r.host}` : ""}
              </span>
              <h2 style={{ margin: 0 }}>{r.title}</h2>
            </div>
            <Link className="btn s" href="/kampus">Kampüs</Link>
          </div>
          {r.description && <p>{r.description}</p>}

          {r.kind === "calisma" ? (
            <section className="card">
              {d.head.student ? (
                <StudyRoom room={r.id} people={d.people!} me={d.people!.some((p) => p.me)} />
              ) : (
                <p className="muted">Şu an {d.people!.length} öğrenci çalışıyor.</p>
              )}
            </section>
          ) : (
            <>
              {r.kind === "etkinlik" && (
                <section className="card" style={{ marginBottom: 16 }}>
                  <p style={{ margin: 0 }}>
                    📅 <b>{r.starts_at ? dt(r.starts_at) : "Tarih yakında"}</b>{r.minutes ? ` · ${r.minutes} dk` : ""} · {d.going!.n} kişi katılacak
                  </p>
                  {d.head.student && <div style={{ marginTop: 8 }}><Rsvp room={r.id} going={d.going!.me} /></div>}
                  <p className="muted small" style={{ marginBottom: 0 }}>Etkinlik bağlantısı başlamadan önce düzenleyen tarafından bu sayfada paylaşılır.</p>
                </section>
              )}
              <section className="card">
                {canWrite && <PostForm room={r.id} placeholder={r.kind === "etkinlik" ? "Etkinlikle ilgili sorunu yaz…" : "Takıldığın soruyu yaz: ne denedin, nerede takıldın?"} />}
                <div style={{ marginTop: 12 }}>
                  {tops.length === 0 && <p className="empty">Henüz mesaj yok. İlk soruyu sen sor!</p>}
                  {tops.slice().reverse().map((p) => (
                    <div key={p.id} className="thread">
                      <PostView p={p} />
                      <div className="answers">
                        {answers(p.id).map((a) => <PostView key={a.id} p={a} />)}
                        {canWrite && p.kind === "soru" && p.status === "yayinda" && <PostForm room={r.id} parent={p.id} placeholder="İpucu ya da çözüm yolu yaz…" />}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
