import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE_INPUT, createDemoDataset, ACTIVE_DATASET, ACTIVE_BASELINE_INPUT } from '../src/lib/dataset';
import { createRun } from '../src/lib/simulation/engine';
import { csvCell, metricsCsv, assetsCsv, inputsJson } from '../src/lib/report';
import { parseImport } from '../src/lib/storage';
test('CSV neutralizes string formulas while preserving negative numeric values', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"'); assert.equal(csvCell('+CMD'), '"\'+CMD"'); assert.equal(csvCell(-5), '-5'); assert.equal(csvCell(null), ''); assert.equal(csvCell('a,b'), '"a,b"');
});
test('metrics and assets CSV contain actual run values with unit columns', async () => {
  const run = await createRun(createDemoDataset(), BASELINE_INPUT); const csv = metricsCsv(run);
  assert.ok(csv.startsWith('\ufeff')); assert.ok(csv.includes('area_inundated_m2')); assert.ok(csv.includes(String(run.metrics.areaInundatedM2))); assert.ok(csv.includes(run.inputHash)); assert.equal(assetsCsv(run).split('\r\n').length, 41);
});
test('JSON import round-trips only supported input and never trusts uploaded results', async () => {
  const run = await createRun(ACTIVE_DATASET, ACTIVE_BASELINE_INPUT);
  const scenario = { id: crypto.randomUUID(), name: 'Eksperimen Lokal', description: '', revision: 1, createdAt: run.createdAt, updatedAt: run.createdAt, input: ACTIVE_BASELINE_INPUT, run };
  const value = inputsJson(scenario); const parsed = parseImport(value); assert.deepEqual(parsed.input, ACTIVE_BASELINE_INPUT); assert.equal(parsed.name, scenario.name); assert.equal('run' in parsed, false);
  assert.throws(() => parseImport(value.replace(ACTIVE_DATASET.version, 'unknown-v2')), /dataset/); assert.throws(() => parseImport(JSON.stringify({ schemaVersion: 'untrusted' })), /Versi/);
});
