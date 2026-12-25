-- 音标小船：独立的作业模块。先在现有项目中核对 classes/words 的列及权限。
-- Existing classes(id,teacher_id,name,invite_code), words(id,teacher_id,word,ipa_uk,meaning_zh)
-- are read only. No existing rows/tables are changed.
begin;
create schema phonics_private;
revoke all on schema phonics_private from public, anon, authenticated;
grant usage on schema phonics_private to anon, authenticated;
create table if not exists phonics_private.phonics_course_students (
 id uuid primary key default gen_random_uuid(),
 class_key text not null,
 display_name text not null check (char_length(display_name) between 1 and 60),
 access_token uuid not null unique default gen_random_uuid(),
 joined_at timestamptz not null default now()
);
create table if not exists phonics_private.phonics_assignments (
 id uuid primary key default gen_random_uuid(),
 class_key text not null,
 owner_id uuid not null,
 title text not null check (char_length(title) between 1 and 80),
 due_date date,
 created_at timestamptz not null default now(),
 archived boolean not null default false
);
create table if not exists phonics_private.phonics_assignment_items (
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references phonics_private.phonics_assignments(id) on delete cascade,
 position int not null check(position between 1 and 100),
 word text not null,
 ipa_uk text not null,
 meaning_zh text not null default '',
 unique(assignment_id,position)
);
create table if not exists phonics_private.phonics_assignment_progress (
 student_id uuid not null references phonics_private.phonics_course_students(id) on delete cascade,
 item_id uuid not null references phonics_private.phonics_assignment_items(id) on delete cascade,
 completed_at timestamptz not null default now(),
 primary key(student_id,item_id)
);
create index if not exists phonics_students_class_idx on phonics_private.phonics_course_students(class_key);
create index if not exists phonics_assignments_class_idx on phonics_private.phonics_assignments(class_key,created_at desc);
create index if not exists phonics_progress_item_idx on phonics_private.phonics_assignment_progress(item_id);
alter table phonics_private.phonics_course_students enable row level security;
alter table phonics_private.phonics_assignments enable row level security;
alter table phonics_private.phonics_assignment_items enable row level security;
alter table phonics_private.phonics_assignment_progress enable row level security;
-- No direct browser reads/writes. All access goes through narrowly scoped RPCs.
revoke all on phonics_private.phonics_course_students,phonics_private.phonics_assignments,phonics_private.phonics_assignment_items,phonics_private.phonics_assignment_progress from anon,authenticated,public;

-- Invitation is the existing classroom access mechanism. Never identify returning
-- students by nickname alone; only a private unguessable token resumes progress.
create or replace function phonics_private.phonics_classwork_join(p_invite text,p_name text,p_resume uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c record; learner record; name_text text:=btrim(coalesce(p_name,''));
begin
 if char_length(name_text) not between 1 and 60 or char_length(coalesce(p_invite,'')) not between 1 and 80 then
  raise exception 'Invalid invitation or name' using errcode='22023';
 end if;
 select id::text as class_key,name::text as class_name into c from public.classes
 where invite_code::text=btrim(p_invite) limit 1;
 if not found then raise exception 'Invalid class invitation' using errcode='22023'; end if;
 if p_resume is not null then
  select id,display_name,access_token into learner from phonics_private.phonics_course_students
  where access_token=p_resume and class_key=c.class_key;
  if found then return jsonb_build_object('token',learner.access_token,'name',learner.display_name,'class_name',c.class_name); end if;
 end if;
 insert into phonics_private.phonics_course_students(class_key,display_name)
 values(c.class_key,name_text) returning id,display_name,access_token into learner;
 return jsonb_build_object('token',learner.access_token,'name',learner.display_name,'class_name',c.class_name);
end; $$;

create or replace function phonics_private.phonics_classwork_publish(p_class text,p_title text,p_due date,p_word_ids text[])
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); aid uuid; expected int; eligible int; inserted_count int; title_text text:=btrim(coalesce(p_title,''));
begin
 if uid is null or not exists(select 1 from public.classes c where c.id::text=p_class and c.teacher_id::text=uid::text) then
  raise exception 'Not authorized for this class' using errcode='42501'; end if;
 if char_length(title_text) not between 1 and 80 or coalesce(cardinality(p_word_ids),0) not between 1 and 100 then
  raise exception 'Choose 1–100 words and a title' using errcode='22023'; end if;
 expected:=cardinality(p_word_ids);
 -- Validate ownership and a nonempty UK recording transcription; never copy legacy US IPA.
 select count(distinct w.id::text) into eligible from public.words w
 where w.teacher_id::text=uid::text and w.id::text=any(p_word_ids)
 and nullif(btrim(w.ipa_uk),'') is not null and w.ipa_uk !~ '[ɚɝ]|oʊ'
 and nullif(btrim(w.word),'') is not null;
 if eligible<>expected then raise exception 'Duplicate, unavailable, or unverified UK words' using errcode='22023'; end if;
 insert into phonics_private.phonics_assignments(class_key,owner_id,title,due_date)
 values(p_class,uid,title_text,p_due) returning id into aid;
 insert into phonics_private.phonics_assignment_items(assignment_id,position,word,ipa_uk,meaning_zh)
 select aid, chosen.pos::int,w.word,w.ipa_uk,coalesce(w.meaning_zh,'')
 from unnest(p_word_ids) with ordinality as chosen(word_key,pos)
 join public.words w on w.id::text=chosen.word_key and w.teacher_id::text=uid::text
 where nullif(btrim(w.ipa_uk),'') is not null and w.ipa_uk !~ '[ɚɝ]|oʊ'
 and nullif(btrim(w.word),'') is not null;
 get diagnostics inserted_count = row_count;
 if inserted_count<>expected then raise exception 'Word list changed; reload and try again' using errcode='22023'; end if;
 return aid;
