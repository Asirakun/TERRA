import test from 'node:test';
import assert from 'node:assert/strict';
import { floodVolume, alertElevation } from '../src/lib/flood-volume';
import type { Dataset } from '../src/lib/types';

function dataset(domain: number[], elevations: number[]): Dataset { return {id:'volume-fixture',name:'Volume fixture',version:'1',mode:'synthetic',crs:'LOCAL',verticalDatum:'LOCAL',width:domain.length,height:1,cellSizeM:10,domain,elevations,assets:[]}; }
test('single flooded cell has a closed top, bottom, and four sides anchored to ground',()=>{
  const data=floodVolume(dataset([1],[300]),[2],[300]);
  assert.equal(data.positions.length/3,36);assert.equal(data.wetCells,1);
  assert.equal(data.face.filter(face=>face===0).length,6);assert.equal(data.face.filter(face=>face===1).length,24);assert.equal(data.face.filter(face=>face===2).length,6);
  assert.ok(data.ground.every(y=>Math.abs(y-.3)<1e-8));assert.equal(data.top.filter(top=>top===1).length,18);
});
test('adjacent cells share their interior but preserve vertical bed steps',()=>{
  const flat=floodVolume(dataset([1,1],[100,100]),[2,2],[100,100]);
  const step=floodVolume(dataset([1,1],[100,400]),[2,2],[100,400]);
  assert.equal(flat.positions.length/3,60);assert.equal(step.positions.length/3,66);
  assert.ok(step.ground.includes(.1)&&step.ground.includes(.4));
});

test('a refined surface aligns with the terrain grid and keeps its boundary closed',()=>{
  const data=floodVolume(dataset([1],[300]),[2],[300],true,[],true,undefined,0,[],5);
  assert.equal(data.face.filter(face=>face===0).length,24);
  assert.equal(data.face.filter(face=>face===2).length,24);
  assert.equal(data.face.filter(face=>face===1).length,48);
  for(let i=0;i<data.positions.length;i+=3){assert.equal(Math.abs(data.positions[i]%5),0);assert.equal(Math.abs(data.positions[i+2]%5),0);}
});
test('dry and unknown cells do not create water volume; ocean bed uses actual elevation',()=>{
  const data=floodVolume(dataset([2,1,3],[-900,300,300]),[3,1,4],[-900,300,300]);
  assert.equal(data.wetCells,1);assert.ok(data.ground.every(y=>y===-.9));
  assert.equal(floodVolume(dataset([2,1],[-900,300]),[3,2],[-900,300],false).wetCells,1);
});
test('red alert remains above both the roof and the water when a house is submerged',()=>{
  assert.equal(alertElevation(.2,3.5,.75),4.9);
  assert.equal(alertElevation(.2,3.5,5),6.2);
});
