// Dünya kampüsü: kademeye göre çalışma salonları, soru tartışmaları ve etkinlikler.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS, subjectName, subjectsFor } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import { dt } from "@/lib/money";
import { NewRoom } from "./client";

export const dynamic = "force-dynamic";

const BAND: Record<string, string> = { ilkokul: "İlkokul", ortaokul: "Ortaokul", lise: "Lise" };

type Room = { id: string; kind: string; band: string; title: string; description: string; subject_id: string | null; starts_at: string | null; posts: number; online: number; last: string | null; going: number };

const RULES = [
  "Kampüs ders, çalışma ve öğrenme içindir. Boş sohbet, oyun ve dedikodu yok.",
  "Kişisel bilgi (telefon, adres, okul, sosyal medya) paylaşma ve sorma.",
  "Tanışma, flört, buluşma teklifi yok. Özel mesajlaşma yoktur.",
  "Reklam, satış, bağlantı paylaşımı yok.",
  "Cevabı direkt vermek yerine ipucu ver; kimseyle alay etme.",
  "Mesajlar gönderilmeden önce denetlenir; kurala uymayan mesaj yayımlanmaz. Gördüğün sorunu “Bildir” ile ilet.",
];

export default async function Kampus() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const q = <R,>(t: string, a: unknown[] = []) => tx.query<R>(t, a).then((r) => r.rows);
    const [who] = await q<{ band: string; can: boolean; mod: boolean; teacher: boolean; minor: boolean }>(
      `select public.campus_band($1) as band, public.campus_can(public.campus_band($1)) as can, public.campus_mod() as mod,
              exists (select 1 from public.teacher_profiles where user_id = $1 and published) as teacher,
              not public.ai_allowed($1, 'kampus') as minor`,
      [uid],
    );
    const rooms = await q<Room>(
      `select r.id, r.kind, r.band, r.title, r.description, r.subject_id, r.starts_at::text,
              (select count(*)::int from public.campus_posts p where p.room_id = r.id and p.status = 'yayinda') as posts,
              (select count(*)::int from public.campus_presence x where x.room_id = r.id and x.last_seen > now() - interval '2 minutes') as online,
              (select max(created_at)::text from public.campus_posts p where p.room_id = r.id and p.status = 'yayinda') as last,
              0 as going
       from public.campus_rooms r
       where r.status = 'acik' and (r.kind <> 'etkinlik' or r.starts_at > now() - interval '4 hours')
       order by r.kind, coalesce(r.starts_at, r.created_at)`,
    );
    const settings = head.student ? await loadSettings(tx, uid) : null;
    return { head, who, rooms, settings };
  });
  if (!d.head.student && !d.who.mod && !d.who.teacher) redirect("/panel");
  const blocked = d.head.student && !d.who.can;
  const subjects = (d.settings ? subjectsFor(d.settings.grade, d.settings.track) : SUBJECTS.filter((s) => s.grades[0] >= 5)).map((s) => ({ id: s.id, label: subjectName(s.id) }));
  const kinds: [string, string, string][] = [
    ["calisma", "Çalışma salonları", "Aynı anda sessizce çalışın: herkes ne çalıştığını yazar, ortak saat 50 dk çalışma, 10 dk mola."],
    ["tartisma", "Soru tartışmaları", "Takıldığın soruyu sor, başkalarına ipucu ver. En faydalı cevaplar öne çıkar."],
    ["etkinlik", "Etkinlikler", "Öğretmenlerin ve kampüs ekibinin düzenlediği canlı soru çözümleri, yarışmalar ve atölyeler."],
  ];

  return (
    <>
      <Header head={d.head} active="/kampus" />
      <main>
        <div className="wrap">
          <div className="row between">
            <div>
              <h2 style={{ margin: 0 }}>Dünya kampüsü</h2>
              <p className="muted" style={{ marginTop: 4 }}>
                {d.head.student ? `${BAND[d.who.band]} kampüsü · yalnızca kendi kademendeki öğrencilerle` : "Öğrenci kampüsü · öğretmen ve ekip görünümü"}
              </p>
            </div>
            {d.who.mod && <Link className="btn s" href="/kampus/moderasyon">Moderasyon</Link>}
          </div>

          {blocked ? (
            <section className="card">
              <h3>Kampüs için veli izni gerekiyor</h3>
              <p>
                18 yaşından küçük öğrenciler kampüse velinin izniyle katılır. Velin kendi hesabıyla girip Panel&apos;deki
                “AI ve kampüs izinleri” bölümünden “Dünya kampüsü” iznini açabilir. Bağlı velin yoksa Panel &gt; Velim bölümünden davet kodu üret.
              </p>
            </section>
          ) : (
            <>
              {kinds.map(([k, title, about]) => {
                const list = d.rooms.filter((r) => r.kind === k);
                return (
                  <section key={k} style={{ marginBottom: 20 }}>
                    <h3 style={{ marginBottom: 2 }}>{title}</h3>
                    <p className="muted small" style={{ marginTop: 0 }}>{about}</p>
                    <div className="grid">
                      {list.map((r) => (
                        <Link key={r.id} href={`/kampus/${r.id}`} className="card roomcard">
                          <b>{r.title}</b>
                          {!d.head.student && <span className="tag">{BAND[r.band]}</span>}
                          <span className="muted small">{r.description.slice(0, 120)}</span>
                          <span className="small">
                            {r.subject_id && <span className="tag">{subjectName(r.subject_id)}</span>}
                            {k === "calisma" && <>🟢 {r.online} kişi çalışıyor</>}
                            {k === "tartisma" && <>{r.posts} mesaj{r.last ? ` · son ${dt(r.last)}` : ""}</>}
                            {k === "etkinlik" && r.starts_at && <>📅 {dt(r.starts_at)}</>}
                          </span>
                        </Link>
                      ))}
                      {!list.length && <p className="empty">Henüz yok.</p>}
                    </div>
                  </section>
                );
              })}
              <div className="grid">
                <section className="card">
                  <h3>{d.head.student ? "Yeni oda aç" : "Etkinlik düzenle"}</h3>
                  <NewRoom event={!d.head.student} subjects={subjects} />
                </section>
                <section className="card">
                  <h3>Kampüs kuralları</h3>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {RULES.map((r) => <li key={r} style={{ marginBottom: 4 }}>{r}</li>)}
                  </ul>
                  <p className="muted small">Kampüste adın “Ad S.” biçiminde görünür; soyadın, okulun ve yaşın görünmez.</p>
                </section>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
