"use client";
// Dünya kampüsü istemci parçaları: oda açma, çalışma salonu (ortak saat + varlık), mesaj yazma, rapor, katılım.
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createRoom, heartbeat, leaveRoom, markHelpful, moderatePost, reportPost, rsvp } from "../campus-actions";

export function NewRoom({ event, subjects }: { event: boolean; subjects: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(createRoom, {});
  const router = useRouter();
  const [tz, setTz] = useState("+03:00");
  useEffect(() => {
    const m = -new Date().getTimezoneOffset();
    setTz(`${m >= 0 ? "+" : "-"}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`);
  }, []);
  useEffect(() => {
    const id = state.ok?.split("|")[1];
    if (id) router.push(`/kampus/${id}`);
  }, [state.ok, router]);
  return (
    <form action={action}>
      <input type="hidden" name="tz" value={tz} />
      {event ? (
        <input type="hidden" name="tur" value="etkinlik" />
      ) : (
        <label>
          Oda türü
          <select name="tur" defaultValue="tartisma">
            <option value="tartisma">Soru tartışması</option>
            <option value="calisma">Sessiz çalışma salonu</option>
          </select>
        </label>
      )}
      <label>Başlık<input name="baslik" required maxLength={120} placeholder={event ? "Örn. Türev maratonu" : "Örn. Paragraf sorularında takılanlar"} /></label>
      <label>Açıklama<textarea className="full" name="aciklama" rows={2} maxLength={1000} /></label>
      <label>
        Ders (isteğe bağlı)
        <select name="ders" defaultValue="">
          <option value="">Genel</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      {event && (
        <div className="row">
          <label style={{ flex: 1 }}>
            Kademe
            <select name="kademe" defaultValue="lise">
              <option value="ilkokul">İlkokul</option>
              <option value="ortaokul">Ortaokul</option>
              <option value="lise">Lise</option>
            </select>
          </label>
          <label style={{ flex: 1 }}>Tarih ve saat<input type="datetime-local" name="zaman" required /></label>
          <label style={{ flex: 1 }}>Süre (dk)<input type="number" name="sure" defaultValue={60} min={15} max={240} /></label>
        </div>
      )}
      <button className="p" disabled={pending} style={{ marginTop: 8 }}>{pending ? "Açılıyor…" : event ? "Etkinlik oluştur" : "Oda aç"}</button>
      {state.error && <p className="msg-err">{state.error}</p>}
    </form>
  );
}

/** Ortak çalışma saati: herkes aynı anda çalışır ve aynı anda mola verir (her saatin 0-50. dakikası çalışma, 50-60 mola). */
export function StudyRoom({ room, people, me }: { room: string; people: { name: string; focus: string; me: boolean }[]; me: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  const [focus, setFocus] = useState("");
  const [joined, setJoined] = useState(me);
  const router = useRouter();
  const focusRef = useRef(focus);
  focusRef.current = focus;
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!joined) return;
    const beat = () => heartbeat(room, focusRef.current).then(() => router.refresh());
    beat();
    const t = setInterval(beat, 45_000);
    return () => clearInterval(t);
  }, [joined, room, router]);
  if (!now) return null;
  const m = now.getMinutes();
  const work = m < 50;
  const left = work ? 50 * 60 - (m * 60 + now.getSeconds()) : 60 * 60 - (m * 60 + now.getSeconds());
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <div>
      <div className={`studyclock ${work ? "work" : "rest"}`}>
        <span>{work ? "Çalışma" : "Mola"}</span>
        <b>{mm}:{ss}</b>
        <span className="small">{work ? "Telefonu bırak, odaklan." : "Kalk, su iç, gözlerini dinlendir."}</span>
      </div>
      {joined ? (
        <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
          <input value={focus} onChange={(e) => setFocus(e.target.value)} maxLength={120} placeholder="Şu an ne çalışıyorsun? (örn. Türev soruları)" style={{ flex: 1 }} />
          <button className="s" onClick={() => heartbeat(room, focus).then(() => router.refresh())}>Güncelle</button>
          <button className="s" onClick={() => { setJoined(false); leaveRoom(room); }}>Odadan çık</button>
        </div>
      ) : (
        <button className="p" style={{ marginTop: 10 }} onClick={() => setJoined(true)}>Odaya gir ve çalışmaya başla</button>
      )}
      <h3 style={{ marginTop: 16 }}>Şu an çalışanlar · {people.length}</h3>
      {people.length ? (
        <div className="people">
          {people.map((p, i) => (
            <span key={i} className={`person${p.me ? " me" : ""}`}><b>{p.name}</b>{p.focus && <span className="muted small"> · {p.focus}</span>}</span>
          ))}
        </div>
      ) : (
        <p className="empty">Şu an kimse yok. İlk sen başla!</p>
      )}
    </div>
  );
}

