import * as THREE from 'three';
import type { Dataset, Point } from './types';

export function createRealBuildings(dataset: Dataset, elevations: number[], source:THREE.Group,displayHeight?:(x:number,y:number)=>number) {
  if(source.userData.datasetId!==dataset.id||source.userData.assetCount!==dataset.assets.length)throw new Error('Model Blender tidak cocok dengan dataset aktif.');
  const group=new THREE.Group(),roofs=new Map<string,number>();
  const cell=([x,y]:Point)=>Math.max(0,Math.min(dataset.height-1,Math.floor(y/dataset.cellSizeM)))*dataset.width+Math.max(0,Math.min(dataset.width-1,Math.floor(x/dataset.cellSizeM)));
  const bases=dataset.assets.map(asset=>{
    const indices=[cell([asset.x,asset.y]),...(asset.footprint??[]).map(cell)];
    const current=displayHeight?Math.max(...[[asset.x,asset.y],...(asset.footprint??[])].map(([x,y])=>displayHeight(x,y))):Math.max(...indices.map(i=>elevations[i]))/1000;
    return{original:Math.max(...indices.map(i=>dataset.elevations[i]))/1000,current};
  });
  source.updateMatrixWorld(true);
  source.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    const geometry=object.geometry.clone();delete geometry.userData.terraShared;
    geometry.applyMatrix4(object.matrixWorld);
    const positions=geometry.getAttribute('position'),meta=geometry.getAttribute('_terra_meta');
    if(!meta)throw new Error('Atribut bangunan Blender tidak tersedia.');
    for(let i=0;i<positions.count;i++){
      const index=meta.getX(i),groundCell=meta.getY(i)-1,base=bases[index];
      if(!base)throw new Error('ID bangunan pada model tidak cocok.');
      const delta=groundCell<0?base.current-base.original:displayHeight?displayHeight(positions.getX(i)+dataset.width*dataset.cellSizeM/2,positions.getZ(i)+dataset.height*dataset.cellSizeM/2)-dataset.elevations[groundCell]/1000:(elevations[groundCell]-dataset.elevations[groundCell])/1000;
      const y=positions.getY(i)+delta;positions.setY(i,y);
      const id=dataset.assets[index].id;roofs.set(id,Math.max(roofs.get(id)??-Infinity,y));
    }
    positions.needsUpdate=true;geometry.computeBoundingSphere();geometry.computeBoundingBox();
    const ids:string[]=[],index=geometry.index;
    for(let i=0;i<(index?.count??positions.count);i+=3)ids.push(dataset.assets[meta.getX(index?index.getX(i):i)].id);
    const material=(object.material as THREE.Material).clone();delete material.userData.terraShared;
    // Ground/roads retain contact shadows. Avoid self-shadow banding on small
    // roof slopes in the district-wide shadow map, and save fragment sampling.
    const mesh=new THREE.Mesh(geometry,material);mesh.name=object.name;mesh.castShadow=true;mesh.receiveShadow=false;
    mesh.userData={assetIdsByFace:ids,facility:object.userData.facility};group.add(mesh);
  });
  group.userData.styleVersion=source.userData.styleVersion;
  return{group,roofs};
}

/** Clip source road segments to the study rectangle before placing a visual
 * carriageway. The fallback line width is styling, never source measurement.
 */
export function clipSegment(a:Point,b:Point,width:number,height:number):[Point,Point]|null{
  const dx=b[0]-a[0],dy=b[1]-a[1];let t0=0,t1=1;
  const p=[-dx,dx,-dy,dy],q=[a[0],width-a[0],a[1],height-a[1]];
  for(let i=0;i<4;i++){if(p[i]===0){if(q[i]<0)return null;}else{const t=q[i]/p[i];if(p[i]<0)t0=Math.max(t0,t);else t1=Math.min(t1,t);if(t0>t1)return null;}}
  return[[a[0]+dx*t0,a[1]+dy*t0],[a[0]+dx*t1,a[1]+dy*t1]];
}
