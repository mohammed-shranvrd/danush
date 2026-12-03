-- Tighten limits consistently with the client and reject a missing backup version.
alter table public.danush_books add constraint danush_book_optional_lengths check(length(subject)<=1000 and length(grade)<=1000 and length(academic_year)<=1000 and length(publisher)<=1000 and length(edition)<=1000);
alter table public.danush_lessons add constraint danush_lesson_pages_length check(length(pages)<=1000);
alter table public.danush_questions add constraint danush_answer_lengths check(length(answer)<=20000 and length(explanation)<=20000);
create or replace function public.danush_valid_question(k text,a text,c jsonb,idx integer) returns boolean language plpgsql immutable set search_path='' as $$
begin
 if k in ('written','blank') then return length(btrim(a))>0 and c='[]'::jsonb and idx is null; end if;
 if k<>'test' or jsonb_typeof(c)<>'array' then return false; end if;
 if jsonb_array_length(c) not between 2 and 6 or idx is null or idx<0 or idx>=jsonb_array_length(c) then return false; end if;
 return not exists(select 1 from jsonb_array_elements(c) v where jsonb_typeof(v)<>'string' or length(btrim(v #>> '{}'))=0 or length(v #>> '{}')>20000);
end $$;
create or replace function public.danush_restore(payload jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare b jsonb; l jsonb; q jsonb; bid uuid; lid uuid; bi integer=0; li integer; qi integer; base integer;
begin
 if auth.uid() is null or payload->>'version' is distinct from '1' or jsonb_typeof(payload->'books') is distinct from 'array' or pg_column_size(payload)>10485760 then raise exception 'Invalid backup'; end if;
 select coalesce(max(position)+1,0) into base from public.danush_books;
 for b in select value from jsonb_array_elements(payload->'books') loop
 insert into public.danush_books(title,subject,grade,academic_year,publisher,edition,position) values(b->>'title',coalesce(b->>'subject',''),coalesce(b->>'grade',''),coalesce(b->>'academic_year',''),coalesce(b->>'publisher',''),coalesce(b->>'edition',''),base+bi) returning id into bid; bi=bi+1; li=0;
 if jsonb_typeof(b->'lessons') is distinct from 'array' then raise exception 'Invalid lessons'; end if;
 for l in select value from jsonb_array_elements(b->'lessons') loop
 insert into public.danush_lessons(book_id,title,pages,position) values(bid,l->>'title',coalesce(l->>'pages',''),li) returning id into lid; li=li+1; qi=0;
 if jsonb_typeof(l->'questions') is distinct from 'array' then raise exception 'Invalid questions'; end if;
 for q in select value from jsonb_array_elements(l->'questions') loop
 insert into public.danush_questions(lesson_id,text,kind,answer,choices,correct_index,explanation,source_page,position,created_at,updated_at) values(lid,q->>'text',q->>'kind',coalesce(q->>'answer',''),coalesce(q->'choices','[]'),(q->>'correct_index')::integer,coalesce(q->>'explanation',''),(q->>'source_page')::integer,qi,coalesce((q->>'created_at')::timestamptz,now()),coalesce((q->>'updated_at')::timestamptz,now())); qi=qi+1;
 end loop; end loop; end loop;
end $$;