export function PostForm({ room, parent, placeholder }: { room: string; parent?: string; placeholder: string }) {
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"soru" | "mesaj">("soru");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: string; note?: string } | null>(null);
  const router = useRouter();
  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/kampus/mesaj", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room, parent, body, kind }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setMsg({ err: j.error || "Gönderilemedi." });
      else {
        setBody("");
        setMsg(j.status === "incelemede" ? { note: j.note } : null);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ marginTop: 8 }}>
      <textarea className="full" value={body} onChange={(e) => setBody(e.target.value)} rows={parent ? 2 : 3} maxLength={2000} placeholder={placeholder} />
      <div className="row" style={{ marginTop: 6 }}>
        {!parent && (
          <select value={kind} onChange={(e) => setKind(e.target.value as "soru" | "mesaj")} style={{ width: "auto" }}>
            <option value="soru">Soru</option>
            <option value="mesaj">Yorum</option>
          </select>
        )}
        <button className={parent ? "s" : "p"} onClick={send} disabled={busy || body.trim().length < 2}>{busy ? "Denetleniyor…" : parent ? "Cevapla" : "Gönder"}</button>
      </div>
      {msg?.err && <p className="msg-err">{msg.err}</p>}
      {msg?.note && <p className="muted small">{msg.note}</p>}
    </div>
  );
}

export function PostTools({ id, room, canHelpful }: { id: string; room: string; canHelpful: boolean }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="small row" style={{ gap: 8 }}>
      {canHelpful && <button className="link" disabled={pending} onClick={() => start(() => markHelpful(id, room))}>👍 İşime yaradı</button>}
      {done ? (
        <span className="muted">{done}</span>
      ) : open ? (
        <select defaultValue="" onChange={(e) => e.target.value && start(async () => setDone(await reportPost(id, e.target.value)))} style={{ width: "auto" }}>
          <option value="" disabled>Neden?</option>
          <option value="konu_disi">Konu dışı</option>
          <option value="zorbalik">Hakaret / zorbalık</option>
          <option value="flort">Flört / tanışma</option>
          <option value="kisisel_bilgi">Kişisel bilgi</option>
          <option value="reklam">Reklam</option>
          <option value="diger">Diğer</option>
        </select>
      ) : (
        <button className="link" onClick={() => setOpen(true)}>Bildir</button>
      )}
    </span>
  );
}

export function Rsvp({ room, going }: { room: string; going: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className={going ? "s" : "p"} disabled={pending} onClick={() => start(() => rsvp(room, !going))}>
      {going ? "✓ Katılıyorum (vazgeç)" : "Katılacağım"}
    </button>
  );
}

export function ModButtons({ id, hidden }: { id: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className="s" disabled={pending} onClick={() => start(() => moderatePost(id, !hidden))}>{hidden ? "Yayına al" : "Gizle"}</button>
  );
}

/** Odayı belirli aralıkla yeniler (yeni mesajlar ve çalışanlar). */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
