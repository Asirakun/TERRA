import type { Dataset, Intervention, Point } from './types';
import { interventionCells } from './simulation/engine';

// Cross-section of the Blender levee module after its 0.85 horizontal scale.
export const LEVEE_BASE_HALF_WIDTH = 1.9 * .85;
const CREST_HALF_WIDTH = .8 * .85;
export interface WaterContactPatch { cell: number; polygon: Point[]; groundM: number }
interface Segment { a: Point; b: Point; crest: number }
const EPS = 1e-6;

function groundAt(dataset: Dataset, elevations: number[], point: Point) {
  const c=Math.min(dataset.width-1,Math.max(0,Math.floor(point[0]/dataset.cellSizeM)));
  const r=Math.min(dataset.height-1,Math.max(0,Math.floor(point[1]/dataset.cellSizeM)));
  const i=r*dataset.width+c;return dataset.domain[i]===2&&dataset.bathymetryAvailable===false?-2:elevations[i]/1000;
}

/** Sink the foot below both sides of stepped terrain; keep the crest absolute. */
export function leveeBaseElevation(dataset: Dataset, elevations: number[], a: Point, b: Point,displayHeight?:(x:number,y:number)=>number): number {
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(!length)return displayHeight?.(a[0],a[1])??groundAt(dataset,elevations,a);
  const nx=-(b[1]-a[1])/length,ny=(b[0]-a[0])/length;
  const samples:number[]=[];
  for(const t of [0,.5,1])for(const offset of [-LEVEE_BASE_HALF_WIDTH,0,LEVEE_BASE_HALF_WIDTH])
    {const p:Point=[a[0]+(b[0]-a[0])*t+nx*offset,a[1]+(b[1]-a[1])*t+ny*offset];samples.push(displayHeight?.(p[0],p[1])??groundAt(dataset,elevations,p));}
  return Math.min(...samples);
}

function clip(polygon: Point[], nx: number, ny: number, limit: number, above: boolean): Point[] {
  const output:Point[]=[];
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length];
    const da=nx*a[0]+ny*a[1]-limit,db=nx*b[0]+ny*b[1]-limit;
    const inA=above?da>=-EPS:da<=EPS,inB=above?db>=-EPS:db<=EPS;
    if(inA)output.push(a);
    if(inA!==inB){const t=da/(da-db);output.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }
  return output;
}
function area(polygon: Point[]){return Math.abs(polygon.reduce((sum,a,i)=>{const b=polygon[(i+1)%polygon.length];return sum+a[0]*b[1]-b[0]*a[1];},0))/2;}
function interval(polygon: Point[], axis: 0|1, boundary: number): [number,number] | null {
  const values=polygon.filter(p=>Math.abs(p[axis]-boundary)<EPS).map(p=>p[axis===0?1:0]);
  if(values.length<2)return null;const lo=Math.min(...values),hi=Math.max(...values);return hi-lo>EPS?[lo,hi]:null;
}

/** Sub-cell rendering correction only. The analytical mask and all metrics stay
 * unchanged. Split barrier cells at the actual sloping levee face, then admit
 * only patches connected to already wet cells through a shared open edge.
 */
export function leveeWaterContacts(dataset: Dataset, mask: number[], elevations: number[], interventions: Intervention[], waterLevelMm: number,surfaces?:number[]): WaterContactPatch[] {
  const size=dataset.cellSizeM,waterM=waterLevelMm/1000,segmentsByCell=new Map<number,Segment[]>();
  const wet=(i:number)=>i>=0&&i<mask.length&&(dataset.domain[i]===2||(dataset.domain[i]===1&&mask[i]===2))&&(!surfaces||surfaces[i]>=waterLevelMm);
  for(const item of interventions){
    if(!item.enabled||item.kind!=='levee'||item.heightMm<waterLevelMm)continue;
    for(let j=1;j<item.coordinates.length;j++){
      const a=item.coordinates[j-1],b=item.coordinates[j];
      for(const cell of interventionCells(dataset,{...item,coordinates:[a,b]})){
        if(wet(cell)||![1,2].includes(dataset.domain[cell])||groundAt(dataset,elevations,[(cell%dataset.width+.5)*size,(Math.floor(cell/dataset.width)+.5)*size])*1000>=waterLevelMm)continue;
        const list=segmentsByCell.get(cell)??[];list.push({a,b,crest:item.heightMm/1000});segmentsByCell.set(cell,list);
      }
    }
  }
  const nodes:(WaterContactPatch&{reached:boolean})[]=[],byCell=new Map<number,number[]>();
  for(const[cell,segments]of segmentsByCell){
    const x=cell%dataset.width*size,y=Math.floor(cell/dataset.width)*size;
    let regions:Point[][]=[[[x,y],[x+size,y],[x+size,y+size],[x,y+size]]];
    for(const{a,b,crest}of segments){
      const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(!length)continue;
      const nx=-dy/length,ny=dx/length,projection=Math.max(0,Math.min(.999999,((x+size/2-a[0])*dx+(y+size/2-a[1])*dy)/(length*length)));
      const count=Math.ceil(length/10),part=Math.floor(projection*count),p:Point=[a[0]+dx*part/count,a[1]+dy*part/count],q:Point=[a[0]+dx*(part+1)/count,a[1]+dy*(part+1)/count];
      const base=leveeBaseElevation(dataset,elevations,p,q),fraction=Math.max(0,Math.min(1,(waterM-base)/Math.max(.2,crest-base)));
      const halfWidth=LEVEE_BASE_HALF_WIDTH-(LEVEE_BASE_HALF_WIDTH-CREST_HALF_WIDTH)*fraction,center=nx*a[0]+ny*a[1];
      regions=regions.flatMap(poly=>[clip(poly,nx,ny,center-halfWidth,false),clip(poly,nx,ny,center+halfWidth,true)]).filter(poly=>poly.length>=3&&area(poly)>EPS);
    }
    const indexes:number[]=[];
    for(const polygon of regions){indexes.push(nodes.length);nodes.push({cell,polygon,groundM:groundAt(dataset,elevations,[x+size/2,y+size/2]),reached:false});}
    byCell.set(cell,indexes);
  }
  const queue:number[]=[];
  function neighbours(cell:number){const c=cell%dataset.width,r=Math.floor(cell/dataset.width),x=c*size,y=r*size;return [
    {cell:c?cell-1:-1,axis:0 as const,boundary:x}, {cell:c<dataset.width-1?cell+1:-1,axis:0 as const,boundary:x+size},
    {cell:r?cell-dataset.width:-1,axis:1 as const,boundary:y}, {cell:r<dataset.height-1?cell+dataset.width:-1,axis:1 as const,boundary:y+size},
  ];}
  nodes.forEach((node,index)=>{if(neighbours(node.cell).some(n=>wet(n.cell)&&interval(node.polygon,n.axis,n.boundary))){node.reached=true;queue.push(index);}});
  for(let head=0;head<queue.length;head++){
    const node=nodes[queue[head]];
    for(const next of neighbours(node.cell)){
      const from=interval(node.polygon,next.axis,next.boundary);if(!from)continue;
      for(const index of byCell.get(next.cell)??[]){const candidate=nodes[index];if(candidate.reached)continue;
        const to=interval(candidate.polygon,next.axis,next.boundary);
        if(to&&Math.min(from[1],to[1])-Math.max(from[0],to[0])>EPS){candidate.reached=true;queue.push(index);}
      }
    }
  }
  return nodes.filter(node=>node.reached).map(({cell,polygon,groundM})=>({cell,polygon,groundM}));
}
