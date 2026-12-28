-- Add optional student credentials to the existing invitation-based identity.
alter table phonics_private.phonics_course_students
 add column avatar smallint not null default 0 check (avatar between 0 and 2),
 add column login_name text unique,
 add column password_hash text,
 add column failed_at timestamptz,
 add column failures integer not null default 0,
 add constraint student_credentials_pair check ((login_name is null) = (password_hash is null));

create or replace function phonics_private.phonics_classwork_student(p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner record; cname text;
begin
 select id,class_key,display_name,avatar,login_name into learner from phonics_private.phonics_course_students where access_token=p_token;
 if not found then raise exception 'Class session expired' using errcode='42501';end if;
 select c.name::text into cname from public.classes c where c.id::text=learner.class_key;
 if not found then raise exception 'Class unavailable' using errcode='42501';end if;
 return jsonb_build_object('avatar',learner.avatar,'account',learner.login_name,'name',learner.display_name,'class_name',cname,'assignments',coalesce((
 select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'created_at',a.created_at,'due_date',a.due_date,'items',coalesce((
  select jsonb_agg(jsonb_build_object('id',i.id,'word',i.word,'ipa_uk',i.ipa_uk,'meaning_zh',i.meaning_zh,
   'done',exists(select 1 from phonics_private.phonics_assignment_progress p where p.student_id=learner.id and p.item_id=i.id)) order by i.position)
  from phonics_private.phonics_assignment_items i where i.assignment_id=a.id),'[]'::jsonb)) order by a.created_at desc)
 from phonics_private.phonics_assignments a where a.class_key=learner.class_key and not a.archived and exists(
  select 1 from public.classes c where c.id::text=a.class_key and c.teacher_id::text=a.owner_id::text)
 ),'[]'::jsonb));
end; $$;

-- Only the current token can edit a profile. Credential changes also require
-- the existing password and rotate the single classroom token.
create function phonics_private.student_identity(p_token uuid,p_name text,p_avatar integer,p_account text,p_current text,p_new text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 s phonics_private.phonics_course_students%rowtype;
 login boolean := p_token is null;
 acct text := nullif(lower(btrim(p_account)),'');
 changing boolean;
 cname text;
 denied jsonb := '{"error":"账号或密码不正确，连续输错 5 次请等待 10 分钟。"}';
begin
 if login then
  select * into s from phonics_private.phonics_course_students where login_name=acct for update;
  if not found then return denied; end if;
 else
  select * into s from phonics_private.phonics_course_students where access_token=p_token for update;
  if not found then return '{"error":"登录已过期，请重新登录。"}'::jsonb; end if;
 end if;
 select name into cname from public.classes where id::text=s.class_key;
 if not found then return '{"error":"班级已不可用。"}'::jsonb; end if;
 changing := acct is distinct from s.login_name or p_new is not null;
 if login or (changing and s.login_name is not null) then
  if s.failures>=5 and s.failed_at>now()-interval '10 minutes' then return denied; end if;
  if p_current is null or octet_length(p_current)>72 or extensions.crypt(p_current,s.password_hash) is distinct from s.password_hash then
   update phonics_private.phonics_course_students set failed_at=now(),
    failures=case when failed_at>now()-interval '10 minutes' then failures+1 else 1 end where id=s.id;
   return denied;
  end if;
 end if;
 if login then
  update phonics_private.phonics_course_students set failures=0,failed_at=null,access_token=gen_random_uuid()
   where id=s.id returning * into s;
 else
  if coalesce(length(btrim(p_name)),0) not between 1 and 60 or p_avatar is null or p_avatar not between 0 and 2 then
   return '{"error":"请填写用户名并选择头像。"}'::jsonb;
  end if;
  if changing then
   if acct is null or acct !~ '^[a-z0-9_]{4,32}$' then return '{"error":"账号请用 4–32 位英文字母、数字或下划线。"}'::jsonb; end if;
   if s.password_hash is null and p_new is null then return '{"error":"请同时设置密码。"}'::jsonb; end if;
   if p_new is not null then
    if length(btrim(p_new))<8 or octet_length(p_new)>72 then return '{"error":"密码至少 8 个字符，最多 72 字节。"}'::jsonb; end if;
    s.password_hash:=extensions.crypt(p_new,extensions.gen_salt('bf',11));
   end if;
  end if;
  update phonics_private.phonics_course_students set display_name=btrim(p_name),avatar=p_avatar,
    login_name=acct,password_hash=s.password_hash,access_token=case when changing then gen_random_uuid() else access_token end,
    failures=case when changing then 0 else failures end where id=s.id returning * into s;
 end if;
 return jsonb_build_object('token',s.access_token,'name',s.display_name,'class_name',cname,'avatar',s.avatar,'account',s.login_name);
exception when unique_violation then return '{"error":"该账号已被使用，请换一个。"}'::jsonb;
end; $$;

create function public.phonics_student_identity(p_token uuid,p_name text,p_avatar integer,p_account text,p_current text,p_new text)
returns jsonb language sql security invoker set search_path='' as $$
 select phonics_private.student_identity(p_token,p_name,p_avatar,p_account,p_current,p_new);
$$;
revoke all on function phonics_private.student_identity(uuid,text,integer,text,text,text),public.phonics_student_identity(uuid,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function phonics_private.student_identity(uuid,text,integer,text,text,text),public.phonics_student_identity(uuid,text,integer,text,text,text) to anon,authenticated;
