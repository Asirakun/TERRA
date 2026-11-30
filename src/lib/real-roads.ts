import * as THREE from 'three';
import type { Dataset, Point } from './types';
import { clipSegment } from './real-scene';
import style from '../../assets/blender/eretan-style.json';

/** Clip a convex road patch at exact DEM cell boundaries. A midpoint-height
 * box can disappear into its higher neighbour; each patch now shares the
 * same surface elevation as the terrain directly beneath it. */
export function clipRoadPolygon(points:Point[],axis:0|1,bound:number,keepGreater:boolean):Point[]{
  const out:Point[]=[];if(!points.length)return out;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const insideA=keepGreater?a[axis]>=bound:a[axis]<=bound,insideB=keepGreater?b[axis]>=bound:b[axis]<=bound;
    if(insideA)out.push(a);
    if(insideA!==insideB){const t=(bound-a[axis])/(b[axis]-a[axis]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }return out;
}

export function createRealRoadGeometry(data:Dataset,elevations:number[],displayHeight?:(x:number,y:number)=>number){
  const positions:number[]=[],colors:number[]=[],cells:number[]=[],heights:number[]=[];
  const size=data.cellSizeM,width=data.width*size,height=data.height*size;
  const subdivision=displayHeight?3:1,tile=size/subdivision;
  let patches=0;
  const color=new THREE.Color();
  const patch=(polygon:Point[],hex:string,lift:number)=>{
    const x0=Math.max(0,Math.floor(Math.min(...polygon.map(p=>p[0]))/tile)),x1=Math.min(data.width*subdivision-1,Math.floor(Math.max(...polygon.map(p=>p[0]))/tile));
    const y0=Math.max(0,Math.floor(Math.min(...polygon.map(p=>p[1]))/tile)),y1=Math.min(data.height*subdivision-1,Math.floor(Math.max(...polygon.map(p=>p[1]))/tile));
    color.set(hex);
    for(let r=y0;r<=y1;r++)for(let c=x0;c<=x1;c++){
      const index=Math.floor(r/subdivision)*data.width+Math.floor(c/subdivision);if(data.domain[index]===3)continue;
      let clipped=polygon;
      for(const [axis,bound,greater]of [[0,c*tile,true],[0,(c+1)*tile,false],[1,r*tile,true],[1,(r+1)*tile,false]] as const)clipped=clipRoadPolygon(clipped,axis,bound,greater);
      if(clipped.length<3)continue;
      // A mapped road follows source DSM, including a coastal cell whose
      // centre is classified as sea. The -2 m seabed is a water illustration,
      // not measured road elevation: using it buried the coastal connection.
      const base=elevations[index]/1000;
      const y=base+lift;
      for(let i=1;i<clipped.length-1;i++){
        const [a,b,d]=[clipped[0],clipped[i],clipped[i+1]];
        if(Math.abs((b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]))<1e-8)continue;
        const signed=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);
        for(const p of signed>0?[a,d,b]:[a,b,d]){const sampled=displayHeight?.(p[0],p[1]);const roadY=sampled===undefined?y:(sampled<-.15?Math.max(sampled,base):sampled)+lift;positions.push(p[0]-width/2,roadY,p[1]-height/2);colors.push(color.r,color.g,color.b);cells.push(index);heights.push(lift);}
      }patches++;
    }
  };
  const stroke=(points:Point[],strokeWidth:number,hex:string,lift:number)=>{
    const normals:Point[]=points.slice(1).map((p,i)=>{const dx=p[0]-points[i][0],dy=p[1]-points[i][1],l=Math.hypot(dx,dy)||1;return[-dy/l,dx/l];});
    const offsets=points.map((_,i)=>{
      const a=normals[Math.max(0,i-1)],b=normals[Math.min(normals.length-1,i)],x=a[0]+b[0],y=a[1]+b[1],l=Math.hypot(x,y);
      if(l<.01)return[b[0]*strokeWidth/2,b[1]*strokeWidth/2] as Point;
      const mx=x/l,my=y/l,scale=strokeWidth/2/Math.max(.4,mx*b[0]+my*b[1]);return[mx*scale,my*scale] as Point;
    });
    for(let i=1;i<points.length;i++){
      if(!clipSegment([points[i-1][0]+strokeWidth/2,points[i-1][1]+strokeWidth/2],[points[i][0]+strokeWidth/2,points[i][1]+strokeWidth/2],width+strokeWidth,height+strokeWidth))continue;
      const a=points[i-1],b=points[i],u=offsets[i-1],v=offsets[i];
      patch([[a[0]+u[0],a[1]+u[1]],[b[0]+v[0],b[1]+v[1]],[b[0]-v[0],b[1]-v[1]],[a[0]-u[0],a[1]-u[1]]],hex,lift);
    }
    // Round endpoints join independently mapped OSM ways without extending a
    // route or drawing a connection unsupported by the source coordinates.
    for(const p of [points[0],points.at(-1)!]){
      if(p[0]<-strokeWidth||p[1]<-strokeWidth||p[0]>width+strokeWidth||p[1]>height+strokeWidth)continue;
      patch(Array.from({length:8},(_,i)=>[p[0]+Math.cos(i*Math.PI/4)*strokeWidth/2,p[1]+Math.sin(i*Math.PI/4)*strokeWidth/2] as Point),hex,lift);
    }
  };
  const roads=(data.roads??[]).map(road=>({...road,points:road.points.filter((p,i)=>!i||Math.hypot(p[0]-road.points[i-1][0],p[1]-road.points[i-1][1])>.001),visualWidth:road.widthM??style.roadWidthsM[road.classification as keyof typeof style.roadWidthsM]??3.5})).filter(r=>r.points.length>1);
  // All asphalt is above all shoulders, including at intersections.
  for(const road of roads)stroke(road.points,road.visualWidth+style.roadShoulderM*2,style.roadEdge,.055);
  for(const road of roads)stroke(road.points,road.visualWidth,style.road,.08);
  for(const road of roads.filter(r=>r.visualWidth>=6)){
    let distance=0;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<.001)continue;
      for(let t=(9-distance%9)%9;t<length;t+=9){const end=Math.min(length,t+4);stroke([[a[0]+dx*t/length,a[1]+dy*t/length],[a[0]+dx*end/length,a[1]+dy*end/length]],.16,style.roadMarking,.105);}
      distance+=length;
    }
  }
  const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(positions,3)).setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();geometry.computeBoundingSphere();geometry.userData={patches,sourceRoads:roads.length};
  return{geometry,cells,heights};
}
