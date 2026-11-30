import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import proj4 from 'proj4';

const raw='release/real-data';
const [osm,dem,tide,bpbd]=await Promise.all(['osm-map','copernicus-sample','tide','bpbd'].map(async name=>JSON.parse(await readFile(`${raw}/${name}.json`,'utf8'))));
const version='eretan-2026.11-v1',datasetId='d7d97200-84e4-4d8b-9919-32c2400d1002';
const existing=await readFile('public/data/eretan/dataset.json','utf8').then(JSON.parse).catch(()=>null);
const toUtm=point=>proj4('EPSG:4326','EPSG:32749',point);
const toWgs=point=>proj4('EPSG:32749','EPSG:4326',point);
const width=32,height=24,cellSizeM=30;
const center=toUtm([108.082,-6.322]);
const originEasting=Math.floor((center[0]-width*cellSizeM/2)/cellSizeM)*cellSizeM;
const originNorthing=Math.ceil((center[1]+height*cellSizeM/2)/cellSizeM)*cellSizeM;
const local=point=>{const[e,n]=toUtm(point);return[round(e-originEasting),round(originNorthing-n)];};
const wgs=point=>toWgs([originEasting+point[0],originNorthing-point[1]]);
const round=value=>Math.round(value*100)/100;
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
if(existing?.version===version&&existing.sources.some(source=>source.id==='osm'?source.sha256!==hash(osm):source.id==='copernicus'&&source.sha256!==hash(dem)))throw Error('Source snapshot changed. Create a new dataset ID and version before rebuilding a published dataset.');
const stableId=value=>{const s=hash(value);return`${s.slice(0,8)}-${s.slice(8,12)}-5${s.slice(13,16)}-a${s.slice(17,20)}-${s.slice(20,32)}`;};
const nodes=new Map(osm.elements.filter(e=>e.type==='node').map(e=>[e.id,e]));
const ways=osm.elements.filter(e=>e.type==='way');
const geometry=way=>way.nodes?.map(id=>nodes.get(id)).filter(Boolean).map(n=>[n.lon,n.lat])??[];
const coast=ways.find(e=>e.tags?.natural==='coastline');
if(!coast)throw Error('No source coastline; the sea mask cannot be invented.');
const coastPoints=geometry(coast);
if(coastPoints.length!==coast.nodes.length||coastPoints[0][0]<coastPoints.at(-1)[0])throw Error('Coastline orientation/coverage needs review.');
// This east-to-west source coastline keeps land on its left (south). Close the
// sea polygon to the north, well outside the study area, never through the AOI.
const north=Math.max(...coastPoints.map(p=>p[1]))+.1;
const sea=[...coastPoints,[coastPoints.at(-1)[0],north],[coastPoints[0][0],north]];
const inside=(point,polygon)=>{let result=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const[a,b]=[polygon[i],polygon[j]];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
}return result;};
function elevation(point){
  // Copernicus GLO-30 has PixelIsPoint registration: round to the source sample
  // centre, not a half-pixel-shifted area origin. Never upsample a fake 10 m DEM.
  const c=Math.round((point[0]-dem.bounds[0])/dem.res[0])-dem.window[0];
  const r=Math.round((point[1]-dem.bounds[3])/dem.res[1])-dem.window[1];
  if(c<0||r<0||c>=dem.width||r>=dem.height)return null;
  const z=dem.samples[r*dem.width+c];
  return Number.isFinite(z)&&z>-500&&z<9000?Math.round(z*1000):null;
}
const elevations=[],domain=[];
for(let r=0;r<height;r++)for(let c=0;c<width;c++){
  const point=wgs([(c+.5)*cellSizeM,(r+.5)*cellSizeM]),z=elevation(point),ocean=inside(point,sea);
  domain.push(ocean?2:z===null?3:1);elevations.push(z??0);
}
if(!domain.includes(2)||!domain.includes(1))throw Error('A real sea/land boundary must cross the study area.');
const category=tags=>tags.amenity==='school'||tags.building==='school'?'school':/hospital|clinic|doctors/.test(tags.amenity??'')?'health':tags.amenity==='place_of_worship'?'worship':tags.office==='government'||tags.amenity==='townhall'?'government':/house|residential|apartments|detached|terrace/.test(tags.building??'')?'residential':'other';
const publicCategory=new Set(['school','health','government','worship']);
const assets=[];
for(const way of ways.filter(way=>way.tags?.building&&way.tags.building!=='no')){
  const original=geometry(way);if(original.length<4||way.nodes[0]!==way.nodes.at(-1))continue;
  const footprint=original.slice(0,-1).map(local);
  const x=round(footprint.reduce((sum,p)=>sum+p[0],0)/footprint.length),y=round(footprint.reduce((sum,p)=>sum+p[1],0)/footprint.length);
  if(x<0||x>=width*cellSizeM||y<0||y>=height*cellSizeM)continue;
  const type=category(way.tags),observedHeight=Number.parseFloat(way.tags.height??'');
  const heightM=Number.isFinite(observedHeight)&&observedHeight>0&&observedHeight<100?observedHeight:null;
  const levels=Number.parseInt(way.tags['building:levels']??'',10);
  assets.push({id:stableId(`${version}:osm:way/${way.id}`),name:way.tags.name??`Bangunan OSM ${way.id}`,category:type,isBuilding:true,isPublicFacility:publicCategory.has(type),x,y,heightM,
    visualHeightM:heightM??(Number.isFinite(levels)&&levels>0&&levels<20?levels*3:3),heightStatus:heightM===null?'unavailable':'source_tag',
    longitude:wgs([x,y])[0],latitude:wgs([x,y])[1],footprint,
    source:{provider:'OpenStreetMap',featureId:`way/${way.id}`,version:way.version,updatedAt:way.timestamp,url:`https://www.openstreetmap.org/way/${way.id}`}});
}
assets.sort((a,b)=>a.source.featureId.localeCompare(b.source.featureId));
const roads=ways.filter(way=>way.tags?.highway&&geometry(way).length>1).map(way=>({id:`osm-way-${way.id}`,name:way.tags.name??null,classification:way.tags.highway,
  widthM:Number.parseFloat(way.tags.width??'')||null,points:geometry(way).map(local),sourceUrl:`https://www.openstreetmap.org/way/${way.id}`})).filter(road=>road.points.some(([x,y])=>x>=0&&x<=width*cellSizeM&&y>=0&&y<=height*cellSizeM));
