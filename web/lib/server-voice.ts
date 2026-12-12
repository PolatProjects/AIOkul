"use client";
// Sunucudaki doğal ses (ElevenLabs) için istemci yardımcıları. Anahtar sunucuda kalır; burada yalnızca /api/ses çağrılır.
import { useEffect, useState } from "react";
import { stopSpeaking } from "@/lib/voice";
import { toSpoken } from "@/lib/speakable";

const KEY = "aiokul_dogal_ses";
export const BROWSER = "tarayici";

export type ServerVoice = { id: string; name: string; note: string };

/** Doğal ses ayarlıysa sesleri getirir. chosen === BROWSER ise tarayıcı sesi kullanılır. */
export function useServerVoice() {
  const [available, setAvailable] = useState(false);
  const [voices, setVoices] = useState<ServerVoice[]>([]);
  const [chosen, setChosen] = useState(BROWSER);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    fetch("/api/ses/sesler")
      .then((r) => r.json())
      .then((j: { voices?: ServerVoice[]; default?: string; available?: boolean; error?: string }) => {
        if (off) return;
        if (j.error) setError(j.error);
        if (!j.available || !j.voices?.length) return;
        setAvailable(true);
        setVoices(j.voices);
        const saved = localStorage.getItem(KEY) ?? "";
        const ok = saved === BROWSER || j.voices.some((v) => v.id === saved);
        setChosen(ok ? saved : (j.default || j.voices[0].id));
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  const choose = (id: string) => {
    setChosen(id);
    localStorage.setItem(KEY, id);
  };
  return { available, voices, chosen, choose, error, active: available && chosen !== BROWSER };
}

// Aynı metin aynı sesle bir kez indirilir (sonraki adım önceden hazırlanır).
const urls = new Map<string, Promise<string>>();
function load(raw: string, voice: string, ctx: { previous?: string; next?: string }) {
  const text = toSpoken(raw);
  const k = `${voice}|${text}`;
  let p = urls.get(k);
  if (!p) {
    p = fetch("/api/ses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice, previous: ctx.previous, next: ctx.next }),
    }).then(async (r) => {
      if (!r.ok) throw new Error((await r.text()) || "Ses alınamadı.");
      return URL.createObjectURL(await r.blob());
    });
    p.catch(() => urls.delete(k));
    urls.set(k, p);
  }
  return p;
}

export function prefetchServer(text: string, voice: string, ctx: { previous?: string; next?: string } = {}) {
  if (text.trim()) load(text, voice, ctx).catch(() => {});
}

let current: HTMLAudioElement | null = null;
let seq = 0;

export function stopServer() {
  seq++;
  if (current) {
    current.pause();
    current.onended = null;
    current = null;
  }
}

/** Doğal sesle okur. Ses alınamazsa onFail çağrılır (çağıran tarayıcı sesine döner). */
export function speakServer(
  text: string,
  voice: string,
  opts: { rate?: number; previous?: string; next?: string; onEnd?: () => void; onFail?: (msg: string) => void },
) {
  stopServer();
  stopSpeaking();
  const my = seq;
  load(text, voice, opts)
    .then((url) => {
      if (my !== seq) return;
      const a = new Audio(url);
      a.playbackRate = opts.rate ?? 1;
      a.onended = () => my === seq && opts.onEnd?.();
      current = a;
      return a.play();
    })
    .catch((e: unknown) => {
      if (my !== seq) return;
      opts.onFail?.(e instanceof Error ? e.message : "Ses çalınamadı.");
    });
}
