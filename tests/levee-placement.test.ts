import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {ACTIVE_DATASET as data,ACTIVE_BASELINE_INPUT as baseline} from '../src/lib/dataset';
import {leveeConflicts,assertLeveeClearance,coastalAlignment,LEVEE_FOOT_HALF_WIDTH_M,BUILDING_VISUAL_GAP_M} from '../src/lib/levee-placement';
import {validateIntervention,simulate,interventionCells} from '../src/lib/simulation/engine';
import {leveeBaseElevation} from '../src/lib/levee-contact';
import type {Dataset,Intervention} from '../src/lib/types';
const levee=(coordinates:Intervention['coordinates']):Intervention=>({id:crypto.randomUUID(),name:'Tanggul pengujian',kind:'levee',heightMm:4000,coordinates,enabled:true});
const fixture:Dataset={...data,width:4,height:4,cellSizeM:10,domain:[2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1],elevations:Array(16).fill(100),assets:[{id:'house',name:'Rumah uji',category:'residential',isBuilding:true,isPublicFacility:false,x:20,y:20,heightM:3,footprint:[[16,16],[24,16],[24,24],[16,24]]}]};

test('new levee geometry accepts mapped sea and shoreline, while raised areas and NoData retain restrictions',()=>{
  assert.doesNotThrow(()=>validateIntervention(fixture,levee([[1,5],[39,5]])));
  assert.doesNotThrow(()=>validateIntervention(fixture,levee([[3,5],[3,15]])));
  assert.throws(()=>validateIntervention(fixture,{...levee([[1,1],[39,1],[39,8],[1,8]]),kind:'raise_area',heightMm:500}),/daratan/);
  const unknown={...fixture,domain:fixture.domain.map((d,i)=>i===1?3:d)};
  assert.throws(()=>validateIntervention(unknown,levee([[1,5],[39,5]])),/NoData/);
});
test('clearance checks actual footprints, including crossings whose endpoints are outside',()=>{
  assert.equal(leveeConflicts(fixture,[[2,20],[38,20]])[0]?.assetId,'house');
  assert.equal(leveeConflicts(fixture,[[20,20]])[0]?.assetId,'house');
  assert.equal(leveeConflicts(fixture,[[16,16],[24,16]])[0]?.assetId,'house');
  const required=LEVEE_FOOT_HALF_WIDTH_M+BUILDING_VISUAL_GAP_M;
  assert.equal(leveeConflicts(fixture,[[2,16-required+.01],[38,16-required+.01]]).length,1);
  assert.equal(leveeConflicts(fixture,[[2,16-required-.01],[38,16-required-.01]]).length,0);
  assert.throws(()=>assertLeveeClearance(fixture,levee([[2,20],[38,20]])),/Rumah uji/);
});
test('Eretan shoreline suggestion is within the study area, away from all source houses and actually offshore',()=>{
  const source=JSON.parse(readFileSync('public/models/eretan-world/source.json','utf8'));
  const coordinates=coastalAlignment(data,source.coastline.points),item=levee(coordinates);
  assert.ok(coordinates.length>2);assert.equal(coordinates[0][0],0);assert.equal(coordinates.at(-1)![0],960);
  assert.equal(leveeConflicts(data,coordinates).length,0);assert.doesNotThrow(()=>validateIntervention(data,item));
  assert.ok(interventionCells(data,item).every(i=>data.domain[i]===2));
  assert.ok(coordinates.every(p=>p[1]>=0&&p[1]<=720));
});
test('detached offshore walls never invent flood protection in the existing static model',()=>{
  const clear=simulate(data,{...baseline,waterLevelMm:3000});
  const offshore=simulate(data,{...baseline,waterLevelMm:3000,interventions:[levee([[450,60],[700,60]])]});
  assert.deepEqual(offshore.metrics,clear.metrics);assert.deepEqual(offshore.mask,clear.mask);
  assert.ok(offshore.warnings.some(w=>w.includes('Sel laut tetap menjadi sumber')));
});
test('marine levee foot reaches the illustrative sea bed while keeping the crest absolute',()=>{
  assert.equal(leveeBaseElevation({...fixture,bathymetryAvailable:false},fixture.elevations,[1,5],[9,5]),-2);
  assert.equal(leveeBaseElevation(fixture,fixture.elevations,[1,5],[9,5],()=>-1.75),-1.75);
});
