import { access, readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const routes=['','auth','compare','impact','methodology','mitigation','preparedness','reports','scenarios','simulation','sources','twin','workspace'];
for(const route of routes)await access(join('out',route,'index.html'));
await access('out/404.html');await access('out/_headers');
const manifest=JSON.parse(await readFile('out/models/terra/manifest.json','utf8'));
assert.equal(manifest.assets.length,18,'Expected all 18 modular Blender assets.');
for(const asset of manifest.assets){const path=join('out',asset.url.replace(/^\//,''));assert.equal((await stat(path)).size,asset.bytes,`Model size differs: ${asset.id}`);}
const settlement=JSON.parse(await readFile('out/models/eretan/settlement-manifest.json','utf8'));
assert.equal((await stat('out/models/eretan/settlement-v1.glb')).size,settlement.bytes,'Blender settlement export size differs.');
assert.equal(createHash('sha256').update(await readFile('out/models/eretan/settlement-v1.glb')).digest('hex'),settlement.sha256,'Blender settlement checksum differs.');
assert.ok(settlement.meshes.length===2&&settlement.meshes.reduce((sum,mesh)=>sum+mesh.triangles,0)<90000,'Settlement exceeds the low-poly draw budget.');
const dataset=JSON.parse(await readFile('out/data/manifest.json','utf8'));
assert.equal(settlement.datasetChecksum,dataset.checksum,'Blender geometry refers to another dataset.');
const environment=JSON.parse(await readFile('out/models/eretan-world/manifest.json','utf8'));
assert.equal(environment.datasetChecksum,dataset.checksum,'Coastal world refers to another dataset.');
assert.equal(environment.models.length,4);
for(const model of environment.models){const content=await readFile(join('out',model.url));assert.equal(content.length,model.bytes);assert.equal(createHash('sha256').update(content).digest('hex'),model.sha256);}
await access('out/models/eretan-world/source.json');await access('out/models/eretan-world/layout.json');await access('out/models/eretan-world/LICENSE.md');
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
