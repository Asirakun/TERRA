import { readFile,writeFile,mkdir } from 'node:fs/promises';
import proj4 from 'proj4';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { ACTIVE_DATASET as data } from '../../src/lib/dataset';
import { pointInPolygon } from '../../src/lib/simulation/engine';
import { createRealBuildings } from '../../src/lib/real-scene';
import { createRealRoadGeometry } from '../../src/lib/real-roads';
import { createWorldTerrain,worldHeight,shoreDistance,type CoastalWorldSource,type WorldPlacement,type WorldLayout } from '../../src/lib/coastal-world';

async function main(){
  const directory='public/models/eretan-world';await mkdir(directory,{recursive:true});await mkdir('release/blender-input',{recursive:true});
  const source=JSON.parse(await readFile(`${directory}/source.json`,'utf8')) as CoastalWorldSource;
  const canonical=JSON.parse(await readFile('public/data/manifest.json','utf8'));
  source.datasetId=data.id;source.datasetChecksum=canonical.checksum;
  if(!source.coastline){
    const osm=JSON.parse(await readFile('release/real-data/osm-map.json','utf8'));
    const way=osm.elements.find((x:any)=>x.type==='way'&&x.id===231992630),nodes=new Map<number,any>(osm.elements.filter((x:any)=>x.type==='node').map((x:any)=>[x.id,x]));
    const points=way.nodes.map((id:number)=>{const n=nodes.get(id);if(!n)throw Error('Missing coastline source node.');const [e,north]=proj4('EPSG:4326','+proj=utm +zone=49 +south +datum=WGS84 +units=m +no_defs',[n.lon,n.lat]);return[Math.round((e-source.originUtm[0])*1000)/1000,Math.round((source.originUtm[1]-north)*1000)/1000];});
    source.coastline={featureId:'way/231992630',version:way.version,points,url:'https://www.openstreetmap.org/way/231992630'};
  }
  await writeFile(`${directory}/source.json`,JSON.stringify(source));
  const height=(x:number,y:number)=>worldHeight(source,data,data.elevations,x,y);
  const terrain=createWorldTerrain(source,data,data.elevations);
  const footprints=data.assets.map(a=>({points:a.footprint!,minX:Math.min(...a.footprint!.map(p=>p[0])),maxX:Math.max(...a.footprint!.map(p=>p[0])),minY:Math.min(...a.footprint!.map(p=>p[1])),maxY:Math.max(...a.footprint!.map(p=>p[1]))}));
  const occupied=(x:number,y:number,margin:number)=>footprints.some(b=>x>=b.minX-margin&&x<=b.maxX+margin&&y>=b.minY-margin&&y<=b.maxY+margin&&(margin>0||pointInPolygon([x,y],b.points)));
  const segments=(data.roads??[]).flatMap(r=>r.points.slice(1).map((b,i)=>({a:r.points[i],b,width:r.widthM??(r.classification==='trunk'?8:3.5)})));
  const roadDistance=(x:number,y:number)=>Math.min(...segments.map(({a,b,width})=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)-width/2;}));
  const placements:WorldPlacement[]=[],wires:WorldLayout['wires']=[];let seed=20261130;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let attempt=0;attempt<9000&&placements.length<230;attempt++){
    const x=10+random()*940,y=10+random()*700,d=shoreDistance(source,x,y);
    if(d<10||occupied(x,y,3)||roadDistance(x,y)<3||placements.some(p=>Math.hypot(p.x-x,p.y-y)<9))continue;
    placements.push({kind:d<75||random()<.2?'palm':'tree',x:Math.round(x*100)/100,y:Math.round(y*100)/100,scale:.85+random()*.35,rotation:random()*Math.PI*2,provenance:'illustrative'});
  }
  for(const road of data.roads??[]){
    let previous:WorldPlacement|null=null,distance=0,next=12;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<.01)continue;
      const offset=(road.widthM??(road.classification==='trunk'?8:3.5))/2+1.6;
      for(;next<=distance+length;next+=38){
        const t=(next-distance)/length,x=a[0]+dx*t-dy/length*offset,y=a[1]+dy*t+dx/length*offset;
        if(x<8||x>952||y<8||y>712||shoreDistance(source,x,y)<8||occupied(x,y,.6)||placements.some(p=>p.kind==='pole'&&Math.hypot(p.x-x,p.y-y)<17)){previous=null;continue;}
        const p:WorldPlacement={kind:'pole',x:Math.round(x*100)/100,y:Math.round(y*100)/100,scale:1,rotation:-Math.atan2(dy,dx)+Math.PI/2,provenance:'illustrative'};
        placements.push(p);if(previous&&Math.hypot(previous.x-p.x,previous.y-p.y)<65)wires.push([[previous.x,previous.y],[p.x,p.y]]);previous=p;
      }distance+=length;
    }
  }
  const layout:WorldLayout={version:source.version,datasetId:data.id,datasetChecksum:canonical.checksum,placements,wires,notes:['Trees, palms, power poles and cables are illustrative environmental design, not surveyed inventory.','Placement avoids source footprints, road carriageways and the mapped ocean.','Coastline, road centre lines and footprints retain OSM source coordinates.']};
  await writeFile(`${directory}/layout.json`,JSON.stringify(layout));
  const serialize=(geometry:THREE.BufferGeometry)=>{const p=geometry.getAttribute('position'),c=geometry.getAttribute('color');return{positions:Array.from({length:p.count*3},(_,i)=>[p.getX(Math.floor(i/3)),p.getY(Math.floor(i/3)),p.getZ(Math.floor(i/3))][i%3]),colors:Array.from({length:p.count*3},(_,i)=>[c.getX(Math.floor(i/3)),c.getY(Math.floor(i/3)),c.getZ(Math.floor(i/3))][i%3]),indices:geometry.index?Array.from(geometry.index.array):Array.from({length:p.count},(_,i)=>i),shores:geometry.getAttribute('_shore')?Array.from(geometry.getAttribute('_shore').array):undefined};};
  const road=createRealRoadGeometry(data,data.elevations,height).geometry;
  const bytes=await readFile('public/models/eretan/settlement-v1.glb');
  const settlement=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
  const buildings=createRealBuildings(data,data.elevations,settlement,height);
  const content={datasetId:data.id,datasetChecksum:canonical.checksum,version:source.version,terrain:serialize(terrain),roads:serialize(road),buildings:buildings.group.children.map(m=>({name:m.name,...serialize((m as THREE.Mesh).geometry)})),layout,placementHeights:placements.map(p=>height(p.x,p.y)),wireHeights:wires.map(([a,b])=>[height(a[0],a[1]),height(b[0],b[1])])};
  await writeFile('release/blender-input/eretan-world.json',JSON.stringify(content));
  console.log(JSON.stringify({terrainTriangles:terrain.index!.count/3,trees:placements.filter(p=>p.kind!=='pole').length,poles:placements.filter(p=>p.kind==='pole').length,wireSpans:wires.length}));
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
