// API anahtarlarını şifrelemek için sunucu sırrı (AES-256-GCM).
// Üretimde AIOKUL_SECRET ortam değişkeni (32 baytlık base64) kullanılır; yoksa geliştirme için
// .data/secret.key dosyası bir kez üretilir. Sır değişirse kayıtlı anahtarlar çözülemez, yeniden girilmesi gerekir.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

let cached: Buffer | undefined;

function secret(): Buffer {
  if (cached) return cached;
  const env = process.env.AIOKUL_SECRET?.trim();
  if (env) {
    cached = Buffer.from(env, "base64");
  } else {
    const file = path.join(process.cwd(), ".data", "secret.key");
    if (!existsSync(file)) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 });
    }
    cached = Buffer.from(readFileSync(file, "utf8").trim(), "base64");
  }
  if (cached.length !== 32) throw new Error("AIOKUL_SECRET 32 baytlık base64 olmalı");
  return cached;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return "v1:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

export function decrypt(box: string): string | null {
  try {
    if (!box.startsWith("v1:")) return null;
    const raw = Buffer.from(box.slice(3), "base64");
    const d = createDecipheriv("aes-256-gcm", secret(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
