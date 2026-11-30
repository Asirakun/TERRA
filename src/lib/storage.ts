import { del, get, set } from 'idb-keyval';
import { z } from 'zod';
import type { Scenario, ReportRecord } from './types';
import { ACTIVE_DATASET } from './dataset';

const point = z.tuple([z.number().finite().min(0).max(ACTIVE_DATASET.width*ACTIVE_DATASET.cellSizeM), z.number().finite().min(0).max(ACTIVE_DATASET.height*ACTIVE_DATASET.cellSizeM)]);
export const inputSchema = z.object({
  waterDatum: z.string().refine(value=>value===ACTIVE_DATASET.verticalDatum,'Datum input tidak cocok dengan dataset aktif.'),
  waterLevelMm: z.number().int().min(-1000).max(5000).multipleOf(10),
  subsidenceMm: z.number().int().min(0).max(2000).multipleOf(10),
  interventions: z.array(z.object({ id: z.string().uuid(), name: z.string().trim().min(3).max(80), kind: z.enum(['levee', 'raise_area']), coordinates: z.array(point).min(2).max(200), heightMm: z.number().int().min(0).max(10000), enabled: z.boolean() })).max(20),
});
const scenarioSchema = z.object({ id: z.string().uuid(), name: z.string().min(3).max(80), description: z.string().max(1000), revision: z.number().int().min(1).max(1000), createdAt: z.string(), updatedAt: z.string(), input: inputSchema, run: z.unknown(), isExample: z.boolean().optional(), revisions: z.array(z.unknown()).max(20).optional() });
export interface LocalState { schemaVersion: 1; scenarios: Scenario[]; draft: Scenario; reports: ReportRecord[] }
// Keep the original synthetic workspace intact, in a separate namespace.
const storageKey = (namespace: string) => `terra:${namespace}:${ACTIVE_DATASET.id}:workspace:v1`;
export async function readState(namespace = 'guest'): Promise<LocalState | null> {
  const data = await get<LocalState>(storageKey(namespace));
  if (!data) return null;
  if (data.schemaVersion !== 1 || !Array.isArray(data.scenarios) || data.scenarios.length > 50 || !Array.isArray(data.reports) || data.reports.length > 100) throw new Error('Format penyimpanan lokal tidak didukung.');
  scenarioSchema.parse(data.draft);
  data.scenarios.forEach(s => scenarioSchema.parse(s));
  return data;
}
export async function writeState(state: LocalState, namespace = 'guest'): Promise<void> { await set(storageKey(namespace), state); }
export async function clearState(namespace: string): Promise<void> { await del(storageKey(namespace)); }
export function parseImport(text: string): { name: string; input: Scenario['input'] } {
  if (new TextEncoder().encode(text).length > 2 * 1024 * 1024) throw new Error('Ukuran JSON maksimal 2 MiB.');
  const data = JSON.parse(text) as Record<string, unknown>;
  if (data.schemaVersion !== 'terra-inputs-v1') throw new Error('Versi paket input tidak didukung. Gunakan file JSON ekspor TERRA.');
  if (data.datasetVersion !== ACTIVE_DATASET.version || data.datasetId!==ACTIVE_DATASET.id) throw new Error('Versi dataset berbeda; input tidak diimpor ke dataset lain.');
  const name = z.string().trim().min(3).max(80).parse(data.name);
  const input = inputSchema.parse(data.input);
  return { name, input };
}