const trees=osm.elements.filter(e=>e.type==='node'&&e.tags?.natural==='tree').map(e=>({id:`osm-node-${e.id}`,point:local([e.lon,e.lat])})).filter(e=>e.point[0]>=0&&e.point[0]<=width*cellSizeM&&e.point[1]>=0&&e.point[1]<=height*cellSizeM);
const corners=[[0,0],[width*cellSizeM,0],[width*cellSizeM,height*cellSizeM],[0,height*cellSizeM]].map(wgs);
const fetchedAt=existing?.sources?.[0]?.retrievedAt??new Date().toISOString();
const dataset={id:datasetId,name:'Pesisir Eretan, Indramayu',version,mode:'real',crs:'EPSG:32749',verticalDatum:'EGM2008',width,height,cellSizeM,elevations,domain,assets,
  georeference:{originEasting,originNorthing,axis:'x east; y south from north-west origin',cornersWgs84:corners},
  terrainKind:'DSM',sourceResolutionM:30,bathymetryAvailable:false,roads,trees,
  qualityNotes:['Elevasi Copernicus GLO-30 adalah permukaan termasuk bangunan dan vegetasi; bukan DTM hasil survei lokal.','Tinggi bangunan yang tidak tercatat tidak dianggap terukur; tinggi 3D hanya ilustrasi.','Batimetri belum tersedia; dasar laut 3D ditempatkan pada −2 m hanya untuk visualisasi, bukan hasil pengukuran atau input genangan daratan.','Sebagian titik bangunan berimpit dengan mask laut dari garis pantai sumber; paparannya tetap tidak diketahui.','Muka air skenario memakai EGM2008. Datum pasut BMKG belum diikat ke EGM2008, sehingga tidak diterapkan otomatis.','Cakupan adalah kotak kajian 960 × 720 m, bukan seluruh batas administrasi desa.'],
  sources:[
    {id:'copernicus',title:'Copernicus DEM GLO-30 · DSM',publisher:'European Union / ESA / DLR / Airbus',url:dem.url,metadataUrl:'https://registry.opendata.aws/copernicus-dem/',license:'Copernicus DEM licence',licenseUrl:'https://registry.opendata.aws/copernicus-dem/',attribution:'Copernicus DEM GLO-30, provided under COPERNICUS by the European Union and ESA.',retrievedAt:fetchedAt,sha256:hash(dem)},
    {id:'osm',title:'Bangunan, jalan, dan garis pantai OpenStreetMap',publisher:'OpenStreetMap contributors',url:'https://www.openstreetmap.org/copyright',license:'ODbL-1.0',licenseUrl:'https://opendatacommons.org/licenses/odbl/1-0/',attribution:'© OpenStreetMap contributors',retrievedAt:fetchedAt,sha256:hash(osm)},
  ]};
