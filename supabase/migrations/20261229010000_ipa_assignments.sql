-- Old word assignments keep NULL targets. Each example reuses the existing
-- per-student completion, class ownership and archive checks.
alter table phonics_private.phonics_assignments add column target_ipa text;
alter table phonics_private.phonics_assignment_items add column spelling text;

create function phonics_private.phonics_publish_ipa(p_class text,p_title text,p_due date,p_target text,p_items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 teacher uuid:=auth.uid();
 assignment uuid;
 n integer;
begin
 if teacher is null or not exists(select 1 from public.classes c where c.id::text=p_class and c.teacher_id=teacher)
 then raise exception 'Not authorized for this class' using errcode='42501'; end if;
 if p_target is null or p_target<>all(string_to_array('p b t d k ɡ f v θ ð s z ʃ ʒ h tʃ dʒ m n ŋ l r j w ɪ e æ ɒ ʊ ʌ ə iː ɑː ɔː uː ɜː eɪ aɪ ɔɪ əʊ aʊ ɪə eə ʊə',' '))
    or char_length(btrim(coalesce(p_title,''))) not between 1 and 80
    or jsonb_typeof(p_items) is distinct from 'array'
 then raise exception 'Invalid IPA assignment' using errcode='22023'; end if;
 n:=jsonb_array_length(p_items);
 if n not between 1 and 100 or
  (select count(distinct x.word) from jsonb_to_recordset(p_items)
   as x(word text,ipa_uk text,meaning_zh text,spelling text)
   where x.word ~ '^[a-z]{1,60}$' and x.spelling ~ '^[a-z]{1,8}$' and strpos(x.word,x.spelling)>0
   and x.ipa_uk ~ '^/[a-zɡɪæɒʊʌəɑɔɜθðʃʒŋːˈˌ.]{1,90}/$' and strpos(x.ipa_uk,p_target)>0
   and char_length(x.meaning_zh) between 1 and 120)<>n
 then raise exception 'Invalid IPA examples' using errcode='22023'; end if;
 insert into phonics_private.phonics_assignments(class_key,owner_id,title,due_date,target_ipa)
 values(p_class,teacher,btrim(p_title),p_due,p_target) returning id into assignment;
 insert into phonics_private.phonics_assignment_items(assignment_id,position,word,ipa_uk,meaning_zh,spelling)
 select assignment,pos::integer,item->>'word',item->>'ipa_uk',item->>'meaning_zh',item->>'spelling'
 from jsonb_array_elements(p_items) with ordinality as examples(item,pos);
 return assignment;
end; $$;
revoke execute on function phonics_private.phonics_publish_ipa(text,text,date,text,jsonb) from public,anon,authenticated;
grant execute on function phonics_private.phonics_publish_ipa(text,text,date,text,jsonb) to authenticated;

create function public.phonics_publish_ipa(p_class text,p_title text,p_due date,p_target text,p_items jsonb)
returns uuid language sql security invoker set search_path='' as $$
 select phonics_private.phonics_publish_ipa(p_class,p_title,p_due,p_target,p_items);
$$;
revoke execute on function public.phonics_publish_ipa(text,text,date,text,jsonb) from public,anon,authenticated;
grant execute on function public.phonics_publish_ipa(text,text,date,text,jsonb) to authenticated;

create or replace function phonics_private.phonics_classwork_student(p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner record; cname text;
begin
 select id,class_key,display_name,avatar,login_name into learner from phonics_private.phonics_course_students where access_token=p_token;
 if not found then raise exception 'Class session expired' using errcode='42501';end if;
 select c.name::text into cname from public.classes c where c.id::text=learner.class_key;
 if not found then raise exception 'Class unavailable' using errcode='42501';end if;
 return jsonb_build_object('avatar',learner.avatar,'account',learner.login_name,'name',learner.display_name,'class_name',cname,'assignments',coalesce((
 select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'target_ipa',a.target_ipa,'created_at',a.created_at,'due_date',a.due_date,'items',coalesce((
  select jsonb_agg(jsonb_build_object('id',i.id,'word',i.word,'spelling',i.spelling,'ipa_uk',i.ipa_uk,'meaning_zh',i.meaning_zh,
   'done',exists(select 1 from phonics_private.phonics_assignment_progress p where p.student_id=learner.id and p.item_id=i.id)) order by i.position)
  from phonics_private.phonics_assignment_items i where i.assignment_id=a.id),'[]'::jsonb)) order by a.created_at desc)
 from phonics_private.phonics_assignments a where a.class_key=learner.class_key and not a.archived and exists(
  select 1 from public.classes c where c.id::text=a.class_key and c.teacher_id::text=a.owner_id::text)
 ),'[]'::jsonb));
end; $$;