end; $$;

create or replace function phonics_private.phonics_classwork_teacher(p_class text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from public.classes c where c.id::text=p_class and c.teacher_id::text=uid::text) then
  raise exception 'Not authorized for this class' using errcode='42501'; end if;
 return coalesce((
  select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'due_date',a.due_date,'created_at',a.created_at,'archived',a.archived,
   'word_count',(select count(*) from phonics_private.phonics_assignment_items i where i.assignment_id=a.id),
   'students',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.display_name,
    'done',(select count(*) from phonics_private.phonics_assignment_progress p join phonics_private.phonics_assignment_items i on i.id=p.item_id where p.student_id=s.id and i.assignment_id=a.id),
    'last_completed',(select max(p.completed_at) from phonics_private.phonics_assignment_progress p join phonics_private.phonics_assignment_items i on i.id=p.item_id where p.student_id=s.id and i.assignment_id=a.id)) order by s.joined_at)
    from phonics_private.phonics_course_students s where s.class_key=a.class_key),'[]'::jsonb))
   order by a.created_at desc)
  from phonics_private.phonics_assignments a where a.class_key=p_class and a.owner_id=uid
 ),'[]'::jsonb);
end; $$;

create or replace function phonics_private.phonics_classwork_archive(p_assignment uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Not authorized' using errcode='42501';end if;
 update phonics_private.phonics_assignments a set archived=true
 where a.id=p_assignment and a.owner_id=uid and exists(
 select 1 from public.classes c where c.id::text=a.class_key and c.teacher_id::text=uid::text);
 if not found then raise exception 'Assignment not found' using errcode='42501';end if;
 return true;
end; $$;

create or replace function phonics_private.phonics_classwork_student(p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner record; cname text;
begin
 select id,class_key,display_name into learner from phonics_private.phonics_course_students where access_token=p_token;
 if not found then raise exception 'Class session expired' using errcode='42501';end if;
 select c.name::text into cname from public.classes c where c.id::text=learner.class_key;
 if not found then raise exception 'Class unavailable' using errcode='42501';end if;
 return jsonb_build_object('name',learner.display_name,'class_name',cname,'assignments',coalesce((
 select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'due_date',a.due_date,'items',coalesce((
  select jsonb_agg(jsonb_build_object('id',i.id,'word',i.word,'ipa_uk',i.ipa_uk,'meaning_zh',i.meaning_zh,
   'done',exists(select 1 from phonics_private.phonics_assignment_progress p where p.student_id=learner.id and p.item_id=i.id)) order by i.position)
  from phonics_private.phonics_assignment_items i where i.assignment_id=a.id),'[]'::jsonb)) order by a.created_at desc)
 from phonics_private.phonics_assignments a where a.class_key=learner.class_key and not a.archived and exists(
  select 1 from public.classes c where c.id::text=a.class_key and c.teacher_id::text=a.owner_id::text)
 ),'[]'::jsonb));
