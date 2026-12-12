"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { speakTr, useTurkishVoice, voiceLabel } from "@/lib/voice";
import { BROWSER, speakServer, stopServer, useServerVoice } from "@/lib/server-voice";

type Step = { text: string; correct: boolean; error_type: string; comment: string };
type Look = {
  visible: boolean;
  status: "bekliyor" | "devam" | "hata" | "bitti" | "yanlis_bitti" | "okunamiyor";
  say: string;
  question: string;
  subject_id: string;
  topic: string;
  steps: Step[];
  habits?: Record<string, string>;
};
type Log = { at: number; who: "ai" | "sen"; text: string; status?: Look["status"] };

const STATUS: Record<Look["status"], [string, string]> = {
  bekliyor: ["Bekliyor", "st-wait"],
  devam: ["Doğru gidiyorsun", "st-ok"],
  hata: ["Bir hata var", "st-err"],
  bitti: ["Doğru bitti", "st-ok"],
  yanlis_bitti: ["Sonuç yanlış", "st-err"],
  okunamiyor: ["Kâğıdı göremiyorum", "st-wait"],
};
const ERR: Record<string, string> = {
  okuma: "Soruyu okuma", islem: "İşlem hatası", kavram: "Kavram eksiği",
  strateji: "Yanlış yöntem", zaman: "Zaman yönetimi", kontrol: "Kontrol etmeme",
};

const SAMPLE_W = 64;
const SAMPLE_H = 48;
const MIN_GAP_MS = 8000; // iki otomatik bakış arası en az
const CHANGE = 6; // kağıtta yeni yazı sayılacak ortalama piksel farkı (0-255)
const MOTION = 4; // el hareketi sayılacak kareler arası fark

