import type { Dataset, SimulationRun } from './types';

export interface ProtectionZone {
  id: string; name: string; bounds: [number, number, number, number];
  score: number; level: 'high' | 'medium' | 'observe' | 'unknown';
  floodedM2: number; validM2: number; unknownM2: number;
  exposedBuildings: number; totalBuildings: number; exposedFacilities: number; totalFacilities: number;
  maxDepthMm: number; unknownAssets: number; focusAssetId: string | null;
  components: { area: number; buildings: number; facilities: number; depth: number };
}
export const PRIORITY_METHOD = 'protection-screening-v1';

/** A transparent screening index, never a population estimate or evacuation order. */
export function protectionPriorities(dataset: Dataset, run: SimulationRun): ProtectionZone[] {
  if (run.datasetId !== dataset.id || run.mask.length !== dataset.width * dataset.height || run.depth.length !== run.mask.length) throw new Error('Dataset hasil tidak cocok untuk analisis prioritas.');
  const width = dataset.width * dataset.cellSizeM, height = dataset.height * dataset.cellSizeM;
  const exposure = new Map(run.exposure.map(item => [item.assetId, item]));
  const zones: ProtectionZone[] = [];
  for (let row = 0; row < 2; row++) for (let column = 0; column < 3; column++) {
    const x0 = column * width / 3, x1 = (column + 1) * width / 3, y0 = row * height / 2, y1 = (row + 1) * height / 2;
    let validM2 = 0, floodedM2 = 0, unknownM2 = 0, maxDepthMm = 0;
    for (let i = 0; i < run.mask.length; i++) {
      const x = (i % dataset.width + .5) * dataset.cellSizeM, y = (Math.floor(i / dataset.width) + .5) * dataset.cellSizeM;
      if (x < x0 || x >= x1 || y < y0 || y >= y1 || dataset.domain[i] === 2 || dataset.domain[i] === 0) continue;
      if (dataset.domain[i] === 3 || run.mask[i] === 4) { unknownM2 += dataset.cellSizeM ** 2; continue; }
      validM2 += dataset.cellSizeM ** 2;
      if (run.mask[i] === 2) { floodedM2 += dataset.cellSizeM ** 2; maxDepthMm = Math.max(maxDepthMm, run.depth[i]); }
    }
    const assets = dataset.assets.filter(a => a.isBuilding && a.x >= x0 && a.x < x1 && a.y >= y0 && a.y < y1);
    const unknownAssets = assets.filter(a => !exposure.get(a.id) || exposure.get(a.id)?.status === 'unknown').length;
    const known = assets.filter(a => exposure.get(a.id)?.status !== 'unknown' && exposure.has(a.id));
    const wet = known.filter(a => exposure.get(a.id)?.status === 'exposed');
    const facilities = known.filter(a => a.isPublicFacility), wetFacilities = wet.filter(a => a.isPublicFacility);
    const components = {
      area: validM2 ? floodedM2 / validM2 * 35 : 0,
      buildings: known.length ? wet.length / known.length * 25 : 0,
      facilities: facilities.length ? wetFacilities.length / facilities.length * 20 : 0,
      depth: Math.min(Math.max(0, maxDepthMm) / 1500, 1) * 20,
    };
    const score = Math.round(Object.values(components).reduce((a, b) => a + b, 0));
    const ordered = [...wet].sort((a, b) => Number(b.category === 'health') - Number(a.category === 'health') || Number(b.isPublicFacility) - Number(a.isPublicFacility) || (exposure.get(b.id)?.depthMm ?? 0) - (exposure.get(a.id)?.depthMm ?? 0) || a.id.localeCompare(b.id));
    zones.push({ id: `zone-${row}-${column}`, name: `${row ? 'Permukiman' : 'Pesisir'} ${['Barat', 'Tengah', 'Timur'][column]}`, bounds: [x0, y0, x1, y1], score,
      level: !validM2 || (unknownM2 > validM2 && !floodedM2) ? 'unknown' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'observe',
      floodedM2, validM2, unknownM2, exposedBuildings: wet.length, totalBuildings: assets.length, exposedFacilities: wetFacilities.length, totalFacilities: assets.filter(a => a.isPublicFacility).length, unknownAssets, maxDepthMm, focusAssetId: ordered[0]?.id ?? null, components });
  }
  return zones.sort((a, b) => b.score - a.score || b.maxDepthMm - a.maxDepthMm || a.id.localeCompare(b.id));
}

export const PREPAREDNESS_SOURCES = [
  { title: 'BPBD · Kesiapsiagaan menghadapi banjir', url: 'https://bpbd.kotimkab.go.id/kesiapsiagaan-dalam-menghadapi-bencana/' },
  { title: 'BMKG · Antisipasi banjir pesisir', url: 'https://www.bmkg.go.id/berita/bmkg-imbau-masyarakat-pesisir-waspada-dan-siaga-hadapi-potensi-banjir-rob' },
];
export const PREPAREDNESS_TIPS = [
  { id: 'information', title: 'Pantau informasi resmi', detail: 'Periksa pembaruan cuaca dan banjir pesisir BMKG. Ikuti arahan BPBD serta perangkat desa untuk wilayah Anda.', source: 1 },
  { id: 'family', title: 'Sepakati rencana keluarga', detail: 'Tentukan peran, titik kumpul, dan cara saling menghubungi. Konfirmasikan jalur serta tempat evakuasi dengan petugas setempat.', source: 0 },
  { id: 'bag', title: 'Siapkan tas siaga', detail: 'Simpan air minum, makanan tahan simpan, obat rutin, pakaian, senter, dan salinan dokumen dalam tas yang mudah dijangkau.', source: 0 },
  { id: 'support', title: 'Rencanakan bantuan lebih awal', detail: 'Sepakati pendamping bagi anak, lansia, penyandang disabilitas, dan anggota keluarga yang membutuhkan bantuan. Koordinasikan kebutuhan dengan RT/RW.', source: 0 },
  { id: 'home', title: 'Amankan kebutuhan penting', detail: 'Lindungi dokumen dan perlengkapan penting dari genangan. Periksa kesiapan rumah bersama keluarga sebelum kondisi memburuk.', source: 0 },
  { id: 'route', title: 'Jaga akses tetap terbuka', detail: 'Bersama warga, bersihkan saluran dari sampah dan singkirkan penghalang pada akses keluar. Jangan memasuki genangan rob; ikuti arahan petugas.', source: 0 },
];
