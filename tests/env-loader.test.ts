import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

test('environment precheck reads local dotenv values before bundling and never echoes a rejected key',()=>{
  const project=process.cwd(),cache=resolve(project,'.npm-cache');mkdirSync(cache,{recursive:true});
  const fixture=mkdtempSync(join(cache,'env-check-'));assert.equal(dirname(fixture),cache);
  const require=createRequire(import.meta.url),loader=pathToFileURL(require.resolve('tsx')).href;
  const environment={...process.env};
  for(const name of Object.keys(environment))if(name.startsWith('NEXT_PUBLIC_')||['URL','DEPLOY_PRIME_URL','NODE_ENV'].includes(name))delete environment[name];
  const check=()=>spawnSync(process.execPath,['--import',loader,join(project,'scripts/check-public-env.ts')],{cwd:fixture,env:environment,encoding:'utf8',timeout:20000});
  try{
    writeFileSync(join(fixture,'.env.local'),'NEXT_PUBLIC_SUPABASE_URL=https://test-project.supabase.co\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_testonly\n');
    const valid=check();assert.equal(valid.status,0,valid.stderr);assert.match(valid.stdout,/Cloud enabled/);
    const rejectedKey='sb_secret_not_a_real_secret_fixture';
    writeFileSync(join(fixture,'.env.local'),`NEXT_PUBLIC_SUPABASE_URL=https://test-project.supabase.co\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${rejectedKey}\n`);
    const invalid=check();assert.equal(invalid.status,1);assert.match(invalid.stderr,/Server secret detected/);assert.ok(!(invalid.stdout+invalid.stderr).includes(rejectedKey));
  }finally{assert.equal(dirname(fixture),cache);rmSync(fixture,{recursive:true,force:true});}
});