type SR = { lang: string; interimResults: boolean; onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
type SRCtor = new () => SR;

function diff(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

export function CameraTeacher({ subjects }: { subjects: { id: string; label: string }[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const small = useRef<HTMLCanvasElement | null>(null);
  const prevSample = useRef<Uint8ClampedArray | null>(null);
  const sentSample = useRef<Uint8ClampedArray | null>(null);
  const stable = useRef(0);
  const lastSent = useRef(0);
  const busyRef = useRef(false);
  const history = useRef<string[]>([]);
  const firstSeen = useRef(new Map<string, number>());
  const habits = useRef<Record<string, string>>({});
  const startedAt = useRef(0);
  const logEnd = useRef<HTMLDivElement>(null);

  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [on, setOn] = useState(false); // kamera açık
  const [running, setRunning] = useState(false); // otomatik izleme
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  const [log, setLog] = useState<Log[]>([]);
  const [checks, setChecks] = useState(0);
  const [voice, setVoice] = useState(true);
  const [subject, setSubject] = useState("");
  const [ask, setAsk] = useState("");
  const [listening, setListening] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [srOk, setSrOk] = useState(false);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    setSrOk(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  const tts = useTurkishVoice();
  const nat = useServerVoice();
  const say = useCallback(
    (text: string) => {
      if (nat.active) speakServer(text, nat.chosen, { onFail: () => speakTr(text, tts.voice) });
      else speakTr(text, tts.voice);
    },
    [nat.active, nat.chosen, tts.voice],
  );
  const speak = useCallback(
    (text: string) => {
      if (!voice) return;
      say(text);
    },
    [voice, say],
  );
  useEffect(() => () => stopServer(), []);

  function stopCamera() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
    setRunning(false);
  }

  async function startCamera(id = cameraId) {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Bu tarayıcı kameraya erişemiyor. Telefondan açıyorsan adresin https ile başlaması gerekir.");
      return;
    }
    stopCamera();
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: id ? { deviceId: { exact: id }, width: { ideal: 1920 } } : { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setOn(true);
      const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
      setCameras(list);
      const cur = s.getVideoTracks()[0]?.getSettings().deviceId;
      if (cur) setCameraId(cur);
      if (!startedAt.current) startedAt.current = Date.now();
    } catch {
      setError("Kamera açılamadı. Tarayıcının kamera iznini verdiğinden emin ol.");
    }
  }

  useEffect(() => () => stopCamera(), []);

  function sample(): Uint8ClampedArray | null {
    const v = video.current;
    if (!v || !v.videoWidth) return null;
    small.current ??= Object.assign(document.createElement("canvas"), { width: SAMPLE_W, height: SAMPLE_H });
    const ctx = small.current.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(v, 0, 0, SAMPLE_W, SAMPLE_H);
    const d = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    const g = new Uint8ClampedArray(SAMPLE_W * SAMPLE_H);
    for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
    return g;
  }

  function frame(): Promise<Blob | null> {
    const v = video.current;
    if (!v || !v.videoWidth) return Promise.resolve(null);
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.82));
  }

  const send = useCallback(
    async (mode: "otomatik" | "kontrol" | "soru", question = "") => {
      if (busyRef.current) return;
      const blob = await frame();
      if (!blob) return;
      busyRef.current = true;
      setBusy(true);
      lastSent.current = Date.now();
      sentSample.current = sample();
      if (mode === "soru") setLog((l) => [...l, { at: Date.now(), who: "sen", text: question }]);
      try {
        const fd = new FormData();
        fd.set("kare", blob, "kare.jpg");
        fd.set("mod", mode);
        fd.set("soru", question);
        fd.set("ders", subject);
        fd.set("sure", String(Math.round((Date.now() - startedAt.current) / 1000)));
        fd.set("gecmis", history.current.slice(-6).join("\n"));
        const res = await fetch("/api/kamera", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? "Bir hata oldu.");
          if (res.status === 403 || res.status === 401) setRunning(false);
          return;
        }
        setError(null);
        setChecks((n) => n + 1);
        const lk = data.look as Look;
        setLook(lk);
        const now = Date.now();
        for (const s of lk.steps) if (!firstSeen.current.has(s.text)) firstSeen.current.set(s.text, now);
        // Alışkanlıklar: her alışkanlık için en son kesinleşen gözlem tutulur.
        for (const [h, v] of Object.entries(lk.habits ?? {})) if (v === "evet" || v === "hayir") habits.current[h] = v;
        const min = Math.round((now - startedAt.current) / 60000);
        const wrong = lk.steps.filter((s) => !s.correct).map((s) => s.text).join(" | ");
        history.current.push(
          `${min}. dk [${lk.status}] ${lk.steps.length} adım${wrong ? `, hatalı: ${wrong}` : ""}${lk.say ? `; söylediğin: "${lk.say}"` : ""}`,
        );
        if (lk.say) {
          setLog((l) => [...l, { at: now, who: "ai", text: lk.say, status: lk.status }]);
          speak(lk.say);
        }
        if (lk.status === "bitti") setRunning(false);
      } catch {
        setError("Sunucuya ulaşılamadı.");
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subject, speak],
  );

  // Değişim algılama: kâğıtta yeni bir şey yazıldıysa ve el çekildiyse (görüntü durduysa) bak.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const s = sample();
      if (!s) return;
      const motion = prevSample.current ? diff(s, prevSample.current) : 99;
      prevSample.current = s;
      stable.current = motion < MOTION ? stable.current + 1 : 0;
      const changed = sentSample.current ? diff(s, sentSample.current) : 99;
      if (!busyRef.current && stable.current >= 2 && changed > CHANGE && Date.now() - lastSent.current > MIN_GAP_MS) {
        send("otomatik");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [running, send]);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: "nearest" });
  }, [log]);

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = "tr-TR";
    r.interimResults = false;
    r.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript?.trim();
      if (t) send("soru", t);
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    speechSynthesis?.cancel();
    setListening(true);
    r.start();
  }

  async function finish() {
    setRunning(false);
    const steps = (look?.steps ?? []).map((s) => ({ ...s, t: firstSeen.current.get(s.text) }));
    const res = await fetch("/api/kamera/bitir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_id: look?.subject_id !== "bilinmiyor" ? look?.subject_id : subject,
        topic: look?.topic,
        question: look?.question,
        started_ms: startedAt.current,
        steps,
        habits: habits.current,
        checks,
        status: look?.status,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaved(data.saved ? `Kaydedildi: ${data.summary}` : "Kâğıtta çözüm adımı görülmediği için kaydedilecek bir şey yok.");
    stopCamera();
    // Yeni oturum için sıfırla
    history.current = [];
    firstSeen.current.clear();
    habits.current = {};
    startedAt.current = 0;
    sentSample.current = null;
    setLook(null);
    setChecks(0);
    setLog([]);
  }

  const st = look ? STATUS[look.status] : null;

  return (
    <div className="cam">
      <section className="card">
        <div className="camview">
          <video ref={video} playsInline muted aria-label="Kamera görüntüsü" />
          {!on && (
            <div className="camoff">
              <p>Kamerayı defterine veya test kâğıdına çevir. Görüntü kaydedilmez.</p>
              <button className="p" onClick={() => startCamera()}>Kamerayı aç</button>
            </div>
          )}
          {on && st && <span className={`camstatus ${st[1]}`}>{busy ? "Bakıyor…" : st[0]}</span>}
          {on && !st && busy && <span className="camstatus st-wait">Bakıyor…</span>}
        </div>
        {on && (
          <>
            <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
              {running ? (
                <button onClick={() => setRunning(false)}>Duraklat</button>
              ) : (
                <button className="p" onClick={() => { setSaved(null); setRunning(true); if (!lastSent.current || !look) send("otomatik"); }}>
                  {look ? "Devam et" : "İzlemeye başla"}
                </button>
              )}
              <button onClick={() => send("kontrol")} disabled={busy}>Şimdi kontrol et</button>
              {srOk && (
                <button onClick={listen} disabled={busy || listening}>{listening ? "Dinliyorum…" : "🎤 Sesli sor"}</button>
              )}
              <button onClick={finish} disabled={busy}>Bitir ve kaydet</button>
            </div>
            <form
              className="row"
              style={{ marginTop: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (ask.trim()) send("soru", ask.trim());
                setAsk("");
              }}
            >
              <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Takıldığın yeri yaz (örn. ikinci satırda ne yapmalıyım?)" maxLength={600} style={{ flex: 1 }} />
              <button disabled={busy || !ask.trim()}>Sor</button>
            </form>
          </>
        )}
        <div className="row" style={{ marginTop: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ flex: 1, minWidth: 180 }}>
            Ders (isteğe bağlı)
            <select value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">Kâğıttan anlasın</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          {cameras.length > 1 && (
            <label style={{ flex: 1, minWidth: 180 }}>
              Kamera
              <select value={cameraId} onChange={(e) => { setCameraId(e.target.value); startCamera(e.target.value); }}>
                {cameras.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Kamera ${i + 1}`}</option>)}
              </select>
            </label>
          )}
          <label className="check" style={{ flex: "none" }}>
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Sesli konuş
          </label>
          {voice && nat.available && (
            <label style={{ flex: "none" }}>
              Öğretmenin sesi
              <select value={nat.chosen} onChange={(e) => nat.choose(e.target.value)}>
                {nat.voices.map((v) => <option key={v.id} value={v.id}>{v.name}{v.note ? ` (${v.note})` : ""}</option>)}
                <option value={BROWSER}>Tarayıcı sesi (ücretsiz)</option>
              </select>
            </label>
          )}
          {voice && !nat.active && tts.voices.length > 0 && (
            <label style={{ flex: "none" }}>
              {nat.available ? "Tarayıcı sesi" : "Öğretmenin sesi"}
              <select value={tts.chosen} onChange={(e) => tts.choose(e.target.value)}>
                {tts.voices.map((v) => <option key={v.name} value={v.name}>{voiceLabel(v)}</option>)}
              </select>
            </label>
          )}
          {voice && (
            <button type="button" className="s" onClick={() => say("Merhaba, ben senin öğretmeninim. Soruyu birlikte çözelim, takıldığın yerde sana yardım edeceğim.")}>
              Sesi dinle
            </button>
          )}
        </div>
        {voice && !nat.active && tts.voices.length === 0 && <p className="muted small">Bu tarayıcıda Türkçe ses bulunamadı. Microsoft Edge veya Google Chrome kullanırsan öğretmen Türkçe konuşur.</p>}
        {voice && !nat.active && tts.voices.length > 0 && !tts.natural && (
          <p className="muted small">Daha doğal, insan gibi bir ses için bu sayfayı Microsoft Edge ile aç; orada &quot;Emel&quot; ve &quot;Ahmet&quot; adlı doğal Türkçe sesler var.</p>
        )}
        {voice && nat.active && <p className="muted small">Doğal ses ElevenLabs kredisi kullanır; kamerada her uyarı yeni ses olduğu için ders anlatımından hızlı tüketir.</p>}
        {error && <p className="msg-err">{error}</p>}
        {saved && <p className="msg-ok">{saved}</p>}
        <p className="muted small">
          Öğretmen yalnızca kâğıtta yeni bir şey yazdığında ve elini çektiğinde bakar; doğru gidiyorsan susar, hata görünce uyarır.
          Her bakış AI anahtarından küçük bir harcama yapar{checks ? ` (bu oturumda ${checks} bakış)` : ""}.
        </p>
      </section>

      <section className="card">
        <h3>Öğretmen ne diyor</h3>
        {look?.question && <p className="muted small">Soru: {look.question}</p>}
        <div className="camlog">
          {log.length ? (
            log.map((m, i) => (
              <div key={i} className={`bubble ${m.who === "ai" ? "assistant" : "user"}${m.status === "hata" || m.status === "yanlis_bitti" ? " warn" : ""}`}>
                {m.text}
              </div>
            ))
          ) : (
            <p className="empty">{on ? "Çözmeye başla. Doğru gittiğin sürece sessiz kalır." : "Kamerayı açınca burada konuşur."}</p>
          )}
          <div ref={logEnd} />
        </div>
        <h3 style={{ marginTop: 14 }}>Kâğıttaki adımlar</h3>
        {look?.steps.length ? (
          <ol className="camsteps">
            {look.steps.map((s, i) => (
              <li key={i} className={s.correct ? "ok" : "bad"}>
                <span>{s.correct ? "✓" : "✗"} {s.text}</span>
                {/* Açıklama cevabı ele verebileceği için oturum sırasında yalnızca hata türü gösterilir. */}
                {!s.correct && ERR[s.error_type] && <span className="muted small">{ERR[s.error_type]}</span>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty">Henüz adım görülmedi.</p>
        )}
      </section>
    </div>
  );
}
