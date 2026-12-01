import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Scenario, SimulationRun } from './types';
import { createRun,ALGORITHM_VERSION } from './simulation/engine';
import { ACTIVE_DATASET as DEMO } from './dataset';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
export const cloudConfigured = Boolean(url && key);
let client: SupabaseClient | null = null;
export function cloudClient(): SupabaseClient | null {
  if (!url || !key) return null;
  client ??= createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}
export async function saveCloudScenario(scenario: Scenario) {
  const supabase = cloudClient();
  if (!supabase) throw new Error('Penyimpanan cloud belum tersedia. Salinan lokal tetap tersimpan.');
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Masuk kembali untuk menyimpan ke akun.');
  if (!user.email_confirmed_at) throw new Error('Verifikasi email terlebih dahulu.');
  const { data: previous, error: readError } = await supabase.from('scenarios').select('version').eq('client_id', scenario.id).is('deleted_at', null).maybeSingle();
  if (readError) throw new Error('Riwayat cloud belum dapat dibaca. Salinan lokal tetap ada.');
  const { data, error } = await supabase.rpc('save_region_scenario_revision', { p_client_id: scenario.id, p_name: scenario.name, p_description: scenario.description, p_input: scenario.input, p_expected_version: previous?.version ?? null, p_idempotency_key: crypto.randomUUID(),p_dataset_version_id:DEMO.id });
  if (error) throw new Error(error.message.includes('limit') ? 'Batas skenario cloud tercapai.' : 'Skenario belum dapat disinkronkan. Salinan lokal tetap ada.');
  const saved = data as { scenario_id: string; revision_id: string; revision_no: number };
  const verification = await supabase.functions.invoke('verify-run', { body: { revisionId: saved.revision_id }, headers: { 'Idempotency-Key': crypto.randomUUID() } });
  if (verification.error || !verification.data?.data) return { saved, run: null };
  const run = verification.data.data as SimulationRun;
  const local = await createRun(DEMO, scenario.input);
  if (local.resultChecksum !== run.resultChecksum || local.inputHash !== run.inputHash) throw new Error('Input tersimpan, tetapi hasil server tidak cocok dengan perhitungan perangkat.');
  return { saved, run };
}
export async function loadCloudScenarios(): Promise<Scenario[]> {
  const supabase = cloudClient(); if (!supabase) throw new Error('Cloud belum tersedia.');
  const { data, error } = await supabase.rpc('load_region_scenarios',{p_dataset_version_id:DEMO.id});
  if (error || !Array.isArray(data) || data.length > 50) throw new Error('Skenario akun belum dapat dimuat.');
  return Promise.all((data as Scenario[]).map(async scenario=>{
    if(!scenario.run||scenario.run.algorithmVersion===ALGORITHM_VERSION)return scenario;
    return{...scenario,run:{...await createRun(DEMO,scenario.input),id:scenario.run.id,createdAt:scenario.run.createdAt}};
  }));
}
