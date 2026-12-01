import type { Dataset, Intervention, Point, ScenarioInput, SimulationOutput, SimulationRun } from '../types.ts';

export const ALGORITHM_VERSION = 'connected-static-v2';
export const RASTERIZER_VERSION = 'supercover-center-v1';
export const METRICS_VERSION = 'representative-point-v1';
export const UNKNOWN_DEPTH = -2147483648;
export class SimulationError extends Error {
  constructor(public code: string, message: string) { super(message); this.name = 'SimulationError'; }
}
const fail = (code: string, message: string): never => { throw new SimulationError(code, message); };

export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(k => `${JSON.stringify(k)}:${canonical(record[k])}`).join(',')}}`;
}
export async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(typeof value === 'string' ? value : canonical(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}
function onSegment(p: Point, a: Point, b: Point): boolean {
  const cross = (p[1] - a[1]) * (b[0] - a[0]) - (p[0] - a[0]) * (b[1] - a[1]);
  return Math.abs(cross) < 1e-7 && p[0] >= Math.min(a[0], b[0]) - 1e-7 && p[0] <= Math.max(a[0], b[0]) + 1e-7 && p[1] >= Math.min(a[1], b[1]) - 1e-7 && p[1] <= Math.max(a[1], b[1]) + 1e-7;
}
function orient(a: Point, b: Point, c: Point) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
function intersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const x = orient(a, b, c), y = orient(a, b, d), u = orient(c, d, a), v = orient(c, d, b);
  return (x * y < 0 && u * v < 0) || (x === 0 && onSegment(c, a, b)) || (y === 0 && onSegment(d, a, b)) || (u === 0 && onSegment(a, c, d)) || (v === 0 && onSegment(b, c, d));
}
export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    if (onSegment(point, a, b)) return true;
    if (((a[1] > point[1]) !== (b[1] > point[1])) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function touchesCell(a: Point, b: Point, x: number, y: number, size: number): boolean {
  let lo = 0, hi = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const p = [-dx, dx, -dy, dy], q = [a[0] - x, x + size - a[0], a[1] - y, y + size - a[1]];
  for (let k = 0; k < 4; k++) {
    if (p[k] === 0) { if (q[k] < 0) return false; }
    else {
      const r = q[k] / p[k];
      if (p[k] < 0) lo = Math.max(lo, r); else hi = Math.min(hi, r);
      if (lo > hi) return false;
    }
  }
  return true;
}
export function interventionCells(dataset: Dataset, item: Intervention): number[] {
  const points = item.coordinates;
  const size = dataset.cellSizeM;
  const left = Math.max(0, Math.floor(Math.min(...points.map(p => p[0])) / size) - 1);
  const right = Math.min(dataset.width - 1, Math.floor(Math.max(...points.map(p => p[0])) / size));
  const top = Math.max(0, Math.floor(Math.min(...points.map(p => p[1])) / size) - 1);
  const bottom = Math.min(dataset.height - 1, Math.floor(Math.max(...points.map(p => p[1])) / size));
  const cells: number[] = [];
  for (let r = top; r <= bottom; r++) for (let c = left; c <= right; c++) {
    const touched = item.kind === 'raise_area'
      ? pointInPolygon([(c + .5) * size, (r + .5) * size], points)
      : points.slice(1).some((p, n) => touchesCell(points[n], p, c * size, r * size, size));
    if (touched) cells.push(r * dataset.width + c);
  }
  return cells;
}
export function validateIntervention(dataset: Dataset, item: Intervention): void {
  if (!item || !['levee', 'raise_area'].includes(item.kind)) fail('INVALID_GEOMETRY', 'Jenis intervensi tidak dikenal.');
  if (typeof item.name !== 'string' || item.name.trim().length < 3 || item.name.length > 80) fail('INVALID_NAME', 'Nama intervensi harus 3–80 karakter.');
  const p = item.coordinates;
  const max = item.kind === 'levee' ? 100 : 200;
  if (!Array.isArray(p) || p.length < (item.kind === 'levee' ? 2 : 3) || p.length > max) fail('INVALID_GEOMETRY', `Gunakan ${item.kind === 'levee' ? '2–100' : '3–200'} titik.`);
  if (!p.every(a => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite) && a[0] >= 0 && a[1] >= 0 && a[0] <= dataset.width * dataset.cellSizeM && a[1] <= dataset.height * dataset.cellSizeM)) fail('OUTSIDE_DOMAIN', 'Semua koordinat harus berada di dalam kawasan demo.');
  if (!Number.isInteger(item.heightMm) || item.heightMm % 10 !== 0 || item.heightMm < (item.kind === 'levee' ? 0 : 10) || item.heightMm > (item.kind === 'levee' ? 10000 : 3000)) fail('INVALID_HEIGHT', 'Tinggi tidak valid. Gunakan langkah 0,01 m; tanggul 0–10 m, peninggian 0,01–3 m.');
  for (let i = 1; i < p.length; i++) if (p[i][0] === p[i - 1][0] && p[i][1] === p[i - 1][1]) fail('INVALID_GEOMETRY', 'Dua titik berurutan tidak boleh sama.');
  if (item.kind === 'raise_area') {
    let area = 0;
    for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; area += p[i][0] * p[j][1] - p[j][0] * p[i][1]; }
    if (Math.abs(area) < .0001) fail('INVALID_GEOMETRY', 'Area harus memiliki luas lebih dari nol.');
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      if (j === i + 1 || (i === 0 && j === p.length - 1)) continue;
      if (intersect(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length])) fail('SELF_INTERSECTION', 'Garis batas area saling berpotongan.');
    }
  }
  const cells = interventionCells(dataset, item);
  if (!cells.length) fail('EMPTY_INTERVENTION', 'Intervensi belum mencakup sel. Perbesar atau geser geometri.');
  if (item.kind==='raise_area'&&cells.some(i => dataset.domain[i] !== 1)) fail('OUTSIDE_LAND', 'Peninggian area harus berada di daratan yang memiliki data elevasi.');
  if(item.kind==='levee'&&cells.some(i=>![1,2].includes(dataset.domain[i])))fail('OUTSIDE_DOMAIN','Tanggul hanya dapat ditempatkan di daratan atau perairan yang terpetakan; hindari area NoData.');
}
export function validate(dataset: Dataset, input: ScenarioInput, enforceParameterStep = true): void {
  const n = dataset.width * dataset.height;
  if (!Number.isInteger(dataset.width) || !Number.isInteger(dataset.height) || dataset.width <= 0 || dataset.height <= 0 || n > 250000 || dataset.elevations.length !== n || dataset.domain.length !== n || !Number.isFinite(dataset.cellSizeM) || dataset.cellSizeM <= 0) fail('INVALID_DATASET', 'Ukuran atau format dataset tidak valid.');
  const waterDatum=input.waterDatum??'LOCAL_DEMO_ZERO';
  if (dataset.verticalDatum !== waterDatum || !['LOCAL_DEMO_ZERO','EGM2008'].includes(waterDatum)) fail('DATUM_MISMATCH', 'Datum muka air dan elevasi belum kompatibel. Pasut BMKG tidak diterapkan tanpa ikatan datum.');
  if (!dataset.domain.includes(2)) fail('NO_OCEAN_SEED', 'Dataset tidak memiliki sumber air laut.');
  if (!dataset.domain.includes(1)) fail('NO_VALID_LAND', 'Dataset tidak memiliki daratan valid.');
  if (!dataset.elevations.every(v => Number.isInteger(v) && v > -2147483648 && v <= 2147483647) || !dataset.domain.every(x => [0, 1, 2, 3].includes(x))) fail('INVALID_DATASET', 'Nilai elevasi atau mask domain tidak valid.');
  if (dataset.assets.length > 10000 || new Set(dataset.assets.map(a => a.id)).size !== dataset.assets.length || dataset.assets.some(a => !Number.isFinite(a.x) || !Number.isFinite(a.y))) fail('INVALID_ASSETS', 'Aset melebihi batas, berulang, atau mempunyai koordinat tidak valid.');
  if (!Number.isInteger(input.waterLevelMm) || input.waterLevelMm < -1000 || input.waterLevelMm > 5000 || (enforceParameterStep && input.waterLevelMm % 10 !== 0)) fail('INVALID_WATER_LEVEL', 'Muka air harus −1,00 sampai 5,00 m dengan langkah 0,01 m.');
  if (!Number.isInteger(input.subsidenceMm) || input.subsidenceMm < 0 || input.subsidenceMm > 2000 || (enforceParameterStep && input.subsidenceMm % 10 !== 0)) fail('INVALID_SUBSIDENCE', 'Penurunan tanah harus 0,00–2,00 m dengan langkah 0,01 m.');
  if (!Array.isArray(input.interventions) || input.interventions.length > 20 || input.interventions.reduce((s, v) => s + (v.coordinates?.length ?? 0), 0) > 2000) fail('TOO_MANY_INTERVENTIONS', 'Maksimal 20 intervensi dan 2.000 titik per skenario.');
  input.interventions.forEach(item => validateIntervention(dataset, item));
}
export function simulate(dataset: Dataset, input: ScenarioInput): SimulationOutput {
  // The numerical kernel supports millimetre boundary fixtures. Public run creation
  // separately enforces the UI/API's 10 mm parameter step.
  validate(dataset, input, false);
  const n = dataset.width * dataset.height, w = dataset.width;
  const raise = new Int32Array(n), crest = new Int32Array(n).fill(UNKNOWN_DEPTH);
  for (const item of input.interventions) if (item.enabled) for (const i of interventionCells(dataset, item)) {
    if (item.kind === 'levee') crest[i] = Math.max(crest[i], item.heightMm);
    else raise[i] = Math.max(raise[i], item.heightMm);
  }
  const z = Int32Array.from(dataset.elevations, (v, i) => dataset.domain[i] === 1 ? v - input.subsidenceMm + raise[i] : v);
  // Only the external ocean boundary supplies the imposed tide. Interior sea
  // pixels no longer inject water behind a seawall. Blocked sea keeps a 0 m
  // initial reference pool (or the lower imposed tide), never a drained bed.
  const traverse=(waterMm:number,initialPool=false)=>{
    const seen=new Uint8Array(n),queue=new Int32Array(n),parent=new Int32Array(n).fill(-1),distance=new Int32Array(n).fill(-1);
    let head=0,tail=0;
    for(let i=0;i<n;i++)if(dataset.domain[i]===2&&(initialPool||(i<w||i>=n-w||i%w===0||i%w===w-1))&&(initialPool||waterMm>crest[i])){seen[i]=1;distance[i]=0;queue[tail++]=i;}
    while(head<tail){const i=queue[head++],c=i%w;
      for(const j of[i-w,c<w-1?i+1:-1,i+w,c?i-1:-1]){
        if(j<0||j>=n||seen[j]||![1,2].includes(dataset.domain[j]))continue;
        const threshold=dataset.domain[j]===2?crest[j]:Math.max(z[j],crest[j]);
        if(waterMm>threshold){seen[j]=1;parent[j]=i;distance[j]=distance[i]+1;queue[tail++]=j;}
      }
    }
    return{seen,parent,distance};
  };
  const external=traverse(input.waterLevelMm),retainedLevel=Math.min(0,input.waterLevelMm),retained=traverse(retainedLevel,true);
  const waterSurface=new Int32Array(n).fill(UNKNOWN_DEPTH);
  for(let i=0;i<n;i++){
    if(external.seen[i])waterSurface[i]=input.waterLevelMm;
    else if(retained.seen[i])waterSurface[i]=retainedLevel;
  }
  const mask = new Uint8Array(n), depth = new Int32Array(n).fill(UNKNOWN_DEPTH);
  let wet = 0, valid = 0, unknown = 0, sum = 0, max = 0;
  for (let i = 0; i < n; i++) {
    if (dataset.domain[i] === 2) mask[i] = 3;
    else if (dataset.domain[i] === 3) { mask[i] = 4; unknown++; }
    else if (dataset.domain[i] === 1) {
      const flooded=waterSurface[i]!==UNKNOWN_DEPTH&&waterSurface[i]>z[i];
      valid++; mask[i] = flooded ? 2 : 1; depth[i] = flooded ? waterSurface[i] - z[i] : 0;
      if (flooded) { wet++; sum += depth[i]; max = Math.max(max, depth[i]); }
    }
  }
  for(let i=0;i<n;i++)if(dataset.domain[i]===1&&mask[i]===2&&external.distance[i]<0){external.parent[i]=retained.parent[i];external.distance[i]=retained.distance[i];}
  const exposure = dataset.assets.map(asset => {
    const c = Math.floor(asset.x / dataset.cellSizeM), r = Math.floor(asset.y / dataset.cellSizeM), i = r * w + c;
    const known = c >= 0 && c < w && r >= 0 && r < dataset.height && (mask[i] === 1 || mask[i] === 2);
    return { assetId: asset.id, status: !known ? 'unknown' as const : mask[i] === 2 ? 'exposed' as const : 'not_exposed' as const, depthMm: known ? depth[i] : null };
  });
  const exposed = new Set(exposure.filter(x => x.status === 'exposed').map(x => x.assetId));
  const warnings = [dataset.mode==='real'?'Data pemetaan nyata; muka air dan penurunan tanah adalah parameter skenario, bukan pengamatan kondisi saat ini.':'Data sintetis untuk demonstrasi; bukan peta risiko aktual suatu wilayah.', 'Model statis tidak menghitung waktu datang, aliran, gelombang, atau kegagalan tanggul.',...(dataset.qualityNotes??[])];
  if (unknown) warnings.push(`${unknown} sel NoData dapat memengaruhi konektivitas; area ini tidak dianggap kering.`);
  if (input.interventions.some(x => x.enabled)) warnings.push('Tanggul adalah penghalang ideal selebar minimal satu sel. Model tidak menilai redistribusi air atau keamanan struktur.');
  if(input.interventions.some(item=>item.enabled&&item.kind==='levee'&&interventionCells(dataset,item).some(i=>dataset.domain[i]===2)))warnings.push('Sumber muka air berasal dari batas laut luar. Tanggul laut menghalangi konektivitas hingga puncaknya terlampaui; celah di ujung tetap dapat dilalui. Kolam laut terisolasi memakai asumsi awal 0 m pada datum skenario, bukan hasil pengukuran atau simulasi pompa. Model tidak menghitung gelombang, rembesan, atau perubahan volume dinamis.');
  if (Array.from(mask).some((v, i) => v === 2 && (i % w === 0 || i % w === w - 1 || i >= n - w))) warnings.push('Genangan menyentuh batas domain nonlaut; hasil sensitif terhadap batas model.');
  return { mask: Array.from(mask), depth: Array.from(depth), effectiveElevation: Array.from(z), barriers: Array.from(crest),waterSurfaceMm:Array.from(waterSurface),flowParent:Array.from(external.parent),flowDistance:Array.from(external.distance), exposure, warnings, metrics: {
    areaInundatedM2: wet * dataset.cellSizeM ** 2, areaValidM2: valid * dataset.cellSizeM ** 2, areaUnknownM2: unknown * dataset.cellSizeM ** 2,
    exposedBuildings: dataset.assets.filter(a => a.isBuilding && exposed.has(a.id)).length,
    exposedFacilities: dataset.assets.filter(a => a.isPublicFacility && exposed.has(a.id)).length,
    unknownAssets: exposure.filter(x => x.status === 'unknown').length,
    maxDepthMm: max, meanDepthMm: wet ? sum / wet : null, inundatedCells: wet,
    totalBuildings: dataset.assets.filter(a => a.isBuilding).length, totalFacilities: dataset.assets.filter(a => a.isPublicFacility).length,
  } };
}
export function canonicalInput(input: ScenarioInput) {
  return { ...(input.waterDatum?{waterDatum:input.waterDatum}:{}),waterLevelMm: input.waterLevelMm, subsidenceMm: input.subsidenceMm, interventions: input.interventions.filter(x => x.enabled).map(x => ({ kind: x.kind, heightMm: x.heightMm, coordinates: x.coordinates.map(p => p.map(v => Math.round(v * 100) / 100)) })).sort((a, b) => canonical(a).localeCompare(canonical(b), 'en')) };
}
export async function createRun(dataset: Dataset, input: ScenarioInput): Promise<SimulationRun> {
  validate(dataset, input);
  const started = performance.now();
  const output = simulate(dataset, input);
  const datasetChecksum = await sha256(dataset);
  const inputHash = await sha256({ datasetChecksum, algorithmVersion: ALGORITHM_VERSION, rasterizerVersion: RASTERIZER_VERSION, metricsVersion: METRICS_VERSION, connectivity: 4, ...canonicalInput(input) });
  const depthBuffer = new ArrayBuffer(output.depth.length * 4), view = new DataView(depthBuffer);
  output.depth.forEach((v, i) => view.setInt32(i * 4, v, true));
  const resultChecksum = await sha256({ mask: output.mask, depthLittleEndian: Array.from(new Uint8Array(depthBuffer)),waterSurfaceMm:output.waterSurfaceMm, metrics: output.metrics });
  return { ...output, id: crypto.randomUUID(), datasetId: dataset.id, datasetChecksum, algorithmVersion: ALGORITHM_VERSION, rasterizerVersion: RASTERIZER_VERSION, metricsVersion: METRICS_VERSION, inputHash, resultChecksum, input: structuredClone(input), createdAt: new Date().toISOString(), durationMs: Math.round((performance.now() - started) * 100) / 100, verification: 'local_unverified' };
}
export function assertCompatible(a: SimulationRun, b: SimulationRun): void {
  if (a.id === b.id) fail('SAME_RUN', 'Pilih dua hasil simulasi yang berbeda.');
  for (const key of ['datasetId', 'datasetChecksum', 'algorithmVersion', 'rasterizerVersion', 'metricsVersion'] as const) if (a[key] !== b[key]) fail('DATASET_INCOMPATIBLE', `Tidak dapat dibandingkan: ${key} berbeda.`);
}
export function percentChange(a: number, b: number): number | null { return a === 0 ? null : (b - a) / a * 100; }
