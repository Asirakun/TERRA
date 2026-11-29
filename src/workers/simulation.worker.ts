/// <reference lib="webworker" />
import { createRun, SimulationError } from '../lib/simulation/engine';
import type { Dataset, ScenarioInput } from '../lib/types';

self.onmessage = async (event: MessageEvent<{ id: string; dataset: Dataset; input: ScenarioInput }>) => {
  const { id, dataset, input } = event.data;
  try {
    self.postMessage({ id, type: 'progress', phase: 'Menghitung konektivitas daratan…' });
    const run = await createRun(dataset, input);
    self.postMessage({ id, type: 'result', run });
  } catch (error) {
    self.postMessage({ id, type: 'error', code: error instanceof SimulationError ? error.code : 'SIMULATION_FAILED', message: error instanceof Error ? error.message : 'Simulasi tidak dapat dijalankan.' });
  }
};
