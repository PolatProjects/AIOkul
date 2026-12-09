-- Soru bankası, testler, test marketi, öğretmen pazarı ve veli davet kodu.
-- Ödeme şimdilik demo: satın alma kaydı tutulur, para çekilmez.

-- ---------------------------------------------------------------------------
-- Yayınevi / kurum kiracısı ve editör rolü
-- ---------------------------------------------------------------------------
alter table public.tenants drop constraint tenants_kind_check;
alter table public.tenants add constraint tenants_kind_check check (kind in ('okul', 'kisisel', 'yayinevi'));
alter table public.memberships drop constraint memberships_role_check;
alter table public.memberships add constraint memberships_role_check check (role in (
  'okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'rehberlik', 'koc', 'ogrenci', 'veli', 'yayin_editoru'));

-- Okul ve yayınevi adları katalogda herkese görünür (üyelik bilgisi açılmadan).
create or replace function public.tenant_public_name(t uuid) returns text
language sql stable security definer set search_path = public as $$
  select name from tenants where id = t and kind in ('okul', 'yayinevi');
$$;

-- Platform ayarları (komisyon oranı vb.). Tek satır.
create table public.platform_settings (
  id              boolean primary key default true check (id),
  commission_pct  numeric(5,2) not null default 0 check (commission_pct between 0 and 100)
);
insert into public.platform_settings default values;
alter table public.platform_settings enable row level security;
create policy settings_read on public.platform_settings for select using (true);
create policy settings_admin on public.platform_settings for update using (is_platform_admin()) with check (is_platform_admin());

-- ---------------------------------------------------------------------------
-- Soru bankası
-- ---------------------------------------------------------------------------
-- Sahibi bir okul/yayınevi (tenant_id) veya bağımsız bir öğretmendir (owner_id).
-- İkisi de boşsa AI havuzudur (öğrencinin mini testi için üretilen, AI kontrolünden geçmiş sorular).
create table public.questions (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid references public.tenants (id) on delete cascade,
  owner_id     uuid references public.profiles (id) on delete cascade,
  author_id    uuid references public.profiles (id) on delete set null,
  subject_id   text not null references public.subjects (id),
  topic        text not null,
  stem         text not null,
  choices      text[] not null check (array_length(choices, 1) = 5),
  answer       int not null check (answer between 0 and 4),
  explanation  text not null default '',
  difficulty   int not null default 2 check (difficulty between 1 and 3),
  source       text not null default 'elle' check (source in ('elle', 'ai')),
  status       text not null default 'taslak'
                 check (status in ('taslak', 'inceleme', 'onayli', 'reddedildi', 'ai_dogrulandi')),
  review       jsonb,            -- AI uygunluk kontrolünün sonucu
  approved_by  uuid references public.profiles (id) on delete set null,
  approved_at  timestamptz,
  created_at   timestamptz not null default now(),
  check (tenant_id is null or owner_id is null)
);
create index on public.questions (tenant_id, subject_id);
create index on public.questions (owner_id);

-- Soru bankasını kim yönetir?
create or replace function public.can_manage_bank(t uuid, o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (t is not null and has_role(t, array['okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'yayin_editoru']))
      or (o is not null and o = auth.uid());
$$;

alter table public.questions enable row level security;
create policy questions_select on public.questions for select using (can_manage_bank(tenant_id, owner_id));
create policy questions_write on public.questions for all
  using (can_manage_bank(tenant_id, owner_id))
  with check (can_manage_bank(tenant_id, owner_id) and status <> 'ai_dogrulandi'
              and (status <> 'onayli' or approved_by = auth.uid()));

-- ---------------------------------------------------------------------------
-- Testler
-- ---------------------------------------------------------------------------
create table public.tests (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid references public.tenants (id) on delete cascade,
  owner_id      uuid references public.profiles (id) on delete cascade,
  title         text not null,
  kind          text not null default 'konu' check (kind in ('mini', 'konu', 'deneme')),
  exam          text not null default 'TYT' check (exam in ('TYT', 'AYT', 'YDT')),
  subject_id    text references public.subjects (id),
  description   text not null default '',
  duration_min  int not null default 20 check (duration_min between 1 and 300),
  price_kurus   int not null default 0 check (price_kurus >= 0),
  published     boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  check (tenant_id is null or owner_id is null)
);

create table public.test_questions (
  test_id      uuid not null references public.tests (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete restrict,
  position     int not null,
  primary key (test_id, question_id)
);

-- Okul testi bir şubeye atanır.
create table public.test_assignments (
  id           uuid primary key default gen_random_uuid(),
  test_id      uuid not null references public.tests (id) on delete cascade,
  class_id     uuid not null references public.classes (id) on delete cascade,
  assigned_by  uuid references public.profiles (id) on delete set null,
  due_on       date,
  created_at   timestamptz not null default now(),
  unique (test_id, class_id)
);

-- Satın almalar (test veya özel ders). Ödeme sağlayıcısı bağlanana kadar durum 'demo_odendi'.
create table public.purchases (
  id                uuid primary key default gen_random_uuid(),
  buyer_id          uuid not null references public.profiles (id) on delete cascade,
  item_kind         text not null check (item_kind in ('test', 'ders')),
  test_id           uuid references public.tests (id) on delete set null,
  slot_id           uuid,
  amount_kurus      int not null check (amount_kurus >= 0),
  commission_kurus  int not null default 0,
  status            text not null default 'demo_odendi' check (status in ('demo_odendi', 'odendi', 'iade')),
  created_at        timestamptz not null default now()
);
create unique index purchases_one_test on public.purchases (buyer_id, test_id) where item_kind = 'test' and status <> 'iade';

create or replace function public.can_manage_test(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tests x where x.id = t and can_manage_bank(x.tenant_id, x.owner_id)
                 and x.kind <> 'mini');
$$;

-- Öğrenci bu testi çözebilir mi?
create or replace function public.can_take_test(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tests x where x.id = t and (
      (x.kind = 'mini' and x.owner_id = auth.uid())
      or (x.published and (
            exists (select 1 from test_assignments a join class_students cs on cs.class_id = a.class_id
                    where a.test_id = x.id and cs.student_id = auth.uid())
            or (x.price_kurus = 0 and (x.owner_id is not null
                 or exists (select 1 from tenants k where k.id = x.tenant_id and k.kind = 'yayinevi')))
            or exists (select 1 from purchases p where p.test_id = x.id and p.buyer_id = auth.uid()
                       and p.status <> 'iade')))));
$$;

-- Satıştaki testler herkese görünür (katalog).
create or replace function public.test_in_catalog(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tests x where x.id = t and x.published and x.kind <> 'mini'
    and (x.owner_id is not null or exists (select 1 from tenants k where k.id = x.tenant_id and k.kind = 'yayinevi')));
$$;

alter table public.tests enable row level security;
create policy tests_select on public.tests for select
  using (can_manage_bank(tenant_id, owner_id) or test_in_catalog(id) or can_take_test(id));
create policy tests_write on public.tests for all
  using (kind <> 'mini' and can_manage_bank(tenant_id, owner_id))
  with check (kind <> 'mini' and can_manage_bank(tenant_id, owner_id));

-- Yayına alınan testteki bütün sorular onaylı olmalı.
create or replace function public.tests_publish_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published and new.kind <> 'mini' then
    if not exists (select 1 from test_questions where test_id = new.id) then
      raise exception 'Testte soru yok';
    end if;
    if exists (select 1 from test_questions tq join questions q on q.id = tq.question_id
               where tq.test_id = new.id and q.status <> 'onayli') then
      raise exception 'Testte onaylanmamış soru var';
    end if;
  end if;
  return new;
end $$;
create trigger tests_publish_check before insert or update on public.tests
  for each row execute function public.tests_publish_check();

alter table public.test_questions enable row level security;
create policy tq_select on public.test_questions for select using (can_manage_test(test_id));
create policy tq_write on public.test_questions for all
  using (can_manage_test(test_id) and not exists (select 1 from tests x where x.id = test_id and x.published))
  with check (can_manage_test(test_id) and not exists (select 1 from tests x where x.id = test_id and x.published)
              and exists (select 1 from questions q join tests x on x.id = test_id where q.id = question_id
                          and q.tenant_id is not distinct from x.tenant_id and q.owner_id is not distinct from x.owner_id));

alter table public.test_assignments enable row level security;
create policy ta_select on public.test_assignments for select
  using (can_manage_test(test_id)
         or exists (select 1 from class_students cs where cs.class_id = test_assignments.class_id and cs.student_id = auth.uid()));
create policy ta_write on public.test_assignments for all
  using (exists (select 1 from tests x join classes k on k.id = class_id where x.id = test_id and k.tenant_id = x.tenant_id
                 and has_role(x.tenant_id, array['okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni'])))
  with check (exists (select 1 from tests x join classes k on k.id = class_id where x.id = test_id and k.tenant_id = x.tenant_id
                 and has_role(x.tenant_id, array['okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni'])));

alter table public.purchases enable row level security;
create policy purchases_select on public.purchases for select using (can_view_student(buyer_id, 'deneme'));
-- Yazma yalnızca buy_test / book_slot fonksiyonlarıyla.

-- ---------------------------------------------------------------------------
-- Test çözme (öğrenciye ait). Puanı istemci değil veritabanı hesaplar.
-- ---------------------------------------------------------------------------
create table public.test_attempts (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.profiles (id) on delete cascade,
  test_id      uuid not null references public.tests (id) on delete cascade,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  correct      int,
  wrong        int,
  blank        int,
  net          numeric(5,2) generated always as (correct - wrong / 4.0) stored
);
create index on public.test_attempts (student_id, started_at desc);

create table public.attempt_answers (
  attempt_id   uuid not null references public.test_attempts (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete cascade,
  choice       int check (choice between 0 and 4),
  correct      boolean,
  primary key (attempt_id, question_id)
);

alter table public.test_attempts enable row level security;
create policy attempts_select on public.test_attempts for select using (can_view_student(student_id, 'deneme'));
alter table public.attempt_answers enable row level security;
create policy answers_select on public.attempt_answers for select
  using (exists (select 1 from test_attempts a where a.id = attempt_id and can_view_student(a.student_id, 'deneme')));

create or replace function public.start_attempt(t uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if not can_take_test(t) then raise exception 'Bu testi çözme yetkin yok'; end if;
  select id into a from test_attempts where test_id = t and student_id = auth.uid() and finished_at is null limit 1;
  if a is not null then return a; end if;
  insert into test_attempts (student_id, test_id) values (auth.uid(), t) returning id into a;
  return a;
end $$;

-- Soruları döndürür. Cevap ve açıklama yalnızca test bitince gelir.
create or replace function public.attempt_questions(a uuid)
returns table (question_id uuid, pos int, subject_id text, topic text, stem text, choices text[],
               choice int, answer int, explanation text)
language sql stable security definer set search_path = public as $$
  select q.id, tq.position, q.subject_id, q.topic, q.stem, q.choices, aa.choice,
         case when x.finished_at is not null then q.answer end,
         case when x.finished_at is not null then q.explanation end
  from test_attempts x
  join test_questions tq on tq.test_id = x.test_id
  join questions q on q.id = tq.question_id
  left join attempt_answers aa on aa.attempt_id = x.id and aa.question_id = q.id
  where x.id = a and (x.student_id = auth.uid() or (x.finished_at is not null and can_view_student(x.student_id, 'deneme')))
  order by tq.position;
$$;

-- answers: {"<soru id>": 0..4 veya null}
create or replace function public.submit_attempt(a uuid, answers jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare x test_attempts;
begin
  select * into x from test_attempts where id = a for update;
  if x.id is null or x.student_id <> auth.uid() then raise exception 'Deneme bulunamadı'; end if;
  if x.finished_at is not null then raise exception 'Bu test zaten bitirildi'; end if;
  insert into attempt_answers (attempt_id, question_id, choice, correct)
  select a, q.id, c.choice, case when c.choice is null then null else c.choice = q.answer end
  from test_questions tq join questions q on q.id = tq.question_id
  left join lateral (select case when jsonb_typeof(answers -> q.id::text) = 'number'
                                  and (answers ->> q.id::text)::int between 0 and 4
                             then (answers ->> q.id::text)::int end as choice) c on true
  where tq.test_id = x.test_id;
  update test_attempts set finished_at = now(),
    correct = (select count(*) from attempt_answers where attempt_id = a and correct),
    wrong   = (select count(*) from attempt_answers where attempt_id = a and not correct),
    blank   = (select count(*) from attempt_answers where attempt_id = a and correct is null)
  where id = a;
end $$;

-- Öğrencinin AI ile ürettiği mini test. Sorular AI kontrolünden geçmiş olarak gelir
-- (sunucu tarafında ikinci bir AI çağrısı doğrular). Yalnızca öğrencinin kendisi çözebilir.
create or replace function public.create_mini_test(subject text, topic_name text, qs jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid; q jsonb; qid uuid; i int := 0;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  if jsonb_array_length(qs) not between 1 and 20 then raise exception 'soru sayısı 1-20 olmalı'; end if;
  insert into tests (owner_id, title, kind, exam, subject_id, duration_min, created_by)
  values (auth.uid(), topic_name || ' · mini test', 'mini',
          case when subject like 'ayt-%' then 'AYT' else 'TYT' end, subject,
          greatest(5, jsonb_array_length(qs) * 2), auth.uid())
  returning id into t;
  for q in select * from jsonb_array_elements(qs) loop
    insert into questions (subject_id, topic, stem, choices, answer, explanation, difficulty, source, status, review, author_id)
    values (subject, topic_name, q ->> 'stem', array(select jsonb_array_elements_text(q -> 'choices')),
            (q ->> 'answer')::int, coalesce(q ->> 'explanation', ''), coalesce((q ->> 'difficulty')::int, 2),
            'ai', 'ai_dogrulandi', q -> 'review', null)
    returning id into qid;
    insert into test_questions values (t, qid, i);
    i := i + 1;
  end loop;
  return t;
end $$;

-- Demo ödeme ile test satın alma.
create or replace function public.buy_test(t uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare x tests; p uuid; pct numeric;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  if not test_in_catalog(t) then raise exception 'Bu test satışta değil'; end if;
  select * into x from tests where id = t;
  select id into p from purchases where buyer_id = auth.uid() and test_id = t and status <> 'iade';
  if p is not null then return p; end if;
  select commission_pct into pct from platform_settings;
  insert into purchases (buyer_id, item_kind, test_id, amount_kurus, commission_kurus)
  values (auth.uid(), 'test', t, x.price_kurus, round(x.price_kurus * pct / 100))
  returning id into p;
  return p;
end $$;

-- Satıcı için satış özeti.
create or replace function public.test_sales(t uuid) returns table (n bigint, total_kurus bigint)
language sql stable security definer set search_path = public as $$
  select count(*), coalesce(sum(amount_kurus - commission_kurus), 0) from purchases
  where test_id = t and status <> 'iade' and can_manage_test(t);
$$;

-- ---------------------------------------------------------------------------
-- Öğretmen pazarı
-- ---------------------------------------------------------------------------
create table public.teacher_profiles (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  display_name   text not null,
  headline       text not null default '',
  bio            text not null default '',
  subjects       text[] not null default '{}',
  hourly_kurus   int not null default 0 check (hourly_kurus >= 0),
  city           text not null default '',
  online         boolean not null default true,
  in_person      boolean not null default false,
  ai_twin        boolean not null default false,   -- dijital AI kopyası (ileride)
  published      boolean not null default false,
  created_at     timestamptz not null default now()
);
alter table public.teacher_profiles enable row level security;
create policy tp_select on public.teacher_profiles for select using (published or user_id = auth.uid() or is_platform_admin());
create policy tp_write on public.teacher_profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.lesson_slots (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references public.profiles (id) on delete cascade,
  starts_at    timestamptz not null,
  minutes      int not null default 60 check (minutes between 15 and 240),
  mode         text not null default 'online' check (mode in ('online', 'yuz_yuze')),
  price_kurus  int not null default 0 check (price_kurus >= 0),
  student_id   uuid references public.profiles (id) on delete set null,   -- dolu ise rezerve
  booked_at    timestamptz,
  note         text not null default ''
);
create index on public.lesson_slots (teacher_id, starts_at);
alter table public.lesson_slots enable row level security;
create policy ls_select on public.lesson_slots for select
  using (teacher_id = auth.uid()
         or (student_id is not null and can_view_student(student_id, 'plan'))
         or (student_id is null and starts_at > now()
             and exists (select 1 from teacher_profiles t where t.user_id = teacher_id and t.published)));
create policy ls_write on public.lesson_slots for all
  using (teacher_id = auth.uid() and student_id is null)
  with check (teacher_id = auth.uid() and student_id is null);

create or replace function public.book_slot(s uuid, note_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare x lesson_slots; p uuid; pct numeric;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select * into x from lesson_slots where id = s for update;
  if x.id is null or x.student_id is not null or x.starts_at <= now() then raise exception 'Bu saat artık boş değil'; end if;
  if x.teacher_id = auth.uid() then raise exception 'Kendi dersini alamazsın'; end if;
  if not exists (select 1 from teacher_profiles where user_id = x.teacher_id and published) then
    raise exception 'Öğretmen yayında değil';
  end if;
  update lesson_slots set student_id = auth.uid(), booked_at = now(), note = left(coalesce(note_text, ''), 500) where id = s;
  select commission_pct into pct from platform_settings;
  insert into purchases (buyer_id, item_kind, slot_id, amount_kurus, commission_kurus)
  values (auth.uid(), 'ders', s, x.price_kurus, round(x.price_kurus * pct / 100)) returning id into p;
  return p;
end $$;

-- Rezerve eden öğrencinin adını öğretmen görebilsin.
create or replace function public.slot_student_name(s uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.full_name from lesson_slots l join profiles p on p.id = l.student_id
  where l.id = s and l.teacher_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Veli davet kodu: öğrenci kod üretir, veli kendi hesabıyla kodu girer.
-- ---------------------------------------------------------------------------
create table public.guardian_invites (
  code        text primary key,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references public.profiles (id) on delete set null
);
alter table public.guardian_invites enable row level security;
create policy gi_select on public.guardian_invites for select using (student_id = auth.uid());
create policy gi_write on public.guardian_invites for all
  using (student_id = auth.uid()) with check (student_id = auth.uid() and used_by is null);

create or replace function public.accept_guardian_invite(c text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g guardian_invites;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  select * into g from guardian_invites where code = upper(trim(c)) for update;
  if g.code is null or g.used_by is not null or g.expires_at < now() then raise exception 'Kod geçersiz veya süresi dolmuş'; end if;
  if g.student_id = auth.uid() then raise exception 'Kendi kodunu kullanamazsın'; end if;
  insert into guardianships values (auth.uid(), g.student_id) on conflict do nothing;
  update guardian_invites set used_by = auth.uid() where code = g.code;
  return g.student_id;
end $$;

-- Testteki soru sayısı (test görülebiliyorsa).
create or replace function public.test_question_count(t uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from test_questions where test_id = t
    and (can_manage_test(t) or test_in_catalog(t) or can_take_test(t));
$$;
