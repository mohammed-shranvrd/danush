-- Additive migration: no lesson pages, old questions, files or policies are removed.
alter table public.danush_books add column teacher_name text not null default '' check(length(teacher_name)<=1000);
alter table public.danush_questions add column blank_answers jsonb not null default '[]'::jsonb;
create function public.danush_valid_blanks(k text,t text,a text,answers jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb; count_answers integer; marker text[]; markers text[]='{}'; expected text=''; i integer=0;
begin
 if jsonb_typeof(answers) is distinct from 'array' then return false; end if;
 count_answers=jsonb_array_length(answers);
 if count_answers=0 then return true; end if;
 if k<>'blank' or count_answers>20 then return false; end if;
 for item in select value from jsonb_array_elements(answers) loop
   i=i+1;
   if jsonb_typeof(item)<>'string' or length(regexp_replace(item #>> '{}','[[:space:]]','','g'))=0 or length(item #>> '{}')>20000 then return false; end if;
   expected=expected || case when i>1 then E'\n' else '' end || i::text || ') ' || (item #>> '{}');
 end loop;
 for marker in select regexp_matches(t,'\[\[([0-9]+)\]\]','g') loop markers=array_append(markers,marker[1]); end loop;
 if cardinality(markers)<>count_answers then return false; end if;
 for i in 1..count_answers loop if markers[i]<>i::text then return false; end if; end loop;
 return a=expected;
end $$;
alter table public.danush_questions add constraint danush_structured_blanks check(public.danush_valid_blanks(kind,text,answer,blank_answers));
create or replace function public.danush_restore(payload jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare b jsonb; l jsonb; q jsonb; bid uuid; lid uuid; bi integer=0; li integer; qi integer; base integer;
begin
 if auth.uid() is null or coalesce(payload->>'version','') not in ('1','2') or jsonb_typeof(payload->'books') is distinct from 'array' or pg_column_size(payload)>10485760 then raise exception 'Invalid backup'; end if;
 select coalesce(max(position)+1,0) into base from public.danush_books;
 for b in select value from jsonb_array_elements(payload->'books') loop
 insert into public.danush_books(title,subject,grade,academic_year,publisher,edition,teacher_name,position) values(b->>'title',coalesce(b->>'subject',''),coalesce(b->>'grade',''),coalesce(b->>'academic_year',''),coalesce(b->>'publisher',''),coalesce(b->>'edition',''),coalesce(b->>'teacher_name',''),base+bi) returning id into bid; bi=bi+1; li=0;
 if jsonb_typeof(b->'lessons') is distinct from 'array' then raise exception 'Invalid lessons'; end if;
 for l in select value from jsonb_array_elements(b->'lessons') loop
 insert into public.danush_lessons(book_id,title,pages,position) values(bid,l->>'title',coalesce(l->>'pages',''),li) returning id into lid; li=li+1; qi=0;
 if jsonb_typeof(l->'questions') is distinct from 'array' then raise exception 'Invalid questions'; end if;
 for q in select value from jsonb_array_elements(l->'questions') loop
 insert into public.danush_questions(lesson_id,text,kind,answer,choices,blank_answers,correct_index,explanation,source_page,position,created_at,updated_at) values(lid,q->>'text',q->>'kind',coalesce(q->>'answer',''),coalesce(q->'choices','[]'),coalesce(q->'blank_answers','[]'),(q->>'correct_index')::integer,coalesce(q->>'explanation',''),(q->>'source_page')::integer,qi,coalesce((q->>'created_at')::timestamptz,now()),coalesce((q->>'updated_at')::timestamptz,now())); qi=qi+1;
 end loop; end loop; end loop;
end $$;
