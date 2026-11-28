-- Synthetic fixtures, real DB constraints/RPCs. Run with database-owner role. No data retained.
begin;
create temporary table danush_crud_result(result jsonb);
do $$
declare u uuid=gen_random_uuid(); b uuid; bnext uuid; l uuid; l2 uuid; q uuid; f uuid=gen_random_uuid(); before_count integer; rejected boolean; checks integer=0;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(u,'danush-crud-'||u||'@example.invalid','{}');
 perform set_config('request.jwt.claim.sub',u::text,true); perform set_config('role','authenticated',true);
 insert into public.danush_books(title) values('Synthetic one') returning id into b;
 insert into public.danush_books(title) values('Synthetic two') returning id into bnext;
 perform public.danush_reorder('books',array[bnext,b]);
 assert (select position=1 from public.danush_books where id=b),'Book order'; checks=checks+1;
 update public.danush_books set title='Edited synthetic' where id=b;
 assert (select title='Edited synthetic' from public.danush_books where id=b),'Book edit'; checks=checks+1;
 insert into public.danush_lessons(book_id,title) values(b,'Synthetic lesson') returning id into l;
 insert into public.danush_lessons(book_id,title) values(b,'Second lesson') returning id into l2;
 perform public.danush_reorder('lessons',array[l2,l]);
 assert (select position=1 from public.danush_lessons where id=l),'Lesson order'; checks=checks+1;
 update public.danush_lessons set title='Edited lesson' where id=l;
 assert (select title='Edited lesson' from public.danush_lessons where id=l),'Lesson edit'; checks=checks+1;
 insert into public.danush_questions(lesson_id,text,kind,choices,correct_index) values(l,'Synthetic multiple choice','test','["a","b","c","d","e","f"]',5) returning id into q;
 assert (select jsonb_array_length(choices)=6 and correct_index=5 from public.danush_questions where id=q),'Six choices'; checks=checks+1;
 update public.danush_questions set kind='blank',choices='[]',correct_index=null,answer=E'answer\nsecond line' where id=q;
 assert (select answer=E'answer\nsecond line' from public.danush_questions where id=q),'Question edit and multiline'; checks=checks+1;
 perform public.danush_reorder('questions',array[q]);
 assert (select position=0 from public.danush_questions where id=q),'Question reorder'; checks=checks+1;
 select count(*) into before_count from public.danush_books;
 rejected=false;
 begin
  perform public.danush_restore('{"version":1,"books":[{"title":"Should rollback","lessons":[]},{"title":"","lessons":[]}]}');
 exception when check_violation then rejected=true; end;
 assert rejected and (select count(*)=before_count from public.danush_books),'Restore atomic rollback'; checks=checks+1;
 rejected=false;
 begin perform public.danush_restore('{"books":[]}'); exception when raise_exception then rejected=true; end;
 assert rejected,'Missing version'; checks=checks+1;
 perform public.danush_restore('{"version":1,"books":[{"title":"Restored synthetic","lessons":[{"title":"Restored lesson","questions":[{"text":"Synthetic blank","kind":"blank","answer":"Synthetic answer","choices":[],"correct_index":null}]}]}]}');
 assert (select count(*)=before_count+1 from public.danush_books),'Valid restore'; checks=checks+1;
 insert into public.danush_exports(id,name,format,book_title,storage_path,size) values(f,'Synthetic.pdf','pdf','Edited synthetic',u::text||'/'||f::text||'.pdf',100);
 delete from public.danush_books where id=b;
 assert not exists(select 1 from public.danush_questions where id=q),'Cascading question delete'; checks=checks+1;
 assert exists(select 1 from public.danush_exports where id=f and book_title='Edited synthetic'),'Export snapshot retained'; checks=checks+1;
 perform set_config('role','postgres',true);
 insert into danush_crud_result values(jsonb_build_object('passed',checks,'fixtures','transaction rollback'));
end $$;
select * from danush_crud_result;
rollback;
-- Additional stateless checks for migration 20261128201208.
select public.danush_valid_question('written',E'\n\t','[]',null)=false as rejects_blank_answer,
       public.danush_valid_question('test','','["valid","\n"]',0)=false as rejects_blank_choice;
