import type { Dataset, Intervention, ScenarioInput, AssetCategory } from './types.ts';
import eretan from './data/eretan.ts';

export function createDemoDataset(): Dataset {
  const width = 32, height = 24;
  const elevations: number[] = [], domain: number[] = [];
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const coastline = 3 + Math.round(1.1 * Math.sin(c / 4.6) + .65 * Math.cos(c / 2.9));
    const ocean = r < coastline;
    const channel = 17 + 2.5 * Math.sin(r / 3.5);
    const valley = -310 * Math.exp(-((c - channel) ** 2) / 15);
    elevations.push(ocean ? -900 : Math.round(-40 + (r - coastline) * 112 + c * 6 + valley + 90 * Math.sin(c * .6 + r * .35)));
    domain.push(ocean ? 2 : ((r === 22 && c === 29) || (r === 23 && c === 29)) ? 3 : 1);
  }
  const facilities: Record<number, [string, AssetCategory]> = { 1: ['SD Pesisir Harapan', 'school'], 6: ['Puskesmas Bahari', 'health'], 13: ['Balai Warga', 'government'], 20: ['Masjid Al-Bahri', 'worship'], 27: ['SMP Cakrawala', 'school'], 34: ['Pos Kesehatan', 'health'] };
  const assets = Array.from({ length: 40 }, (_, i) => {
    const c = 3 + (i % 8) * 3.55, r = 7 + Math.floor(i / 8) * 3;
    const facility = facilities[i];
    return { id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, name: facility?.[0] ?? `Bangunan Pesisir ${String(i + 1).padStart(2, '0')}`, category: facility?.[1] ?? 'residential' as AssetCategory, isBuilding: true, isPublicFacility: !!facility, x: Math.round((c + .5) * 10), y: Math.round((r + .5) * 10), heightM: facility ? 5 : 3.5 + (i % 3) * .8 };
  });
  return { id: 'd7d97200-84e4-4d8b-9919-32c2400d1001', name: 'Kawasan Pesisir Demo', version: 'synthetic-1.0.0', mode: 'synthetic', crs: 'LOCAL_DEMO_METRE', verticalDatum: 'LOCAL_DEMO_ZERO', width, height, cellSizeM: 10, elevations, domain, assets };
}
export const DEMO = createDemoDataset();
export const BASELINE_INPUT: ScenarioInput = { waterLevelMm: 750, subsidenceMm: 100, interventions: [] };
export const ACTIVE_DATASET = eretan as unknown as Dataset;
export const ACTIVE_BASELINE_INPUT: ScenarioInput = { waterLevelMm: 0, subsidenceMm: 0, waterDatum: 'EGM2008', interventions: [] };
export function datasetById(id: string): Dataset | null { return id===ACTIVE_DATASET.id?ACTIVE_DATASET:id===DEMO.id?DEMO:null; }
export function visualHeight(asset: Dataset['assets'][number]) { return asset.heightM??asset.visualHeightM??3; }
export function regionLevee(): Intervention {
  const d=ACTIVE_DATASET;
  const row=Array.from({length:d.height},(_,r)=>r).find(r=>d.domain.slice(r*d.width,(r+1)*d.width).every(value=>value===1));
  if(row===undefined)throw new Error('Belum ada jalur tanggul contoh pada daratan dengan data lengkap.');
  const y=(row+.5)*d.cellSizeM;
  return {id:crypto.randomUUID(),name:'Tanggul virtual 4 m EGM2008',kind:'levee',coordinates:[[0,y],[d.width*d.cellSizeM,y]],heightMm:4000,enabled:true};
}
export function demoLevee(): Intervention {
  return { id: crypto.randomUUID(), name: 'Tanggul perlindungan pesisir', kind: 'levee', coordinates: [[0, 100], [320, 100]], heightMm: 2000, enabled: true };
}
export const CATEGORY_LABELS: Record<AssetCategory, string> = { residential: 'Permukiman', school: 'Pendidikan', health: 'Kesehatan', worship: 'Tempat ibadah', government: 'Pemerintahan', other: 'Lainnya' };
