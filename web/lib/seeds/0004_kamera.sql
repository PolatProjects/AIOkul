-- Örnek veri: Kerem'in annesi canlı kamera iznini de açmış. Deniz'de kamera izni yok (veli izni ekranı görünür). Yalnızca geliştirme.
insert into public.ai_consents (student_id, feature, granted, granted_by) values
 ('00000000-0000-0000-0000-000000000013', 'kamera', true, '00000000-0000-0000-0000-000000000011')
on conflict (student_id, feature) do nothing;
