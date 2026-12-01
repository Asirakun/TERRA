import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoDataset, BASELINE_INPUT, demoLevee } from '../src/lib/dataset';
import { simulate, createRun, validate, interventionCells, validateIntervention, assertCompatible, percentChange, UNKNOWN_DEPTH, SimulationError } from '../src/lib/simulation/engine';
import type { Dataset, ScenarioInput, Intervention } from '../src/lib/types';
const input: ScenarioInput = { waterLevelMm: 1000, subsidenceMm: 0, interventions: [] };
function grid(width: number, elevations: number[], domain?: number[]): Dataset {
  return { id: 'fixture', name: 'Fixture', mode: 'synthetic', version: 'fixture-v1', width, height: elevations.length / width, cellSizeM: 10, elevations, domain: domain ?? elevations.map((_, i) => i === 0 ? 2 : 1), assets: [], crs: 'LOCAL_DEMO_METRE', verticalDatum: 'LOCAL_DEMO_ZERO' };
}
function levee(heightMm = 1000): Intervention { return { id: crypto.randomUUID(), name: 'Fixture levee', kind: 'levee', coordinates: [[15, 1], [15, 9]], heightMm, enabled: true }; }
test('SIM-01: connected low cells, depth and area match hand calculation', () => {
  const result = simulate(grid(4, [-1000, 400, 800, 1200]), input);
  assert.deepEqual(result.mask, [3, 2, 2, 1]); assert.deepEqual(result.depth, [UNKNOWN_DEPTH, 600, 200, 0]);
  assert.equal(result.metrics.areaInundatedM2, 200); assert.equal(result.metrics.maxDepthMm, 600); assert.equal(result.metrics.meanDepthMm, 400);
});
test('SIM-02: isolated low depression is not filled', () => {
  assert.deepEqual(simulate(grid(3, [-1000, 2000, 2000, 0, 2000, 0, 2000, 2000, 0]), input).mask, [3, 1, 1, 2, 1, 1, 1, 1, 1]);
});
test('SIM-03: diagonal connectivity is not enabled', () => { assert.deepEqual(simulate(grid(2, [-1000, 2000, 2000, 0]), input).mask, [3, 1, 1, 1]); });
test('SIM-04: W equal to ground is dry', () => { assert.equal(simulate(grid(2, [-1000, 1000]), input).mask[1], 1); });
test('SIM-05/06: crest equality blocks; 1 mm above crest passes numerical kernel', () => {
  const ds = grid(4, [-1000, 400, 800, 1200]), iv = levee();
  assert.deepEqual(simulate(ds, { ...input, interventions: [iv] }).mask, [3, 1, 1, 1]);
  const wet = simulate(ds, { ...input, waterLevelMm: 1001, interventions: [iv] });
  assert.deepEqual(wet.mask, [3, 2, 2, 1]); assert.deepEqual(wet.depth, [UNKNOWN_DEPTH, 601, 201, 0]);
  assert.throws(() => validate(ds, { ...input, waterLevelMm: 1001 }), /0,01/);
});
test('SIM-07: NoData is unknown and blocks traversal', () => {
  const result = simulate(grid(3, [-1000, 0, 0], [2, 3, 1]), input);
  assert.deepEqual(result.mask, [3, 4, 1]); assert.equal(result.depth[1], UNKNOWN_DEPTH); assert.equal(result.metrics.areaUnknownM2, 100);
});
test('SIM-08: overlapping raise polygons take maximum, not sum', () => {
  const ds = grid(4, [-1000, 400, 800, 1200]);
  const raise = (heightMm: number): Intervention => ({ id: crypto.randomUUID(), name: 'Raise polygon', kind: 'raise_area', coordinates: [[10.1, .1], [19.9, .1], [19.9, 9.9], [10.1, 9.9]], heightMm, enabled: true });
  const result = simulate(ds, { ...input, interventions: [raise(300), raise(600)] });
  assert.equal(result.effectiveElevation[1], 1000); assert.equal(result.metrics.inundatedCells, 0);
});
test('SIM-09: subsidence lowers ground but does not shift ocean datum', () => {
  const result = simulate(grid(2, [-1000, 1200]), { ...input, subsidenceMm: 300 }); assert.equal(result.depth[1], 100); assert.equal(result.effectiveElevation[0], -1000);
});
test('SIM-10: absent ocean and absent valid land are rejected', () => {
  assert.throws(() => simulate(grid(2, [0, 0], [1, 1]), input), /sumber air/);
  assert.throws(() => simulate(grid(2, [0, 0], [2, 2]), input), /daratan valid/);
});
test('SIM-11: supercover includes cells touched on a shared grid edge', () => {
  const ds = grid(3, [-1000, 0, 0, -1000, 0, 0], [2, 1, 1, 2, 1, 1]);
  const iv = { ...levee(), coordinates: [[20, 1], [20, 19]] as [number, number][] };
  assert.deepEqual(interventionCells(ds, iv), [1, 2, 4, 5]);
});
test('SIM-12: intervention order and names do not affect canonical hash or output', async () => {
  const ds = createDemoDataset(), a = demoLevee(), b = { ...demoLevee(), coordinates: [[20, 135], [140, 135]] as [number, number][], heightMm: 3000 };
  const x = await createRun(ds, { ...BASELINE_INPUT, interventions: [a, b] });
  const y = await createRun(ds, { ...BASELINE_INPUT, interventions: [{ ...b, name: 'Other descriptive name' }, a] });
  assert.equal(x.inputHash, y.inputHash); assert.equal(x.resultChecksum, y.resultChecksum); assert.deepEqual(x.mask, y.mask);
});
test('asset counts include facilities once and use half-open cell boundaries', () => {
  const ds = grid(3, [-1000, 0, 2000]);
  ds.assets = [ { id: 'a', name: 'Facility', category: 'health', x: 10, y: 0, isBuilding: true, isPublicFacility: true, heightM: 4 }, { id: 'b', name: 'Outer edge', category: 'residential', x: 30, y: 5, isBuilding: true, isPublicFacility: false, heightM: 4 } ];
  const result = simulate(ds, input); assert.equal(result.metrics.exposedBuildings, 1); assert.equal(result.metrics.exposedFacilities, 1); assert.equal(result.metrics.unknownAssets, 1); assert.equal(result.exposure[1].status, 'unknown');
});
test('zero inundation distinguishes mean depth N/A from maximum depth 0', () => {
  const result = simulate(grid(2, [-1000, 2000]), input); assert.equal(result.metrics.maxDepthMm, 0); assert.equal(result.metrics.meanDepthMm, null);
});
test('geometry validation rejects crossing polygons, raised sea cells, and invalid heights', () => {
  const ds = createDemoDataset();
  assert.throws(() => validateIntervention(ds, { ...demoLevee(), kind: 'raise_area', coordinates: [[30, 100], [100, 180], [30, 180], [100, 100]] }), /luas|berpotongan/);
  assert.doesNotThrow(() => validateIntervention(ds, { ...demoLevee(), coordinates: [[0, 0], [100, 0]] }));
  assert.throws(() => validateIntervention(ds, { ...demoLevee(),kind:'raise_area',heightMm:500, coordinates: [[0, 0], [100, 0],[100,10],[0,10]] }), /daratan/);
  assert.throws(() => validateIntervention(ds, { ...demoLevee(), heightMm: Number.NaN }), /Tinggi/);
});
test('disabled barriers have no effect and a lower crest never lowers ground', () => {
  const ds = grid(3, [-1000, 1200, 0]);
  assert.equal(simulate(ds, { ...input, interventions: [levee(0)] }).metrics.inundatedCells, 0);
  assert.deepEqual(simulate(ds, { ...input, interventions: [{ ...levee(5000), enabled: false }] }).mask, simulate(ds, input).mask);
});
test('comparison rejects different data and baseline zero returns N/A', async () => {
  const ds = createDemoDataset(), a = await createRun(ds, BASELINE_INPUT), b = await createRun(ds, { ...BASELINE_INPUT, waterLevelMm: 1000 });
  assert.doesNotThrow(() => assertCompatible(a, b)); assert.throws(() => assertCompatible(a, { ...b, datasetChecksum: 'different' }), /datasetChecksum/); assert.throws(() => assertCompatible(a, a), /berbeda/);
  assert.equal(percentChange(0, 0), null); assert.equal(percentChange(0, 10), null); assert.equal(percentChange(10, 5), -50);
});
test('monotonicity: raising W cannot remove wet cells; positive barriers cannot add them', () => {
  const ds = createDemoDataset(); let previous = simulate(ds, { ...input, waterLevelMm: -1000 });
  for (let waterLevelMm = -750; waterLevelMm <= 5000; waterLevelMm += 250) {
    const next = simulate(ds, { ...BASELINE_INPUT, waterLevelMm });
    previous.mask.forEach((v, i) => { if (v === 2) assert.equal(next.mask[i], 2); }); previous = next;
  }
  const baseline = simulate(ds, BASELINE_INPUT), protectedRun = simulate(ds, { ...BASELINE_INPUT, interventions: [demoLevee()] });
  protectedRun.mask.forEach((v, i) => { if (v === 2) assert.equal(baseline.mask[i], 2); });
  assert.ok(protectedRun.metrics.areaInundatedM2 < baseline.metrics.areaInundatedM2);
});
test('dataset validation rejects fractional dimensions, duplicate IDs and oversize', () => {
  const ds = createDemoDataset(); assert.throws(() => validate({ ...ds, width: 1.5 }, BASELINE_INPUT), SimulationError);
  assert.throws(() => validate({ ...ds, assets: [ds.assets[0], ds.assets[0]] }, BASELINE_INPUT), /Aset/);
  assert.throws(() => validate({ ...ds, width: 1000, height: 1000 }, BASELINE_INPUT), /Ukuran/);
});
