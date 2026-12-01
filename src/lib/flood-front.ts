import type {Dataset,SimulationOutput} from './types';
import {UNKNOWN_DEPTH} from './simulation/engine';

export interface FloodFrame {fractions:number[];levels:number[];parents:number[];distances:number[];progress:number}
export interface FloodTransition {from:FloodFrame;to:FloodFrame;started:number;duration:number;maxStep:number;maxOldStep:number}
export function settledFlood(data:Dataset,result:SimulationOutput,waterMm:number):FloodFrame{
  return{fractions:data.domain.map((d,i)=>d===2||d===1&&result.mask[i]===2?1:0),levels:result.waterSurfaceMm??data.domain.map((d,i)=>d===2||result.mask[i]===2?waterMm:UNKNOWN_DEPTH),parents:result.flowParent??data.domain.map(()=>-1),distances:result.flowDistance??data.domain.map(()=>0),progress:1};
}
export function floodTransition(from:FloodFrame,to:FloodFrame,started:number):FloodTransition{
  return{from,to,started,duration:1800,maxStep:Math.max(1,...to.distances),maxOldStep:Math.max(1,...from.distances)};
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function floodFrame(plan:FloodTransition,time:number,instant=false):FloodFrame{
  const progress=instant?1:clamp((time-plan.started)/plan.duration);if(progress===1)return plan.to;
  const fractions:number[]=[],levels:number[]=[],parents:number[]=[],distances:number[]=[];
  for(let i=0;i<plan.to.fractions.length;i++){
    const before=plan.from.fractions[i],after=plan.to.fractions[i],retreat=after<before||plan.to.levels[i]<plan.from.levels[i];
    const max=retreat?plan.maxOldStep:plan.maxStep,d=retreat?Math.max(0,plan.from.distances[i]):Math.max(0,plan.to.distances[i]);
    const phase=clamp(progress*(max+1)-(retreat?max-d:d)),ease=phase*phase*(3-2*phase);
    fractions.push(before+(after-before)*phase);
    // A newly arriving column travels horizontally at its surface elevation;
    // it never grows vertically through previously dry buildings or ground.
    levels.push(before===0?plan.to.levels[i]:after===0?plan.from.levels[i]:Math.round(plan.from.levels[i]+(plan.to.levels[i]-plan.from.levels[i])*ease));
    parents.push(retreat?plan.from.parents[i]:plan.to.parents[i]);distances.push(retreat?plan.from.distances[i]:plan.to.distances[i]);
  }
  return{fractions,levels,parents,distances,progress};
}
export function fractionContains(data:Dataset,frame:FloodFrame,x:number,y:number){
  const c=Math.floor(x/data.cellSizeM),r=Math.floor(y/data.cellSizeM);if(c<0||r<0||c>=data.width||r>=data.height)return false;
  const i=r*data.width+c,f=frame.fractions[i];if(f>=1)return true;if(f<=0)return false;
  const px=x/data.cellSizeM-c,py=y/data.cellSizeM-r,parent=frame.parents[i];
  return parent===i-1?px<=f:parent===i+1?px>=1-f:parent===i+data.width?py>=1-f:py<=f;
}