end; $$;

-- Completion records that the learner ran the exercise and confirmed it, not
-- a score or speech-recognition result. Retries are idempotent.
create or replace function phonics_private.phonics_classwork_complete(p_token uuid,p_item uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare learner record;
begin
 select id,class_key into learner from phonics_private.phonics_course_students where access_token=p_token;
 if not found then raise exception 'Class session expired' using errcode='42501';end if;
 if not exists(select 1 from phonics_private.phonics_assignment_items i
 join phonics_private.phonics_assignments a on a.id=i.assignment_id
 join public.classes c on c.id::text=a.class_key and c.teacher_id::text=a.owner_id::text
 where i.id=p_item and not a.archived and a.class_key=learner.class_key) then
  raise exception 'Assignment unavailable' using errcode='42501';end if;
 insert into phonics_private.phonics_assignment_progress(student_id,item_id) values(learner.id,p_item)
 on conflict(student_id,item_id) do nothing;
 return true;
end; $$;

revoke execute on function phonics_private.phonics_classwork_join(text,text,uuid),phonics_private.phonics_classwork_student(uuid),phonics_private.phonics_classwork_complete(uuid,uuid),phonics_private.phonics_classwork_publish(text,text,date,text[]),phonics_private.phonics_classwork_teacher(text),phonics_private.phonics_classwork_archive(uuid) from public,anon,authenticated;
grant execute on function phonics_private.phonics_classwork_join(text,text,uuid),phonics_private.phonics_classwork_student(uuid),phonics_private.phonics_classwork_complete(uuid,uuid) to anon,authenticated;
grant execute on function phonics_private.phonics_classwork_publish(text,text,date,text[]),phonics_private.phonics_classwork_teacher(text),phonics_private.phonics_classwork_archive(uuid) to authenticated;

-- Only invoker wrappers are exposed via the Data API. All privileged access
-- runs in a non-exposed schema with ownership or token checks.
create function public.phonics_classwork_join(p_invite text,p_name text,p_resume uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select phonics_private.phonics_classwork_join(p_invite,p_name,p_resume);
$$;
revoke execute on function public.phonics_classwork_join(text,text,uuid) from public,anon,authenticated;
grant execute on function public.phonics_classwork_join(text,text,uuid) to anon,authenticated;
create function public.phonics_classwork_publish(p_class text,p_title text,p_due date,p_word_ids text[])
returns uuid language sql security invoker set search_path='' as $$
 select phonics_private.phonics_classwork_publish(p_class,p_title,p_due,p_word_ids);
$$;
revoke execute on function public.phonics_classwork_publish(text,text,date,text[]) from public,anon,authenticated;
grant execute on function public.phonics_classwork_publish(text,text,date,text[]) to authenticated;
create function public.phonics_classwork_teacher(p_class text)
returns jsonb language sql security invoker set search_path='' as $$
 select phonics_private.phonics_classwork_teacher(p_class);
$$;
revoke execute on function public.phonics_classwork_teacher(text) from public,anon,authenticated;
grant execute on function public.phonics_classwork_teacher(text) to authenticated;
create function public.phonics_classwork_archive(p_assignment uuid)
returns boolean language sql security invoker set search_path='' as $$
 select phonics_private.phonics_classwork_archive(p_assignment);
$$;
revoke execute on function public.phonics_classwork_archive(uuid) from public,anon,authenticated;
grant execute on function public.phonics_classwork_archive(uuid) to authenticated;
create function public.phonics_classwork_student(p_token uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select phonics_private.phonics_classwork_student(p_token);
$$;
revoke execute on function public.phonics_classwork_student(uuid) from public,anon,authenticated;
grant execute on function public.phonics_classwork_student(uuid) to anon,authenticated;
create function public.phonics_classwork_complete(p_token uuid,p_item uuid)
returns boolean language sql security invoker set search_path='' as $$
 select phonics_private.phonics_classwork_complete(p_token,p_item);
$$;
revoke execute on function public.phonics_classwork_complete(uuid,uuid) from public,anon,authenticated;
grant execute on function public.phonics_classwork_complete(uuid,uuid) to anon,authenticated;
commit;
