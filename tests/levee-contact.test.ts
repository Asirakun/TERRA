import test from 'node:test';
import assert from 'node:assert/strict';
import { leveeWaterContacts, leveeBaseElevation, LEVEE_BASE_HALF_WIDTH } from '../src/lib/levee-contact';
import { floodVolume } from '../src/lib/flood-volume';
import { simulate } from '../src/lib/simulation/engine';
import type { Dataset, Intervention } from '../src/lib/types';

const dataset:Dataset={id:'levee-contact',name:'Contact fixture',version:'1',mode:'synthetic',crs:'LOCAL',verticalDatum:'LOCAL_DEMO_ZERO',width:3,height:4,cellSizeM:10,domain:[2,2,2,1,1,1,1,1,1,1,1,1],elevations:[-900,-900,-900,100,100,100,100,100,100,100,100,100],assets:[]};
const levee:Intervention={id:'levee',name:'Tanggul uji',kind:'levee',enabled:true,heightMm:2000,coordinates:[[0,20],[30,20]]};

test('water crosses the coarse blocked half-cell up to the actual sloping wall; protected side stays dry',()=>{
  const result=simulate(dataset,{waterLevelMm:750,subsidenceMm:0,interventions:[levee]}),mask=[...result.mask];
  const contacts=leveeWaterContacts(dataset,result.mask,result.effectiveElevation,[levee],750);
  assert.deepEqual(contacts.map(p=>p.cell),[3,4,5]);
  const wallFace=20-(LEVEE_BASE_HALF_WIDTH-(LEVEE_BASE_HALF_WIDTH-.8*.85)*(.75-.1)/(2-.1));
  for(const patch of contacts){
    assert.equal(Math.min(...patch.polygon.map(p=>p[1])),10);
    assert.ok(Math.abs(Math.max(...patch.polygon.map(p=>p[1]))-wallFace)<1e-8);
    assert.ok(patch.polygon.every(p=>p[1]<20));
  }
  assert.deepEqual(result.mask,mask);assert.equal(result.metrics.areaInundatedM2,0);
});

test('disabled, overtopped, high ground and NoData do not receive spurious water patches',()=>{
  const result=simulate(dataset,{waterLevelMm:750,subsidenceMm:0,interventions:[levee]});
  assert.deepEqual(leveeWaterContacts(dataset,result.mask,result.effectiveElevation,[{...levee,enabled:false}],750),[]);
  assert.deepEqual(leveeWaterContacts(dataset,result.mask,result.effectiveElevation,[levee],2010),[]);
  const raised=result.effectiveElevation.map((z,i)=>i>=3?800:z);
  assert.deepEqual(leveeWaterContacts(dataset,result.mask,raised,[levee],750),[]);
  const noData={...dataset,domain:dataset.domain.map((d,i)=>i===4?3:d)};
  const contacts=leveeWaterContacts(noData,result.mask,result.effectiveElevation,[levee],750);
  assert.ok(contacts.length>0);assert.ok(contacts.every(p=>p.cell!==4&&p.polygon.every(point=>point.every(Number.isFinite))));
});

test('levee foot uses the lower side of a terrain step rather than floating over it',()=>{
  const elevations=dataset.elevations.map((z,i)=>i>=6?1500:z);
  assert.equal(leveeBaseElevation(dataset,elevations,[0,20],[10,20]),.1);
});

test('contact water is a closed volume and does not increase analytical wet-cell counts',()=>{
  const result=simulate(dataset,{waterLevelMm:750,subsidenceMm:0,interventions:[levee]});
  const contacts=leveeWaterContacts(dataset,result.mask,result.effectiveElevation,[levee],750);
  const original=floodVolume(dataset,result.mask,result.effectiveElevation),withContacts=floodVolume(dataset,result.mask,result.effectiveElevation,true,contacts);
  assert.equal(withContacts.wetCells,original.wetCells);assert.equal(withContacts.contactPatches,3);
  assert.equal(withContacts.positions.length-original.positions.length,3*36*3);
  assert.ok(withContacts.ground.slice(original.ground.length).every(y=>y===.1));
  const hidden=floodVolume(dataset,result.mask,result.effectiveElevation,false,contacts);
  assert.equal(hidden.contactPatches,0);assert.deepEqual(hidden.positions,original.positions);
});
