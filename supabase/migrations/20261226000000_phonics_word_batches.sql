create table public.phonics_word_batches (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.teachers(id) on delete cascade,
 title text not null check (char_length(title) between 1 and 160),
 source_kind text not null check (source_kind in ('pdf','manual','photo','csv')),
 created_at timestamptz not null default now(),
 request_id uuid not null,
 unique(teacher_id,request_id)
);
create index phonics_word_batches_teacher_created on public.phonics_word_batches(teacher_id,created_at desc);
create table public.phonics_word_batch_items (
 batch_id uuid not null references public.phonics_word_batches(id) on delete cascade,
 word_id uuid not null references public.words(id) on delete cascade,
 position integer not null check(position>0),
 primary key(batch_id,word_id),
 unique(batch_id,position)
);
create index phonics_word_batch_items_word on public.phonics_word_batch_items(word_id);
alter table public.phonics_word_batches enable row level security;
alter table public.phonics_word_batch_items enable row level security;
revoke all on public.phonics_word_batches,public.phonics_word_batch_items from public,anon,authenticated;
grant select,insert on public.phonics_word_batches,public.phonics_word_batch_items to authenticated;
create policy own_batch_select on public.phonics_word_batches for select to authenticated using (teacher_id=(select auth.uid()));
create policy own_batch_insert on public.phonics_word_batches for insert to authenticated with check (teacher_id=(select auth.uid()));
create policy own_batch_items_select on public.phonics_word_batch_items for select to authenticated using (
 exists(select 1 from public.phonics_word_batches b where b.id=batch_id and b.teacher_id=(select auth.uid()))
 and exists(select 1 from public.words w where w.id=word_id and w.teacher_id=(select auth.uid()))
);
create policy own_batch_items_insert on public.phonics_word_batch_items for insert to authenticated with check (
 exists(select 1 from public.phonics_word_batches b where b.id=batch_id and b.teacher_id=(select auth.uid()))
 and exists(select 1 from public.words w where w.id=word_id and w.teacher_id=(select auth.uid()))
);
create function public.phonics_save_word_batch(p_title text,p_source text,p_words jsonb,p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid(); bid uuid; wid uuid; item jsonb; spelling text; ipa text; meaning text;
 pos integer:=0; added integer:=0; reused integer:=0; seen text[]:=array[]::text[];
begin
 if uid is null then raise exception 'Teacher login required'; end if;
 if p_title is null or char_length(trim(p_title)) not between 1 and 160 or p_source is null or p_source not in ('pdf','manual','photo','csv') or p_request_id is null then raise exception 'Invalid batch metadata'; end if;
 if p_words is null or jsonb_typeof(p_words)<>'array' or jsonb_array_length(p_words) not between 1 and 300 then raise exception 'Batch must contain 1–300 words'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,37));
 select id into bid from public.phonics_word_batches where teacher_id=uid and request_id=p_request_id;
 if bid is not null then
   return jsonb_build_object('id',bid,'count',(select count(*) from public.phonics_word_batch_items where batch_id=bid),'already_saved',true);
 end if;
 insert into public.phonics_word_batches(teacher_id,title,source_kind,request_id) values(uid,trim(p_title),p_source,p_request_id) returning id into bid;
 for item in select value from jsonb_array_elements(p_words) loop
   spelling:=lower(trim(coalesce(item->>'word','')));
   ipa:=nullif(trim(coalesce(item->>'ipa_uk','')),'');
   meaning:=nullif(trim(coalesce(item->>'meaning_zh','')),'');
   if spelling !~ '^[a-z]+([''-][a-z]+)*$' or char_length(spelling)>60 or char_length(ipa)>120 or char_length(meaning)>1000 then raise exception 'Invalid word or field: %',spelling; end if;
   if spelling=any(seen) then continue; end if;
   seen:=array_append(seen,spelling);
   select id into wid from public.words where teacher_id=uid and lower(trim(word))=spelling order by (nullif(trim(ipa_uk),'') is not null) desc,created_at nulls last,id limit 1;
   if wid is null then
     insert into public.words(teacher_id,word,ipa_uk,meaning_zh,accent) values(uid,spelling,ipa,meaning,'uk') returning id into wid;
     added:=added+1;
   else
     update public.words w set ipa_uk=coalesce(nullif(trim(w.ipa_uk),''),ipa),meaning_zh=coalesce(nullif(trim(w.meaning_zh),''),meaning)
       where w.id=wid and w.teacher_id=uid and ((nullif(trim(w.ipa_uk),'') is null and ipa is not null) or (nullif(trim(w.meaning_zh),'') is null and meaning is not null));
     reused:=reused+1;
   end if;
   pos:=pos+1;
   insert into public.phonics_word_batch_items(batch_id,word_id,position) values(bid,wid,pos);
 end loop;
 return jsonb_build_object('id',bid,'count',pos,'added',added,'reused',reused);
end $$;
revoke all on function public.phonics_save_word_batch(text,text,jsonb,uuid) from public,anon;
grant execute on function public.phonics_save_word_batch(text,text,jsonb,uuid) to authenticated;
create function public.phonics_list_word_batches()
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'title',b.title,'source_kind',b.source_kind,'created_at',b.created_at,
  'words',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'word',w.word,'ipa_uk',w.ipa_uk,'meaning_zh',w.meaning_zh) order by i.position)
      from public.phonics_word_batch_items i join public.words w on w.id=i.word_id where i.batch_id=b.id),'[]'::jsonb))
 order by b.created_at desc),'[]'::jsonb) from public.phonics_word_batches b where b.teacher_id=auth.uid();
$$;
revoke all on function public.phonics_list_word_batches() from public,anon;
grant execute on function public.phonics_list_word_batches() to authenticated;
