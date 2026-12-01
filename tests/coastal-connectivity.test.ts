import {test} from 'node:test';import assert from 'node:assert/strict';
import {simulate,createRun,ALGORITHM_VERSION,UNKNOWN_DEPTH} from '../src/lib/simulation/engine';
import {floodTransition,floodFrame,settledFlood,fractionContains} from '../src/lib/flood-front';
import {floodVolume} from '../src/lib/flood-volume';import {leveeWaterContacts} from '../src/lib/levee-contact';
import type {Dataset,Intervention} from '../src/lib/types';
const data:Dataset={id:'coastal',name:'Coastal inlet fixture',version:'1',mode:'synthetic',crs:'LOCAL',verticalDatum:'LOCAL_DEMO_ZERO',width:5,height:6,cellSizeM:10,assets:[],bathymetryAvailable:false,
  domain:[1,2,2,2,1,1,2,2,2,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  elevations:Array.from({length:30},(_,i)=>i%5===0||i%5===4?6000:i<15?0:500)};
const input={waterLevelMm:3000,subsidenceMm:0,interventions:[] as Intervention[]};
const wall:Intervention={id:'wall',name:'Inlet seawall',kind:'levee',heightMm:4000,enabled:true,coordinates:[[10,15],[40,15]]};
test('a complete offshore wall blocks the external sea instead of seeding water behind it',()=>{
 const open=simulate(data,input),closed=simulate(data,{...input,interventions:[wall]});
 assert.ok(open.metrics.inundatedCells>0);assert.equal(closed.metrics.inundatedCells,0);
 assert.equal(open.waterSurfaceMm![12],3000);assert.equal(closed.waterSurfaceMm![12],0);
 assert.equal(closed.mask[12],3,'Retained marine water is not a drained lagoon.');
 assert.equal(closed.flowDistance![12],-1);assert.equal(closed.waterSurfaceMm![22],UNKNOWN_DEPTH);
});
test('open ends route water around the wall, while crest equality blocks and overtopping passes',()=>{
 const gap=simulate(data,{...input,interventions:[{...wall,coordinates:[[10,15],[29,15]]}]});
 assert.ok(gap.metrics.inundatedCells>0);
 const path:number[]=[];let at=22;while(at>=0){path.push(at);at=gap.flowParent![at];}
 assert.ok(path.includes(8),'The route must use the eastern gap.');assert.ok(!path.includes(6)&&!path.includes(7));
 assert.equal(simulate(data,{...input,waterLevelMm:4000,interventions:[wall]}).metrics.inundatedCells,0);
 assert.ok(simulate(data,{...input,waterLevelMm:4010,interventions:[wall]}).metrics.inundatedCells>0);
});
test('no-data and diagonal paths do not create a hidden source behind a seawall',()=>{
 const gap={...wall,coordinates:[[10,15],[29,15]] as [number,number][]};
 const unknown={...data,domain:data.domain.map((d,i)=>i===8?3:d)};
 assert.equal(simulate(unknown,{...input,interventions:[gap]}).metrics.inundatedCells,0);
});
test('the transient flood volume travels from sea to land and remains closed at its leading edge',()=>{
 const base=simulate(data,{...input,waterLevelMm:0}),target=simulate(data,input),start=settledFlood(data,base,0),end=settledFlood(data,target,3000),plan=floodTransition(start,end,100);
 let previous=0;let foundPartial=false;
 for(let time=100;time<1900;time+=35){const frame=floodFrame(plan,time),wet=frame.fractions.filter((f,i)=>data.domain[i]===1&&f>0).length;
  assert.ok(wet>=previous);previous=wet;
  for(let i=0;i<30;i++)if(data.domain[i]===1&&frame.fractions[i]>0&&start.fractions[i]===0){
    const parent=frame.parents[i];assert.ok(parent>=0);assert.ok(frame.fractions[parent]>=.99999,'An upstream cell must fill before its child.');
    assert.equal(frame.levels[i],3000,'New land water arrives laterally at its surface level.');
    if(frame.fractions[i]<1){foundPartial=true;const volume=floodVolume(data,target.mask,target.effectiveElevation,true,[],true,frame);
      assert.ok(volume.face.includes(1));assert.equal(volume.surface.length,volume.ground.length);
    }
  }
 }
 assert.ok(foundPartial);assert.deepEqual(floodFrame(plan,1900),end);assert.deepEqual(floodFrame(plan,100,true),end);
 assert.equal(fractionContains(data,start,25,45),false);assert.equal(fractionContains(data,end,25,45),true);
 const half=floodFrame(plan,1000),retarget=floodTransition(half,start,1000);assert.deepEqual(floodFrame(retarget,1000).fractions,half.fractions);
});
test('seawall contact water reaches its face without filling the protected marine side',()=>{
 const result=simulate(data,{...input,interventions:[wall]});
 const contacts=leveeWaterContacts(data,result.mask,result.effectiveElevation,[wall],3000,result.waterSurfaceMm);
 assert.ok(contacts.length>0);assert.ok(contacts.every(p=>p.groundM===-2&&p.polygon.every(point=>point[1]<15)));
});
test('the upgraded connectivity has explicit provenance and ocean levels affect its checksum',async()=>{
 const open=await createRun(data,input),closed=await createRun(data,{...input,interventions:[wall]});
 assert.equal(open.algorithmVersion,ALGORITHM_VERSION);assert.equal(ALGORITHM_VERSION,'connected-static-v2');assert.notEqual(open.inputHash,closed.inputHash);assert.notEqual(open.resultChecksum,closed.resultChecksum);
});
