-- Kendi anahtarını getir (BYOK): okul/yayınevi, veli, öğretmen veya yetişkin öğrenci kendi
-- Claude API anahtarını girer; AI o anahtarla çalışır. Platform AI için ödeme almaz.
-- Anahtar sunucuda şifrelenir (AES-256-GCM); veritabanında yalnızca şifreli hali ve son 4 hanesi durur.
alter table public.platform_settings add column usd_try numeric(8,2) not null default 43;

create table public.ai_keys (
  id                       uuid primary key default gen_random_uuid(),
  tenant_id                uuid references public.tenants (id) on delete cascade,
  owner_id                 uuid references public.profiles (id) on delete cascade,
  ciphertext               text not null,
  last4                    text not null,
  per_user_monthly_usd     numeric(8,2) check (per_user_monthly_usd is null or per_user_monthly_usd >= 0),
  created_by               uuid references public.profiles (id) on delete set null,
  created_at               timestamptz not null default now(),
  check ((tenant_id is null) <> (owner_id is null))
);
create unique index ai_keys_tenant on public.ai_keys (tenant_id) where tenant_id is not null;
create unique index ai_keys_owner on public.ai_keys (owner_id) where owner_id is not null;

create or replace function public.can_manage_key(t uuid, o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (t is not null and has_role(t, array['okul_yoneticisi', 'yayin_editoru'])) or (o is not null and o = auth.uid());
$$;

alter table public.ai_keys enable row level security;
create policy ai_keys_select on public.ai_keys for select using (can_manage_key(tenant_id, owner_id));
create policy ai_keys_write on public.ai_keys for all
  using (can_manage_key(tenant_id, owner_id)) with check (can_manage_key(tenant_id, owner_id));

-- AI kullanımı: her çağrıda harcanan token ve dolar karşılığı.
create table public.ai_usage (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  key_id         uuid references public.ai_keys (id) on delete set null,
  key_source     text not null check (key_source in ('okul', 'kurum', 'veli', 'kendi', 'platform')),
  feature        text not null check (feature in ('sohbet', 'foto', 'mini_test', 'soru_uret')),
  model          text not null,
  input_tokens   int not null default 0,
  output_tokens  int not null default 0,
  cache_read     int not null default 0,
  cache_write    int not null default 0,
  cost_usd       numeric(12,6) not null default 0,
  created_at     timestamptz not null default now()
);
create index on public.ai_usage (user_id, created_at desc);
create index on public.ai_usage (key_id, created_at desc);

alter table public.ai_usage enable row level security;
create policy ai_usage_select on public.ai_usage for select
  using (can_view_student(user_id, 'plan')
         or exists (select 1 from ai_keys k where k.id = key_id and can_manage_key(k.tenant_id, k.owner_id)));
create policy ai_usage_insert on public.ai_usage for insert with check (user_id = auth.uid());

-- Şu anki kullanıcı için hangi anahtar kullanılır? Öncelik:
-- öğrenci: okulunun anahtarı > velisinin anahtarı > kendi anahtarı
-- diğerleri: kendi anahtarı > çalıştığı okul/yayınevinin anahtarı
-- Bu ay bu anahtarla harcadığı tutar ve sınır da döner.
create or replace function public.resolve_ai_key()
returns table (key_id uuid, ciphertext text, source text, limit_usd numeric, used_usd numeric)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid,
                     exists (select 1 from memberships where user_id = auth.uid() and role = 'ogrenci' and active) as student),
  cand as (
    select k.*, 1 as prio, 'okul' as src from ai_keys k, me
      where me.student and k.tenant_id in (select m.tenant_id from memberships m join tenants t on t.id = m.tenant_id
                                            where m.user_id = me.uid and m.role = 'ogrenci' and m.active and t.kind = 'okul')
    union all
    select k.*, 2, 'veli' from ai_keys k, me
      where me.student and k.owner_id in (select guardian_id from guardianships where student_id = me.uid)
    union all
    select k.*, case when me.student then 3 else 1 end, 'kendi' from ai_keys k, me where k.owner_id = me.uid
    union all
    select k.*, 2, 'kurum' from ai_keys k, me
      where not me.student and k.tenant_id in (select tenant_id from memberships where user_id = me.uid and active
                                               and role in ('okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'rehberlik', 'yayin_editoru'))
  )
  select c.id, c.ciphertext, c.src, c.per_user_monthly_usd,
         coalesce((select sum(u.cost_usd) from ai_usage u where u.user_id = auth.uid() and u.key_id = c.id
                   and u.created_at >= date_trunc('month', now())), 0)
  from cand c order by c.prio, c.created_at limit 1;
$$;
