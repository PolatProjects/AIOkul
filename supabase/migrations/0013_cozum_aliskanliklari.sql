-- Çözüm alışkanlıkları: kamera oturumunda gözlenen çalışma alışkanlıkları (hata türlerinden ayrı).
-- Görüntü saklanmaz; yalnızca alışkanlık başına "iyi / geliştirilmeli" gözlemi yazılır.
create table public.solve_habits (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  session_id  uuid not null references public.solve_sessions (id) on delete cascade,
  habit       text not null check (habit in (
                'verilenleri_yazar',   -- verilenleri / isteneni yazarak başlar
                'soruyu_isaretler',    -- soru kökünü, önemli kelimeleri işaretler
                'duzenli_yazar',       -- adımları alt alta, okunur yazar
                'adim_atlamaz',        -- işlemleri akıldan atlamadan yazar
                'sonucu_kontrol_eder', -- sonucu yerine koyar / tersinden kontrol eder
                'hatayi_kendi_bulur',  -- uyarı gelmeden hatasını fark eder
                'hizli_baslar',        -- soruya uzun süre takılmadan başlar
                'akici_calisir'        -- uzun duraksama olmadan ilerler
              )),
  positive    boolean not null,
  created_at  timestamptz not null default now(),
  unique (session_id, habit)
);
create index on public.solve_habits (student_id, created_at desc);

alter table public.solve_habits enable row level security;
-- Alışkanlıklar hata profilinin parçası sayılır: 'hata' paylaşım izni.
create policy habits_select on public.solve_habits for select using (can_view_student(student_id, 'hata'));
create policy habits_write on public.solve_habits for all
  using (student_id = auth.uid())
  with check (student_id = auth.uid()
              and exists (select 1 from solve_sessions s where s.id = session_id and s.student_id = auth.uid()));
