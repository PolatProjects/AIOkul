-- Öğretmenin dijital AI kopyası, öğretmen paketleri (abonelik), puan ve yorumlar.
-- Kopya öğretmenin üslubuyla konuşur ve ders anlatır; her kopya dersi öğretmen onayıyla yayına girer.
-- Kopyanın üslup metinleri öğretmenin emeğidir: yalnızca öğretmen okur, AI'a sunucu verir.

create table public.teacher_twins (
  teacher_id   uuid primary key references public.teacher_profiles (user_id) on delete cascade,
  name         text not null check (length(name) between 2 and 80),     -- örn. "Selin Hoca (AI)"
  style        text not null default '' check (length(style) <= 3000),  -- anlatım tarzı
  phrases      text not null default '' check (length(phrases) <= 1500), -- sık kullandığı ifadeler, benzetmeler
  samples      text not null default '' check (length(samples) <= 8000), -- örnek anlatımlar
  rules        text not null default '' check (length(rules) <= 1500),   -- yapmayacakları, dikkat ettikleri
  published    boolean not null default false,
  consent_at   timestamptz,          -- öğretmen, kopyanın kendi adıyla konuşmasına onay verdi
  updated_at   timestamptz not null default now()
);
alter table public.teacher_twins enable row level security;
create policy twins_own on public.teacher_twins for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy twins_admin on public.teacher_twins for select using (is_platform_admin());

-- Kopyanın anlattığı tahtalı dersler. Öğretmen hazırlatır, önizler, yayına alır.
create table public.twin_lessons (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_twins (teacher_id) on delete cascade,
  subject_id  text not null references public.subjects (id),
  topic       text not null,
  content     jsonb not null,
  ai_review   text not null default '',
  status      text not null default 'taslak' check (status in ('taslak', 'yayinda', 'geri_cekildi')),
  created_at  timestamptz not null default now(),
  published_at timestamptz,
  unique (teacher_id, subject_id, topic)
);
alter table public.twin_lessons enable row level security;

-- Paket: aylık abonelik. Kopyayla sınırsız sohbet ve ders, video bağlantıları, aylık canlı ders dakikası.
create table public.teacher_packages (
  id            uuid primary key default gen_random_uuid(),
  teacher_id    uuid not null references public.teacher_profiles (user_id) on delete cascade,
  title         text not null check (length(title) between 3 and 120),
  description   text not null default '' check (length(description) <= 2000),
  price_kurus   int not null check (price_kurus >= 0),
  twin_access   boolean not null default true,
  live_minutes  int not null default 0 check (live_minutes between 0 and 1200),
  videos        jsonb not null default '[]',   -- [{title, url}]
  published     boolean not null default false,
  created_at    timestamptz not null default now()
);
alter table public.teacher_packages enable row level security;
create policy packages_select on public.teacher_packages for select
  using (teacher_id = auth.uid() or is_platform_admin()
         or (published and exists (select 1 from teacher_profiles t where t.user_id = teacher_id and t.published)));
create policy packages_write on public.teacher_packages for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

create table public.package_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  package_id   uuid not null references public.teacher_packages (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  purchase_id  uuid references public.purchases (id) on delete set null,
  starts_at    timestamptz not null default now(),
  ends_at      timestamptz not null default now() + interval '30 days'
);
create index on public.package_subscriptions (student_id, ends_at);
alter table public.package_subscriptions enable row level security;
create policy subs_select on public.package_subscriptions for select
  using (can_view_student(student_id, 'plan')
         or exists (select 1 from teacher_packages p where p.id = package_id and p.teacher_id = auth.uid()));
-- Yazma yalnızca buy_package ile.

alter table public.purchases drop constraint purchases_item_kind_check;
alter table public.purchases add constraint purchases_item_kind_check check (item_kind in ('test', 'ders', 'paket'));
alter table public.purchases add column package_id uuid references public.teacher_packages (id) on delete set null;

