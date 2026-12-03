-- Run with a database owner via Supabase SQL editor. Entire fixture is rolled back.
-- Tests actual Postgres RLS / composite ownership FKs, not browser mocks.
begin;
create temporary table danush_rls_result(result jsonb);
do $$
declare u1 uuid=gen_random_uuid(); u2 uuid=gen_random_uuid(); b1 uuid; l1 uuid; b2 uuid; l2 uuid; q1 uuid; rejected boolean; checks integer=0;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(u1,'danush-rls-'||u1||'@example.invalid','{}'),(u2,'danush-rls-'||u2||'@example.invalid','{}');
 perform set_config('request.jwt.claim.sub',u1::text,true); perform set_config('role','authenticated',true);
 insert into public.danush_books(title) values('Synthetic RLS fixture') returning id into b1;
 insert into public.danush_lessons(book_id,title) values(b1,'Synthetic lesson') returning id into l1;
 insert into public.danush_questions(lesson_id,text,kind,answer) values(l1,'Synthetic question','written','Synthetic answer') returning id into q1;
 assert (select user_id=u1 from public.danush_books where id=b1),'Owner default is incorrect'; checks=checks+1;
 perform set_config('request.jwt.claim.sub',u2::text,true);
 assert not exists(select 1 from public.danush_books where id=b1),'Cross-user book read';
 assert not exists(select 1 from public.danush_lessons where id=l1),'Cross-user lesson read';
 assert not exists(select 1 from public.danush_questions where id=q1),'Cross-user question read';checks=checks+3;
 rejected=false;begin insert into public.danush_lessons(book_id,title) values(b1,'Attack');exception when foreign_key_violation then rejected=true;end;assert rejected,'Cross-user lesson parent accepted'; checks=checks+1;
 rejected=false;begin insert into public.danush_questions(lesson_id,text,kind,answer) values(l1,'Attack','written','answer');exception when foreign_key_violation then rejected=true;end;assert rejected,'Cross-user question parent accepted'; checks=checks+1;
 rejected=false;begin insert into public.danush_books(user_id,title) values(u1,'Attack');exception when insufficient_privilege then rejected=true;end;assert rejected,'Forged user_id accepted'; checks=checks+1;
 update public.danush_books set title='Attack' where id=b1;assert not found,'Cross-user update succeeded'; checks=checks+1;
 delete from public.danush_questions where id=q1;assert not found,'Cross-user delete succeeded'; checks=checks+1;
 insert into public.danush_books(title) values('Second synthetic book') returning id into b2;
 insert into public.danush_lessons(book_id,title) values(b2,'Second lesson') returning id into l2;
 rejected=false;begin insert into public.danush_questions(lesson_id,text,kind,answer) values(l2,'Invalid','written','');exception when check_violation then rejected=true;end;assert rejected,'Empty answer accepted';checks=checks+1;
 rejected=false;begin insert into public.danush_questions(lesson_id,text,kind,choices,correct_index) values(l2,'Invalid','test','["one"]',0);exception when check_violation then rejected=true;end;assert rejected,'One choice accepted';checks=checks+1;
 rejected=false;begin insert into public.danush_questions(lesson_id,text,kind,choices,correct_index) values(l2,'Invalid','test','["one","two"]',null);exception when check_violation then rejected=true;end;assert rejected,'Null correct answer accepted';checks=checks+1;
 rejected=false;begin insert into public.danush_questions(lesson_id,text,kind,choices,correct_index) values(l2,'Invalid','test','["one",""]',0);exception when check_violation then rejected=true;end;assert rejected,'Blank choice accepted';checks=checks+1;
 rejected=false;begin insert into public.danush_questions(lesson_id,text,kind,answer,source_page) values(l2,'Invalid','blank','answer',0);exception when check_violation then rejected=true;end;assert rejected,'Zero page accepted';checks=checks+1;
 insert into storage.objects(bucket_id,name) values('danush-exports',u2::text||'/synthetic.pdf');
 rejected=false;begin insert into storage.objects(bucket_id,name) values('danush-exports',u1::text||'/attack.pdf');exception when insufficient_privilege then rejected=true;end;assert rejected,'Cross-user storage write accepted';checks=checks+1;
 perform set_config('request.jwt.claim.sub',u1::text,true);
 assert not exists(select 1 from storage.objects where bucket_id='danush-exports' and name=u2::text||'/synthetic.pdf'),'Cross-user storage read';checks=checks+1;
 -- Supabase prohibits direct SQL deletion from storage.objects; API delete must be tested separately.

 perform set_config('role','anon',true);perform set_config('request.jwt.claim.sub','',true);
 assert not has_table_privilege(current_user,'public.danush_books','SELECT'),'Anonymous book privilege';checks=checks+1;
 assert not has_table_privilege(current_user,'public.danush_questions','SELECT'),'Anonymous question privilege';checks=checks+1;
 assert not exists(select 1 from storage.objects where bucket_id='danush-exports' and name=u2::text||'/synthetic.pdf'),'Anonymous storage read';checks=checks+1;
 perform set_config('role','postgres',true);
 insert into danush_rls_result values(jsonb_build_object('passed',checks,'fixtures','transaction rollback; no retained users/data'));
end $$;
select * from danush_rls_result;
rollback;
