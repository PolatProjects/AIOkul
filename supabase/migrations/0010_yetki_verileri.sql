-- Yeni Supabase projeleri public şemadaki tablolara otomatik yetki vermiyor.
-- Giriş yapmış kullanıcıya tablo yetkisi verilir; neyi görüp değiştirebileceğini RLS politikaları belirler.
-- Anonim (giriş yapmamış) kullanıcıya hiçbir yetki verilmez.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
