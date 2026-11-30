import { readFile, writeFile } from 'node:fs/promises';
import { ACTIVE_DATASET as dataset } from '../src/lib/dataset';
import { sha256 } from '../src/lib/simulation/engine';
const q=(value:string)=>`'${value.replaceAll("'","''")}'`;
async function main(){
  const original=await readFile('supabase/migrations/20261129000000_terra.sql','utf8');
  const region='aa000000-0000-4000-8000-000000000002',osm='bb000000-0000-4000-8000-000000000002',elevation='bb000000-0000-4000-8000-000000000003';
  const digest=await sha256(dataset);
  const rows=[
    '-- Additive Eretan dataset migration. Existing datasets, scenarios, and user accounts are retained.',
    `insert into public.regions(id,slug,name,description) values(${q(region)},'eretan-indramayu',${q(dataset.name)},'Kotak kajian 960 x 720 m; bukan batas administrasi desa.') on conflict(id) do nothing;`,
    `insert into public.dataset_versions(id,region_id,version_label,mode,status,simulation_ready,horizontal_crs,vertical_datum,water_datum_status,width,height,cell_size_mm,manifest_sha256,manifest,quality_notes,published_at) values(${q(dataset.id)},${q(region)},${q(dataset.version)},'real','published',true,${q(dataset.crs)},${q(dataset.verticalDatum)},'compatible',${dataset.width},${dataset.height},${dataset.cellSizeM*1000},${q(digest)},${q(JSON.stringify(dataset))}::jsonb,${q((dataset.qualityNotes??[]).join('\n'))},now()) on conflict(id) do nothing;`,
    ...(dataset.sources??[]).map(source=>`insert into public.dataset_sources(id,dataset_version_id,title,publisher,source_url,source_version,license_name,attribution,redistribution_status) values(${q(source.id==='osm'?osm:elevation)},${q(dataset.id)},${q(source.title)},${q(source.publisher)},${q(source.metadataUrl??source.url)},${q(dataset.version)},${q(source.license)},${q(source.attribution)},'allowed') on conflict(id) do nothing;`),
    ...dataset.assets.map(a=>`insert into public.assets(id,dataset_version_id,source_id,source_feature_id,name,category,is_building,is_public_facility,local_x_mm,local_y_mm,grid_cell_index,location_wgs84) values(${q(a.id)},${q(dataset.id)},${q(osm)},${q(a.source!.featureId)},${q(a.name)},${q(a.category)},true,${a.isPublicFacility},${Math.round(a.x*1000)},${Math.round(a.y*1000)},${Math.floor(a.y/dataset.cellSizeM)*dataset.width+Math.floor(a.x/dataset.cellSizeM)},extensions.st_setsrid(extensions.st_makepoint(${a.longitude},${a.latitude}),4326)) on conflict(id) do nothing;`),
  ];
  let check=original.slice(original.indexOf('create function private.check_input('),original.indexOf('create function public.save_scenario_revision('));
  check=check.replace('private.check_input(p_input jsonb)','private.check_input_for_dataset(p_input jsonb,p_dataset_version_id uuid)');
  check=check.replace('declare item jsonb;','declare d public.dataset_versions; map_width numeric; map_height numeric; item jsonb;');
  check=check.replace('begin\n',`begin\n  select * into d from public.dataset_versions where id=p_dataset_version_id and status in ('published','deprecated') and simulation_ready;\n  if not found then raise exception 'DATASET_UNAVAILABLE'; end if;\n  if coalesce(p_input->>'waterDatum','LOCAL_DEMO_ZERO')<>d.vertical_datum then raise exception 'DATUM_MISMATCH'; end if;\n  map_width:=d.width*d.cell_size_mm/1000.0; map_height:=d.height*d.cell_size_mm/1000.0;\n`);
  check=check.replace('::numeric>320','::numeric>map_width').replace('::numeric>240','::numeric>map_height');
  let save=original.slice(original.indexOf('create function public.save_scenario_revision('),original.indexOf('create function public.load_own_scenarios('));
  save=save.replaceAll('save_scenario_revision','save_region_scenario_revision');
  save=save.replace('p_idempotency_key uuid)','p_idempotency_key uuid,p_dataset_version_id uuid)');
  save=save.replace('private.check_input(p_input)','private.check_input_for_dataset(p_input,p_dataset_version_id)');
  save=save.replace("'input',p_input,'expected'","'dataset',p_dataset_version_id,'input',p_input,'expected'");
  save=save.replace("'d7d97200-84e4-4d8b-9919-32c2400d1001',p_input",'p_dataset_version_id,p_input');
  save=save.replace('if found then\n    if p_expected_version',"if found then\n    if exists(select 1 from public.scenario_revisions old where old.scenario_id=existing.id and old.revision_no=existing.latest_revision_no and old.dataset_version_id<>p_dataset_version_id) then raise exception 'DATASET_CONFLICT'; end if;\n    if p_expected_version");
  save=save.replaceAll('(uuid,text,text,jsonb,integer,uuid)','(uuid,text,text,jsonb,integer,uuid,uuid)');
  const load=`create function public.load_region_scenarios(p_dataset_version_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.client_id,'name',s.name,'description',s.description,'revision',r.revision_no,'input',r.input,'run',run.output,'createdAt',s.created_at,'updatedAt',s.updated_at) order by s.updated_at desc),'[]'::jsonb)
 from public.scenarios s join public.scenario_revisions r on r.scenario_id=s.id and r.revision_no=s.latest_revision_no
 left join lateral(select output from public.simulation_runs x where x.revision_id=r.id and x.status='succeeded' order by completed_at desc limit 1) run on true
 where s.owner_id=auth.uid() and s.deleted_at is null and r.dataset_version_id=p_dataset_version_id;
$$;
revoke all on function public.load_region_scenarios(uuid) from public,anon;
grant execute on function public.load_region_scenarios(uuid) to authenticated;
revoke all on function private.check_input_for_dataset(jsonb,uuid) from public,anon,authenticated;
`;
  // Migration source is generated once from the immutable dataset snapshot.
  // Checksum assertions also make a mistaken reapplication fail visibly.
  const assertion=`do $$ begin if not exists(select 1 from public.dataset_versions where id=${q(dataset.id)} and manifest_sha256=${q(digest)}) then raise exception 'DATASET_CHECKSUM_CONFLICT'; end if; end; $$;`;
  await writeFile('supabase/migrations/20261130000000_eretan.sql',[...rows,assertion,check,save,load].join('\n\n'));
  console.log(`Prepared Eretan migration: ${dataset.assets.length} source buildings, SHA-256 ${digest}.`);
}
void main().catch(error=>{console.error(error.message);process.exitCode=1;});
