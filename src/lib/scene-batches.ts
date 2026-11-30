import * as THREE from 'three';

interface Batch {
  mesh: THREE.InstancedMesh;
  sources: THREE.Mesh[];
}

/** Keep the editable hierarchy off the rendered scene. Repeated parts of the
 * Blender kit share one draw call, while instance IDs retain building picking.
 * Geometry/materials belong to the source hierarchy, never to this batch.
 */
export class SceneBatches {
  readonly group = new THREE.Group();
  private batches: Batch[] = [];

  constructor(private readonly source: THREE.Group) {}

  rebuild() {
    this.dispose();
    const parts = new Map<string, THREE.Mesh[]>();
    this.source.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const key = [object.geometry.uuid, ...materials.map(material => material.uuid), object.castShadow, object.receiveShadow, object.renderOrder].join(':');
      const items = parts.get(key) ?? [];
      items.push(object); parts.set(key, items);
    });
    for (const sources of parts.values()) {
      const first = sources[0];
      const mesh = new THREE.InstancedMesh(first.geometry, first.material, sources.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow;
      mesh.renderOrder = first.renderOrder;
      mesh.userData.assetIds = [];
      this.group.add(mesh); this.batches.push({ mesh, sources });
    }
    this.update();
  }

  update() {
    this.source.updateMatrixWorld(true);
    for (const { mesh, sources } of this.batches) {
      const ids: (string | undefined)[] = [];
      let count = 0;
      for (const source of sources) {
        let visible = true;
        for (let node: THREE.Object3D | null = source; node; node = node.parent) {
          if (!node.visible) { visible = false; break; }
          if (node === this.source) break;
        }
        if (!visible) continue;
        mesh.setMatrixAt(count++, source.matrixWorld);
        ids.push(source.userData.assetId as string | undefined);
      }
      mesh.count = count; mesh.visible = count > 0;
      mesh.userData.assetIds = ids;
      mesh.instanceMatrix.needsUpdate = true;
      // InstancedMesh uses its own bounds for both culling and raycasting.
      // Recompute only after placement/visibility changes, never each frame.
      mesh.computeBoundingSphere();
    }
  }

  dispose() {
    for (const { mesh } of this.batches) mesh.dispose();
    this.batches = []; this.group.clear();
  }
}

export function pickedAssetId(hit: THREE.Intersection): string | undefined {
  if (hit.instanceId !== undefined) return hit.object.userData.assetIds?.[hit.instanceId];
  if(hit.faceIndex!==undefined&&hit.faceIndex!==null)return hit.object.userData.assetIdsByFace?.[hit.faceIndex]??hit.object.userData.assetId;
  return hit.object.userData.assetId as string | undefined;
}
