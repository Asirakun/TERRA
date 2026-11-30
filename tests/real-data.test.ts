import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import proj4 from 'proj4';
import { ACTIVE_DATASET as data, ACTIVE_BASELINE_INPUT as baseline, DEMO, datasetById, regionLevee } from '../src/lib/dataset';
import { createRealBuildings, clipSegment } from '../src/lib/real-scene';
import { pickedAssetId } from '../src/lib/scene-batches';
import { pointInPolygon, simulate, sha256 } from '../src/lib/simulation/engine';
import { inputSchema, parseImport } from '../src/lib/storage';

test('published Eretan geometry, CRS, attribution and checksum match the active immutable dataset', async () => {
  const published=JSON.parse(await readFile('public/data/eretan/dataset.json','utf8'));
  const manifest=JSON.parse(await readFile('public/data/manifest.json','utf8'));
  assert.deepEqual(published,data); assert.equal(await sha256(data),manifest.checksum);
  assert.equal(data.mode,'real'); assert.equal(data.crs,'EPSG:32749'); assert.equal(data.cellSizeM,30);
  assert.equal(data.terrainKind,'DSM'); assert.equal(data.bathymetryAvailable,false);
  assert.equal(data.assets.length,1527); assert.equal(data.roads?.length,42);
  assert.equal(data.elevations.length,data.width*data.height);
  assert.ok(data.sources?.some(s=>s.license==='ODbL-1.0'&&s.attribution.includes('OpenStreetMap')));
  for(const asset of data.assets){
    assert.ok(asset.footprint&&asset.footprint.length>=3); assert.ok(asset.source?.url.startsWith('https://www.openstreetmap.org/way/'));
    const [east,north]=proj4('EPSG:4326',data.crs,[asset.longitude!,asset.latitude!]);
    assert.ok(Math.abs(east-data.georeference!.originEasting-asset.x)<.03);
    assert.ok(Math.abs(data.georeference!.originNorthing-north-asset.y)<.03);
    assert.equal(asset.heightM,null); assert.equal(asset.heightStatus,'unavailable');
  }
});

test('real water inputs require EGM2008; missing datum and unmatched station datum fail closed',()=>{
  assert.doesNotThrow(()=>simulate(data,baseline));
  for(const waterDatum of [undefined,'LOCAL_DEMO_ZERO','BMKG_MSL']){
    assert.throws(()=>simulate(data,{...baseline,waterDatum}),/datum/i);
    assert.equal(inputSchema.safeParse({...baseline,waterDatum}).success,false);
  }
  assert.equal(inputSchema.safeParse({...baseline,interventions:[regionLevee()]}).success,true);
});

test('scenario results retain unknown coastal assets and compare mitigations at equal water levels',()=>{
  const high=simulate(data,{...baseline,waterLevelMm:3000});
  const protectedRun=simulate(data,{...baseline,waterLevelMm:3000,interventions:[regionLevee()]});
  assert.equal(high.metrics.exposedBuildings,228); assert.equal(high.metrics.areaInundatedM2,236700);
  assert.equal(high.metrics.unknownAssets,3); assert.equal(protectedRun.metrics.unknownAssets,3);
  assert.equal(protectedRun.metrics.exposedBuildings,14); assert.equal(protectedRun.metrics.areaInundatedM2,31500);
  assert.ok(high.exposure.every(item=>item.status!=='unknown'||item.depthMm===null));
});

test('two merged Blender building meshes retain every source ID, ridge height and roof picking',async()=>{
  const bytes=await readFile('public/models/eretan/settlement-v1.glb');
  const source=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
  const scene=createRealBuildings(data,data.elevations,source); scene.group.updateMatrixWorld(true);
  assert.equal(scene.group.children.length,2);
  const ids=new Set(scene.group.children.flatMap(mesh=>mesh.userData.assetIdsByFace));
  assert.equal(ids.size,data.assets.length);
  const asset=data.assets.find(a=>a.x>200&&a.x<700&&a.y>300&&a.y<600&&pointInPolygon([a.x,a.y],a.footprint!))!;
  const hit=new THREE.Raycaster(new THREE.Vector3(asset.x-480,100,asset.y-360),new THREE.Vector3(0,-1,0)).intersectObject(scene.group,true)[0];
  assert.equal(pickedAssetId(hit),asset.id); assert.ok(scene.roofs.get(asset.id)!>0);
  for(const a of data.assets){
    const cells=[[a.x,a.y],...a.footprint!].map(([x,y])=>Math.min(data.height-1,Math.max(0,Math.floor(y/30)))*data.width+Math.min(data.width-1,Math.max(0,Math.floor(x/30))));
    const peak=Math.max(...cells.map(i=>data.elevations[i]/1000))+(a.heightM??a.visualHeightM??3);
    assert.ok(Math.abs(scene.roofs.get(a.id)!-peak)<.002,`Roof height mismatch: ${a.source!.featureId}`);
  }
  const lowered=createRealBuildings(data,data.elevations.map(v=>v-500),source);
  for(const a of data.assets)assert.ok(Math.abs(scene.roofs.get(a.id)!-lowered.roofs.get(a.id)!-.5)<.002);
  const geographic=createRealBuildings(data,data.elevations,source,()=>4);
  for(const a of data.assets)assert.ok(Math.abs(geographic.roofs.get(a.id)!-4-(a.heightM??a.visualHeightM??3))<.002,'Smooth terrain must preserve illustrative building height.');
  for(const child of geographic.group.children){const mesh=child as THREE.Mesh;mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
  for(const child of lowered.group.children){const mesh=child as THREE.Mesh;mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
  for(const child of scene.group.children){const mesh=child as THREE.Mesh;mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
});

test('source roads clip correctly at the real study boundary',()=>{
  assert.deepEqual(clipSegment([-10,360],[970,360],960,720),[[0,360],[960,360]]);
  assert.equal(clipSegment([-5,0],[-5,720],960,720),null);
});

test('legacy synthetic snapshots stay resolvable but cannot be imported into the real workspace',()=>{
  assert.equal(datasetById(DEMO.id)?.mode,'synthetic'); assert.equal(datasetById(data.id),data);
  assert.equal(datasetById('unknown'),null);
  const packet={schemaVersion:'terra-inputs-v1',name:'Uji Eretan',datasetId:data.id,datasetVersion:data.version,input:baseline};
  assert.deepEqual(parseImport(JSON.stringify(packet)).input,baseline);
  assert.throws(()=>parseImport(JSON.stringify({...packet,datasetId:DEMO.id,datasetVersion:DEMO.version})),/dataset/i);
});
