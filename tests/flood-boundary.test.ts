import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {floodBoundaryPatches} from '../src/lib/flood-boundary';
import {floodVolume} from '../src/lib/flood-volume';
import {settledFlood,type FloodFrame} from '../src/lib/flood-front';
import {simulate,pointInPolygon,UNKNOWN_DEPTH} from '../src/lib/simulation/engine';
import {ACTIVE_DATASET as real,ACTIVE_BASELINE_INPUT as baseline} from '../src/lib/dataset';
import {worldHeight,worldMeshSample,shoreDistance,type CoastalWorldSource} from '../src/lib/coastal-world';
import type {Dataset,Point} from '../src/lib/types';

const data:Dataset={id:'mound',name:'Mound fixture',version:'1',mode:'synthetic',crs:'LOCAL',verticalDatum:'LOCAL',width:3,height:3,cellSizeM:10,domain:Array(9).fill(1),elevations:[1000,1000,1000,1000,4000,1000,1000,1000,1000],assets:[]};
const mask=[2,2,2,2,1,2,2,2,2],barriers=Array(9).fill(UNKNOWN_DEPTH);
const frame:FloodFrame={fractions:mask.map(v=>v===2?1:0),levels:mask.map(v=>v===2?3000:UNKNOWN_DEPTH),parents:Array(9).fill(-1),distances:Array(9).fill(0),progress:1};
const mound=(x:number,y:number)=>4-.6*Math.max(Math.abs(x-15),Math.abs(y-15));

test('water follows the low edges of a surrounded mound while its high summit stays dry',()=>{
 const patches=floodBoundaryPatches(data,mask,frame,barriers,mound,3000);
 assert.ok(patches.some(p=>pointInPolygon([10.5,15],p.polygon)),'Submerged low edges must not leave a square grass gap.');
 assert.ok(!patches.some(p=>pointInPolygon([15,15],p.polygon)),'The summit is above the imposed water surface.');
 assert.ok(patches.every(p=>p.cell===4&&p.waterLevelMm===3000));
 const volume=floodVolume(data,mask,data.elevations,true,[],false,frame,3000,patches);
 assert.equal(volume.boundaryPatches,patches.length);assert.equal(volume.contactPatches,0);
 assert.ok(volume.face.includes(1));assert.equal(volume.surface.length,volume.ground.length);
});

test('a disconnected low pocket, NoData, levees and unarrived animation cells never gain display water',()=>{
 const pocket=(x:number,y:number)=>{const radius=Math.max(Math.abs(x-15),Math.abs(y-15));return radius<1.8?1:radius<3.5?4:1;};
 const patches=floodBoundaryPatches(data,mask,frame,barriers,pocket,3000);
 assert.ok(patches.length>0);assert.ok(!patches.some(p=>pointInPolygon([15,15],p.polygon)),'A high rim separates this depression from every wet edge.');
 assert.deepEqual(floodBoundaryPatches(data,mask,frame,barriers.map((v,i)=>i===4?4000:v),mound,3000),[]);
 assert.deepEqual(floodBoundaryPatches({...data,domain:data.domain.map((v,i)=>i===4?3:v)},mask,frame,barriers,mound,3000),[]);
 assert.deepEqual(floodBoundaryPatches(data,mask.map((v,i)=>i===4?2:v),frame,barriers,mound,3000),[]);
 assert.ok(floodBoundaryPatches(data,mask,frame,barriers,mound,0).length>0,'Existing mound edges stay joined to their still-visible water during retreat.');
 const drained={...frame,levels:frame.levels.map((v,i)=>i===4?3000:v),parents:frame.parents.map((v,i)=>i===4?3:v)};
 assert.deepEqual(floodBoundaryPatches(data,mask,drained,barriers,mound,0),[],'Retreating old water must not refill a finished dry cell.');
});

test('the Eretan shoreline seam is covered and a genuine 3.605 m mound keeps its summit above a 3 m flood',()=>{
 const source=JSON.parse(readFileSync('public/models/eretan-world/source.json','utf8')) as CoastalWorldSource;
 const result=simulate(real,{...baseline,waterLevelMm:3000}),display=settledFlood(real,result,3000);
 const patches=floodBoundaryPatches(real,result.mask,display,result.barriers,(x,y)=>worldMeshSample(source,real,result.effectiveElevation,x,y)[0],3000,(x,y)=>shoreDistance(source,x,y));
 assert.equal(result.mask[313],1);assert.equal(result.effectiveElevation[313],3605);
 assert.ok(patches.some(p=>p.cell===313));assert.ok(!patches.some(p=>pointInPolygon([765,285],p.polygon)));
 assert.ok(patches.some(p=>p.cell===196&&pointInPolygon([120,180],p.polygon)),'The low, sea-connected coastal blend must meet the water without a sand strip.');
 const point:Point=[330,205],cell=Math.floor(point[1]/30)*real.width+Math.floor(point[0]/30);
 assert.equal(real.domain[cell],2);assert.ok(shoreDistance(source,...point)>0);assert.ok(worldHeight(source,real,result.effectiveElevation,...point)<3);
 const covered=(includeSea:boolean)=>{
  const volume=floodVolume(real,result.mask,result.effectiveElevation,true,[],includeSea,display,3000,patches);
  for(let i=0;i<volume.face.length;i+=3)if(volume.face[i]===0){const polygon=Array.from({length:3},(_,j)=>[volume.positions[(i+j)*3]+480,volume.positions[(i+j)*3+2]+360] as Point);if(pointInPolygon(point,polygon)&&volume.surface[i]===3)return true;}
  return false;
 };
 assert.equal(covered(false),false,'The old land-only surface leaves this mapped coast strip bare.');assert.equal(covered(true),true);
 assert.equal(result.metrics.exposedBuildings,228);assert.equal(result.metrics.areaInundatedM2,236700);
 assert.deepEqual(real.elevations,JSON.parse(readFileSync('public/data/eretan/dataset.json','utf8')).elevations);
});
