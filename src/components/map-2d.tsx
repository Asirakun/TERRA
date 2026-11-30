'use client';
import { ACTIVE_DATASET as DATA } from '@/lib/dataset';
import style from '../../assets/blender/eretan-style.json';
import { interventionCells } from '@/lib/simulation/engine';
import type { Layers, Point, SimulationOutput, Intervention } from '@/lib/types';

export function depthColor(mm:number){return mm<=250?'#70d2de':mm<=500?'#37b6d1':mm<=1000?'#168aaf':mm<=2000?'#12618c':'#173b6a';}
export function terrainColor(mm:number,i:number){return `hsl(${85+mm/440},22%,${68+Math.min(mm/500,8)+(i%3)*.5}%)`;}

export function Map2D({run,layers,interventions=[],zoom=1,selectedAsset,onSelect,drawPoints,drawKind,onPoint,comparison,difference=false,compact=false}:{
  run:SimulationOutput|null;layers:Layers;interventions?:Intervention[];zoom?:number;selectedAsset?:string|null;onSelect?:(id:string)=>void;
  drawPoints?:Point[];drawKind?:string|null;onPoint?:(point:Point)=>void;comparison?:SimulationOutput|null;difference?:boolean;compact?:boolean;
}){
  const w=DATA.width*DATA.cellSizeM,h=DATA.height*DATA.cellSizeM,size=DATA.cellSizeM;
  const viewW=w*1.08/zoom,viewH=h*1.08/zoom,vx=(w-viewW)/2,vy=(h-viewH)/2;
  const exposed=new Map(run?.exposure.map(item=>[item.assetId,item.status])??[]);
  const highlighted=new Set(interventions.filter(item=>item.enabled).flatMap(item=>interventionCells(DATA,item)));
  return <svg className={`map-svg ${onPoint?'is-drawing':''}`} viewBox={`${vx} ${vy} ${viewW} ${viewH}`} role="img" aria-label={`Peta ${DATA.name}, ${DATA.crs}; footprint OpenStreetMap dan elevasi Copernicus. Gunakan tabel aset untuk alternatif teks.`} onClick={event=>{
    if(!onPoint)return;const svg=event.currentTarget,p=svg.createSVGPoint(),matrix=svg.getScreenCTM();if(!matrix)return;p.x=event.clientX;p.y=event.clientY;const local=p.matrixTransform(matrix.inverse());
    if(local.x>=0&&local.x<=w&&local.y>=0&&local.y<=h)onPoint([Math.round(local.x*100)/100,Math.round(local.y*100)/100]);
  }}>
    <defs><pattern id={compact?'unknown-small':'unknown-pattern'} width="9" height="9" patternUnits="userSpaceOnUse"><path d="M-2 2L2-2M0 9L9 0M7 11L11 7" stroke="#8b9aa6" strokeWidth="1"/></pattern></defs>
    <rect x={vx} y={vy} width={viewW} height={viewH} fill="#83c6e2"/>
    {DATA.domain.map((cell,i)=>cell===2?null:<rect key={i} x={i%DATA.width*size} y={Math.floor(i/DATA.width)*size} width={size+.1} height={size+.1} fill={cell===3?`url(#${compact?'unknown-small':'unknown-pattern'})`:layers.elevation?`hsl(${165-DATA.elevations[i]/90},35%,72%)`:terrainColor(run?.effectiveElevation[i]??DATA.elevations[i],i)} stroke={layers.grid?'#8ba5a455':'none'} strokeWidth=".5"/>)}
    {(DATA.roads??[]).map(road=>{const points=road.points.map(p=>p.join(',')).join(' '),width=road.widthM??style.roadWidthsM[road.classification as keyof typeof style.roadWidthsM]??3.5;return <g key={road.id}><polyline points={points} fill="none" stroke={style.roadEdge} strokeWidth={width+.9} strokeLinejoin="round" strokeLinecap="round"/><polyline points={points} fill="none" stroke={style.road} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round"/></g>;}) }
    {layers.inundation&&run&&DATA.domain.map((cell,i)=>{
      if(cell!==1)return null;let color=run.mask[i]===2?depthColor(run.depth[i]):null;
      if(difference&&comparison){const a=run.mask[i]===2,b=comparison.mask[i]===2;color=a&&b?'#288eaf':!a&&b?'#df81a7':a&&!b?'#55d6ac':null;}
      return color?<rect key={`wet-${i}`} x={i%DATA.width*size} y={Math.floor(i/DATA.width)*size} width={size+.1} height={size+.1} fill={color} opacity=".82"/>:null;
    })}
    {layers.interventions&&[...highlighted].map(i=><rect key={`iv-${i}`} x={i%DATA.width*size} y={Math.floor(i/DATA.width)*size} width={size} height={size} fill="#96bdf8" opacity=".3"/>)}
    {layers.interventions&&interventions.filter(i=>i.enabled).map(item=><polyline key={item.id} points={item.coordinates.map(p=>p.join(',')).join(' ')} fill={item.kind==='raise_area'?'#b6e4ac35':'none'} stroke="#2563eb" strokeWidth="3"/>)}
    {DATA.assets.map(asset=>{
      if(!(asset.isPublicFacility?layers.facilities:layers.buildings))return null;const wet=exposed.get(asset.id)==='exposed';
      return <g key={asset.id} role={onSelect&&!onPoint?'button':undefined} tabIndex={onSelect&&!onPoint?0:undefined} aria-label={onSelect?`${asset.name}, ${wet?'terpapar dalam skenario':'belum terpapar dalam skenario'}`:undefined} onClick={event=>{if(onPoint)return;event.stopPropagation();onSelect?.(asset.id);}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect?.(asset.id);}}} className="map-asset">
        {selectedAsset===asset.id&&<circle cx={asset.x} cy={asset.y} r="12" fill="#2563eb33" stroke="#2563eb"/>}
        <polygon points={asset.footprint?.map(p=>p.join(',')).join(' ')} fill={wet?'#e98a91':asset.isPublicFacility?'#b75730':'#db8047'} stroke="#98654b" strokeWidth=".5"/>
        {wet&&!compact&&<circle cx={asset.x} cy={asset.y-6} r="2" fill="#e43e49"/>}
      </g>;
    })}
    {!!drawPoints?.length&&<g><polyline points={drawPoints.map(p=>p.join(',')).join(' ')} fill={drawKind==='raise_area'&&drawPoints.length>=3?'#2563eb25':'none'} stroke="#2563eb" strokeWidth="3"/>{drawPoints.map((p,i)=><circle key={i} cx={p[0]} cy={p[1]} r="4" fill="#2563eb"/>)}</g>}
  </svg>;
}
