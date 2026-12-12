"use client";

import { useEffect, useState } from "react";
import { toSpoken } from "@/lib/speakable";

const KEY = "aiokul_ses";

/** Doğal (sinir ağı) Türkçe sesleri öne alır: Edge'de "Online (Natural)", Chrome'da "Google Türkçe". */
function score(v: SpeechSynthesisVoice) {
  const n = v.name.toLowerCase();
  let s = 0;
  if (n.includes("natural") || n.includes("neural")) s += 10;
  if (n.includes("online")) s += 4;
  if (n.includes("google")) s += 6;
  if (n.includes("premium") || n.includes("enhanced")) s += 6;
  if (!v.localService) s += 1;
  return s;
}

export function voiceLabel(v: SpeechSynthesisVoice) {
  const nice = score(v) >= 6 ? " (doğal)" : "";
  return v.name.replace(/\s*-\s*Turkish.*$/i, "").replace(/^Microsoft\s+/i, "") + nice;
}

/** Tarayıcıdaki Türkçe sesler (iyiden kötüye) ve kullanıcının seçtiği ses. */
export function useTurkishVoice() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const load = () => {
      const tr = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("tr"));
      tr.sort((a, b) => score(b) - score(a));
      setVoices(tr);
      const saved = localStorage.getItem(KEY) ?? "";
      setChosen(tr.some((v) => v.name === saved) ? saved : (tr[0]?.name ?? ""));
    };
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  const choose = (name: string) => {
    setChosen(name);
    localStorage.setItem(KEY, name);
  };
  const voice = voices.find((v) => v.name === chosen) ?? null;
  const natural = voice ? score(voice) >= 6 : false;
  return { voices, voice, chosen, choose, natural };
}

/** Metni cümle cümle okur (uzun metinde bazı tarayıcıların sesi kesmesini önler, daha doğal duraklar). */
export function speakTr(text: string, voice: SpeechSynthesisVoice | null, opts: { rate?: number; onEnd?: () => void } = {}) {
  if (typeof speechSynthesis === "undefined" || !text) {
    opts.onEnd?.();
    return;
  }
  speechSynthesis.cancel();
  text = toSpoken(text);
  const parts = (text.match(/[^.!?…]+[.!?…]*/g) ?? [text]).map((x) => x.trim()).filter(Boolean);
  const base = voice && score(voice) >= 6 ? 1 : 0.95;
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = "tr-TR";
    if (voice) u.voice = voice;
    u.rate = base * (opts.rate ?? 1);
    u.pitch = 1;
    if (i === parts.length - 1 && opts.onEnd) u.onend = () => opts.onEnd?.();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
