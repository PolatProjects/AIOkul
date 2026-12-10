-- Tüm sınıflar (1-12): ilkokul, ortaokul ve lise öğrencileri.
-- Öğrencinin sınıfı, sınıf bazında dersler, LGS denemesi, 3-5 şıklı sorular.

-- 1) Dersler: sınıf dersleri (OKUL), 8. sınıf LGS dersleri, lise İngilizcesi (YDT).
alter table public.subjects drop constraint subjects_exam_check;
alter table public.subjects add constraint subjects_exam_check check (exam in ('TYT', 'AYT', 'YDT', 'LGS', 'OKUL'));

insert into public.subjects (id, exam, name) values
  ('g1-tr', 'OKUL', '1. Sınıf Türkçe'),
  ('g1-mat', 'OKUL', '1. Sınıf Matematik'),
  ('g1-hb', 'OKUL', '1. Sınıf Hayat Bilgisi'),
  ('g2-tr', 'OKUL', '2. Sınıf Türkçe'),
  ('g2-mat', 'OKUL', '2. Sınıf Matematik'),
  ('g2-hb', 'OKUL', '2. Sınıf Hayat Bilgisi'),
  ('g2-ing', 'OKUL', '2. Sınıf İngilizce'),
  ('g3-tr', 'OKUL', '3. Sınıf Türkçe'),
  ('g3-mat', 'OKUL', '3. Sınıf Matematik'),
  ('g3-hb', 'OKUL', '3. Sınıf Hayat Bilgisi'),
  ('g3-fen', 'OKUL', '3. Sınıf Fen Bilimleri'),
  ('g3-ing', 'OKUL', '3. Sınıf İngilizce'),
  ('g4-tr', 'OKUL', '4. Sınıf Türkçe'),
  ('g4-mat', 'OKUL', '4. Sınıf Matematik'),
  ('g4-fen', 'OKUL', '4. Sınıf Fen Bilimleri'),
  ('g4-sos', 'OKUL', '4. Sınıf Sosyal Bilgiler'),
  ('g4-din', 'OKUL', '4. Sınıf Din Kültürü'),
  ('g4-ing', 'OKUL', '4. Sınıf İngilizce'),
  ('g5-tr', 'OKUL', '5. Sınıf Türkçe'),
  ('g5-mat', 'OKUL', '5. Sınıf Matematik'),
  ('g5-fen', 'OKUL', '5. Sınıf Fen Bilimleri'),
  ('g5-sos', 'OKUL', '5. Sınıf Sosyal Bilgiler'),
  ('g5-din', 'OKUL', '5. Sınıf Din Kültürü'),
  ('g5-ing', 'OKUL', '5. Sınıf İngilizce'),
  ('g6-tr', 'OKUL', '6. Sınıf Türkçe'),
  ('g6-mat', 'OKUL', '6. Sınıf Matematik'),
  ('g6-fen', 'OKUL', '6. Sınıf Fen Bilimleri'),
  ('g6-sos', 'OKUL', '6. Sınıf Sosyal Bilgiler'),
  ('g6-din', 'OKUL', '6. Sınıf Din Kültürü'),
  ('g6-ing', 'OKUL', '6. Sınıf İngilizce'),
  ('g7-tr', 'OKUL', '7. Sınıf Türkçe'),
  ('g7-mat', 'OKUL', '7. Sınıf Matematik'),
  ('g7-fen', 'OKUL', '7. Sınıf Fen Bilimleri'),
  ('g7-sos', 'OKUL', '7. Sınıf Sosyal Bilgiler'),
  ('g7-din', 'OKUL', '7. Sınıf Din Kültürü'),
  ('g7-ing', 'OKUL', '7. Sınıf İngilizce'),
  ('g8-tr', 'LGS', '8. Sınıf Türkçe'),
  ('g8-mat', 'LGS', '8. Sınıf Matematik'),
  ('g8-fen', 'LGS', '8. Sınıf Fen Bilimleri'),
  ('g8-ink', 'LGS', '8. Sınıf T.C. İnkılap Tarihi ve Atatürkçülük'),
  ('g8-din', 'LGS', '8. Sınıf Din Kültürü'),
  ('g8-ing', 'LGS', '8. Sınıf İngilizce'),
  ('lise-ing', 'YDT', 'İngilizce')
