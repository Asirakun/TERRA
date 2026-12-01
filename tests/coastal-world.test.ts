import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';import * as THREE from 'three';
import {ACTIVE_DATASET as data,ACTIVE_BASELINE_INPUT as baseline} from '../src/lib/dataset';
import {shoreDistance,worldHeight,worldMeshSample,utilityWireGeometry,type CoastalWorldSource,type WorldLayout} from '../src/lib/coastal-world';
import {simulate} from '../src/lib/simulation/engine';import {floodVolume} from '../src/lib/flood-volume';import {createRealRoadGeometry} from '../src/lib/real-roads';
const source=JSON.parse(readFileSync('public/models/eretan-world/source.json','utf8')) as CoastalWorldSource;
const layout=JSON.parse(readFileSync('public/models/eretan-world/layout.json','utf8')) as WorldLayout;
const manifest=JSON.parse(readFileSync('public/models/eretan-world/manifest.json','utf8'));
const height=(x:number,y:number)=>worldHeight(source,data,data.elevations,x,y);
test('coast and analytical data retain source coordinates; decorative details carry explicit provenance',()=>{
  assert.equal(source.datasetId,data.id);assert.equal(source.crs,data.crs);assert.equal(source.verticalDatum,data.verticalDatum);
  assert.equal(source.datasetChecksum,JSON.parse(readFileSync('public/data/manifest.json','utf8')).checksum);
  assert.equal(source.coastline.featureId,'way/231992630');assert.equal(source.coastline.version,30);assert.equal(source.coastline.points.length,860);
  assert.ok(shoreDistance(source,450,50)<0);assert.ok(shoreDistance(source,450,650)>0);
  assert.equal(layout.placements.filter(p=>p.kind!=='pole').length,230);assert.equal(layout.placements.filter(p=>p.kind==='pole').length,81);
  for(const p of layout.placements){assert.equal(p.provenance,'illustrative');assert.ok(shoreDistance(source,p.x,p.y)>0);assert.ok(Number.isFinite(height(p.x,p.y)));}
});
test('actual Blender terrain exports a smooth shoreline mesh matching the runtime surface',async()=>{
  for(const model of manifest.models){
    const bytes=readFileSync(`public${model.url}`);assert.equal(bytes.length,model.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),model.sha256);
    const loaded=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
    loaded.updateMatrixWorld(true);let triangles=0;
    loaded.traverse(o=>{if(o instanceof THREE.Mesh){triangles+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3;if(model.id==='terrain'){
      const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld),p=geometry.getAttribute('position');assert.ok(geometry.getAttribute('_shore'));
      for(let i=0;i<p.count;i+=19)assert.ok(Math.abs(p.getY(i)-height(p.getX(i)+480,p.getZ(i)+360))<.003);
      const ids=geometry.index!,shore=geometry.getAttribute('_shore');
      for(let i=0;i<ids.count;i+=237){const corners=[ids.getX(i),ids.getX(i+1),ids.getX(i+2)],x=corners.reduce((n,j)=>n+p.getX(j)+480,0)/3,y=corners.reduce((n,j)=>n+p.getZ(j)+360,0)/3;if(x<0||y<0||x>960||y>720)continue;
        const sampled=worldMeshSample(source,data,data.elevations,x,y);
        assert.ok(Math.abs(sampled[0]-corners.reduce((n,j)=>n+p.getY(j),0)/3)<.003,'Water clipping must sample the rendered triangle, including between vertices.');
        assert.ok(Math.abs(sampled[1]-corners.reduce((n,j)=>n+shore.getX(j),0)/3)<.003);
      }
      assert.ok(p.count<40000);geometry.dispose();
    }}});assert.equal(triangles,model.triangles);
  }
  assert.ok(height(450,440)!==height(451,440),'Terrain must interpolate between source samples.');
});
test('sagging cables stay attached to poles and continuous roads follow the smooth ground',()=>{
  const wires=utilityWireGeometry(layout,height,960,720),p=wires.getAttribute('position');assert.equal(p.count,layout.wires.length*2*8*2);
  const a=layout.wires[0][0];assert.ok(Math.abs(p.getY(0)-(height(a[0],a[1])+8.56))<.001);
  const roads=createRealRoadGeometry(data,data.elevations,height),r=roads.geometry.getAttribute('position');
  for(let i=0;i<r.count;i++){const ground=height(r.getX(i)+480,r.getZ(i)+360);assert.ok(r.getY(i)>=ground+.04,'Roads must stay above the terrain.');}
  wires.dispose();roads.geometry.dispose();
});
test('separate decorative ocean does not alter land flood connectivity or metrics',()=>{
  const run=simulate(data,{...baseline,waterLevelMm:3000});const land=floodVolume(data,run.mask,run.effectiveElevation,true,[],false);
  assert.equal(land.wetCells,run.mask.filter((m,i)=>m===2&&data.domain[i]===1).length);
  assert.equal(run.metrics.exposedBuildings,228);assert.equal(run.metrics.areaInundatedM2,236700);
  assert.deepEqual(data.elevations,JSON.parse(readFileSync('public/data/eretan/dataset.json','utf8')).elevations);
});
