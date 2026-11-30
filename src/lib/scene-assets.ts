import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
export interface AssetManifest { version: string; assets: { id: string; url: string; triangles: number; bytes: number; dimensions: [number, number, number] }[] }
export interface Placement { vegetation: { asset: string; x: number; y: number; scale: number; rotation: number }[]; infrastructure: { asset: string; x: number; y: number; scale: number; rotation: number }[] }
export interface AssetLibrary { models: Map<string, THREE.Group>; manifest: AssetManifest; placement: Placement }
const pending = new Map<string,Promise<AssetLibrary>>();
let settlement:Promise<THREE.Group>|null=null;
export function loadEretanSettlement():Promise<THREE.Group>{
  settlement??=(async()=>{
    const response=await fetch('/models/eretan/settlement-v1.glb',{cache:'no-cache',signal:AbortSignal.timeout(35000)});
    if(!response.ok)throw new Error('Model kawasan Eretan belum dapat dimuat.');
    const gltf=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');return gltf.scene;
  })().catch(error=>{settlement=null;throw error;});
  return settlement;
}
/** Bounded shared kit: geometry and materials survive route changes. */
export function loadAssetLibrary(requiredIds?: string[]): Promise<AssetLibrary> {
  const key=requiredIds?[...requiredIds].sort().join(','):'all';
  const cached=pending.get(key);if(cached)return cached;
  const loading = (async () => {
    // Revalidate mutable layout files after a deployment, even if a previous
    // response was cached for an hour. Heavy GLB geometry is still shared.
    const responses = await Promise.all([fetch('/models/terra/manifest.json', { cache: 'no-cache' }), fetch('/models/terra/placement.json', { cache: 'no-cache' })]);
    if (responses.some(r => !r.ok)) throw new Error('Manifest model belum dapat dimuat.');
    const [manifest, placement] = await Promise.all(responses.map(r => r.json())) as [AssetManifest, Placement];
    const loader = new GLTFLoader(), models = new Map<string, THREE.Group>();
    const assets=requiredIds?manifest.assets.filter(asset=>requiredIds.includes(asset.id)):manifest.assets;
    if(requiredIds?.some(id=>!assets.some(asset=>asset.id===id)))throw new Error('Model intervensi tidak ada pada manifest.');
    await Promise.all(assets.map(async asset => {
      const gltf = await loader.loadAsync(asset.url);
      gltf.scene.traverse(obj => { if (obj instanceof THREE.Mesh) { obj.geometry.userData.terraShared = true; obj.castShadow = true; obj.receiveShadow = true; (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => { m.userData.terraShared = true; }); } });
      models.set(asset.id, gltf.scene);
    }));
    return { models, manifest, placement };
  })().catch(error => { pending.delete(key); throw error; });
  pending.set(key,loading);return loading;
}
export function disposeOwned(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  root.traverse(object => { if (object instanceof THREE.InstancedMesh) object.dispose(); if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) { if (!object.geometry.userData.terraShared) geometries.add(object.geometry); (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => { if (!m.userData.terraShared) materials.add(m); }); } });
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
}
