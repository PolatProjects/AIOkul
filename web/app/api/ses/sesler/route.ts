import { currentUserId } from "@/lib/session";
import { defaultVoice, listVoices, ttsAvailable } from "@/lib/tts";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await currentUserId())) return Response.json({ voices: [] }, { status: 401 });
  if (!ttsAvailable()) return Response.json({ voices: [], available: false });
  try {
    return Response.json({ voices: await listVoices(), default: await defaultVoice(), available: true });
  } catch (e) {
    return Response.json({ voices: [], available: false, error: e instanceof Error ? e.message : "Ses listesi alınamadı." });
  }
}
