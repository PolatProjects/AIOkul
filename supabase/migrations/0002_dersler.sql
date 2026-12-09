-- YKS ders listesi (referans veri)
insert into public.subjects (id, exam, name) values
  ('tyt-tr',  'TYT', 'Türkçe'),
  ('tyt-tm',  'TYT', 'Temel Matematik'),
  ('tyt-geo', 'TYT', 'Geometri'),
  ('tyt-fiz', 'TYT', 'Fizik'),
  ('tyt-kim', 'TYT', 'Kimya'),
  ('tyt-bio', 'TYT', 'Biyoloji'),
  ('tyt-tar', 'TYT', 'Tarih'),
  ('tyt-cog', 'TYT', 'Coğrafya'),
  ('tyt-fel', 'TYT', 'Felsefe'),
  ('tyt-din', 'TYT', 'Din Kültürü'),
  ('ayt-mat', 'AYT', 'Matematik'),
  ('ayt-fiz', 'AYT', 'Fizik'),
  ('ayt-kim', 'AYT', 'Kimya'),
  ('ayt-bio', 'AYT', 'Biyoloji'),
  ('ayt-edb', 'AYT', 'Türk Dili ve Edebiyatı'),
  ('ayt-tar', 'AYT', 'Tarih'),
  ('ayt-cog', 'AYT', 'Coğrafya'),
  ('ayt-fgr', 'AYT', 'Felsefe Grubu')
on conflict (id) do nothing;
