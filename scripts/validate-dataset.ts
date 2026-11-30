import { writeFile, mkdir } from 'node:fs/promises';
import { ACTIVE_DATASET as DEMO, ACTIVE_BASELINE_INPUT as BASELINE_INPUT, regionLevee as demoLevee } from '../src/lib/dataset';
import { createRun, validate } from '../src/lib/simulation/engine';
async function main() {
validate(DEMO, BASELINE_INPUT);
const baseline = await createRun(DEMO, BASELINE_INPUT), highWater=await createRun(DEMO,{...BASELINE_INPUT,waterLevelMm:3000}),alternative = await createRun(DEMO, { ...BASELINE_INPUT,waterLevelMm:3000, interventions: [demoLevee()] });
if (alternative.metrics.areaInundatedM2 >= highWater.metrics.areaInundatedM2) throw new Error('Skenario penghalang tidak mengurangi genangan pada muka air yang sama.');
await mkdir('public/data', { recursive: true });
await writeFile('public/data/eretan/dataset.json', JSON.stringify(DEMO));
await writeFile('public/data/manifest.json', JSON.stringify({ id: DEMO.id, mode: DEMO.mode, version: DEMO.version, checksum: baseline.datasetChecksum, width: DEMO.width, height: DEMO.height, cellSizeM: DEMO.cellSizeM, horizontalCrs: DEMO.crs, verticalDatum: DEMO.verticalDatum, dataUrl: '/data/eretan/dataset.json',sources:DEMO.sources,qualityNotes:DEMO.qualityNotes, baselineExpected: { inputHash: baseline.inputHash, resultChecksum: baseline.resultChecksum, metrics: baseline.metrics },highWaterExpected:{input:highWater.input,metrics:highWater.metrics}, alternativeExpected: { input:alternative.input,resultChecksum: alternative.resultChecksum, metrics: alternative.metrics } }, null, 2));
console.log(JSON.stringify({ valid: true, datasetChecksum: baseline.datasetChecksum,baseline:baseline.metrics,highWater:highWater.metrics,alternative:alternative.metrics }, null, 2));
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
