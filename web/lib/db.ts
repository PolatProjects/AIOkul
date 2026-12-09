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
  const fresh = !(
    await db.query<{ ok: boolean }>("select to_regclass('public.profiles') is not null as ok")
  ).rows[0].ok;
  await db.exec(AUTH_STUB);
  await db.exec("create table if not exists public._migrations (name text primary key)");
  if (!fresh) {
    // Bu takip tablosundan önce kurulmuş veritabanı: ilk iki dosya zaten uygulanmış.
    await db.exec(
      "insert into public._migrations values ('0001_cok_kiracili_sema.sql'), ('0002_dersler.sql') on conflict do nothing",
    );
  }
  const done = new Set(
    (await db.query<{ name: string }>("select name from public._migrations")).rows.map((r) => r.name),
  );
  const dir = path.join(ROOT, "supabase", "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    await db.exec(readFileSync(path.join(dir, f), "utf8"));
    await db.query("insert into public._migrations values ($1)", [f]);
  }
  await db.exec(GRANTS);
  await db.exec("revoke all on public._migrations from authenticated");
  // Örnek veriler (yalnızca geliştirme). Daha önce kurulmuş veritabanında ilk dosya zaten yüklü.
  const seedDir = path.join(process.cwd(), "lib", "seeds");
  const seedDone = new Set(
    (await db.query<{ name: string }>("select name from public._migrations where name like 'seed/%'")).rows.map((r) => r.name),
  );
  if (!fresh && !seedDone.has("seed/0001_temel.sql")) {
    await db.query("insert into public._migrations values ('seed/0001_temel.sql')");
    seedDone.add("seed/0001_temel.sql");
  }
  for (const f of readdirSync(seedDir).filter((f) => f.endsWith(".sql")).sort()) {
    if (seedDone.has(`seed/${f}`)) continue;
    await db.exec(readFileSync(path.join(seedDir, f), "utf8"));
    await db.query("insert into public._migrations values ($1)", [`seed/${f}`]);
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
