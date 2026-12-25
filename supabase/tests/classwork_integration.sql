-- Run in SQL editor as database administrator. Uses a teacher-owned UK word as fixture.
-- All temporary rows are rolled back; no real class data is edited.
begin;
do $test$
declare uid uuid; wid text; c1 uuid; c2 uuid; invite1 text:=replace(gen_random_uuid()::text,'-',''); invite2 text:=replace(gen_random_uuid()::text,'-','');
aid uuid; iid uuid; t1 uuid; t2 uuid; data jsonb; results jsonb;
begin
 select teacher_id,id::text into uid,wid from public.words where teacher_id is not null and nullif(btrim(ipa_uk),'') is not null and ipa_uk !~ '[ɚɝ]|oʊ' limit 1;
 if uid is null then raise exception 'No eligible fixture word'; end if;
 insert into public.classes(teacher_id,name,invite_code) values(uid,'__temporary_classwork_test_A',invite1) returning id into c1;
 insert into public.classes(teacher_id,name,invite_code) values(uid,'__temporary_classwork_test_B',invite2) returning id into c2;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
 set local role authenticated;
 aid:=public.phonics_classwork_publish(c1::text,'Temporary test',current_date+1,array[wid]);
 if aid is null then raise exception 'Publish failed'; end if;
 results:=public.phonics_classwork_teacher(c1::text);
 if jsonb_array_length(results)<>1 or (results->0->>'word_count')::int<>1 then raise exception 'Teacher list failed'; end if;
 begin
 perform public.phonics_classwork_publish(c1::text,'Duplicate',null,array[wid,wid]);
 raise exception 'Duplicate word accepted';
 exception when invalid_parameter_value then null;
 end;
 reset role;
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{"role":"anon"}',true);
 set local role anon;
 begin
 perform public.phonics_classwork_teacher(c1::text);
 raise exception 'Anon teacher lookup accepted';
 exception when insufficient_privilege then null;
 end;
 begin
 perform public.phonics_classwork_join('invalid-'||invite1,'Test',null);
 raise exception 'Invalid invite accepted';
 exception when invalid_parameter_value then null;
 end;
 t1:=(public.phonics_classwork_join(invite1,'Temporary learner A',null)->>'token')::uuid;
 t2:=(public.phonics_classwork_join(invite2,'Temporary learner B',null)->>'token')::uuid;
 if t1 is null or t2 is null or t1=t2 then raise exception 'Invalid student tokens';end if;
 data:=public.phonics_classwork_student(t1);
 if jsonb_array_length(data->'assignments')<>1 then raise exception 'Student assignment not shown';end if;
 iid:=(data->'assignments'->0->'items'->0->>'id')::uuid;
 if (data->'assignments'->0->'items'->0->>'done')::boolean then raise exception 'Unexpected completion';end if;
 if jsonb_array_length(public.phonics_classwork_student(t2)->'assignments')<>0 then raise exception 'Cross-class leak';end if;
 begin
 perform public.phonics_classwork_complete(t2,iid);
 raise exception 'Cross-class completion accepted';
 exception when insufficient_privilege then null;
 end;
 begin
 perform public.phonics_classwork_student(gen_random_uuid());
 raise exception 'Unknown token accepted';
 exception when insufficient_privilege then null;
 end;
 if not public.phonics_classwork_complete(t1,iid) then raise exception 'Completion failed';end if;
 if not public.phonics_classwork_complete(t1,iid) then raise exception 'Retry failed';end if;
 if not ((public.phonics_classwork_student(t1)->'assignments'->0->'items'->0->>'done')::boolean) then raise exception 'Completion not visible';end if;
 if (public.phonics_classwork_join(invite1,'Renamed',t1)->>'token')::uuid<>t1 then raise exception 'Resume failed';end if;
 reset role;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 set local role authenticated;
 begin
 perform public.phonics_classwork_teacher(c1::text);
 raise exception 'Non-owner list accepted';
 exception when insufficient_privilege then null;
 end;
 begin
 perform public.phonics_classwork_archive(aid);
 raise exception 'Non-owner archive accepted';
 exception when insufficient_privilege then null;
 end;
 reset role;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 set local role authenticated;
 results:=public.phonics_classwork_teacher(c1::text);
 if (results->0->'students'->0->>'done')::int<>1 then raise exception 'Teacher progress wrong';end if;
 if not public.phonics_classwork_archive(aid) then raise exception 'Archive failed';end if;
 reset role;
 perform set_config('request.jwt.claim.sub','',true);
 set local role anon;
 if jsonb_array_length(public.phonics_classwork_student(t1)->'assignments')<>0 then raise exception 'Archived assignment still shown';end if;
 begin
 perform public.phonics_classwork_complete(t1,iid);
 raise exception 'Archived completion accepted';
 exception when insufficient_privilege then null;
 end;
 reset role;
 perform set_config('phonics.test_result','passed',true);
end $test$;
select current_setting('phonics.test_result',true) as classwork_integration_test;
rollback;
