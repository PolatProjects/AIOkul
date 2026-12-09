-- 18 yaş altı öğrenciler için AI ve kamera özelliklerine veli izni.
-- İzni yalnızca öğrencinin bağlı velisi verir veya geri alır.
create table public.ai_consents (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  feature     text not null check (feature in ('ai_ogretmen', 'kamera')),
  granted     boolean not null default true,
  granted_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (student_id, feature)
);

alter table public.ai_consents enable row level security;

create policy ai_consents_select on public.ai_consents for select
  using (can_view_student(student_id, 'kamera_ozet'));
create policy ai_consents_write on public.ai_consents for all
  using (exists (select 1 from guardianships g
                 where g.guardian_id = auth.uid() and g.student_id = ai_consents.student_id))
  with check (granted_by = auth.uid()
              and exists (select 1 from guardianships g
                          where g.guardian_id = auth.uid() and g.student_id = ai_consents.student_id));

-- Öğrenci bu özelliği kullanabilir mi? Yalnızca doğum yılı bilindiği için temkinli davranır:
-- yıl farkı 19 ve üstüyse kesin reşittir; değilse veya yıl bilinmiyorsa veli izni gerekir.
create or replace function public.ai_allowed(s uuid, f text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p
                 where p.id = s and p.birth_year is not null
                   and extract(year from current_date)::int - p.birth_year >= 19)
      or exists (select 1 from ai_consents c where c.student_id = s and c.feature = f and c.granted);
$$;
