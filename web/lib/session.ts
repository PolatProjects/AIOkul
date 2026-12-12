// Giriş yapan kişinin kimliği. Supabase modunda doğrulanmış JWT'den, demo modunda örnek kişi çerezinden.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SUPABASE } from "./mode";

export const COOKIE = "aiokul_uid";
export const LOGIN_PATH = SUPABASE ? "/giris" : "/";

export async function currentUserId(): Promise<string | null> {
  if (SUPABASE) {
    const { currentClaims } = await import("./supabase/server");
    return (await currentClaims())?.sub ?? null;
  }
  const v = (await cookies()).get(COOKIE)?.value;
  return v && /^[0-9a-f-]{36}$/.test(v) ? v : null;
}

/** Oturumun iki adımlı doğrulamayla açılıp açılmadığı (demo modunda her zaman evet). */
export async function currentAal(): Promise<"aal1" | "aal2"> {
  if (!SUPABASE) return "aal2";
  const { currentClaims } = await import("./supabase/server");
  return (await currentClaims())?.aal === "aal2" ? "aal2" : "aal1";
}

/**
 * Giriş zorunlu sayfalar için. Supabase modunda yönetici rolleri (platform çalışanı, okul ve
 * yayınevi yöneticisi) iki adımlı doğrulama olmadan devam edemez.
 */
export async function requireUser(opts: { skipMfa?: boolean } = {}): Promise<string> {
  const id = await currentUserId();
  if (!id) redirect(LOGIN_PATH);
  if (SUPABASE && !opts.skipMfa && (await currentAal()) !== "aal2") {
    const { needsMfa } = await import("./account");
    if (await needsMfa(id)) redirect("/iki-adim");
  }
  return id;
}
