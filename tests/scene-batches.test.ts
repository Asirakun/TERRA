import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SceneBatches, pickedAssetId } from '../src/lib/scene-batches';

function fixture() {
  const source = new THREE.Group(), geometry = new THREE.BoxGeometry(2, 4, 2), material = new THREE.MeshBasicMaterial();
  for (const [index, x] of [-5, 5].entries()) {
    const root = new THREE.Group(); root.position.set(x, 1, 0);
    const child = new THREE.Mesh(geometry, material); child.position.y = 2;
    child.userData.assetId = `house-${index}`; root.add(child); source.add(root);
  }
  const batch = new SceneBatches(source); batch.rebuild(); batch.group.updateMatrixWorld(true);
  return { source, geometry, material, batch };
}

test('repeated Blender parts share one batch while retaining transforms and building IDs', () => {
  const { batch } = fixture();
  assert.equal(batch.group.children.length, 1);
  const mesh = batch.group.children[0] as THREE.InstancedMesh;
  assert.equal(mesh.count, 2);
  const matrix = new THREE.Matrix4(); mesh.getMatrixAt(1, matrix);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(matrix).toArray(), [5, 3, 0]);
  const hits = new THREE.Raycaster(new THREE.Vector3(5, 3, 10), new THREE.Vector3(0, 0, -1)).intersectObject(mesh);
  assert.equal(pickedAssetId(hits[0]), 'house-1'); batch.dispose();
});

test('hidden buildings cannot be picked; moving a source refreshes instance bounds', () => {
  const { batch, source } = fixture(); source.children[0].visible = false;
  source.children[1].position.x = 35; batch.update();
  const mesh = batch.group.children[0] as THREE.InstancedMesh;
  assert.equal(mesh.count, 1); assert.deepEqual(mesh.userData.assetIds, ['house-1']);
  assert.equal(new THREE.Raycaster(new THREE.Vector3(-5, 3, 10), new THREE.Vector3(0, 0, -1)).intersectObject(mesh).length, 0);
  const hit = new THREE.Raycaster(new THREE.Vector3(35, 3, 10), new THREE.Vector3(0, 0, -1)).intersectObject(mesh)[0];
  assert.equal(pickedAssetId(hit), 'house-1'); batch.dispose();
});

test('rebuilding and releasing instance buffers preserves cached source geometry/materials', () => {
  const { batch, geometry, material } = fixture(); let geometryDisposals = 0, materialDisposals = 0, instanceDisposals = 0;
  geometry.addEventListener('dispose', () => geometryDisposals++); material.addEventListener('dispose', () => materialDisposals++);
  (batch.group.children[0] as THREE.InstancedMesh).addEventListener('dispose', () => instanceDisposals++);
  batch.rebuild(); batch.dispose();
  assert.equal(instanceDisposals, 1); assert.equal(geometryDisposals, 0); assert.equal(materialDisposals, 0);
});
