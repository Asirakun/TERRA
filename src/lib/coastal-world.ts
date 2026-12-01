import * as THREE from 'three';
import type { Dataset,Point } from './types';

export interface CoastalWorldSource {
  version:string;datasetId:string;datasetChecksum:string;crs:string;verticalDatum:string;
  originUtm:[number,number];bounds:[number,number,number,number];stepM:number;columns:number;rows:number;heightsM:number[];
  coastline:{featureId:string;version:number;points:Point[];url:string};
}
export interface WorldPlacement {kind:'tree'|'palm'|'pole';x:number;y:number;scale:number;rotation:number;provenance:'illustrative'}
export interface WorldLayout {version:string;datasetId:string;datasetChecksum:string;placements:WorldPlacement[];wires:Point[][];notes:string[]}
const distances=new WeakMap<CoastalWorldSource,Map<string,number>>();
/** OSM coastline runs east to west here, with land on its left. Local Y points
 * south, so a negative cross-product is land. No invented coastline is used. */
export function shoreDistance(source:CoastalWorldSource,x:number,y:number){
  let cache=distances.get(source);if(!cache){cache=new Map();distances.set(source,cache);}
  const key=`${x.toFixed(3)},${y.toFixed(3)}`,saved=cache.get(key);if(saved!==undefined)return saved;
  let closest=Infinity,signed=0;
  for(let i=1;i<source.coastline.points.length;i++){
    const a=source.coastline.points[i-1],b=source.coastline.points[i],dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
    if(!l)continue;const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l));
    const d=(x-a[0]-dx*t)**2+(y-a[1]-dy*t)**2;
    if(d<closest){closest=d;signed=dx*(y-a[1])-dy*(x-a[0])<=0?1:-1;}
  }
  const result=Math.sqrt(closest)*signed;if(cache.size<160000)cache.set(key,result);return result;
}
function bilinear(cols:number,rows:number,values:number[],x:number,y:number){
  const cx=Math.max(0,Math.min(cols-1,x)),cy=Math.max(0,Math.min(rows-1,y)),a=Math.floor(cx),b=Math.floor(cy),tx=cx-a,ty=cy-b;
  const sample=(c:number,r:number)=>values[Math.min(rows-1,r)*cols+Math.min(cols-1,c)];
  return(sample(a,b)*(1-tx)+sample(a+1,b)*tx)*(1-ty)+(sample(a,b+1)*(1-tx)+sample(a+1,b+1)*tx)*ty;
}
/** Artistic display surface at true metre scale. DSM analysis cells remain
 * unchanged. A 30 m coastal blend avoids a staircase at the source shoreline;
 * the shallow -2 m ocean bed is explicitly illustrative, not bathymetry. */
export function worldHeight(source:CoastalWorldSource,data:Dataset,elevations:number[],x:number,y:number){
  const d=shoreDistance(source,x,y);
  if(d<0)return-2*Math.min(1,-d/18);
  const[x0,y0]=source.bounds,w=data.width*data.cellSizeM,h=data.height*data.cellSizeM;
  let height=bilinear(source.columns,source.rows,source.heightsM,(x-x0)/source.stepM,(y-y0)/source.stepM);
  if(x>=0&&y>=0&&x<=w&&y<=h){
    const weight=Math.min(1,Math.min(x,y,w-x,h-y)/data.cellSizeM);
    const active=bilinear(data.width,data.height,elevations,x/data.cellSizeM-.5,y/data.cellSizeM-.5)/1000;
    height=height*(1-weight)+active*weight;
  }
  const t=Math.min(1,d/30);return height*t*t*(3-2*t);
}

/** Sample the actual triangular display surface inside the study rectangle.
 * Bilinear source interpolation can peak between mesh vertices; using it to
 * clip water would reveal holes where the rendered triangle is already below
 * water. Interpolate height and coast distance with the terrain's diagonal.
 */
