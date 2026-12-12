-- Sesli anlatım + dijital tahta dersleri.
-- Her konu için ders planı (anlatım metni, tahta adımları, kontrol soruları) bir kez üretilir, ikinci bir AI
-- denetiminden geçer ve saklanır; aynı plan tüm öğrencilere oynatılır. Plan öğrenci verisi değildir.
-- Öğretmen onayı isteğe bağlıdır: okulda okul yönetimi, bireysel öğrencilerde platform admini açar.

create table public.lesson_plans (
  id          uuid primary key default gen_random_uuid(),
  subject_id  text not null references public.subjects (id),
  topic       text not null,
  version     int not null default 1,
  content     jsonb not null,
  ai_review   text not null default '',
  model       text not null default '',
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (subject_id, topic, version)
);
alter table public.lesson_plans enable row level security;
-- Ders içeriği müfredat materyalidir; giriş yapan herkes okuyabilir. Yazma yalnızca sunucudan.
create policy lesson_plans_select on public.lesson_plans for select using (auth.uid() is not null);

create table public.lesson_approvals (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.lesson_plans (id) on delete cascade,
  tenant_id   uuid references public.tenants (id) on delete cascade,  -- boş: platform (bireysel öğrenciler)
  approved    boolean not null,
  note        text not null default '' check (length(note) <= 1000),
  decided_by  uuid references public.profiles (id) on delete set null,
  decided_at  timestamptz not null default now()
);
create unique index lesson_approvals_scope on public.lesson_approvals (plan_id, coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.lesson_approvals enable row level security;
create policy lesson_approvals_select on public.lesson_approvals for select
  using (tenant_id is null or exists (select 1 from memberships m where m.tenant_id = lesson_approvals.tenant_id and m.user_id = auth.uid() and m.active)
         or is_platform_admin());

alter table public.platform_settings add column lesson_approval boolean not null default false;
alter table public.tenants add column lesson_approval boolean not null default false;

-- Onay zorunluluğunu açıp kapatma: okulda okul yöneticisi, platformda süper admin.
create or replace function public.set_lesson_approval(t uuid, v boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if t is null then
    if not is_platform_admin() then raise exception 'Yetkiniz yok'; end if;
    update platform_settings set lesson_approval = v;
  else
    if not (has_role(t, array['okul_yoneticisi']) or is_platform_admin()) then raise exception 'Yetkiniz yok'; end if;
    update tenants set lesson_approval = v where id = t and kind = 'okul';
  end if;
  perform audit('ders_onay_ayari', t, coalesce(t::text, 'platform'), jsonb_build_object('zorunlu', v));
end $$;

-- Ders planını onaylama / reddetme: okulda o okulun öğretmenleri ve yöneticisi, platformda süper admin ve içerik ekibi.
create or replace function public.decide_lesson(p uuid, t uuid, ok boolean, n text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if t is null then
    if not (is_platform_admin() or staff_role(array['icerik'])) then raise exception 'Yetkiniz yok'; end if;
  elsif not has_role(t, array['ogretmen', 'sinif_ogretmeni', 'okul_yoneticisi']) then
    raise exception 'Yetkiniz yok';
  end if;
  if not exists (select 1 from lesson_plans where id = p) then raise exception 'Ders planı bulunamadı'; end if;
  insert into lesson_approvals (plan_id, tenant_id, approved, note, decided_by)
  values (p, t, ok, left(coalesce(n, ''), 1000), auth.uid())
  on conflict (plan_id, coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set approved = excluded.approved, note = excluded.note, decided_by = excluded.decided_by, decided_at = now();
  perform audit(case when ok then 'ders_onaylandi' else 'ders_reddedildi' end, t, p::text, '{}');
end $$;

-- Giriş yapan öğrenci için planın durumu: hazir / onay_bekliyor / reddedildi.
-- Öğrencinin onay isteyen her okulunda onay gerekir; okulu yoksa ve platform onay istiyorsa platform onayı gerekir.
create or replace function public.lesson_state(p uuid) returns text
language sql stable security definer set search_path = public as $$
  with scopes as (
    select t.id as tenant_id from memberships m join tenants t on t.id = m.tenant_id
    where m.user_id = auth.uid() and m.active and m.role = 'ogrenci' and t.kind = 'okul' and t.lesson_approval
    union all
    select null where (select lesson_approval from platform_settings)
      and not exists (select 1 from memberships m join tenants t on t.id = m.tenant_id
                      where m.user_id = auth.uid() and m.active and m.role = 'ogrenci' and t.kind = 'okul')
  ), st as (
    select s.tenant_id, a.approved from scopes s
    left join lesson_approvals a on a.plan_id = p and a.tenant_id is not distinct from s.tenant_id
  )
  select case when exists (select 1 from st where approved = false) then 'reddedildi'
              when exists (select 1 from st where approved is null) then 'onay_bekliyor'
              else 'hazir' end;
$$;

grant execute on function public.set_lesson_approval(uuid, boolean), public.decide_lesson(uuid, uuid, boolean, text), public.lesson_state(uuid) to authenticated;
revoke execute on function public.set_lesson_approval(uuid, boolean), public.decide_lesson(uuid, uuid, boolean, text), public.lesson_state(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.set_lesson_approval(uuid, boolean), public.decide_lesson(uuid, uuid, boolean, text), public.lesson_state(uuid) from anon';
  end if;
end $$;
grant select on public.lesson_plans, public.lesson_approvals to authenticated;
