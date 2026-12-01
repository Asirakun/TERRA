import type {Dataset,Intervention,Point} from './types';
import {pointInPolygon} from './simulation/engine';

// This is a visual planning gap, not a civil-engineering design requirement.
export const LEVEE_FOOT_HALF_WIDTH_M=1.9*.85;
export const BUILDING_VISUAL_GAP_M=2;
export interface LeveeConflict {assetId:string;name:string;distanceM:number}
export function segmentDistance(point:Point,a:Point,b:Point){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/length)):0;
  return Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy);
}
function intersects(a:Point,b:Point,c:Point,d:Point){
  const cross=(p:Point,q:Point,r:Point)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
}
export function leveeConflicts(data:Dataset,coordinates:Point[]):LeveeConflict[]{
  const clearance=LEVEE_FOOT_HALF_WIDTH_M+BUILDING_VISUAL_GAP_M,conflicts:LeveeConflict[]=[];
  if(!coordinates.length)return conflicts;
  const left=Math.min(...coordinates.map(p=>p[0]))-clearance,right=Math.max(...coordinates.map(p=>p[0]))+clearance,top=Math.min(...coordinates.map(p=>p[1]))-clearance,bottom=Math.max(...coordinates.map(p=>p[1]))+clearance;
  for(const asset of data.assets){
    if(!asset.isBuilding||!asset.footprint?.length)continue;
    const polygon=asset.footprint;
    if(polygon.every(p=>p[0]<left)||polygon.every(p=>p[0]>right)||polygon.every(p=>p[1]<top)||polygon.every(p=>p[1]>bottom))continue;
    let distance=Infinity;
    for(let n=0;n<Math.max(1,coordinates.length-1);n++){
      const a=coordinates[n],b=coordinates[n+1]??a;
      if(pointInPolygon(a,polygon)||pointInPolygon(b,polygon)){distance=0;break;}
      for(let j=0;j<polygon.length;j++){
        const p=polygon[j],q=polygon[(j+1)%polygon.length];
        if(intersects(a,b,p,q)){distance=0;break;}
        distance=Math.min(distance,segmentDistance(p,a,b),segmentDistance(q,a,b),segmentDistance(a,p,q),segmentDistance(b,p,q));
      }
    }
    if(distance<clearance)conflicts.push({assetId:asset.id,name:asset.name,distanceM:distance});
  }
  return conflicts;
}
export function assertLeveeClearance(data:Dataset,item:Intervention){
  if(item.kind!=='levee')return;
  const conflicts=leveeConflicts(data,item.coordinates);
  if(conflicts.length)throw Error(`Jalur tanggul terlalu dekat dengan ${conflicts[0].name}${conflicts.length>1?` dan ${conflicts.length-1} bangunan lain`:''}. Sisakan jarak visual ${BUILDING_VISUAL_GAP_M} m dari kaki tanggul ke footprint bangunan, atau geser jalur ke sisi laut.`);
}

/** Source-aligned suggested alignment; this is never a recommended structural
 * design. The default offset is seaward of the mapped coastline in Eretan. */
export function coastalAlignment(data:Dataset,coastline:Point[],offsetM=45):Point[]{
  const width=data.width*data.cellSizeM,height=data.height*data.cellSizeM,points:Point[]=[];
  for(let x=0;x<=width;x+=data.cellSizeM){
    const crossings:number[]=[];
    for(let i=1;i<coastline.length;i++){
      const a=coastline[i-1],b=coastline[i];
      if(x<Math.min(a[0],b[0])||x>Math.max(a[0],b[0])||Math.abs(a[0]-b[0])<1e-6)continue;
      const y=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);if(y>0&&y<height)crossings.push(y);
    }
    if(!crossings.length)throw Error('Garis pantai sumber belum mencakup jalur ini. Gambar jalur secara manual.');
    const y=Math.min(...crossings)-offsetM;
    if(y<3||y>height-3)throw Error('Jalur sisi laut berada di luar area kajian. Kurangi jarak dari pantai.');
    points.push([x,Math.round(y*100)/100]);
  }
  if(leveeConflicts(data,points).length&&offsetM<120)return coastalAlignment(data,coastline,offsetM+15);
  if(leveeConflicts(data,points).length)throw Error('Belum ditemukan jalur bebas bangunan. Gambar jalur secara manual.');
  return points;
}
export async function suggestCoastalAlignment(data:Dataset){
  const response=await fetch('/models/eretan-world/source.json',{cache:'no-cache',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Garis pantai belum dapat dimuat. Gambar tanggul secara manual.');
  const source=await response.json();
  if(source.datasetId!==data.id||!Array.isArray(source.coastline?.points))throw Error('Garis pantai tidak cocok dengan kawasan ini.');
  return coastalAlignment(data,source.coastline.points);
}
