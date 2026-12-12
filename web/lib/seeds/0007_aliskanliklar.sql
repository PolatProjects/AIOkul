-- Örnek veri: kamera oturumlarında gözlenen çözüm alışkanlıkları. Yalnızca geliştirme.
insert into public.solve_habits (student_id, session_id, habit, positive, created_at)
select s.student_id, s.id, h.habit, h.ok, s.ended_at
from (values
 ('50000000-0000-0000-0000-000000000001', 'verilenleri_yazar', false), ('50000000-0000-0000-0000-000000000001', 'duzenli_yazar', true),
 ('50000000-0000-0000-0000-000000000001', 'adim_atlamaz', false), ('50000000-0000-0000-0000-000000000001', 'sonucu_kontrol_eder', false),
 ('50000000-0000-0000-0000-000000000001', 'hatayi_kendi_bulur', false), ('50000000-0000-0000-0000-000000000001', 'hizli_baslar', true),
 ('50000000-0000-0000-0000-000000000002', 'verilenleri_yazar', false), ('50000000-0000-0000-0000-000000000002', 'soruyu_isaretler', false),
 ('50000000-0000-0000-0000-000000000002', 'duzenli_yazar', true), ('50000000-0000-0000-0000-000000000002', 'sonucu_kontrol_eder', false),
 ('50000000-0000-0000-0000-000000000002', 'akici_calisir', false),
 ('50000000-0000-0000-0000-000000000004', 'adim_atlamaz', true), ('50000000-0000-0000-0000-000000000004', 'hatayi_kendi_bulur', true),
 ('50000000-0000-0000-0000-000000000004', 'sonucu_kontrol_eder', false), ('50000000-0000-0000-0000-000000000004', 'hizli_baslar', true),
 ('50000000-0000-0000-0000-000000000005', 'verilenleri_yazar', true), ('50000000-0000-0000-0000-000000000005', 'duzenli_yazar', true),
 ('50000000-0000-0000-0000-000000000005', 'akici_calisir', false), ('50000000-0000-0000-0000-000000000005', 'hizli_baslar', false),
 ('50000000-0000-0000-0000-000000000006', 'duzenli_yazar', true), ('50000000-0000-0000-0000-000000000006', 'adim_atlamaz', true),
 ('50000000-0000-0000-0000-000000000006', 'sonucu_kontrol_eder', false), ('50000000-0000-0000-0000-000000000006', 'akici_calisir', true),
 ('50000000-0000-0000-0000-000000000007', 'verilenleri_yazar', true), ('50000000-0000-0000-0000-000000000007', 'sonucu_kontrol_eder', true),
 ('50000000-0000-0000-0000-000000000007', 'hizli_baslar', true), ('50000000-0000-0000-0000-000000000007', 'akici_calisir', true),
 ('50000000-0000-0000-0000-000000000011', 'verilenleri_yazar', true), ('50000000-0000-0000-0000-000000000011', 'duzenli_yazar', false),
 ('50000000-0000-0000-0000-000000000011', 'sonucu_kontrol_eder', false),
 ('50000000-0000-0000-0000-000000000013', 'duzenli_yazar', false), ('50000000-0000-0000-0000-000000000013', 'adim_atlamaz', true),
 ('50000000-0000-0000-0000-000000000013', 'sonucu_kontrol_eder', true)
) h(sid, habit, ok)
join public.solve_sessions s on s.id = h.sid::uuid and s.source = 'kamera';
