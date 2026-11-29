-- TERRA optional cloud backend. Apply to your own Supabase project.
-- The hosted synthetic demo works without this migration or an account.
create schema if not exists private;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists postgis with schema extensions;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name varchar(60) not null check (length(display_name) between 2 and 60),
  privacy_policy_version varchar(40) not null,
  privacy_ack_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table private.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'analyst' check (role in ('analyst','admin')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,display_name,privacy_policy_version)
  values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),'Analis TERRA'),60),'2026-11-29');
  insert into private.user_roles(user_id) values(new.id);
  return new;
end; $$;
create trigger terra_user_created after insert on auth.users for each row execute function private.handle_new_user();

create table public.regions (
  id uuid primary key default gen_random_uuid(), slug varchar(80) unique not null,
  name varchar(120) not null, description text not null default '',
  context_geometry extensions.geometry(MultiPolygon,4326), created_at timestamptz not null default now()
);
create table public.dataset_versions (
  id uuid primary key, region_id uuid not null references public.regions(id) on delete restrict,
  version_label varchar(40) not null, mode text not null check(mode in ('synthetic','real')),
  status text not null check(status in ('staging','validated','published','deprecated')),
  simulation_ready boolean not null default false, horizontal_crs text not null, vertical_datum text not null,
  water_datum_status text not null check(water_datum_status in ('compatible','transformed','unknown')),
  width integer not null check(width>0), height integer not null check(height>0),
  cell_size_mm integer not null check(cell_size_mm>0), manifest_sha256 char(64) not null,
  manifest jsonb not null, quality_notes text not null, published_at timestamptz,
  unique(region_id,version_label), check(width::bigint*height<=250000),
  check(not simulation_ready or water_datum_status<>'unknown')
);
create table public.dataset_sources (
  id uuid primary key, dataset_version_id uuid not null references public.dataset_versions(id) on delete restrict,
  title varchar(200) not null, publisher varchar(150) not null, source_url text,
  source_version varchar(80), license_name varchar(120) not null, attribution text not null,
  redistribution_status text not null check(redistribution_status in ('allowed','restricted','unknown'))
);
create table public.assets (
  id uuid primary key, dataset_version_id uuid not null references public.dataset_versions(id) on delete restrict,
  source_id uuid not null references public.dataset_sources(id), source_feature_id varchar(120) not null,
  name varchar(200), category text not null, is_building boolean not null, is_public_facility boolean not null,
  local_x_mm bigint not null, local_y_mm bigint not null, grid_cell_index integer,
  location_wgs84 extensions.geometry(Point,4326), unique(dataset_version_id,source_feature_id)
);
create table public.scenarios (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null, name varchar(80) not null check(length(trim(name)) between 3 and 80),
  description varchar(1000) not null default '', version integer not null default 1,
  latest_revision_no integer not null default 1, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz, unique(owner_id,client_id)
);
create table public.scenario_revisions (
  id uuid primary key default gen_random_uuid(), scenario_id uuid not null references public.scenarios(id) on delete cascade,
  revision_no integer not null, dataset_version_id uuid not null references public.dataset_versions(id) on delete restrict,
  input jsonb not null, created_at timestamptz not null default now(), unique(scenario_id,revision_no)
);
create table public.interventions (
  id uuid primary key default gen_random_uuid(), revision_id uuid not null references public.scenario_revisions(id) on delete cascade,
  client_id uuid not null, kind text not null check(kind in ('levee','raise_area')), name varchar(80) not null,
  geometry_local jsonb not null, height_mm integer not null, enabled boolean not null,
  check((kind='levee' and height_mm between 0 and 10000) or (kind='raise_area' and height_mm between 10 and 3000)),
  check(height_mm%10=0), unique(revision_id,client_id)
);
create table public.simulation_runs (
  id uuid primary key, revision_id uuid not null references public.scenario_revisions(id) on delete cascade,
  status text not null check(status in ('running','succeeded','failed')),
  verification text check(verification='cloud_verified'), input_hash char(64), result_checksum char(64),
  algorithm_version text not null, dataset_checksum char(64) not null, output jsonb,
  started_at timestamptz not null default now(), completed_at timestamptz, error_code varchar(60),
  check(status<>'succeeded' or (verification='cloud_verified' and output is not null and input_hash is not null and result_checksum is not null and completed_at is not null))
);
create table public.run_artifacts (
  id uuid primary key default gen_random_uuid(), run_id uuid not null references public.simulation_runs(id) on delete cascade,
  kind text not null, object_key text unique not null, sha256 char(64) not null, byte_size bigint not null,
  created_at timestamptz not null default now(), unique(run_id,kind)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade,
  run_a_id uuid not null references public.simulation_runs(id) on delete cascade,
  run_b_id uuid references public.simulation_runs(id) on delete cascade,
  title varchar(120) not null, format text not null, provenance jsonb not null,
  object_key text, created_at timestamptz not null default now()
);
create table public.idempotency_records (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null, idempotency_key uuid not null, payload_sha256 char(64) not null,
  response jsonb, state text not null check(state in ('in_progress','complete','failed')),
  created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
  unique(owner_id,endpoint,idempotency_key)
);
create table public.audit_events (
  id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id) on delete set null,
  action varchar(80) not null, resource_id uuid, safe_metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create index scenarios_owner_updated on public.scenarios(owner_id,deleted_at,updated_at desc);