await mkdir('src/lib/data',{recursive:true});await mkdir('public/data/eretan',{recursive:true});
// Turbopack's JSON-to-JS numeric conversion can change a float's last bit.
// Parse the exact source text at runtime to keep browser and server hashes equal.
await writeFile('src/lib/data/eretan.ts',`// Generated snapshot. Preserve JSON text: numeric literals lose precision in some bundlers.\nexport default JSON.parse(${JSON.stringify(JSON.stringify(dataset))});\n`);
await writeFile('public/data/eretan/dataset.json',JSON.stringify(dataset));
const weather={provider:'BMKG',sourceUrl:'https://maritim.bmkg.go.id/marine2026-data/pelabuhan/XJ021.json',retrievedAt:fetchedAt,datum:'not_documented',appliedToSimulation:false,...tide};
await writeFile('public/data/eretan/bmkg-snapshot.json',JSON.stringify(weather));
const assemblyPoints=bpbd.filter(item=>/ERETAN/.test(item.desanama??'')).map(item=>({name:item.nama,address:item.alamat,village:item.desanama,latitude:Number(item.lat),longitude:Number(item.long),surveyYear:item.tahun,updatedAt:item.update_date}));
await writeFile('public/data/eretan/assembly-points.json',JSON.stringify({source:'https://simpb.indramayukab.go.id/home/get_data_rambu',publisher:'BPBD Kabupaten Indramayu',retrievedAt:fetchedAt,points:assemblyPoints}));
await writeFile('public/data/eretan/sources.json',JSON.stringify({datasetVersion:dataset.version,extent:dataset.georeference,copyright:dataset.sources,qualityNotes:dataset.qualityNotes,coastlineSource:`https://www.openstreetmap.org/way/${coast.id}`,demnasAttempt:{status:'rejected_nodata',reason:'Sample values were outside the valid elevation range; no synthetic replacement applied.',service:'https://geoservices.big.go.id/raster/rest/services/DEMNAS/DEM_Indonesia/ImageServer'}},null,2));
console.log(JSON.stringify({assets:assets.length,facilities:assets.filter(a=>a.isPublicFacility).length,heightKnown:assets.filter(a=>a.heightM!==null).length,roads:roads.length,trees:trees.length,domain:domain.reduce((counts,value)=>(counts[value]=(counts[value]??0)+1,counts),{}),range:[Math.min(...elevations),Math.max(...elevations)],originEasting,originNorthing,corners},null,2));