on conflict (id) do nothing;

-- 2) Öğrencinin sınıfı. Var olan öğrenciler YKS'ye hazırlanan 11. sınıf kabul edilir.
alter table public.student_settings add column grade int not null default 11 check (grade between 1 and 12);

-- 3) Sorular: ilkokulda 3, ortaokulda (LGS) 4, lisede (YKS) 5 şık.
alter table public.questions drop constraint questions_choices_check;
alter table public.questions drop constraint questions_answer_check;
alter table public.questions add constraint questions_choices_check check (array_length(choices, 1) between 3 and 5);
alter table public.questions add constraint questions_answer_check check (answer >= 0 and answer < array_length(choices, 1));

-- 4) Testler: LGS ve okul (sınıf) testleri.
alter table public.tests drop constraint tests_exam_check;
alter table public.tests add constraint tests_exam_check check (exam in ('TYT', 'AYT', 'YDT', 'LGS', 'OKUL'));

-- Net hesabı sınava göre: YKS 4 yanlış 1 doğruyu, LGS 3 yanlış 1 doğruyu götürür; okul testlerinde yanlış doğruyu götürmez.
create or replace function public.wrong_per(exam text) returns numeric
language sql immutable as $$
  select case exam when 'LGS' then 3.0 when 'OKUL' then null else 4.0 end;
$$;

alter table public.test_attempts drop column net;
alter table public.test_attempts add column net numeric(5,2);
update public.test_attempts a set net = a.correct - coalesce(a.wrong / public.wrong_per(t.exam), 0)
from public.tests t where t.id = a.test_id and a.finished_at is not null;

create or replace function public.submit_attempt(a uuid, answers jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare x test_attempts; ex text;
begin
  select * into x from test_attempts where id = a for update;
  if x.id is null or x.student_id <> auth.uid() then raise exception 'Deneme bulunamadı'; end if;
  if x.finished_at is not null then raise exception 'Bu test zaten bitirildi'; end if;
  insert into attempt_answers (attempt_id, question_id, choice, correct)
  select a, q.id, c.choice, case when c.choice is null then null else c.choice = q.answer end
  from test_questions tq join questions q on q.id = tq.question_id
  left join lateral (select case when jsonb_typeof(answers -> q.id::text) = 'number'
                                  and (answers ->> q.id::text)::int between 0 and array_length(q.choices, 1) - 1
                             then (answers ->> q.id::text)::int end as choice) c on true
  where tq.test_id = x.test_id;
  select exam into ex from tests where id = x.test_id;
  update test_attempts set finished_at = now(),
    correct = (select count(*) from attempt_answers where attempt_id = a and correct),
    wrong   = (select count(*) from attempt_answers where attempt_id = a and not correct),
    blank   = (select count(*) from attempt_answers where attempt_id = a and correct is null)
  where id = a;
  update test_attempts set net = correct - coalesce(wrong / wrong_per(ex), 0) where id = a;
end $$;

create or replace function public.create_mini_test(subject text, topic_name text, qs jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid; q jsonb; qid uuid; i int := 0;
begin
  if auth.uid() is null then raise exception 'giris gerekli'; end if;
  if jsonb_array_length(qs) not between 1 and 20 then raise exception 'soru sayısı 1-20 olmalı'; end if;
  insert into tests (owner_id, title, kind, exam, subject_id, duration_min, created_by)
  values (auth.uid(), topic_name || ' · mini test', 'mini',
          case when subject like 'ayt-%' then 'AYT' when subject like 'tyt-%' then 'TYT'
               when subject like 'lise-%' then 'YDT' when subject like 'g8-%' then 'LGS' else 'OKUL' end,
          subject, greatest(5, jsonb_array_length(qs) * 2), auth.uid())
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

-- 5) Denemeler: LGS (8. sınıf). Net sınava göre hesaplanır.
alter table public.exams drop constraint exams_kind_check;
alter table public.exams add constraint exams_kind_check check (kind in ('TYT', 'AYT-SAY', 'AYT-EA', 'AYT-SOZ', 'YDT', 'LGS'));
alter table public.exam_sections add column wrong_per numeric(3,1) not null default 4 check (wrong_per > 0);
alter table public.exam_sections drop column net;
alter table public.exam_sections add column net numeric(5,2) generated always as (correct - wrong / wrong_per) stored;
