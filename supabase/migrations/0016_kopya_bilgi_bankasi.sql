-- Dijital kopyanın bilgi bankası: öğretmenin kendi belgeleri (ders notu, anlatım, kitap bölümü) ve kendi soruları.
-- Kopya ders anlatırken ve sohbet ederken bu materyale dayanır; "sıkı mod"da materyalde olmayanı anlatmaz.
-- Materyal öğretmenin emeğidir: yalnızca öğretmen (ve platform yöneticisi) görür; öğrenciye sunucu üzerinden, parça parça ulaşır.
-- Yüklenen dosyanın kendisi saklanmaz, yalnızca çıkarılan metin.

alter table public.teacher_twins add column if not exists strict boolean not null default true;

create table public.twin_sources (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_twins (teacher_id) on delete cascade,
  title       text not null check (length(title) between 2 and 160),
  subject_id  text references public.subjects (id),
  topic       text check (topic is null or length(topic) <= 200),
  file_name   text not null default '' check (length(file_name) <= 200),
  content     text not null check (length(content) between 20 and 200000),
  created_at  timestamptz not null default now()
);
create index twin_sources_teacher on public.twin_sources (teacher_id);
alter table public.twin_sources enable row level security;
create policy twin_sources_own on public.twin_sources for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy twin_sources_admin on public.twin_sources for select using (is_platform_admin());

create table public.twin_questions (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_twins (teacher_id) on delete cascade,
  subject_id  text references public.subjects (id),
  topic       text check (topic is null or length(topic) <= 200),
  stem        text not null check (length(stem) between 5 and 4000),
  choices     jsonb not null default '[]' check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) <= 6),
  answer      int check (answer is null or answer between 0 and 5),   -- null: cevap anahtarı yok
  solution    text not null default '' check (length(solution) <= 5000), -- öğretmenin kendi çözüm yolu
  source_id   uuid references public.twin_sources (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (answer is null or answer < jsonb_array_length(choices))
);
create index twin_questions_teacher on public.twin_questions (teacher_id, subject_id, topic);
alter table public.twin_questions enable row level security;
create policy twin_questions_own on public.twin_questions for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy twin_questions_admin on public.twin_questions for select using (is_platform_admin());

grant select, insert, update, delete on public.twin_sources, public.twin_questions to authenticated;
