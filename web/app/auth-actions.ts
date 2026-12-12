"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { asUser } from "@/lib/db";
import { ensureProfile } from "@/lib/account";
import { landingFor, safeNext } from "@/lib/landing";
import { requireUser } from "@/lib/session";
import type { FormState } from "./actions";

const ACCOUNT_TYPES = ["ogrenci", "veli", "ogretmen", "koc", "kurum"] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function origin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3001";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function tr(e: { code?: string; message?: string; status?: number } | null): string {
  switch (e?.code) {
    case "invalid_credentials": return "E-posta veya şifre hatalı.";
    case "email_not_confirmed": return "E-posta adresin henüz doğrulanmadı. Gelen kutunu (ve gereksiz klasörünü) kontrol et.";
    case "weak_password": return "Şifre yeterince güçlü değil. En az 10 karakter, harf ve rakam kullan.";
    case "same_password": return "Yeni şifre eskisiyle aynı olamaz.";
    case "email_address_invalid": return "Geçerli bir e-posta adresi gir.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit": return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.";
    case "signup_disabled": return "Yeni kayıtlar şu an kapalı.";
    case "user_already_exists":
    case "email_exists": return "Bu e-postayla zaten bir hesap var. Giriş yap veya şifreni sıfırla.";
    case "reauthentication_needed": return "Güvenlik için yeniden giriş yapman gerekiyor.";
  }
  if (e?.status === 429) return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.";
  console.error("auth", e);
  return "İşlem yapılamadı. Biraz sonra tekrar dene.";
}

function passwordProblem(p: string): string | null {
  if (p.length < 10) return "Şifre en az 10 karakter olmalı.";
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(p) || !/[0-9]/.test(p)) return "Şifrede en az bir harf ve bir rakam olmalı.";
  return null;
}

export async function signIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!EMAIL.test(email) || !password) return { error: "E-posta ve şifreni gir." };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: tr(error) };
  await ensureProfile(data.user.id, String(data.user.user_metadata?.full_name ?? ""));
  redirect(safeNext(fd.get("next")) || (await landingFor(data.user.id)));
}

export async function signUp(_prev: FormState, fd: FormData): Promise<FormState> {
  const type = String(fd.get("tur") ?? "");
  const fullName = String(fd.get("ad") ?? "").trim().slice(0, 120);
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const password2 = String(fd.get("password2") ?? "");
  const birthYear = String(fd.get("dogum") ?? "").trim();
  const grade = String(fd.get("sinif") ?? "").trim();
  const next = safeNext(fd.get("next"));
  if (!(ACCOUNT_TYPES as readonly string[]).includes(type)) return { error: "Hesap türünü seç." };
  if (fullName.length < 3) return { error: "Adını ve soyadını yaz." };
  if (!EMAIL.test(email)) return { error: "Geçerli bir e-posta adresi gir." };
  const pp = passwordProblem(password);
  if (pp) return { error: pp };
  if (password !== password2) return { error: "Şifreler aynı değil." };
  const year = new Date().getFullYear();
  if (type === "ogrenci") {
    if (!/^\d{4}$/.test(birthYear) || Number(birthYear) < year - 80 || Number(birthYear) > year - 5) return { error: "Doğum yılını gir." };
    if (!/^\d{1,2}$/.test(grade) || Number(grade) < 1 || Number(grade) > 12) return { error: "Sınıfını seç." };
  }
  if (fd.get("kosullar") !== "on") return { error: "Kullanım koşullarını ve aydınlatma metnini onaylaman gerekiyor." };
  if (type === "ogrenci" && year - Number(birthYear) < 18 && fd.get("veli_onay") !== "on") {
    return { error: "18 yaşından küçüksen velinin bilgisi ve onayıyla kayıt olmalısın; kutuyu işaretle." };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next || "/")}`,
      data: { account_type: type, full_name: fullName, birth_year: birthYear || null, grade: grade || null, terms: "true" },
    },
  });
  if (error) return { error: tr(error) };
  // E-posta doğrulaması kapalıysa oturum hemen açılır.
  if (data.session && data.user) redirect(next || (await landingFor(data.user.id)));
  return { ok: email };
}

export async function resendConfirmation(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Geçerli bir e-posta adresi gir." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${await origin()}/auth/confirm?next=/` } });
  if (error && error.code !== "over_email_send_rate_limit") return { error: tr(error) };
  return { ok: "Doğrulama e-postası yeniden gönderildi (hesap varsa)." };
}

export async function forgotPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Geçerli bir e-posta adresi gir." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${await origin()}/auth/confirm?next=/sifre-yenile` });
  if (error && (error.status === 429 || error.code?.startsWith("over_"))) return { error: tr(error) };
  // Hesabın var olup olmadığını belli etmemek için her durumda aynı mesaj.
  return { ok: "Bu e-postayla bir hesap varsa şifre yenileme bağlantısı gönderildi. Gelen kutunu kontrol et." };
}

export async function updatePassword(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser({ skipMfa: true });
  const password = String(fd.get("password") ?? "");
  const pp = passwordProblem(password);
  if (pp) return { error: pp };
  if (password !== String(fd.get("password2") ?? "")) return { error: "Şifreler aynı değil." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ password });
  if (error) return { error: tr(error) };
  return { ok: "Şifren güncellendi." };
}

export async function changeEmail(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Geçerli bir e-posta adresi gir." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: `${await origin()}/auth/confirm?next=/hesap` });
  if (error) return { error: tr(error) };
  return { ok: "Onay bağlantısı yeni (ve ayarlara göre eski) e-posta adresine gönderildi. Onaylayınca değişir." };
}

export async function updateProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser({ skipMfa: true });
  const name = String(fd.get("ad") ?? "").trim().slice(0, 120);
  const by = String(fd.get("dogum") ?? "").trim();
  if (name.length < 3) return { error: "Adını ve soyadını yaz." };
  if (by && !/^\d{4}$/.test(by)) return { error: "Doğum yılını dört haneli yaz." };
  await asUser(uid, (tx) => tx.query("update public.profiles set full_name = $2, birth_year = $3 where id = $1", [uid, name, by ? Number(by) : null]));
  revalidatePath("/", "layout");
  return { ok: "Kaydedildi." };
}

export async function signOutEverywhere() {
  const sb = await supabaseServer();
  await sb.auth.signOut({ scope: "global" });
  redirect("/giris");
}
