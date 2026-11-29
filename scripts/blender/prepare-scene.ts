import { mkdir, writeFile } from 'node:fs/promises';
import { DEMO, BASELINE_INPUT } from '../../src/lib/dataset';
import { simulate } from '../../src/lib/simulation/engine';
const input = { ...BASELINE_INPUT, interventions: [{ id: '20000000-0000-4000-8000-000000000001', name: 'Tanggul contoh', kind: 'levee' as const, coordinates: [[0,100],[320,100]] as [number,number][], heightMm: 2000, enabled: true }] };
const output = simulate(DEMO,input);
void mkdir('assets/blender',{recursive:true}).then(() => writeFile('assets/blender/scene-input.json',JSON.stringify({input,mask:output.mask,effectiveElevation:output.effectiveElevation,metrics:output.metrics},null,2)));
