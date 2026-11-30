import assert from 'node:assert/strict';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ACTIVE_DATASET as DEMO, ACTIVE_BASELINE_INPUT as BASELINE_INPUT } from '../src/lib/dataset';
import { createRun } from '../src/lib/simulation/engine';

async function main() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const credentials=[['TERRA_TEST_A_EMAIL','TERRA_TEST_A_PASSWORD'],['TERRA_TEST_B_EMAIL','TERRA_TEST_B_PASSWORD']].map(([email,password])=>({email:process.env[email]?.trim(),password:process.env[password]}));
  if(!url||!key||credentials.some(c=>!c.email||!c.password))throw new Error('Isi .env.cloud.local sesuai docs/SETUP_SUPABASE.md menggunakan dua akun uji terverifikasi. Cloud belum diuji.');
  const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const anonymous=client(),a=client(),b=client();
  const anonymousRead=await anonymous.rpc('load_region_scenarios',{p_dataset_version_id:DEMO.id});assert.ok(anonymousRead.error,'Anonymous caller unexpectedly read private RPC');
  for(const[index,session]of [a,b].entries()){
    const credential=credentials[index];const result=await session.auth.signInWithPassword({email:credential.email!,password:credential.password!});
    assert.ok(!result.error&&result.data.user?.email_confirmed_at,`Akun uji ${index===0?'A':'B'} harus dapat masuk dan sudah mengonfirmasi email.`);
  }
  try {
    const userA=(await a.auth.getUser()).data.user!,userB=(await b.auth.getUser()).data.user!;assert.notEqual(userA.id,userB.id,'Use two different test accounts');
    const {data:published,error:datasetError}=await anonymous.from('dataset_versions').select('id,manifest_sha256').eq('id',DEMO.id).single();assert.ifError(datasetError);assert.ok(published);
    async function save(session:SupabaseClient,label:string){
      const clientId=crypto.randomUUID(),idempotencyKey=crypto.randomUUID(),parameters={p_dataset_version_id:DEMO.id,p_client_id:clientId,p_name:`QA ${label} ${new Date().toISOString()}`,p_description:'Automated cloud isolation check; dedicated test account.',p_input:BASELINE_INPUT,p_expected_version:null,p_idempotency_key:idempotencyKey};
      const result=await session.rpc('save_region_scenario_revision',parameters);assert.ifError(result.error);assert.ok(result.data?.revision_id);
      const replay=await session.rpc('save_region_scenario_revision',parameters);assert.ifError(replay.error);assert.equal(replay.data.revision_id,result.data.revision_id,'Save replay created another revision');
      return {...result.data,clientId};
    }
    const savedA=await save(a,'A'),savedB=await save(b,'B');
    const own=await a.from('scenarios').select('owner_id').eq('id',savedA.scenario_id).single();assert.ifError(own.error);assert.equal(own.data?.owner_id,userA.id);
    for(const[session,foreign]of [[a,savedB],[b,savedA]] as const){
      const read=await session.from('scenarios').select('id').eq('id',foreign.scenario_id);assert.ifError(read.error);assert.deepEqual(read.data,[],'Cross-account scenario leaked');
      const revisions=await session.from('scenario_revisions').select('id').eq('id',foreign.revision_id);assert.ifError(revisions.error);assert.deepEqual(revisions.data,[],'Cross-account revision leaked');
    }
    const rewrite=await a.from('scenario_revisions').update({input:{...BASELINE_INPUT,waterLevelMm:5000}}).eq('id',savedA.revision_id);assert.ok(rewrite.error,'Immutable revision was writable');
    const forged=await a.from('simulation_runs').insert({id:crypto.randomUUID(),revision_id:savedA.revision_id,status:'succeeded',verification:'cloud_verified',algorithm_version:'forged',dataset_checksum:'0'.repeat(64),output:{fake:true}});assert.ok(forged.error,'Browser wrote a forged server result');
    const role=await a.rpc('claim_run',{p_actor:userB.id,p_key:crypto.randomUUID(),p_payload_hash:'0'.repeat(64)});assert.ok(role.error,'Browser invoked service-only verification RPC');
    const forbidden=await a.functions.invoke('verify-run',{body:{revisionId:savedB.revision_id},headers:{'Idempotency-Key':crypto.randomUUID()}});assert.ok(forbidden.error);assert.equal(forbidden.error.context?.status,404,'Foreign revision should receive a generic 404');
    const request={body:{revisionId:savedA.revision_id},headers:{'Idempotency-Key':crypto.randomUUID()}};
    const verified=await a.functions.invoke('verify-run',request);assert.ifError(verified.error);assert.equal(verified.data?.data?.verification,'cloud_verified');
    const local=await createRun(DEMO,BASELINE_INPUT);assert.equal(verified.data.data.inputHash,local.inputHash);assert.equal(verified.data.data.resultChecksum,local.resultChecksum);assert.equal(published.manifest_sha256,local.datasetChecksum);
    const replay=await a.functions.invoke('verify-run',request);assert.ifError(replay.error);assert.equal(replay.data?.data?.id,verified.data.data.id,'Replay created a second computed run');
    const loaded=await b.rpc('load_region_scenarios',{p_dataset_version_id:DEMO.id});assert.ifError(loaded.error);assert.ok(loaded.data.some((s:{id:string})=>s.id===savedB.clientId));assert.ok(!loaded.data.some((s:{id:string})=>s.id===savedA.clientId));
    console.log('PASS: two confirmed accounts; private RLS isolation; immutable inputs; forged writes denied; service RPC denied; foreign run 404; server checksum matches; idempotent replay. Two QA scenarios remain on the test accounts.');
  } finally {await Promise.allSettled([a.auth.signOut(),b.auth.signOut()]);}
}
main().catch(()=>{console.error('Cloud verification did not pass. Check account confirmation, migration/seed, Edge Function logs and docs/SETUP_SUPABASE.md. No credentials are printed.');process.exitCode=1;});