-- Öğrencinin bu öğretmenin kopyasına erişimi var mı (etkin abonelik) ya da kendisi mi?
create or replace function public.has_twin_access(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = t
      or exists (
        select 1 from package_subscriptions s join teacher_packages p on p.id = s.package_id
        where s.student_id = auth.uid() and p.teacher_id = t and p.twin_access and s.ends_at > now());
$$;

create policy twin_lessons_select on public.twin_lessons for select
  using (teacher_id = auth.uid() or is_platform_admin() or (status = 'yayinda' and has_twin_access(teacher_id)));
create policy twin_lessons_teacher on public.twin_lessons for update
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy twin_lessons_delete on public.twin_lessons for delete using (teacher_id = auth.uid());
-- Ekleme yalnızca sunucudan (AI üretimi ve denetimi sonrası).

-- Kopyanın herkese açık kartı (üslup metinleri olmadan).
create or replace function public.twin_card(t uuid) returns table (name text, published boolean, lessons bigint)
language sql stable security definer set search_path = public as $$
  select w.name, w.published, (select count(*) from twin_lessons l where l.teacher_id = t and l.status = 'yayinda')
  from teacher_twins w join teacher_profiles p on p.user_id = w.teacher_id
  where w.teacher_id = t and (w.published and p.published or w.teacher_id = auth.uid());
$$;

create or replace function public.buy_package(pk uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare x teacher_packages; p uuid; pct numeric; s uuid;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select * into x from teacher_packages where id = pk;
  if x.id is null or not x.published then raise exception 'Paket satışta değil'; end if;
  if x.teacher_id = auth.uid() then raise exception 'Kendi paketini alamazsın'; end if;
  if exists (select 1 from package_subscriptions where package_id = pk and student_id = auth.uid() and ends_at > now()) then
    raise exception 'Bu paket zaten etkin';
  end if;
  select commission_pct into pct from platform_settings;
  insert into purchases (buyer_id, item_kind, package_id, amount_kurus, commission_kurus)
  values (auth.uid(), 'paket', pk, x.price_kurus, round(x.price_kurus * pct / 100)) returning id into p;
  insert into package_subscriptions (package_id, student_id, purchase_id) values (pk, auth.uid(), p) returning id into s;
  return s;
end $$;

-- Puan ve yorum: yalnızca o öğretmenden ders veya paket almış öğrenci, öğretmen başına bir kez (güncelleyebilir).
create table public.teacher_reviews (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_profiles (user_id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  rating      int not null check (rating between 1 and 5),
  comment     text not null default '' check (length(comment) <= 1000),
  hidden      boolean not null default false,   -- moderasyon
  created_at  timestamptz not null default now(),
  unique (teacher_id, student_id)
);
alter table public.teacher_reviews enable row level security;
create or replace function public.can_review(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lesson_slots where teacher_id = t and student_id = auth.uid() and starts_at < now() + interval '30 days')
      or exists (select 1 from package_subscriptions s join teacher_packages p on p.id = s.package_id
                 where p.teacher_id = t and s.student_id = auth.uid());
$$;
create policy reviews_select on public.teacher_reviews for select
  using (auth.uid() is not null and (not hidden or student_id = auth.uid() or is_platform_admin()));
create policy reviews_write on public.teacher_reviews for insert
  with check (student_id = auth.uid() and teacher_id <> auth.uid() and can_review(teacher_id));
create policy reviews_update on public.teacher_reviews for update
  using (student_id = auth.uid()) with check (student_id = auth.uid() and can_review(teacher_id));

-- Yorum yazanın adı yalnızca "Ad S." biçiminde görünür.
create or replace function public.reviewer_name(r uuid) returns text
language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.full_name, ' ', 2), ''), 1) || '.', '')
  from teacher_reviews v join profiles p on p.id = v.student_id where v.id = r and not v.hidden;
$$;

create or replace function public.teacher_rating(t uuid) returns table (avg numeric, n bigint)
language sql stable security definer set search_path = public as $$
  select round(avg(rating)::numeric, 1), count(*) from teacher_reviews where teacher_id = t and not hidden;
$$;

alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('sohbet', 'foto', 'mini_test', 'soru_uret', 'kamera', 'ders', 'kopya', 'moderasyon'));
