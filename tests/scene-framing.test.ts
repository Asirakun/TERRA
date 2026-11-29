import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fitDistrict } from '../src/lib/scene-framing';

test('initial overview fits the whole district between the fixed navigation, dock, and metrics', () => {
  for (const position of [new THREE.Vector3(310, 320, 370), new THREE.Vector3(0, 579, .001)]) {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 2000);
    camera.position.copy(position); fitDistrict(camera, new THREE.Vector3(), 1358, 936, true);
    const xs: number[] = [];
    for (const x of [-160, 160]) for (const y of [-7, 10]) for (const z of [-120, 120]) {
      const p = new THREE.Vector3(x, y, z).project(camera), px = (p.x + 1) * 1358 / 2, py = (1 - p.y) * 936 / 2;
      assert.ok(px >= 165 - .01 && px <= 979 + .01);
      assert.ok(py >= 138 - .01 && py <= 786 + .01); xs.push(px);
    }
    assert.ok(Math.max(...xs) - Math.min(...xs) > 800, 'Use the available width rather than an oversized fixed frustum.');
  }
});

test('framing follows the layout breakpoint even when the canvas is narrower than the browser', () => {
  for (const [width, desktop] of [[818, true], [800, false], [390, false]] as const) {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 2000);
    camera.position.set(0, 579, .001); fitDistrict(camera, new THREE.Vector3(), width, 786, true, desktop);
    for (const x of [-160, 160]) for (const z of [-120, 120]) {
      const p = new THREE.Vector3(x, 0, z).project(camera), px = (p.x + 1) * width / 2;
      assert.ok(px >= (desktop ? 165 : 14) - .01);
      assert.ok(px <= width - (desktop ? 379 : 14) + .01);
    }
  }
});
