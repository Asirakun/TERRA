import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEMO, BASELINE_INPUT } from '../src/lib/dataset';
import { simulate } from '../src/lib/simulation/engine';
import { floodVolume } from '../src/lib/flood-volume';

test('the full retention basin footprint has known terrain and can be submerged', () => {
  const placement = JSON.parse(readFileSync('public/models/terra/placement.json', 'utf8'));
  const pond = placement.infrastructure.find((item: { asset: string }) => item.asset === 'retention');
  assert.ok(pond);
  const result = simulate(DEMO, { ...BASELINE_INPUT, waterLevelMm: 5000 });
  const cells = new Set<number>();
  // Native basin bounding footprint includes its planted rim.
  for (let x = pond.x - 6.6; x <= pond.x + 6.6; x += .5) for (let y = pond.y - 5.3; y <= pond.y + 5.3; y += .5) {
    const i = Math.floor(y / 10) * DEMO.width + Math.floor(x / 10); cells.add(i);
    assert.equal(DEMO.domain[i], 1, 'Infrastructure must not straddle unknown terrain.');
    assert.equal(result.mask[i], 2, 'Connected floodwater must reach the basin.');
    assert.ok(result.effectiveElevation[i] / 1000 + 1.4 * pond.scale < 5, 'The basin rim must be below the water.');
  }
  const data = floodVolume(DEMO, result.mask, result.effectiveElevation);
  for (const i of cells) {
    const x = i % DEMO.width * 10 - 160, z = Math.floor(i / DEMO.width) * 10 - 120;
    assert.ok(data.positions.some((value, p) => p % 3 === 0 && value === x && data.positions[p + 2] === z && data.top[p / 3] === 1));
  }
  assert.equal(DEMO.domain[22 * 32 + 29], 3, 'Unknown terrain remains unknown.');
});
