import type {Dataset,Point} from './types';
import type {FloodFrame} from './flood-front';
import type {FloodSurfacePatch} from './flood-volume';
import {UNKNOWN_DEPTH} from './simulation/engine';

/** Shape the visible shore of a coast cell or a surrounded dry mound.
 * This is a display interpolation inside the original cell, not another flood
 * calculation. NoData, barriers and cells awaiting the animation are excluded.
 * Only triangle regions connected to an already wet edge receive water.
 */
export function floodBoundaryPatches(data:Dataset,mask:number[],frame:FloodFrame,barriers:number[],height:(x:number,y:number)=>number,targetWaterMm:number,coastDistance?:(x:number,y:number)=>number):FloodSurfacePatch[]{
  const patches:FloodSurfacePatch[]=[],size=data.cellSizeM,parts=6,step=size/parts,epsilon=1e-6;
  for(let cell=0;cell<mask.length;cell++){
    if(data.domain[cell]!==1||mask[cell]!==1||frame.fractions[cell]>0||(frame.parents[cell]>=0&&frame.levels[cell]>targetWaterMm)||(barriers[cell]!==undefined&&barriers[cell]!==UNKNOWN_DEPTH))continue;
    const column=cell%data.width,row=Math.floor(cell/data.width),x=column*size,y=row*size;
    const neighbours=[row?cell-data.width:-1,column<data.width-1?cell+1:-1,row<data.height-1?cell+data.width:-1,column?cell-1:-1];
    const levels=neighbours.map(i=>i>=0&&frame.fractions[i]>=1&&[1,2].includes(data.domain[i])?frame.levels[i]:UNKNOWN_DEPTH);
    const waterMm=Math.max(...levels);if(waterMm===UNKNOWN_DEPTH)continue;
    const wetEdges=levels.filter(v=>v===waterMm).length,coastal=coastDistance&&Math.abs(coastDistance(x+size/2,y+size/2))<size*1.5;
    if(wetEdges<3&&!coastal)continue;
    const water=waterMm/1000,vertices:{point:Point;ground:number}[]=[];
    for(let r=0;r<=parts;r++)for(let c=0;c<=parts;c++){const point:Point=[x+c*step,y+r*step];vertices.push({point,ground:height(...point)});}
    type Node={polygon:Point[];groundM:number;adjacent:number[];reached:boolean};
    const nodes:Node[]=[],edges=new Map<string,number>(),queue:number[]=[];
    const touches=(polygon:Point[],axis:0|1,value:number)=>{const along=polygon.filter(p=>Math.abs(p[axis]-value)<epsilon).map(p=>p[1-axis]);return along.length>1&&Math.max(...along)-Math.min(...along)>epsilon;};
    for(let r=0;r<parts;r++)for(let c=0;c<parts;c++){
      const a=r*(parts+1)+c,b=a+parts+1;
      for(const ids of[[a,b,b+1],[a,b+1,a+1]]){
        const polygon:Point[]=[];
        for(let j=0;j<3;j++){
          const from=vertices[ids[j]],to=vertices[ids[(j+1)%3]],inside=from.ground<water,otherInside=to.ground<water;
          if(inside)polygon.push(from.point);
          if(inside!==otherInside){const t=(water-from.ground)/(to.ground-from.ground);polygon.push([from.point[0]+(to.point[0]-from.point[0])*t,from.point[1]+(to.point[1]-from.point[1])*t]);}
        }
        if(polygon.length<3)continue;
        const index=nodes.length,node:Node={polygon,groundM:Math.min(...ids.map(i=>vertices[i].ground)),adjacent:[],reached:false};nodes.push(node);
        const seed=(levels[0]===waterMm&&touches(polygon,1,y))||(levels[1]===waterMm&&touches(polygon,0,x+size))||(levels[2]===waterMm&&touches(polygon,1,y+size))||(levels[3]===waterMm&&touches(polygon,0,x));
        if(seed){node.reached=true;queue.push(index);}
        for(let j=0;j<3;j++){
          const p=ids[j],q=ids[(j+1)%3];if(Math.min(vertices[p].ground,vertices[q].ground)>=water)continue;
          const key=p<q?`${p}:${q}`:`${q}:${p}`,previous=edges.get(key);
          if(previous===undefined)edges.set(key,index);else{node.adjacent.push(previous);nodes[previous].adjacent.push(index);}
        }
      }
    }
    for(let head=0;head<queue.length;head++)for(const next of nodes[queue[head]].adjacent)if(!nodes[next].reached){nodes[next].reached=true;queue.push(next);}
    for(const node of nodes)if(node.reached)patches.push({cell,polygon:node.polygon,groundM:node.groundM,waterLevelMm:waterMm});
  }
  return patches;
}
