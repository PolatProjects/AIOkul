// Veritabanı erişimi. İki çalışma biçimi var:
// * Supabase (.env.local'de NEXT_PUBLIC_SUPABASE_URL ve DATABASE_URL varsa): gerçek veritabanına bağlanır.
//   Her sorgu, oturumu doğrulanmış kişinin JWT bilgileriyle "authenticated" rolünde ve RLS açıkken çalışır.
// * Demo (Supabase ayarı yoksa): gömülü PostgreSQL (PGlite). Supabase'in auth şemasını taklit eder,
//   supabase/migrations dosyalarını aynen uygular, örnek kişilerle çalışır.
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { SUPABASE } from "./mode";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd(), "..");
const DATA_DIR = path.join(process.cwd(), ".data", "pglite");

const AUTH_STUB = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
alter table auth.users add column if not exists email text;
alter table auth.users add column if not exists raw_user_meta_data jsonb;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
`;

const GRANTS = `
grant usage on schema public, auth to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public, auth to authenticated;
do $$ begin
  if to_regprocedure('public.handle_new_user()') is not null then
    revoke execute on function public.handle_new_user() from authenticated;
    revoke execute on function public.make_first_superadmin(text) from authenticated;
    revoke execute on function public.audit(text, uuid, text, jsonb) from authenticated;
  end if;
end $$;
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

/** İki çalışma biçiminde de aynı olan sorgu arayüzü. */
export type Tx = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[]; affectedRows: number }>;
};

declare global {
  // eslint-disable-next-line no-var
  var __aiokulPg: postgres.Sql | undefined;
}

function pg() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL tanımlı değil (.env.local). Supabase > Connect > Transaction pooler adresini girin.");
  if (!/^postgres(ql)?:\/\/.+@.+:\d+\//.test(url) || url.includes("[YOUR-PASSWORD]")) {
    throw new Error("DATABASE_URL hatalı (.env.local). Supabase > Connect > Transaction pooler adresini kopyalayın ve [YOUR-PASSWORD] yerine veritabanı şifrenizi yazın.");
  }
  if (/@db\.[a-z0-9]+\.supabase\.co/.test(url)) {
    throw new Error("DATABASE_URL'de db....supabase.co adresi var; bu adres yalnızca IPv6 ile çalışır ve çoğu ev internetinde açılmaz. Supabase > Connect > Transaction pooler seçin, 'Use IPv4 connection' düğmesini açın ve pooler.supabase.com:6543 içeren adresi kullanın.");
  }
  // Supabase bağlantı havuzu (transaction modu) hazırlanmış sorguları desteklemez: prepare: false.
  globalThis.__aiokulPg ??= postgres(url, { prepare: false, max: 5, idle_timeout: 20, ssl: "require" });
  return globalThis.__aiokulPg;
}

/** Supabase modunda JWT bilgileri; doğrulanmış oturum yoksa yalnızca kimlik ve iki adımsız seviye. */
async function claimsFor(userId: string): Promise<Record<string, unknown>> {
  try {
    const { currentClaims } = await import("./supabase/server");
    const c = await currentClaims();
    if (c?.sub === userId) return c;
  } catch {
    // İstek dışında (ör. akış bittikten sonra harcama kaydı) çağrıldı.
  }
  return { sub: userId, role: "authenticated", aal: "aal1" };
}

/** Sorguları verilen kişi olarak, RLS kurallarıyla çalıştırır. */
export async function asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (SUPABASE) {
    const claims = JSON.stringify(await claimsFor(userId));
    return (await pg().begin(async (sql) => {
      // Kimlik ve rol tek sorguda (set_config('role', ..., true) = set local role). Beklemeden gönderilir:
      // aynı bağlantıda sıra korunduğu için sonraki sorgular bundan sonra çalışır, bir gidiş-dönüş kazanılır.
      const setup = sql`select set_config('request.jwt.claims', ${claims}, true), set_config('request.jwt.claim.sub', ${userId}, true), set_config('role', 'authenticated', true)`;
      setup.catch(() => {});
      const tx: Tx = {
        async query<R>(text: string, params: unknown[] = []) {
          const res = await sql.unsafe(text, params as never[]);
          return { rows: res as unknown as R[], affectedRows: res.count ?? 0 };
        },
      };
      const out = await fn(tx);
      await setup;
      return out;
    })) as T;
  }
  const db = await getDb();
  return db.transaction(async (t) => {
    await t.exec("set local role authenticated");
    await t.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const tx: Tx = {
      async query<R>(text: string, params: unknown[] = []) {
        const res = await t.query<R>(text, params);
        return { rows: res.rows, affectedRows: res.affectedRows ?? 0 };
      },
    };
    return fn(tx);
  });
}

/**
 * Sunucunun kendi yetkisiyle (RLS dışında) çalışır. Yalnızca kullanıcı girdisinden bağımsız, sunucunun
 * ürettiği kayıtlar için kullanın (ör. AI öğretmenin ders değerlendirmesi). Kimin adına yazıldığını
 * çağıran kod kesinleştirmelidir.
 */
export async function asService<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (SUPABASE) {
    return (await pg().begin(async (sql) => {
      const tx: Tx = {
        async query<R>(text: string, params: unknown[] = []) {
          const res = await sql.unsafe(text, params as never[]);
          return { rows: res as unknown as R[], affectedRows: res.count ?? 0 };
        },
      };
      return fn(tx);
    })) as T;
  }
  const db = await getDb();
  return db.transaction(async (t) => {
    const tx: Tx = {
      async query<R>(text: string, params: unknown[] = []) {
        const res = await t.query<R>(text, params);
        return { rows: res.rows, affectedRows: res.affectedRows ?? 0 };
      },
    };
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
