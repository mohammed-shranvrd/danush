-- Namespaced, additive migration. Does not alter existing application tables.
create table public.danush_books (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (length(btrim(title)) between 1 and 300), subject text not null default '', grade text not null default '', academic_year text not null default '', publisher text not null default '', edition text not null default '',
 position integer not null default 0 check(position >= 0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(id,user_id)
);
create table public.danush_lessons (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 book_id uuid not null, title text not null check(length(btrim(title)) between 1 and 300), pages text not null default '', position integer not null default 0 check(position>=0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(id,user_id),
 foreign key(book_id,user_id) references public.danush_books(id,user_id) on delete cascade
);
create function public.danush_valid_question(k text, a text, c jsonb, idx integer) returns boolean language plpgsql immutable set search_path = '' as $$
begin
 if k in ('written','blank') then return length(btrim(a)) > 0 and c = '[]'::jsonb and idx is null; end if;
 if k <> 'test' or jsonb_typeof(c) <> 'array' then return false; end if;
 if jsonb_array_length(c) not between 2 and 6 or idx is null or idx < 0 or idx >= jsonb_array_length(c) then return false; end if;
 return not exists(select 1 from jsonb_array_elements(c) v where jsonb_typeof(v) <> 'string' or length(btrim(v #>> '{}')) = 0);
end $$;
create table public.danush_questions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 lesson_id uuid not null, text text not null check(length(btrim(text)) between 1 and 20000), kind text not null check(kind in ('test','written','blank')), answer text not null default '', choices jsonb not null default '[]', correct_index integer, explanation text not null default '', source_page integer check(source_page>0), position integer not null default 0 check(position>=0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(lesson_id,user_id) references public.danush_lessons(id,user_id) on delete cascade,
 check(public.danush_valid_question(kind,answer,choices,correct_index))
);
-- Snapshot labels deliberately have no FK: deleting source content must not delete old files.
create table public.danush_exports (
 id uuid primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(length(btrim(name))>0), format text not null check(format in ('docx','pdf')), book_title text not null, lesson_title text,
 storage_path text not null unique check(split_part(storage_path,'/',1)=user_id::text), size bigint not null check(size>0), created_at timestamptz not null default now()
);
create index on public.danush_books(user_id,position);
create index on public.danush_lessons(user_id,book_id,position);
create index on public.danush_questions(user_id,lesson_id,position);
create index on public.danush_exports(user_id,created_at desc);
create function public.danush_touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at=now(); return new; end $$;
create trigger danush_books_touch before update on public.danush_books for each row execute function public.danush_touch();
create trigger danush_lessons_touch before update on public.danush_lessons for each row execute function public.danush_touch();
create trigger danush_questions_touch before update on public.danush_questions for each row execute function public.danush_touch();
do $$ declare t text; begin foreach t in array array['danush_books','danush_lessons','danush_questions','danush_exports'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy owner_select on public.%I for select to authenticated using (user_id = (select auth.uid()))',t);
 execute format('create policy owner_insert on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',t);
 execute format('create policy owner_update on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',t);
 execute format('create policy owner_delete on public.%I for delete to authenticated using (user_id = (select auth.uid()))',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop; end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('danush-exports','danush-exports',false,26214400,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
create policy danush_storage_read on storage.objects for select to authenticated using(bucket_id='danush-exports' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy danush_storage_insert on storage.objects for insert to authenticated with check(bucket_id='danush-exports' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy danush_storage_delete on storage.objects for delete to authenticated using(bucket_id='danush-exports' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- No UPDATE policy: each export is immutable; new versions use new UUIDs.
create function public.danush_reorder(entity text, ids uuid[]) returns void language plpgsql security invoker set search_path = '' as $$
declare t text; begin
 t=case entity when 'books' then 'danush_books' when 'lessons' then 'danush_lessons' when 'questions' then 'danush_questions' else null end;
 if t is null or cardinality(ids)>10000 then raise exception 'Invalid order'; end if;
 execute format('update public.%I t set position = s.n-1 from unnest($1) with ordinality s(id,n) where t.id=s.id and t.user_id=auth.uid()',t) using ids;
end $$;
-- Additive, atomic restore. Any error rolls back the entire RPC. Ownership and IDs are regenerated.
create function public.danush_restore(payload jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare b jsonb; l jsonb; q jsonb; bid uuid; lid uuid; bi integer=0; li integer; qi integer; base integer;
begin
 if auth.uid() is null or payload->>'version'<>'1' or jsonb_typeof(payload->'books') is distinct from 'array' or pg_column_size(payload)>10485760 then raise exception 'Invalid backup'; end if;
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
revoke all on function public.danush_restore(jsonb), public.danush_reorder(text,uuid[]) from public,anon;
grant execute on function public.danush_restore(jsonb), public.danush_reorder(text,uuid[]) to authenticated;
