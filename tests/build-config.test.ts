import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConfiguration } from '../src/lib/build-config';

const token = (role: string) => `header.${Buffer.from(JSON.stringify({role})).toString('base64url')}.signature`;
test('guest builds need no credentials and use Netlify deployment origin',()=>{
  assert.deepEqual(buildConfiguration({URL:'https://terra-example.netlify.app'}),{cloudConfigured:false,siteUrl:'https://terra-example.netlify.app'});
  assert.equal(buildConfiguration({URL:'https://prod.netlify.app',DEPLOY_PRIME_URL:'https://preview.netlify.app'}).siteUrl,'https://preview.netlify.app');
  assert.equal(buildConfiguration({NEXT_PUBLIC_SITE_URL:'https://terra.example',URL:'https://prod.netlify.app'}).siteUrl,'https://terra.example');
});
test('both public key formats work; partial cloud configuration fails',()=>{
  const url={NEXT_PUBLIC_SUPABASE_URL:'https://test-project.supabase.co'};
  assert.equal(buildConfiguration({...url,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testonly'}).cloudConfigured,true);
  assert.equal(buildConfiguration({...url,NEXT_PUBLIC_SUPABASE_ANON_KEY:token('anon')}).cloudConfigured,true);
  assert.throws(()=>buildConfiguration(url),/Configure both/);
  assert.throws(()=>buildConfiguration({NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testonly'}),/Configure both/);
});
test('server credentials are rejected even in the unused legacy variable and are never echoed',()=>{
  for(const key of ['sb_secret_testonly',token('service_role')]){
    try { buildConfiguration({NEXT_PUBLIC_SUPABASE_URL:'https://test-project.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testonly',NEXT_PUBLIC_SUPABASE_ANON_KEY:key});assert.fail('Secret accepted'); }
    catch(error){assert.match((error as Error).message,/Server secret detected/);assert.ok(!(error as Error).message.includes(key));}
  }
});
test('invalid or credential-bearing origins fail before the frontend is built',()=>{
  for(const site of ['file:///C:/private','javascript:alert(1)','https://name:secret@example.com','https://example.com/path','https://example.com?secret=value'])assert.throws(()=>buildConfiguration({NEXT_PUBLIC_SITE_URL:site}),/Site URL/);
  assert.throws(()=>buildConfiguration({NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co/rest/v1',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testonly'}),/project origin/);
});
