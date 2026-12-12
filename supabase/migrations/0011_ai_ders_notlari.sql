-- Müfredata göre AI dersi: her konuda öğrencinin kendi durumu ve notu, AI öğretmenin durumu ve notu.
-- AI alanlarını yalnızca sunucu (ders değerlendirmesinden sonra) yazar; öğrenci kendi oturumuyla değiştiremez.
alter table public.topic_progress
  add column ai_status     text not null default 'yok' check (ai_status in ('yok', 'calisiyor', 'bitti', 'tekrar')),
  add column ai_note       text not null default '' check (length(ai_note) <= 600),
  add column ai_updated_at timestamptz,
  add column lesson_count  int not null default 0,
  add column student_note  text not null default '' check (length(student_note) <= 600);

create or replace function public.topic_progress_guard() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.ai_status <> 'yok' or new.ai_note <> '' or new.ai_updated_at is not null or new.lesson_count <> 0 then
        raise exception 'AI öğretmen alanları yalnızca ders değerlendirmesiyle yazılır';
      end if;
    elsif (new.ai_status, new.ai_note, new.ai_updated_at, new.lesson_count)
          is distinct from (old.ai_status, old.ai_note, old.ai_updated_at, old.lesson_count) then
      raise exception 'AI öğretmen alanları yalnızca ders değerlendirmesiyle yazılır';
    end if;
  end if;
  return new;
end $$;
create trigger topic_progress_guard before insert or update on public.topic_progress
  for each row execute function public.topic_progress_guard();

alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('sohbet', 'foto', 'mini_test', 'soru_uret', 'kamera', 'ders'));
