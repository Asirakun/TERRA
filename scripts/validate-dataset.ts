import { writeFile, mkdir } from 'node:fs/promises';
import { DEMO, BASELINE_INPUT, demoLevee } from '../src/lib/dataset';
import { createRun, validate } from '../src/lib/simulation/engine';
async function main() {
validate(DEMO, BASELINE_INPUT);
const baseline = await createRun(DEMO, BASELINE_INPUT), alternative = await createRun(DEMO, { ...BASELINE_INPUT, interventions: [demoLevee()] });
if (alternative.metrics.areaInundatedM2 >= baseline.metrics.areaInundatedM2) throw new Error('Fixture mitigasi tidak mengurangi genangan.');
await mkdir('public/data', { recursive: true });
await writeFile('public/data/synthetic-1.0.0.json', JSON.stringify(DEMO));
await writeFile('public/data/manifest.json', JSON.stringify({ id: DEMO.id, mode: DEMO.mode, version: DEMO.version, checksum: baseline.datasetChecksum, width: DEMO.width, height: DEMO.height, cellSizeM: DEMO.cellSizeM, horizontalCrs: DEMO.crs, verticalDatum: DEMO.verticalDatum, dataUrl: '/data/synthetic-1.0.0.json', license: 'MIT', attribution: 'TERRA synthetic dataset generator, seed 9041', baselineExpected: { inputHash: baseline.inputHash, resultChecksum: baseline.resultChecksum, metrics: baseline.metrics }, alternativeExpected: { resultChecksum: alternative.resultChecksum, metrics: alternative.metrics } }, null, 2));
console.log(JSON.stringify({ valid: true, datasetChecksum: baseline.datasetChecksum, baseline: baseline.metrics, alternative: alternative.metrics }, null, 2));
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
