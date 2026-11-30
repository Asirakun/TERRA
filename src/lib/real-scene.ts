import * as THREE from 'three';
import { visualHeight } from './dataset';
import type { Dataset, Point } from './types';

export function createRealBuildings(dataset: Dataset, elevations: number[]) {
  const group=new THREE.Group(),roofs=new Map<string,number>();
  const width=dataset.width*dataset.cellSizeM,height=dataset.height*dataset.cellSizeM;
  const ground=([x,y]:Point)=>{const c=Math.max(0,Math.min(dataset.width-1,Math.floor(x/dataset.cellSizeM))),r=Math.max(0,Math.min(dataset.height-1,Math.floor(y/dataset.cellSizeM)));return elevations[r*dataset.width+c]/1000;};
  for(const facility of [false,true]){
    const positions:number[]=[],colors:number[]=[],ids:string[]=[];
    const wall=new THREE.Color('#f5f9ff'),roof=new THREE.Color(facility?'#3677e6':'#87b8f4');
    const triangle=(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,color:THREE.Color,id:string)=>{
      positions.push(...a.toArray(),...b.toArray(),...c.toArray());for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);ids.push(id);
    };
    for(const asset of dataset.assets.filter(asset=>asset.isPublicFacility===facility)){
      const points=asset.footprint;if(!points||points.length<3)continue;
      const base=points.map(ground),top=Math.max(ground([asset.x,asset.y]),...base)+visualHeight(asset);roofs.set(asset.id,top);
      const bottom=points.map(([x,z],i)=>new THREE.Vector3(x-width/2,base[i],z-height/2));
      const upper=points.map(([x,z])=>new THREE.Vector3(x-width/2,top,z-height/2));
      for(let i=0;i<points.length;i++){const j=(i+1)%points.length;triangle(bottom[i],bottom[j],upper[j],wall,asset.id);triangle(bottom[i],upper[j],upper[i],wall,asset.id);}
      for(const[a,b,c]of THREE.ShapeUtils.triangulateShape(points.map(([x,y])=>new THREE.Vector2(x,y)),[]))triangle(upper[a],upper[c],upper[b],roof,asset.id);
    }
    if(!positions.length)continue;
    const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(positions,3)).setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide}));
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData={assetIdsByFace:ids,facility};group.add(mesh);
  }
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
