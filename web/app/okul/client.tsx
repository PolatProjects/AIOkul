"use client";
// Okul günü: ders saatleri, zil ve sıradaki ders. Saatler tarayıcıda (öğrencinin saatine göre) hesaplanır.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type Period = { id: string; label: string; subject: string | null; href: string | null; done: boolean };

const LESSON = 40; // dk
const BREAK = 10;

function startOf(day: Date) {
  const weekend = day.getDay() === 0 || day.getDay() === 6;
  const d = new Date(day);
  d.setHours(weekend ? 10 : 16, 0, 0, 0);
  return d;
}
const hm = (d: Date) => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

/** Zil: kısa, yumuşak iki ton (ses dosyası yok). */
function ring() {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new C();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.35);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.35 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.35 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.35);
      o.stop(ctx.currentTime + i * 0.35 + 0.65);
    });
  } catch {
    // ses açılamadı
  }
}

export function SchoolDay({ periods }: { periods: Period[] }) {
  const [now, setNow] = useState<Date | null>(null);
  const [bell, setBell] = useState(false);
  const lastPhase = useRef<string>("");
  useEffect(() => {
    setNow(new Date());
    setBell(localStorage.getItem("aiokul_zil") === "1");
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  if (!now) return <p className="muted">Ders programı hazırlanıyor…</p>;
  const start = startOf(now);
  const slots = periods.map((p, i) => {
    const s = new Date(start.getTime() + i * (LESSON + BREAK) * 60_000);
    const e = new Date(s.getTime() + LESSON * 60_000);
    return { ...p, s, e };
  });
  const cur = slots.find((x) => now >= x.s && now < x.e);
  const next = slots.find((x) => x.s > now);
  const phase = cur ? `ders-${cur.id}` : next ? `teneffus-${next.id}` : "bitti";
  if (bell && lastPhase.current && lastPhase.current !== phase) ring();
  lastPhase.current = phase;
  const mins = (d: Date) => Math.max(0, Math.ceil((d.getTime() - now.getTime()) / 60_000));

  return (
    <div>
      <div className="bellbar">
        {cur ? (
          <span>🔔 <b>Şu an {cur.label}</b> · dersin bitmesine {mins(cur.e)} dk</span>
        ) : next ? (
          <span>☕ {now < start ? "Okul günün başlamadı" : "Teneffüs"} · sıradaki ders <b>{next.label}</b> {mins(next.s)} dk sonra ({hm(next.s)})</span>
        ) : slots.length ? (
          <span>🎒 Bugünün dersleri bitti. Haftalık karnene göz at.</span>
        ) : (
          <span>Bugün için ders yok.</span>
        )}
        <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={bell} style={{ width: "auto" }}
            onChange={(e) => { setBell(e.target.checked); localStorage.setItem("aiokul_zil", e.target.checked ? "1" : "0"); if (e.target.checked) ring(); }} />
          Zil sesi
        </label>
      </div>
      <ol className="periods">
        {slots.map((x, i) => {
          const state = x.done ? "bitti" : cur?.id === x.id ? "simdi" : x.e <= now ? "gecti" : "sirada";
          return (
            <li key={x.id} className={`period ${state}`}>
              <span className="ptime">{i + 1}. ders<br />{hm(x.s)}–{hm(x.e)}</span>
              <span className="pbody">
                <b>{x.label}</b>
                {x.subject && <span className="muted small"> · {x.subject}</span>}
                <br />
                <span className="small">
                  {x.done ? "✓ Tamamlandı" : state === "simdi" ? "Şimdi" : state === "gecti" ? "Saati geçti, yine de çalışabilirsin" : "Sırada"}
                </span>
              </span>
              <span className="row" style={{ gap: 6 }}>
                {x.href && <Link className={`btn s${state === "simdi" ? " p" : ""}`} href={x.href}>Derse gir</Link>}
                <Link className="btn s" href="/kamera">Kamerayla çöz</Link>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
