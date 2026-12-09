// Geçici geliştirme veritabanı: gömülü PostgreSQL (PGlite).
// Supabase'in auth şemasını taklit eder, supabase/migrations dosyalarını aynen uygular,
// her isteği giriş yapan kişi olarak ve RLS açıkken çalıştırır.
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd(), "..");
const DATA_DIR = path.join(process.cwd(), ".data", "pglite");

const AUTH_STUB = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
`;

const GRANTS = `
grant usage on schema public, auth to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public, auth to authenticated;
`;

declare global {
  // eslint-disable-next-line no-var
  var __aiokulDb: Promise<PGlite> | undefined;
}

async function init(): Promise<PGlite> {
  mkdirSync(path.dirname(DATA_DIR), { recursive: true });
  const db = new PGlite(DATA_DIR);
  await db.waitReady;
  const ready = await db.query<{ ok: boolean }>(
    "select to_regclass('public.profiles') is not null as ok",
  );
  if (!ready.rows[0].ok) {
    await db.exec(AUTH_STUB);
    const dir = path.join(ROOT, "supabase", "migrations");
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await db.exec(readFileSync(path.join(dir, f), "utf8"));
    }
    await db.exec(GRANTS);
    await db.exec(readFileSync(path.join(process.cwd(), "lib", "seed.sql"), "utf8"));
  }
  return db;
}

export function getDb(): Promise<PGlite> {
  globalThis.__aiokulDb ??= init();
  return globalThis.__aiokulDb;
}

/** Sorguları verilen kişi olarak, RLS kurallarıyla çalıştırır. */
export async function asUser<T>(userId: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    return fn(tx);
  });
}

/** Giriş ekranı için örnek kişiler (RLS dışında, yalnızca geliştirme). */
export async function demoPeople() {
  const db = await getDb();
  const r = await db.query<{ id: string; full_name: string; note: string }>(
    "select id, full_name, note from public.demo_people order by sort",
  );
  return r.rows;
}
