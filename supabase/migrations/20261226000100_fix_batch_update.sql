create or replace function public.phonics_save_word_batch(p_title text,p_source text,p_words jsonb,p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid(); bid uuid; wid uuid; item jsonb; spelling text; v_ipa text; v_meaning text;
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
   v_ipa:=nullif(trim(coalesce(item->>'ipa_uk','')),'');
   v_meaning:=nullif(trim(coalesce(item->>'meaning_zh','')),'');
   if spelling !~ '^[a-z]+([''-][a-z]+)*$' or char_length(spelling)>60 or char_length(v_ipa)>120 or char_length(v_meaning)>1000 then raise exception 'Invalid word or field: %',spelling; end if;
   if spelling=any(seen) then continue; end if;
   seen:=array_append(seen,spelling);
   select id into wid from public.words where teacher_id=uid and lower(trim(word))=spelling order by (nullif(trim(ipa_uk),'') is not null) desc,created_at nulls last,id limit 1;
   if wid is null then
     insert into public.words(teacher_id,word,ipa_uk,meaning_zh,accent) values(uid,spelling,v_ipa,v_meaning,'uk') returning id into wid;
     added:=added+1;
   else
     update public.words w set ipa_uk=coalesce(nullif(trim(w.ipa_uk),''),v_ipa),meaning_zh=coalesce(nullif(trim(w.meaning_zh),''),v_meaning)
       where w.id=wid and w.teacher_id=uid and ((nullif(trim(w.ipa_uk),'') is null and v_ipa is not null) or (nullif(trim(w.meaning_zh),'') is null and v_meaning is not null));
     reused:=reused+1;
   end if;
   pos:=pos+1;
   insert into public.phonics_word_batch_items(batch_id,word_id,position) values(bid,wid,pos);
 end loop;
 return jsonb_build_object('id',bid,'count',pos,'added',added,'reused',reused);
end $$;
