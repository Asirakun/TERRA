import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {CoastalWorldSource,WorldLayout} from './coastal-world';
export interface WorldManifest {version:string;datasetId:string;datasetChecksum:string;trees:number;poles:number;wireSpans:number;models:{id:string;url:string;triangles:number;bytes:number;sha256:string}[]}
export interface WorldLibrary {source:CoastalWorldSource;layout:WorldLayout;manifest:WorldManifest;models:Map<string,THREE.Group>}
let pending:Promise<WorldLibrary>|null=null;
export function loadCoastalWorld():Promise<WorldLibrary>{
  pending??=(async()=>{
    const root='/models/eretan-world/';
    const responses=await Promise.all(['manifest.json','source.json','layout.json'].map(path=>fetch(root+path,{cache:'no-cache',signal:AbortSignal.timeout(35000)})));
    if(responses.some(r=>!r.ok))throw Error('Lingkungan Blender belum dapat dimuat.');
    const[manifest,source,layout]=await Promise.all(responses.map(r=>r.json())) as [WorldManifest,CoastalWorldSource,WorldLayout];
    if(source.datasetId!==manifest.datasetId||layout.datasetId!==manifest.datasetId||source.datasetChecksum!==manifest.datasetChecksum||layout.datasetChecksum!==manifest.datasetChecksum||source.crs!=='EPSG:32749'||source.heightsM.length!==source.rows*source.columns||source.coastline.points.length<2)throw Error('Sumber terrain tidak cocok dengan kawasan.');
    if(['terrain','tree','palm','pole'].some(id=>!manifest.models.some(m=>m.id===id)))throw Error('Kit lingkungan tidak lengkap.');
    const loader=new GLTFLoader(),models=new Map<string,THREE.Group>();
    await Promise.all(manifest.models.map(async item=>{
      if(item.url!==root+item.id+'.glb')throw Error('URL kit tidak valid.');
      const gltf=await loader.loadAsync(item.url);gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry.userData.terraShared=true;object.castShadow=item.id!=='terrain';object.receiveShadow=false;(Array.isArray(object.material)?object.material:[object.material]).forEach(m=>{m.userData.terraShared=true;});}});
      models.set(item.id,gltf.scene);
    }));
    return{manifest,source,layout,models};
  })().catch(error=>{pending=null;throw error;});return pending;
}
export function cloneWorldGround(library:WorldLibrary){
  let mesh:THREE.Mesh|undefined;
  library.models.get('terrain')!.traverse(object=>{if(object instanceof THREE.Mesh)mesh=object;});
  if(!mesh)throw Error('Mesh terrain Blender tidak ditemukan.');
  const result:THREE.BufferGeometry=mesh.geometry.clone();delete result.userData.terraShared;result.applyMatrix4(mesh.matrixWorld);return result;
}