create index revisions_scenario on public.scenario_revisions(scenario_id,revision_no desc);
create index runs_revision on public.simulation_runs(revision_id,started_at desc);
create index runs_hash on public.simulation_runs(input_hash);
create index datasets_region on public.dataset_versions(region_id,status);
create index assets_dataset on public.assets(dataset_version_id,category);
create index idempotency_expiry on public.idempotency_records(expires_at);
create index audit_created on public.audit_events(created_at);

-- No client has direct write access to immutable inputs, computed results, or roles.
alter table public.profiles enable row level security;
alter table public.regions enable row level security;
alter table public.dataset_versions enable row level security;
alter table public.dataset_sources enable row level security;
alter table public.assets enable row level security;
alter table public.scenarios enable row level security;
alter table public.scenario_revisions enable row level security;
alter table public.interventions enable row level security;
alter table public.simulation_runs enable row level security;
alter table public.run_artifacts enable row level security;
alter table public.reports enable row level security;
alter table public.idempotency_records enable row level security;
alter table public.audit_events enable row level security;
revoke all on public.profiles,public.regions,public.dataset_versions,public.dataset_sources,public.assets,public.scenarios,public.scenario_revisions,public.interventions,public.simulation_runs,public.run_artifacts,public.reports,public.idempotency_records,public.audit_events from anon,authenticated;
grant select on public.regions,public.dataset_versions,public.dataset_sources,public.assets to anon,authenticated;
grant select on public.profiles,public.scenarios,public.scenario_revisions,public.interventions,public.simulation_runs,public.run_artifacts,public.reports to authenticated;
grant update(display_name) on public.profiles to authenticated;
create policy profiles_own_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profiles_own_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy published_regions on public.regions for select to anon,authenticated using(exists(select 1 from public.dataset_versions d where d.region_id=regions.id and d.status='published'));
create policy published_datasets on public.dataset_versions for select to anon,authenticated using(status in ('published','deprecated'));
create policy published_sources on public.dataset_sources for select to anon,authenticated using(exists(select 1 from public.dataset_versions d where d.id=dataset_version_id and d.status in ('published','deprecated')));
create policy published_assets on public.assets for select to anon,authenticated using(exists(select 1 from public.dataset_versions d where d.id=dataset_version_id and d.status in ('published','deprecated')));
create policy own_scenarios on public.scenarios for select to authenticated using(owner_id=(select auth.uid()) and deleted_at is null);
create policy own_revisions on public.scenario_revisions for select to authenticated using(exists(select 1 from public.scenarios s where s.id=scenario_id and s.owner_id=(select auth.uid()) and s.deleted_at is null));
create policy own_interventions on public.interventions for select to authenticated using(exists(select 1 from public.scenario_revisions r join public.scenarios s on s.id=r.scenario_id where r.id=revision_id and s.owner_id=(select auth.uid()) and s.deleted_at is null));
create policy own_runs on public.simulation_runs for select to authenticated using(exists(select 1 from public.scenario_revisions r join public.scenarios s on s.id=r.scenario_id where r.id=revision_id and s.owner_id=(select auth.uid()) and s.deleted_at is null));
create policy own_artifacts on public.run_artifacts for select to authenticated using(exists(select 1 from public.simulation_runs r join public.scenario_revisions v on v.id=r.revision_id join public.scenarios s on s.id=v.scenario_id where r.id=run_id and s.owner_id=(select auth.uid()) and s.deleted_at is null));
create policy own_reports on public.reports for select to authenticated using(owner_id=(select auth.uid()));

