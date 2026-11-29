import test from 'node:test';
import assert from 'node:assert/strict';
import { unknownRegions, unknownMaskHeight } from '../src/lib/unknown-area';
import { DEMO, BASELINE_INPUT } from '../src/lib/dataset';
import { simulate } from '../src/lib/simulation/engine';

test('the exclusion annotation identifies both unknown cells without trusting missing elevations', () => {
  const elevations=[...DEMO.elevations];
  elevations[22*32+29]=Number.NaN;elevations[23*32+29]=-2147483648;
  const regions=unknownRegions(DEMO,elevations);
  assert.equal(regions.length,1);assert.equal(regions[0].areaM2,200);
  assert.deepEqual(regions[0].cells,[22*32+29,23*32+29]);
  assert.deepEqual([regions[0].x,regions[0].y],[295,230]);
  assert.ok(Number.isFinite(regions[0].referenceM)&&regions[0].referenceM>1&&regions[0].referenceM<3);
  assert.equal(unknownMaskHeight(regions[0].referenceM,5),5.06);
  assert.ok(unknownMaskHeight(regions[0].referenceM,.75)>regions[0].referenceM);
});

test('unknown regions do not join diagonally and an entirely missing region has a finite visual reference',()=>{
  const dataset={...DEMO,width:2,height:2,domain:[3,1,1,3],elevations:[0,100,200,0]};
  assert.equal(unknownRegions(dataset,dataset.elevations).length,2);
  const missing={...dataset,domain:[3,3,3,3],elevations:[NaN,NaN,NaN,NaN]};
  assert.equal(unknownRegions(missing,missing.elevations)[0].referenceM,0);
});

test('water rise never turns unknown cells into a dry or exposed analytical result',()=>{
  for(const waterLevelMm of [-1000,750,3000,5000]){
    const result=simulate(DEMO,{...BASELINE_INPUT,waterLevelMm});
    assert.equal(result.metrics.areaUnknownM2,200);
    for(const region of unknownRegions(DEMO,result.effectiveElevation))for(const i of region.cells)assert.notEqual(result.mask[i],2);
  }
});
