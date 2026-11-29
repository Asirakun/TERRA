-- Service-only RPCs serialize claims and atomically commit computed output.
create function public.claim_run(p_actor uuid,p_key uuid,p_payload_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare existing public.idempotency_records; claim public.idempotency_records;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text,29112026));
  select * into existing from public.idempotency_records where owner_id=p_actor and endpoint='verify_run' and idempotency_key=p_key;
  if found then
    if existing.payload_sha256<>p_payload_hash then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    if existing.state='complete' then return jsonb_build_object('cached',true,'response',existing.response); end if;
    raise exception 'RUN_IN_PROGRESS';
  end if;
  update public.idempotency_records set state='failed' where owner_id=p_actor and endpoint='verify_run' and state='in_progress' and created_at<now()-interval '2 minutes';
  if (select count(*) from public.idempotency_records where owner_id=p_actor and endpoint='verify_run' and created_at>now()-interval '1 minute')>=10 then raise exception 'RATE_LIMITED'; end if;
  if (select count(*) from public.idempotency_records where owner_id=p_actor and endpoint='verify_run' and state='in_progress')>=2 then raise exception 'TOO_MANY_ACTIVE_RUNS'; end if;
  insert into public.idempotency_records(owner_id,endpoint,idempotency_key,payload_sha256,state) values(p_actor,'verify_run',p_key,p_payload_hash,'in_progress') returning * into claim;
  return jsonb_build_object('cached',false,'id',claim.id);
end; $$;
revoke all on function public.claim_run(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_run(uuid,uuid,text) to service_role;

create function public.complete_verified_run(p_claim_id uuid,p_revision_id uuid,p_output jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claim public.idempotency_records; revision public.scenario_revisions; result jsonb;
begin
  select * into claim from public.idempotency_records where id=p_claim_id for update;
  if not found then raise exception 'CLAIM_NOT_FOUND'; end if;
  if claim.state='complete' then return claim.response; end if;
  if claim.state<>'in_progress' then raise exception 'CLAIM_NOT_ACTIVE'; end if;
  select r.* into revision from public.scenario_revisions r join public.scenarios s on s.id=r.scenario_id where r.id=p_revision_id and s.owner_id=claim.owner_id and s.deleted_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_output->'input' is distinct from revision.input or p_output->>'verification'<>'cloud_verified' then raise exception 'SNAPSHOT_MISMATCH'; end if;
  insert into public.simulation_runs(id,revision_id,status,verification,input_hash,result_checksum,algorithm_version,dataset_checksum,output,completed_at)
  values((p_output->>'id')::uuid,revision.id,'succeeded','cloud_verified',p_output->>'inputHash',p_output->>'resultChecksum',p_output->>'algorithmVersion',p_output->>'datasetChecksum',p_output,(p_output->>'createdAt')::timestamptz);
  result:=jsonb_build_object('data',p_output);
  update public.idempotency_records set state='complete',response=result where id=claim.id;
  return result;
end; $$;
revoke all on function public.complete_verified_run(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.complete_verified_run(uuid,uuid,jsonb) to service_role;

create function public.purge_expired_terra_data() returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.idempotency_records where expires_at<now();
  delete from public.audit_events where created_at<now()-interval '180 days';
  delete from public.scenarios where deleted_at<now()-interval '30 days';
end; $$;
revoke all on function public.purge_expired_terra_data() from public,anon,authenticated;
grant execute on function public.purge_expired_terra_data() to service_role;
