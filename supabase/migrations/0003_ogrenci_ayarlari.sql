-- Öğrencinin çalışma ayarları: alan, hedef, günlük çalışma saati, sınav tarihi.
create table public.student_settings (
  student_id     uuid primary key references public.profiles (id) on delete cascade,
  track          text not null default 'SAY' check (track in ('SAY', 'EA', 'SOZ', 'DIL')),
  target         text not null default '',
  hours_weekday  numeric(3,1) not null default 3 check (hours_weekday between 0.5 and 14),
  hours_weekend  numeric(3,1) not null default 5 check (hours_weekend between 0.5 and 14),
  exam_date      date not null default date '2028-06-17',   -- tahmini; ÖSYM takvimi çıkınca güncellenir
  updated_at     timestamptz not null default now()
);

alter table public.student_settings enable row level security;

create policy settings_select on public.student_settings for select
  using (can_view_student(student_id, 'plan'));
create policy settings_write on public.student_settings for all
  using (student_id = auth.uid()) with check (student_id = auth.uid());
