import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO, BASELINE_INPUT, demoLevee } from '../src/lib/dataset';
import { createRun } from '../src/lib/simulation/engine';
import { protectionPriorities } from '../src/lib/priorities';

test('priority sectors partition actual area and buildings without duplicate counts', async () => {
  const run=await createRun(DEMO,BASELINE_INPUT),zones=protectionPriorities(DEMO,run);
  assert.equal(zones.length,6);
  assert.equal(zones.reduce((n,z)=>n+z.floodedM2,0),run.metrics.areaInundatedM2);
  assert.equal(zones.reduce((n,z)=>n+z.validM2,0),run.metrics.areaValidM2);
  assert.equal(zones.reduce((n,z)=>n+z.totalBuildings,0),40);
  assert.equal(zones.reduce((n,z)=>n+z.exposedBuildings,0),run.metrics.exposedBuildings);
  assert.equal(zones.reduce((n,z)=>n+z.exposedFacilities,0),run.metrics.exposedFacilities);
  assert.equal(zones.reduce((n,z)=>n+z.unknownM2,0),200);
  assert.ok(zones.every(z=>Number.isFinite(z.score)&&z.score>=0&&z.score<=100));
  assert.ok(zones.slice(1).every((z,i)=>z.score<=zones[i].score));
});
test('dry scenario gives zero screening scores, not a safety classification', async()=>{
  const zones=protectionPriorities(DEMO,await createRun(DEMO,{...BASELINE_INPUT,waterLevelMm:-1000}));
  assert.ok(zones.every(z=>z.score===0&&z.level==='observe'&&z.focusAssetId===null));
});
test('NoData remains unknown when an entire sector has no observed ground',async()=>{
  const dataset=structuredClone(DEMO);
  for(let i=0;i<dataset.domain.length;i++)if(i%32<11&&Math.floor(i/32)<12&&dataset.domain[i]===1)dataset.domain[i]=3;
  const zones=protectionPriorities(dataset,await createRun(dataset,BASELINE_INPUT));
  const west=zones.find(z=>z.id==='zone-0-0')!;
  assert.equal(west.level,'unknown');assert.equal(west.validM2,0);assert.ok(west.unknownM2>0);assert.ok(west.unknownAssets>0);
});
test('nonnegative barrier cannot increase screening scores at unchanged parameters',async()=>{
  const a=protectionPriorities(DEMO,await createRun(DEMO,BASELINE_INPUT));
  const b=protectionPriorities(DEMO,await createRun(DEMO,{...BASELINE_INPUT,interventions:[demoLevee()]}));
  assert.ok(b.every(z=>z.score<=a.find(previous=>previous.id===z.id)!.score));
});
