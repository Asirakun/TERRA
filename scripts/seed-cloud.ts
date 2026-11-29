import { writeFile } from 'node:fs/promises';
import { DEMO, BASELINE_INPUT } from '../src/lib/dataset';
import { createRun } from '../src/lib/simulation/engine';
const q = (value: string) => `'${value.replaceAll("'", "''")}'`;
async function main() {
  const run = await createRun(DEMO, BASELINE_INPUT);
  const region = 'aa000000-0000-4000-8000-000000000001', source = 'bb000000-0000-4000-8000-000000000001';
  const statements = [
    '-- Generated from src/lib/dataset.ts. No real locations or personal data.',
    `insert into public.regions(id,slug,name,description) values(${q(region)},'synthetic-coast','Kawasan Pesisir Demo','Koordinat lokal; bukan peta wilayah nyata.') on conflict(id) do nothing;`,
    `insert into public.dataset_versions(id,region_id,version_label,mode,status,simulation_ready,horizontal_crs,vertical_datum,water_datum_status,width,height,cell_size_mm,manifest_sha256,manifest,quality_notes,published_at) values(${q(DEMO.id)},${q(region)},${q(DEMO.version)},'synthetic','published',true,${q(DEMO.crs)},${q(DEMO.verticalDatum)},'compatible',32,24,10000,${q(run.datasetChecksum)},${q(JSON.stringify(DEMO))}::jsonb,'Data sintetis; belum divalidasi terhadap observasi wilayah nyata.',now()) on conflict(id) do nothing;`,
    `insert into public.dataset_sources(id,dataset_version_id,title,publisher,source_version,license_name,attribution,redistribution_status) values(${q(source)},${q(DEMO.id)},'TERRA deterministic synthetic generator','TERRA contributors',${q(DEMO.version)},'MIT','TERRA synthetic dataset, seed 9041','allowed') on conflict(id) do nothing;`,
    ...DEMO.assets.map(a => `insert into public.assets(id,dataset_version_id,source_id,source_feature_id,name,category,is_building,is_public_facility,local_x_mm,local_y_mm,grid_cell_index) values(${q(a.id)},${q(DEMO.id)},${q(source)},${q(a.id)},${q(a.name)},${q(a.category)},true,${a.isPublicFacility},${a.x * 1000},${a.y * 1000},${Math.floor(a.y / 10) * 32 + Math.floor(a.x / 10)}) on conflict(id) do nothing;`),
  ];
  await writeFile('supabase/seed.sql', statements.join('\n\n'));
  console.log(`Cloud seed generated; SHA-256 ${run.datasetChecksum}`);
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
