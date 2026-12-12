// Metni doğal sesle seslendirir (ElevenLabs). Önbellekteki sesler ücretsiz döner.
import { currentUserId } from "@/lib/session";
import { defaultVoice, listVoices, synth, ttsAvailable } from "@/lib/tts";

export const dynamic = "force-dynamic";

// Kötüye kullanıma karşı kişi başına dakikada en fazla 30 yeni (önbellekte olmayan) seslendirme.
const hits = new Map<string, number[]>();
function allow(uid: string) {
  const now = Date.now();
  const list = (hits.get(uid) ?? []).filter((t) => now - t < 60_000);
  if (list.length >= 30) return false;
  list.push(now);
  hits.set(uid, list);
  return true;
}

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return new Response("Giriş yapın.", { status: 401 });
  if (!ttsAvailable()) return new Response("Doğal ses ayarlı değil.", { status: 404 });
  const b = (await req.json().catch(() => null)) as { text?: string; voice?: string; previous?: string; next?: string } | null;
  const text = String(b?.text ?? "").trim();
  if (!text) return new Response("Metin boş.", { status: 400 });
  try {
    const voices = await listVoices();
    const voice = voices.some((v) => v.id === b?.voice) ? b!.voice! : await defaultVoice();
    if (!voice) return new Response("Ses bulunamadı.", { status: 404 });
    // Önce önbelleğe bakılır; yeni üretim sınırlıdır.
    const res = await synth(text, voice, { previous: b?.previous, next: b?.next, guard: () => allow(uid) });
    return new Response(new Uint8Array(res.audio), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Ses üretilemedi.", { status: 502 });
  }
}
