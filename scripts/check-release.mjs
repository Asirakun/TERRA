import { access, readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const routes=['','auth','compare','impact','methodology','mitigation','preparedness','reports','scenarios','simulation','sources','twin','workspace'];
for(const route of routes)await access(join('out',route,'index.html'));
await access('out/404.html');await access('out/_headers');
const manifest=JSON.parse(await readFile('out/models/terra/manifest.json','utf8'));
assert.equal(manifest.assets.length,18,'Expected all 18 modular Blender assets.');
for(const asset of manifest.assets){const path=join('out',asset.url.replace(/^\//,''));assert.equal((await stat(path)).size,asset.bytes,`Model size differs: ${asset.id}`);}
let files=0,total=0;
async function inspect(directory){
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const path=join(directory,entry.name);
    if(entry.name.startsWith('.env')||/^(service-account|credentials)\.json$/i.test(entry.name))throw new Error(`Private configuration found in export: ${entry.name}`);
    if(entry.isDirectory())await inspect(path);else{files++;total+=(await stat(path)).size;}
  }
}
await inspect('out');
console.log(`Static export ready: ${routes.length} routes, ${manifest.assets.length} Blender modules, ${files} files, ${(total/1024/1024).toFixed(2)} MiB. Netlify security headers included.`);
