// Sunucu tarafı doğal ses (ElevenLabs). Anahtar yalnızca sunucuda, web/.env.local içinde durur.
// Aynı metin aynı sesle bir kez üretilir ve diskte saklanır: tahtalı derslerin anlatımı her öğrenci için yeniden ücretlendirilmez.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const API = process.env.ELEVENLABS_API_BASE || "https://api.elevenlabs.io/v1";
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
const CACHE = path.join(process.cwd(), ".data", "ses");

export const ttsAvailable = () => Boolean(process.env.ELEVENLABS_API_KEY);
const key = () => process.env.ELEVENLABS_API_KEY ?? "";

export type Voice = { id: string; name: string; note: string };
let voiceCache: { at: number; list: Voice[] } | null = null;

/** Hesaptaki sesler (10 dakika bellekte tutulur). */
export async function listVoices(): Promise<Voice[]> {
  if (!ttsAvailable()) return [];
  if (voiceCache && Date.now() - voiceCache.at < 600_000) return voiceCache.list;
  const r = await fetch(`${API}/voices`, { headers: { "xi-api-key": key() } });
  if (!r.ok) throw new Error(r.status === 401 ? "ElevenLabs anahtarı geçersiz ya da Voices okuma izni yok." : `ElevenLabs ses listesi alınamadı (${r.status}).`);
  const j = (await r.json()) as { voices: { voice_id: string; name: string; labels?: Record<string, string> }[] };
  const list = j.voices.map((v) => ({
    id: v.voice_id,
    name: v.name,
    note: [({ female: "kadın", male: "erkek" } as Record<string, string>)[v.labels?.gender ?? ""] ?? v.labels?.gender, v.labels?.accent]
      .filter(Boolean)
      .join(", "),
  }));
  voiceCache = { at: Date.now(), list };
  return list;
}

export async function defaultVoice(): Promise<string> {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID;
  return (await listVoices())[0]?.id ?? "";
}

/** Metni seslendirir; önbellekte varsa oradan döner. cached: ücretlendirilmeden geldiyse true. */
export async function synth(text: string, voiceId: string, ctx: { previous?: string; next?: string; guard?: () => boolean } = {}) {
  const t = text.trim().slice(0, 2500);
  const id = createHash("sha256").update(`${MODEL}|${voiceId}|${t}`).digest("hex");
  const file = path.join(CACHE, `${id}.mp3`);
  try {
    return { audio: await readFile(file), cached: true };
  } catch {
    // önbellekte yok
  }
  if (ctx.guard && !ctx.guard()) throw new Error("Çok hızlı istek; biraz bekle.");
  const r = await fetch(`${API}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: t,
      model_id: MODEL,
      previous_text: ctx.previous?.slice(-500) || undefined,
      next_text: ctx.next?.slice(0, 500) || undefined,
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true },
    }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    // ElevenLabs hatayı {"detail":{"status":"...","message":"..."}} biçiminde döner.
    let code = "";
    let msg = detail;
    try {
      const d = JSON.parse(detail).detail;
      code = String(d?.status ?? d?.code ?? "");
      msg = String(d?.message ?? detail);
    } catch {
      // düz metin
    }
    const all = `${code} ${msg}`;
    if (/free.?user|library voice|paid.?plan|upgrade/i.test(all)) throw new Error("Bu ses ücretsiz planda API ile kullanılamıyor; listeden başka bir ses seç (ElevenLabs'in kendi hazır sesleri ücretsiz planda çalışır).");
    if (/quota_exceeded|insufficient|not enough credits|credit/i.test(all)) throw new Error("ElevenLabs kredisi yetmiyor (anahtarın kredi sınırı da dolmuş olabilir).");
    if (r.status === 401) throw new Error(`ElevenLabs anahtarı reddetti: ${msg.slice(0, 160)}`);
    throw new Error(`Ses üretilemedi (${r.status}): ${msg.slice(0, 160)}`);
  }
  const audio = Buffer.from(await r.arrayBuffer());
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, audio);
  return { audio, cached: false };
}