export function worldMeshSample(source:CoastalWorldSource,data:Dataset,elevations:number[],x:number,y:number,raw?:(x:number,y:number)=>[number,number]):[number,number]{
  const sample=raw??((x:number,y:number):[number,number]=>[worldHeight(source,data,elevations,x,y),shoreDistance(source,x,y)]);
  const step=data.cellSizeM/3,w=data.width*data.cellSizeM,h=data.height*data.cellSizeM;
  if(x<0||y<0||x>w||y>h)return sample(x,y);
  const x0=Math.min(w-step,Math.floor(x/step)*step),y0=Math.min(h-step,Math.floor(y/step)*step),u=(x-x0)/step,v=(y-y0)/step;
  const a=sample(x0,y0),b=sample(x0+step,y0+step),c=v>=u?sample(x0,y0+step):sample(x0+step,y0);
  return v>=u?[a[0]*(1-v)+b[0]*u+c[0]*(v-u),a[1]*(1-v)+b[1]*u+c[1]*(v-u)]:[a[0]*(1-u)+b[0]*v+c[0]*(u-v),a[1]*(1-u)+b[1]*v+c[1]*(u-v)];
}
export function createWorldTerrain(source:CoastalWorldSource,data:Dataset,elevations:number[]){
  const[x0,y0]=source.bounds,w=data.width*data.cellSizeM,h=data.height*data.cellSizeM;
  const xs=[...new Set([...Array.from({length:source.columns},(_,i)=>x0+i*source.stepM),...Array.from({length:data.width*3+1},(_,i)=>i*data.cellSizeM/3)])].sort((a,b)=>a-b);
  const ys=[...new Set([...Array.from({length:source.rows},(_,i)=>y0+i*source.stepM),...Array.from({length:data.height*3+1},(_,i)=>i*data.cellSizeM/3)])].sort((a,b)=>a-b);
  const points:number[]=[],colors:number[]=[],shores:number[]=[],indices:number[]=[],green=new THREE.Color('#9ab67d'),sand=new THREE.Color('#e5d3ac'),bed=new THREE.Color('#b6c5ae'),color=new THREE.Color();
  for(let r=0;r<ys.length;r++)for(let c=0;c<xs.length;c++){
    const x=xs[c],y=ys[r],d=shoreDistance(source,x,y),height=worldHeight(source,data,elevations,x,y);
    points.push(x-w/2,height,y-h/2);shores.push(d);
    if(d<0)color.copy(bed);else color.copy(sand).lerp(green,THREE.MathUtils.smoothstep(d,9,45));
    color.multiplyScalar(1+.035*Math.sin(x*.027)*Math.cos(y*.021)+.022*Math.sin(x*.009+y*.014));
    colors.push(color.r,color.g,color.b);
    if(r<ys.length-1&&c<xs.length-1){const i=r*xs.length+c;indices.push(i,i+xs.length,i+xs.length+1,i,i+xs.length+1,i+1);}
  }
  const mesh=new THREE.BufferGeometry();mesh.setAttribute('position',new THREE.Float32BufferAttribute(points,3));mesh.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));mesh.setAttribute('_shore',new THREE.Float32BufferAttribute(shores,1));mesh.setIndex(indices);mesh.computeVertexNormals();return mesh;
}

/** The sea is a separate mesh clipped to the mapped shoreline. This lets the
 * ocean reach the beach while the engine alone determines wet land cells. */
export function worldOceanGeometry(terrain:THREE.BufferGeometry){
  const p=terrain.getAttribute('position'),shore=terrain.getAttribute('_shore'),index=terrain.index!,points:number[]=[],ground:number[]=[],shores:number[]=[];
  for(let i=0;i<index.count;i+=3){const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];if(ids.every(j=>shore.getX(j)>0))continue;
    for(const j of ids){points.push(p.getX(j),p.getY(j),p.getZ(j));ground.push(p.getY(j));shores.push(shore.getX(j));}
  }
  return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points,3)).setAttribute('aGround',new THREE.Float32BufferAttribute(ground,1)).setAttribute('aShore',new THREE.Float32BufferAttribute(shores,1)).setAttribute('aTop',new THREE.Float32BufferAttribute(ground.map(()=>1),1)).setAttribute('aFace',new THREE.Float32BufferAttribute(ground.map(()=>0),1)).setAttribute('aSurface',new THREE.Float32BufferAttribute(ground.map(()=>0),1));
}

export function utilityWireGeometry(layout:WorldLayout,height:(x:number,y:number)=>number,width:number,depth:number){
  const points:number[]=[];
  for(const[a,b]of layout.wires){const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),za=height(a[0],a[1]),zb=height(b[0],b[1]);if(!length)continue;
    for(const side of[-.86,.86])for(let i=0;i<8;i++)for(const t of[i/8,(i+1)/8])points.push(a[0]+dx*t-dy/length*side-width/2,za*(1-t)+zb*t+8.56-.55*Math.sin(t*Math.PI),a[1]+dy*t+dx/length*side-depth/2);
  }
  return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points,3));
}
