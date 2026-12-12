-- Dünya kampüsü: öğrenciler için güvenli ortak alan. Çalışma odaları (birlikte çalış), soru tartışmaları, etkinlikler.
-- Kurallar: reklam, flört/çöpçatanlık, kişisel bilgi paylaşımı ve boş gevezelik yok; özel mesaj yok.
-- Öğrenciler yalnızca kendi kademesini görür (ilkokul / ortaokul / lise). 18 yaş altı veli izni ('kampus') gerekir.
-- Mesajlar yazılmadan önce sunucuda denetlenir (kural + AI); doğrudan tabloya yazma yoktur.

alter table public.ai_consents drop constraint ai_consents_feature_check;
alter table public.ai_consents add constraint ai_consents_feature_check check (feature in ('ai_ogretmen', 'kamera', 'kampus'));

create or replace function public.campus_band(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when s.grade <= 4 then 'ilkokul' when s.grade <= 8 then 'ortaokul' else 'lise' end
  from student_settings s where s.student_id = u
  union all select 'lise' where not exists (select 1 from student_settings where student_id = u)
  limit 1;
$$;

-- Kampüs moderatörü: süper admin, destek ve içerik ekibi.
create or replace function public.campus_mod() returns boolean
language sql stable security definer set search_path = public as $$
  select is_platform_admin() or staff_role(array['destek', 'icerik']);
$$;

-- Kullanıcı bu kademenin kampüsüne girebilir mi?
create or replace function public.campus_can(band text) returns boolean
language sql stable security definer set search_path = public as $$
  select campus_mod()
      or (exists (select 1 from memberships where user_id = auth.uid() and role = 'ogrenci' and active)
          and campus_band(auth.uid()) = band
          and ai_allowed(auth.uid(), 'kampus'));
$$;

create table public.campus_rooms (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('calisma', 'tartisma', 'etkinlik')),
  band         text not null check (band in ('ilkokul', 'ortaokul', 'lise')),
  title        text not null check (length(title) between 3 and 120),
  description  text not null default '' check (length(description) <= 1000),
  subject_id   text references public.subjects (id),
  starts_at    timestamptz,             -- etkinlikler için
  minutes      int check (minutes between 15 and 240),
  host_id      uuid references public.profiles (id) on delete set null,
  status       text not null default 'acik' check (status in ('acik', 'kapali')),
  created_at   timestamptz not null default now()
);
alter table public.campus_rooms enable row level security;
create policy campus_rooms_select on public.campus_rooms for select
  using (campus_can(band) or host_id = auth.uid());

create table public.campus_posts (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.campus_rooms (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  parent_id   uuid references public.campus_posts (id) on delete cascade,
  kind        text not null default 'mesaj' check (kind in ('soru', 'cevap', 'mesaj')),
  body        text not null check (length(body) between 1 and 2000),
  status      text not null default 'yayinda' check (status in ('yayinda', 'gizli', 'incelemede')),
  mod_reason  text not null default '',
  helpful     int not null default 0,
  created_at  timestamptz not null default now()
);
create index on public.campus_posts (room_id, created_at);
alter table public.campus_posts enable row level security;
create policy campus_posts_select on public.campus_posts for select
  using (exists (select 1 from campus_rooms r where r.id = room_id and (campus_can(r.band) or r.host_id = auth.uid()))
         and (status = 'yayinda' or author_id = auth.uid() or campus_mod()));

-- Şu an odada çalışanlar (birlikte çalışma). Son 2 dakikada görülenler "odada" sayılır.
create table public.campus_presence (
  room_id    uuid not null references public.campus_rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  focus      text not null default '' check (length(focus) <= 120),
  last_seen  timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.campus_presence enable row level security;
create policy campus_presence_select on public.campus_presence for select
  using (exists (select 1 from campus_rooms r where r.id = room_id and campus_can(r.band)));
create policy campus_presence_write on public.campus_presence for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from campus_rooms r where r.id = room_id and campus_can(r.band) and r.status = 'acik'));

create table public.campus_rsvps (
  room_id  uuid not null references public.campus_rooms (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (room_id, user_id)
);
alter table public.campus_rsvps enable row level security;
create policy campus_rsvps_select on public.campus_rsvps for select
  using (user_id = auth.uid() or campus_mod()
         or exists (select 1 from campus_rooms r where r.id = room_id and r.host_id = auth.uid()));
create policy campus_rsvps_write on public.campus_rsvps for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from campus_rooms r where r.id = room_id and r.kind = 'etkinlik' and campus_can(r.band)));

create table public.campus_reports (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references public.campus_posts (id) on delete cascade,
  reporter_id  uuid not null references public.profiles (id) on delete cascade,
  reason       text not null check (reason in ('reklam', 'flort', 'kisisel_bilgi', 'zorbalik', 'konu_disi', 'diger')),
  resolved     boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (post_id, reporter_id)
);
alter table public.campus_reports enable row level security;
create policy campus_reports_select on public.campus_reports for select using (reporter_id = auth.uid() or campus_mod());
create policy campus_reports_insert on public.campus_reports for insert
  with check (reporter_id = auth.uid() and exists (
    select 1 from campus_posts p join campus_rooms r on r.id = p.room_id where p.id = post_id and campus_can(r.band)));

-- Kampüste görünen ad: "Ad S." (soyadı, okul, yaş görünmez).
create or replace function public.campus_name(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select split_part(full_name, ' ', 1) || coalesce(' ' || left(nullif(split_part(full_name, ' ', 2), ''), 1) || '.', '')
  from profiles where id = u;
$$;

-- Moderasyon: gönderiyi gizle / geri aç, raporları kapat.
create or replace function public.campus_moderate(p uuid, hide boolean, reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not campus_mod() then raise exception 'Yetkiniz yok'; end if;
  update campus_posts set status = case when hide then 'gizli' else 'yayinda' end, mod_reason = left(coalesce(reason, ''), 200) where id = p;
  update campus_reports set resolved = true where post_id = p;
  perform audit('kampus_moderasyon', null, p::text, jsonb_build_object('gizle', hide, 'neden', reason));
end $$;

-- "İşime yaradı": soru-cevapta faydalı cevabı işaretleme (kişi başı bir kez değil, basit sayaç; kendi cevabına verilemez).
create table public.campus_helpful (
  post_id  uuid not null references public.campus_posts (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
alter table public.campus_helpful enable row level security;
create policy campus_helpful_select on public.campus_helpful for select using (user_id = auth.uid());
create policy campus_helpful_insert on public.campus_helpful for insert
  with check (user_id = auth.uid() and exists (
    select 1 from campus_posts p join campus_rooms r on r.id = p.room_id
    where p.id = post_id and p.author_id <> auth.uid() and p.status = 'yayinda' and campus_can(r.band)));
create or replace function public.campus_helpful_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update campus_posts set helpful = helpful + 1 where id = new.post_id;
  return new;
end $$;
create trigger campus_helpful_count after insert on public.campus_helpful for each row execute function public.campus_helpful_count();
