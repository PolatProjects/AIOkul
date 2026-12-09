"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { encrypt } from "@/lib/secret";
import { friendlyError } from "@/lib/ai";
import type { FormState } from "./actions";

/** Anahtarı kaydetmeden önce Claude API'ye küçük bir istekle (model listesi) doğrular. */
async function validate(apiKey: string): Promise<string | null> {
  try {
    await new Anthropic({ apiKey, maxRetries: 0, timeout: 15_000 }).models.list({ limit: 1 });
    return null;
  } catch (e) {
    return friendlyError(e);
  }
}

export async function saveKey(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const scope = String(fd.get("scope") ?? "");
  const key = String(fd.get("key") ?? "").trim();
  const limitRaw = String(fd.get("limit") ?? "").replace(",", ".").trim();
  const limit = limitRaw ? Math.max(0, Number(limitRaw)) : null;
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key)) return { error: "Anahtar sk-ant- ile başlamalı. Tamamını yapıştırın." };
  if (limit !== null && !Number.isFinite(limit)) return { error: "Sınır bir sayı olmalı." };
  const bad = await validate(key);
  if (bad) return { error: bad };
  const tenant = scope === "kendi" ? null : /^[0-9a-f-]{36}$/.test(scope) ? scope : undefined;
  if (tenant === undefined) return { error: "Geçersiz istek." };
  try {
    await asUser(uid, async (tx) => {
      if (tenant) await tx.query("delete from public.ai_keys where tenant_id = $1", [tenant]);
      else await tx.query("delete from public.ai_keys where owner_id = $1", [uid]);
      await tx.query(
        "insert into public.ai_keys (tenant_id, owner_id, ciphertext, last4, per_user_monthly_usd, created_by) values ($1, $2, $3, $4, $5, $6)",
        [tenant, tenant ? null : uid, encrypt(key), key.slice(-4), limit, uid],
      );
    });
  } catch {
    return { error: "Bu anahtarı kaydetme yetkiniz yok." };
  }
  revalidatePath("/yapay-zeka");
  return { ok: "Anahtar doğrulandı ve şifrelenerek kaydedildi." };
}

export async function deleteKey(id: string) {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("delete from public.ai_keys where id = $1", [id]));
  revalidatePath("/yapay-zeka");
}

export async function savePlatform(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const rate = Number(String(fd.get("kur") ?? "").replace(",", "."));
  const pct = Number(String(fd.get("komisyon") ?? "").replace(",", "."));
  if (!(rate > 0) || !(pct >= 0 && pct <= 100)) return { error: "Kur pozitif, komisyon 0-100 arası olmalı." };
  const r = await asUser(uid, (tx) => tx.query("update public.platform_settings set usd_try = $1, commission_pct = $2", [rate, pct]));
  if (!r.affectedRows) return { error: "Yalnızca süper admin değiştirebilir." };
  revalidatePath("/yapay-zeka");
  return { ok: "Kaydedildi." };
}
