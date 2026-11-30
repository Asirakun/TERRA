import { ACTIVE_DATASET, datasetById, CATEGORY_LABELS } from './dataset';
import { COPERNICUS_NOTICE } from './data-attribution';
import { assertCompatible } from './simulation/engine';
import type { Scenario, SimulationRun } from './types';

const forRun=(run:SimulationRun)=>{const dataset=datasetById(run.datasetId);if(!dataset)throw new Error('Dataset hasil tidak tersedia untuk ekspor.');return dataset;};

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
export function metricsCsv(run: SimulationRun, comparison?: SimulationRun): string {
  const DEMO=forRun(run);
  if (comparison) assertCompatible(run, comparison);
  const columns = ['label', 'run_id', 'water_level_m', 'subsidence_m', 'area_inundated_m2', 'area_valid_m2', 'area_unknown_m2', 'exposed_buildings', 'exposed_facilities', 'unknown_assets', 'max_depth_m', 'dataset_version', 'input_hash'];
  const values = (r: SimulationRun, label: string) => [label, r.id, r.input.waterLevelMm / 1000, r.input.subsidenceMm / 1000, r.metrics.areaInundatedM2, r.metrics.areaValidM2, r.metrics.areaUnknownM2, r.metrics.exposedBuildings, r.metrics.exposedFacilities, r.metrics.unknownAssets, r.metrics.maxDepthMm / 1000, DEMO.version, r.inputHash];
  const rows = [columns, values(run, comparison ? 'A' : 'run')];
  if (comparison) {
    rows.push(values(comparison, 'B'));
    rows.push(['B - A', '', (comparison.input.waterLevelMm - run.input.waterLevelMm) / 1000, (comparison.input.subsidenceMm - run.input.subsidenceMm) / 1000, comparison.metrics.areaInundatedM2 - run.metrics.areaInundatedM2, 0, 0, comparison.metrics.exposedBuildings - run.metrics.exposedBuildings, comparison.metrics.exposedFacilities - run.metrics.exposedFacilities, comparison.metrics.unknownAssets - run.metrics.unknownAssets, (comparison.metrics.maxDepthMm - run.metrics.maxDepthMm) / 1000, DEMO.version, '']);
  }
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
export function assetsCsv(run: SimulationRun): string {
  const DEMO=forRun(run);
  return '\ufeff' + [['asset_id', 'name', 'category', 'exposure_status', 'scenario_depth_m', 'run_id', 'dataset_version','longitude_wgs84','latitude_wgs84','height_source_m','source_feature_id'], ...DEMO.assets.map(asset => {
    const exposure = run.exposure.find(e => e.assetId === asset.id);
    return [asset.id, asset.name, CATEGORY_LABELS[asset.category], exposure?.status ?? 'unknown', exposure?.depthMm == null ? null : exposure.depthMm / 1000, run.id, DEMO.version,asset.longitude,asset.latitude,asset.heightM,asset.source?.featureId];
  })].map(row => row.map(csvCell).join(',')).join('\r\n');
}
export function inputsJson(scenario: Scenario): string {
  const DEMO=scenario.run?forRun(scenario.run):ACTIVE_DATASET;
  return JSON.stringify({ schemaVersion: 'terra-inputs-v1', name: scenario.name, description: scenario.description, datasetId: DEMO.id, datasetVersion: DEMO.version, mode: DEMO.mode, crs: DEMO.crs, verticalDatum: DEMO.verticalDatum, input: scenario.input,sources:DEMO.sources,qualityNotes:DEMO.qualityNotes, provenance: scenario.run ? { inputHash: scenario.run.inputHash, datasetChecksum: scenario.run.datasetChecksum, algorithmVersion: scenario.run.algorithmVersion, resultChecksum: scenario.run.resultChecksum } : null }, null, 2);
}
export function downloadFile(content: BlobPart, name: string, type: string) {
  const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000);
}
function mapSvg(run: SimulationRun) {
  const DEMO=forRun(run),size=DEMO.cellSizeM,w=DEMO.width*size,h=DEMO.height*size;
  const depthColor = (mm: number) => mm <= 250 ? '#70d2de' : mm <= 500 ? '#37b6d1' : mm <= 1000 ? '#168aaf' : mm <= 2000 ? '#12618c' : '#173b6a';
  const cells = DEMO.domain.map((d, i) => `<rect x="${i % DEMO.width * size}" y="${Math.floor(i / DEMO.width) * size}" width="${size+.1}" height="${size+.1}" fill="${d === 2 ? '#204c65' : d === 3 ? '#8c9794' : run.mask[i] === 2 ? depthColor(run.depth[i]) : '#687e61'}"/>`).join('');
  const buildings = DEMO.assets.map(a => a.footprint?`<polygon points="${a.footprint.map(p=>p.join(',')).join(' ')}" fill="${a.isPublicFacility?'#b75730':'#db8047'}" stroke="#537ca8" stroke-width=".5"/>`:`<rect x="${a.x-3}" y="${a.y-2.5}" width="6" height="5" fill="#e5effb"/>`).join('');
  const interventions = run.input.interventions.filter(i => i.enabled).map(item => `<polyline points="${item.coordinates.map(p => p.join(',')).join(' ')}" fill="none" stroke="#f5cc77" stroke-width="2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#204c65"/>${cells}${buildings}${interventions}<text x="9" y="${h-9}" font-family="Arial" font-size="${size*.4}" fill="#fff">${DEMO.mode==='real'?'© OpenStreetMap contributors | Copernicus DEM':'DATA SINTETIS'} | ${DEMO.crs} | ${size} m/sel</text></svg>`;
}
async function mapPng(run: SimulationRun): Promise<string> {
  const blob = new Blob([mapSvg(run)], { type: 'image/svg+xml;charset=utf-8' }), url = URL.createObjectURL(blob);
  try {
    const image = new Image(); image.src = url; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 960;
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Peta ekspor tidak dapat disiapkan.'); ctx.drawImage(image, 0, 0, 1280, 960); return canvas.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
const ascii = (text: string) => text.replaceAll('−', '-').replaceAll('–', '-').replaceAll('—', '-').replaceAll('²', '2').replaceAll('×', 'x').replaceAll('…', '...').replaceAll('≤', '<=').replaceAll('≥', '>=').replaceAll('→', '>');
export async function createPdf(title: string, scenario: Scenario, comparison?: Scenario): Promise<Blob> {
  const run = scenario.run; if (!run) throw new Error('Jalankan simulasi sebelum membuat laporan.');
  const DEMO=forRun(run);
  if (comparison?.run) assertCompatible(run, comparison.run);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pageHeader = () => { pdf.setFillColor(16, 32, 40); pdf.rect(0, 0, 210, 26, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(17); pdf.setTextColor(191, 223, 196); pdf.text('TERRA', 16, 15); pdf.setFontSize(8); pdf.setTextColor(231, 237, 232); pdf.text('CLIMATE DIGITAL TWIN', 51, 15); pdf.setTextColor(239, 191, 109); pdf.text(DEMO.mode==='real'?'DATA ERETAN':'DATA SINTETIS', 161, 15); };
  pageHeader(); let y = 39;
  const text = (value: string, size = 10, color: [number, number, number] = [41, 59, 60]) => {
    pdf.setFontSize(size); pdf.setTextColor(...color); pdf.setFont('helvetica', 'normal'); const lines = pdf.splitTextToSize(ascii(value), 178) as string[];
    const h = lines.length * size * .42;
    if (y + h > 276) { pdf.addPage(); pageHeader(); y = 38; }
    pdf.text(lines, 16, y); y += h + 3;
  };
  text(title, 20); text(comparison ? `${scenario.name} (A) dibandingkan ${comparison.name} (B)` : scenario.name, 11);
  text(`Dibuat ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`, 9, [103, 117, 118]);
  const metrics = [ ['Luas genangan', `${(run.metrics.areaInundatedM2 / 10000).toFixed(2)} ha`], ['Bangunan terpapar', `${run.metrics.exposedBuildings} / ${run.metrics.totalBuildings}`], ['Fasilitas terpapar', `${run.metrics.exposedFacilities} / ${run.metrics.totalFacilities}`], ['Kedalaman maksimum', `${(run.metrics.maxDepthMm / 1000).toFixed(2)} m`] ];
  const boxY = y + 2;
  metrics.forEach(([label, value], i) => { const x = 16 + i * 45.5; pdf.setFillColor(236, 242, 235); pdf.roundedRect(x, boxY, 42, 20, 2, 2, 'F'); pdf.setFontSize(7.5); pdf.setTextColor(88, 106, 98); pdf.text(label, x + 3, boxY + 6); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(30, 57, 44); pdf.text(value, x + 3, boxY + 14); }); y = boxY + 29;
  pdf.addImage(await mapPng(run), 'PNG', 16, y, 178, 133.5); y += 141;
  text('Legenda kedalaman: biru muda 0-0,25 m; biru 0,25-0,50 m; biru tua 0,50-1 m, 1-2 m dan >2 m. Abu-abu = NoData. Atap bangunan oranye; intervensi kuning.', 8);
  text(`W=${(run.input.waterLevelMm / 1000).toFixed(2)} m absolut; penurunan tanah=${(run.input.subsidenceMm / 1000).toFixed(2)} m kumulatif. Intervensi aktif=${run.input.interventions.filter(i => i.enabled).length}. Datum: ${DEMO.verticalDatum}.`, 9);
  if (comparison?.run) {
    const b = comparison.run; pdf.addPage(); pageHeader(); y = 40; text('Perbandingan skenario A / B', 18);
    for (const [label, a, value] of [['Luas genangan (m2)', run.metrics.areaInundatedM2, b.metrics.areaInundatedM2], ['Bangunan terpapar', run.metrics.exposedBuildings, b.metrics.exposedBuildings], ['Fasilitas terpapar', run.metrics.exposedFacilities, b.metrics.exposedFacilities]] as [string, number, number][]) text(`${label}: A=${a}; B=${value}; perubahan B-A=${value - a}.`);
    text(`Skenario B: W=${b.input.waterLevelMm / 1000} m; penurunan=${b.input.subsidenceMm / 1000} m; intervensi=${b.input.interventions.filter(i => i.enabled).length}.`);
    pdf.addImage(await mapPng(b), 'PNG', 16, y + 2, 178, 133.5); y += 144;
    text('Selisih merupakan perubahan paparan dalam model. Model ini tidak menghitung redistribusi volume air atau keamanan intervensi.', 10);
    text(`Run B: ${b.id}\nInput B: ${b.inputHash}`, 8);
  }
  pdf.addPage(); pageHeader(); y = 40; text('Metodologi dan jejak data', 18);
  const fields = [ ['Dataset', `${DEMO.name} / ${DEMO.version}`], ['Koordinat / datum', `${DEMO.crs} / ${DEMO.verticalDatum}`], ['Grid', `${DEMO.width} x ${DEMO.height} sel; resolusi ${DEMO.cellSizeM} m; konektivitas 4 tetangga`], ['Metode aset', 'Titik representatif; fasilitas merupakan subset bangunan'], ['Area daratan valid', `${run.metrics.areaValidM2} m2`], ['Area NoData', `${run.metrics.areaUnknownM2} m2`], ['Run', run.id], ['Algoritma', run.algorithmVersion], ['Rasterizer', run.rasterizerVersion], ['Metrik', run.metricsVersion], ['Verifikasi', run.verification === 'cloud_verified' ? 'Engine server; bukan validasi ilmiah' : 'Dihitung di perangkat; belum diverifikasi server'], ['SHA-256 dataset', run.datasetChecksum], ['SHA-256 input', run.inputHash], ['SHA-256 hasil', run.resultChecksum] ];
  fields.forEach(([key, value]) => text(`${key}: ${value}`, 9));
  text('Keterbatasan wajib', 13);
  run.warnings.forEach(warning => text(`- ${warning}`, 9));
  text('Tidak menghitung kecepatan, debit, waktu datang, gelombang, hujan, drainase, rembesan, korban, kerugian, atau kekuatan tanggul. Untuk keselamatan, rujuk informasi resmi BMKG/BPBD.', 9);
  for(const source of DEMO.sources??[])text(`${source.title}; ${source.attribution}; ${source.license}; diakses ${source.retrievedAt}; ${source.url}`,8);
  if(DEMO.mode==='real')text(COPERNICUS_NOTICE,8);
  text('Metode: Gesch (2018), DOI 10.3389/feart.2018.00230. Angka paparan adalah hasil skenario; bukan laporan kejadian aktual.',9);
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) { pdf.setPage(p); pdf.setTextColor(112, 126, 120); pdf.setFontSize(8); pdf.text(`TERRA | ${DEMO.mode==='real'?'DATA ERETAN':'DATA SINTETIS'} | Hasil skenario, bukan prediksi resmi`,16,287); pdf.text(`${p} / ${pages}`, 185, 287); }
  return pdf.output('blob');
}
