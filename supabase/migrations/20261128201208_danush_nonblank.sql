-- Whitespace-only lines are not questions/answers, including direct API writes.
alter table public.danush_books add constraint danush_book_nonblank check(title ~ '[^[:space:]]');
alter table public.danush_lessons add constraint danush_lesson_nonblank check(title ~ '[^[:space:]]');
alter table public.danush_questions add constraint danush_question_nonblank check(text ~ '[^[:space:]]');
create or replace function public.danush_valid_question(k text,a text,c jsonb,idx integer) returns boolean language plpgsql immutable set search_path='' as $$
begin
 if k in ('written','blank') then return a ~ '[^[:space:]]' and c='[]'::jsonb and idx is null; end if;
 if k<>'test' or jsonb_typeof(c)<>'array' then return false; end if;
 if jsonb_array_length(c) not between 2 and 6 or idx is null or idx<0 or idx>=jsonb_array_length(c) then return false; end if;
 return not exists(select 1 from jsonb_array_elements(c) v where jsonb_typeof(v)<>'string' or not (v #>> '{}') ~ '[^[:space:]]' or length(v #>> '{}')>20000);
end $$;