create function private.check_input(p_input jsonb) returns void language plpgsql set search_path='' as $$
declare item jsonb; point jsonb; points integer:=0; w integer; s integer; h integer;
begin
  if jsonb_typeof(p_input)<>'object' or coalesce(p_input->>'waterLevelMm','') !~ '^-?[0-9]+$' or coalesce(p_input->>'subsidenceMm','') !~ '^[0-9]+$' then raise exception 'INVALID_INPUT'; end if;
  w:=(p_input->>'waterLevelMm')::integer; s:=(p_input->>'subsidenceMm')::integer;
  if w < -1000 or w > 5000 or s < 0 or s > 2000 or w%10<>0 or s%10<>0 then raise exception 'INVALID_PARAMETERS'; end if;
  if jsonb_typeof(p_input->'interventions') is distinct from 'array' or jsonb_array_length(p_input->'interventions')>20 then raise exception 'INVALID_INTERVENTIONS'; end if;
  for item in select value from jsonb_array_elements(p_input->'interventions') loop
    if coalesce(item->>'kind','') not in ('levee','raise_area') or coalesce(item->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or length(trim(coalesce(item->>'name',''))) not between 3 and 80 or jsonb_typeof(item->'enabled') is distinct from 'boolean' then raise exception 'INVALID_INTERVENTION'; end if;
    if coalesce(item->>'heightMm','') !~ '^[0-9]+$' then raise exception 'INVALID_HEIGHT'; end if;
    h:=(item->>'heightMm')::integer;
    if h%10<>0 or h<0 or (item->>'kind'='levee' and h>10000) or (item->>'kind'='raise_area' and (h<10 or h>3000)) then raise exception 'INVALID_HEIGHT'; end if;
    if jsonb_typeof(item->'coordinates') is distinct from 'array' or jsonb_array_length(item->'coordinates') < (case when item->>'kind'='levee' then 2 else 3 end) or jsonb_array_length(item->'coordinates') > (case when item->>'kind'='levee' then 100 else 200 end) then raise exception 'INVALID_GEOMETRY'; end if;
    points:=points+jsonb_array_length(item->'coordinates');
    for point in select value from jsonb_array_elements(item->'coordinates') loop
      if jsonb_typeof(point)<>'array' or jsonb_array_length(point)<>2 or jsonb_typeof(point->0)<>'number' or jsonb_typeof(point->1)<>'number' then raise exception 'INVALID_COORDINATES'; end if;
      if (point->>0)::numeric<0 or (point->>0)::numeric>320 or (point->>1)::numeric<0 or (point->>1)::numeric>240 then raise exception 'OUTSIDE_DOMAIN'; end if;
    end loop;
  end loop;
  if points>2000 then raise exception 'TOO_MANY_VERTICES'; end if;
end; $$;

create function public.save_scenario_revision(p_client_id uuid,p_name text,p_description text,p_input jsonb,p_expected_version integer,p_idempotency_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); existing public.scenarios; latest public.scenario_revisions; rev public.scenario_revisions; item jsonb; idem public.idempotency_records; payload_hash text; result jsonb;
begin
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then raise exception 'EMAIL_VERIFICATION_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,29112026));
  if length(trim(p_name)) not between 3 and 80 or length(coalesce(p_description,''))>1000 or p_idempotency_key is null then raise exception 'INVALID_METADATA'; end if;
  perform private.check_input(p_input);
  payload_hash:=encode(extensions.digest(jsonb_build_object('client_id',p_client_id,'name',trim(p_name),'description',p_description,'input',p_input,'expected',p_expected_version)::text,'sha256'),'hex');
  select * into idem from public.idempotency_records where owner_id=actor and endpoint='save_scenario' and idempotency_key=p_idempotency_key;
  if found then if idem.payload_sha256<>payload_hash then raise exception 'IDEMPOTENCY_CONFLICT'; end if; return idem.response; end if;
  if (select count(*) from public.idempotency_records where owner_id=actor and endpoint='save_scenario' and created_at>now()-interval '1 minute')>=30 then raise exception 'RATE_LIMITED'; end if;
  select * into existing from public.scenarios where owner_id=actor and client_id=p_client_id and deleted_at is null for update;
  if found then
    if p_expected_version is null or p_expected_version<>existing.version then raise exception 'REVISION_CONFLICT'; end if;
    if existing.latest_revision_no>=20 then raise exception 'revision_limit'; end if;
    update public.scenarios set name=trim(p_name),description=coalesce(p_description,''),version=version+1,latest_revision_no=latest_revision_no+1,updated_at=now() where id=existing.id returning * into existing;
  else
    if (select count(*) from public.scenarios where owner_id=actor and deleted_at is null)>=50 then raise exception 'scenario_limit'; end if;
    insert into public.scenarios(owner_id,client_id,name,description) values(actor,p_client_id,trim(p_name),coalesce(p_description,'')) returning * into existing;
  end if;
  insert into public.scenario_revisions(scenario_id,revision_no,dataset_version_id,input) values(existing.id,existing.latest_revision_no,'d7d97200-84e4-4d8b-9919-32c2400d1001',p_input) returning * into rev;
  for item in select value from jsonb_array_elements(p_input->'interventions') loop
    insert into public.interventions(revision_id,client_id,kind,name,geometry_local,height_mm,enabled) values(rev.id,(item->>'id')::uuid,item->>'kind',item->>'name',item->'coordinates',(item->>'heightMm')::integer,(item->>'enabled')::boolean);
  end loop;
  result:=jsonb_build_object('scenario_id',existing.id,'revision_id',rev.id,'revision_no',rev.revision_no,'version',existing.version);
  insert into public.idempotency_records(owner_id,endpoint,idempotency_key,payload_sha256,response,state) values(actor,'save_scenario',p_idempotency_key,payload_hash,result,'complete');
  return result;
end; $$;
revoke all on function public.save_scenario_revision(uuid,text,text,jsonb,integer,uuid) from public,anon;
grant execute on function public.save_scenario_revision(uuid,text,text,jsonb,integer,uuid) to authenticated;

create function public.load_own_scenarios() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.client_id,'name',s.name,'description',s.description,'revision',r.revision_no,'input',r.input,'run',run.output,'createdAt',s.created_at,'updatedAt',s.updated_at) order by s.updated_at desc),'[]'::jsonb)
 from public.scenarios s join public.scenario_revisions r on r.scenario_id=s.id and r.revision_no=s.latest_revision_no
 left join lateral(select output from public.simulation_runs x where x.revision_id=r.id and x.status='succeeded' order by completed_at desc limit 1) run on true
 where s.owner_id=auth.uid() and s.deleted_at is null;
$$;
revoke all on function public.load_own_scenarios() from public,anon;
grant execute on function public.load_own_scenarios() to authenticated;

create function private.prevent_revision_updates() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'IMMUTABLE_SNAPSHOT'; end; $$;
create trigger revisions_immutable before update on public.scenario_revisions for each row execute function private.prevent_revision_updates();
create trigger interventions_immutable before update on public.interventions for each row execute function private.prevent_revision_updates();

create function private.protect_published_dataset() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status in ('published','deprecated') and ((to_jsonb(new)-'status') is distinct from (to_jsonb(old)-'status') or new.status not in ('published','deprecated') or (old.status='deprecated' and new.status<>'deprecated')) then raise exception 'IMMUTABLE_PUBLISHED_DATASET'; end if;
 return new;
end; $$;
create trigger datasets_immutable before update on public.dataset_versions for each row execute function private.protect_published_dataset();

-- Exports are local by default. Future cloud artifacts stay in a private bucket.
insert into storage.buckets(id,name,public) values('terra-private','terra-private',false) on conflict(id) do nothing;
-- There are intentionally no anon/authenticated write policies on this bucket.
-- Only the authenticated Edge Function's server-only service client may write.
