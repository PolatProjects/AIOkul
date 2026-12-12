-- Canlı kamera oturumları: AI harcamasında ayrı özellik olarak görünsün.
-- Kamera görüntüsü saklanmaz; oturum sonucu solve_sessions / solve_steps / error_events tablolarına yazılır (source = 'kamera').
alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('sohbet', 'foto', 'mini_test', 'soru_uret', 'kamera'));
