// Deploy only after applying the migration and seed to your own Supabase project.
// Computation uses the same source as the browser; client masks are never accepted.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { datasetById } from '../../../src/lib/dataset.ts';
import { createRun, sha256, SimulationError } from '../../../src/lib/simulation/engine.ts';

const cors = { 'Access-Control-Allow-Origin': Deno.env.get('TERRA_ALLOWED_ORIGIN') ?? '', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, idempotency-key, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
const json = (status: number, value: unknown) => new Response(JSON.stringify(value), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function projectKey(single: string, plural: string, legacy: string) {
  const direct=Deno.env.get(single);if(direct)return direct;
  try{const keys=JSON.parse(Deno.env.get(plural)??'{}');if(typeof keys.default==='string')return keys.default;}catch{/* invalid deployment configuration fails closed below */}
  return Deno.env.get(legacy);
}
async function boundedText(request: Request) {
  if (!request.body) return '';
  const reader = request.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 2048) { await reader.cancel(); throw new SimulationError('PAYLOAD_TOO_LARGE', 'Ukuran request terlalu besar.'); } chunks.push(value); }
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; } return new TextDecoder().decode(bytes);
}
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return json(405, { error: { code: 'METHOD_NOT_ALLOWED' } });
  const origin = request.headers.get('Origin');
  if (origin && origin !== cors['Access-Control-Allow-Origin']) return json(403, { error: { code: 'ORIGIN_DENIED' } });
  const key = request.headers.get('Idempotency-Key');
  if (!key || !uuid.test(key)) return json(400, { error: { code: 'IDEMPOTENCY_KEY_REQUIRED' } });
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json(401, { error: { code: 'AUTH_REQUIRED' } });
  const url = Deno.env.get('SUPABASE_URL'), anon = projectKey('SUPABASE_PUBLISHABLE_KEY','SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY'), secret = projectKey('SUPABASE_SECRET_KEY','SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anon||!secret||!cors['Access-Control-Allow-Origin'])return json(503,{error:{code:'SERVER_NOT_CONFIGURED'}});
  const session = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: { user }, error: userError } = await session.auth.getUser();
  if (userError || !user) return json(401, { error: { code: 'AUTH_REQUIRED' } });
  if (!user.email_confirmed_at) return json(403, { error: { code: 'EMAIL_VERIFICATION_REQUIRED' } });
  const admin = createClient(url, secret, { auth: { persistSession: false } });
  let recordId: string | null = null;
  try {
    const body = await boundedText(request);
    const payload = JSON.parse(body);
    if (!payload || typeof payload!=='object' || Array.isArray(payload) || typeof payload.revisionId !== 'string' || !uuid.test(payload.revisionId)) return json(400, { error: { code: 'INVALID_REQUEST' } });
    const { data: revision } = await admin.from('scenario_revisions').select('id,scenario_id,dataset_version_id,input').eq('id', payload.revisionId).maybeSingle();
    if (!revision) return json(404, { error: { code: 'NOT_FOUND' } });
    const { data: scenario } = await admin.from('scenarios').select('id,owner_id,deleted_at').eq('id', revision.scenario_id).maybeSingle();
    if (!scenario || scenario.owner_id !== user.id || scenario.deleted_at) return json(404, { error: { code: 'NOT_FOUND' } });
    const DEMO=datasetById(revision.dataset_version_id);
    if (!DEMO) return json(422, { error: { code: 'DATASET_INCOMPATIBLE' } });
    const payloadHash = await sha256({ revisionId: revision.id });
    const { data: claim, error: claimError } = await admin.rpc('claim_run', { p_actor: user.id, p_key: key, p_payload_hash: payloadHash });
    if (claimError || !claim) return json(claimError?.message.includes('RATE_LIMITED') ? 429 : 409, { error: { code: claimError?.message.includes('IDEMPOTENCY_CONFLICT') ? 'IDEMPOTENCY_CONFLICT' : claimError?.message.includes('RATE_LIMITED') ? 'RATE_LIMITED' : 'RUN_IN_PROGRESS', retryable: true } });
    if (claim.cached) return json(200, claim.response);
    recordId = claim.id;
    const { data: manifest } = await admin.from('dataset_versions').select('manifest_sha256,status,simulation_ready').eq('id', DEMO.id).single();
    if (!manifest || !manifest.simulation_ready || !['published','deprecated'].includes(manifest.status) || manifest.manifest_sha256 !== await sha256(DEMO)) throw new SimulationError('CHECKSUM_MISMATCH', 'Dataset server tidak cocok dengan manifest.');
    const computed = await createRun(DEMO, revision.input); const verified = { ...computed, verification: 'cloud_verified' };
    const { data: response, error: runError } = await admin.rpc('complete_verified_run', { p_claim_id: recordId, p_revision_id: revision.id, p_output: verified });
    if (runError || !response) throw new Error('RUN_SAVE_FAILED');
    return json(201, response);
  } catch (error) {
    if (recordId) await admin.from('idempotency_records').update({ state: 'failed' }).eq('id', recordId);
    const status = error instanceof SimulationError ? (error.code === 'PAYLOAD_TOO_LARGE' ? 413 : 422) : error instanceof SyntaxError ? 400 : 500;
    return json(status, { error: { code: error instanceof SimulationError ? error.code : error instanceof SyntaxError ? 'INVALID_REQUEST' : 'RUN_FAILED', message: error instanceof SimulationError ? error.message : 'Hasil belum dapat diverifikasi. Salinan lokal tetap tersedia.' } });
  }
});
