// E-posta bağlantıları (kayıt doğrulama, şifre yenileme, e-posta değişikliği) buraya döner.
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/account";
import { landingFor, safeNext } from "@/lib/landing";

const TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  let next = safeNext(url.searchParams.get("next"));
  const sb = await supabaseServer();
  let ok = false;
  if (tokenHash && type && TYPES.includes(type)) {
    const { error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
    if (type === "recovery") next = "/sifre-yenile";
  } else if (code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    ok = !error;
  }
  if (!ok) return NextResponse.redirect(new URL("/giris?hata=baglanti", url.origin));
  const { data } = await sb.auth.getClaims();
  const uid = data?.claims?.sub;
  if (uid) await ensureProfile(uid, "");
  if (!next || next === "/") next = uid ? await landingFor(uid) : "/";
  return NextResponse.redirect(new URL(next, url.origin));
}
