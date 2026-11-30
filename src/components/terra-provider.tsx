'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { ACTIVE_DATASET as DEMO, ACTIVE_BASELINE_INPUT as BASELINE_INPUT, regionLevee as demoLevee } from '@/lib/dataset';
import { canonicalInput, canonical, createRun, validate, validateIntervention } from '@/lib/simulation/engine';
import { clearState, parseImport, readState, writeState } from '@/lib/storage';
import { cloudClient, loadCloudScenarios, saveCloudScenario } from '@/lib/cloud';
import type { Intervention, Layers, ReportRecord, Scenario, ScenarioInput, SimulationRun } from '@/lib/types';
import { InteractionAudio } from '@/lib/interaction-audio';

interface Toast { message: string; tone: 'success' | 'error' | 'info' }
interface TerraContextValue {
  ready: boolean; draft: Scenario | null; scenarios: Scenario[]; reports: ReportRecord[];
  dirty: boolean; running: boolean; progress: string; storageStatus: 'saving' | 'saved' | 'memory';
  layers: Layers; setLayer: (key: keyof Layers, value: boolean) => void;
  mode: '2d' | '3d'; setMode: (mode: '2d' | '3d') => void;
  soundEnabled: boolean; toggleSound: () => Promise<void>;
  motionEnabled: boolean; toggleMotion: () => void;
  selectedAsset: string | null; setSelectedAsset: (id: string | null) => void;
  modal: string | null; setModal: (name: string | null) => void;
  toast: Toast | null; notify: (message: string, tone?: Toast['tone']) => void; dismissToast: () => void;
  user: User | null; signOut: () => Promise<void>; saveCloud: () => Promise<void>; loadCloud: () => Promise<void>;
  updateInput: (patch: Partial<ScenarioInput>) => void; rename: (name: string) => void;
  runSimulation: () => Promise<void>; cancelSimulation: () => void;
  selectScenario: (id: string) => void; duplicate: (id?: string) => void;
  saveScenario: () => void; removeScenario: (id: string) => void;
  addIntervention: (item: Intervention) => void; editIntervention: (item: Intervention) => void; removeIntervention: (id: string) => void; toggleIntervention: (id: string) => void;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean;
  importScenario: (text: string) => void; addReport: (report: ReportRecord) => void; reset: () => Promise<void>;
}
const TerraContext = createContext<TerraContextValue | null>(null);
const layerDefaults: Layers = { inundation: true, buildings: true, facilities: true, vegetation: true, elevation: false, interventions: true, grid: false };

export function TerraProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false), [draft, setDraft] = useState<Scenario | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]), [reports, setReports] = useState<ReportRecord[]>([]);
  const [running, setRunning] = useState(false), [progress, setProgress] = useState('');
  const [storageStatus, setStorageStatus] = useState<'saving' | 'saved' | 'memory'>('saving');
  const [layers, setLayers] = useState(layerDefaults), [mode, setMode] = useState<'2d' | '3d'>('3d');
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null), [modal, setModal] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null), [user, setUser] = useState<User | null>(null);
  const [undoStack, setUndoStack] = useState<Intervention[][]>([]), [redoStack, setRedoStack] = useState<Intervention[][]>([]);
  const workerRef = useRef<Worker | null>(null), jobRef = useRef<string | null>(null), timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((message: string, tone: Toast['tone'] = 'success') => setToast({ message, tone }), []);
  const audioRef = useRef<InteractionAudio | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false), [motionEnabled, setMotionEnabled] = useState(true);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotionEnabled(!preference.matches); update();
    preference.addEventListener('change', update);
    return () => { preference.removeEventListener('change', update); audioRef.current?.dispose(); audioRef.current = null; };
  }, []);
  const toggleSound = useCallback(async () => {
    audioRef.current ??= new InteractionAudio();
    if (audioRef.current.enabled) { audioRef.current.mute(); setSoundEnabled(false); }
    else { const enabled = await audioRef.current.enable(); setSoundEnabled(enabled); if (!enabled) notify('Suara belum dapat diaktifkan di browser ini. Simulasi tetap dapat digunakan.', 'info'); }
  }, [notify]);
  const loadedNamespace = useRef<string | null>(null), storageWarning = useRef(false);
  const namespace = user ? `account:${user.id}` : 'guest';
  const activeNamespace = useRef(namespace); activeNamespace.current = namespace;
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), 5500); return () => clearTimeout(timer); }, [toast]);

  const makeExamples = useCallback(async () => {
    const a = await createRun(DEMO, BASELINE_INPUT);
    const highInput={...BASELINE_INPUT,waterLevelMm:3000};
    const high=await createRun(DEMO,highInput);
    const bInput = { ...highInput, interventions: [demoLevee()] };
    const b = await createRun(DEMO, bInput);
    const now = new Date().toISOString();
    const examples: Scenario[] = [
      { id: crypto.randomUUID(), name: 'Skenario Dasar', description: 'Referensi 0 m EGM2008 tanpa tambahan penurunan tanah. Parameter skenario; bukan pengamatan muka air saat ini.', input: structuredClone(BASELINE_INPUT), run: a, revision: 1, createdAt: now, updatedAt: now, isExample: true },
      { id: crypto.randomUUID(), name: 'Muka Air Tinggi', description: 'Eksperimen muka air 3 m EGM2008 tanpa tanggul virtual.', input: highInput, run: high, revision: 1, createdAt: now, updatedAt: now, isExample: true },
      { id: crypto.randomUUID(), name: 'Perlindungan Pesisir', description: 'Eksperimen muka air 3 m EGM2008 dengan puncak tanggul virtual 4 m.', input: bInput, run: b, revision: 1, createdAt: now, updatedAt: now, isExample: true },
    ];
    return examples;
  }, []);
  useEffect(() => {
    let canceled = false;
    setReady(false); setSelectedAsset(null); setUndoStack([]); setRedoStack([]);
    void (async () => {
      try {
        const local = await readState(namespace);
        if (local) {
          validate(DEMO, local.draft.input); local.scenarios.forEach(s => validate(DEMO, s.input));
          // Recompute stored results rather than trusting stale or edited cached masks.
          const restoreRun = async (run: SimulationRun) => ({ ...await createRun(DEMO, run.input), id: run.id, createdAt: run.createdAt });
          const restored = await Promise.all(local.scenarios.map(async s => ({ ...s, run: s.run ? await restoreRun(s.run) : null })));
          const restoredDraft = { ...local.draft, run: local.draft.run ? await restoreRun(local.draft.run) : null };
          if (canceled) return;
          loadedNamespace.current = namespace; setScenarios(restored); setDraft(restoredDraft); setReports(local.reports); setReady(true);
        } else {
          const examples = await makeExamples(); if (canceled) return;
          loadedNamespace.current = namespace; setScenarios(examples); setDraft(structuredClone(examples[0])); setReports([]); setReady(true);
        }
      } catch {
        const examples = await makeExamples(); if (canceled) return;
        loadedNamespace.current = namespace; setScenarios(examples); setDraft(structuredClone(examples[0])); setReports([]); setReady(true); notify('Demo siap. Penyimpanan perangkat sebelumnya tidak tersedia.', 'info');
      }
    })();
    return () => { canceled = true; };
  }, [makeExamples, namespace, notify]);
  useEffect(() => {
    const supabase = cloudClient();
    const subscription = supabase?.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null)).data.subscription;
    return () => { subscription?.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!ready || !draft || loadedNamespace.current !== namespace) return;
    setStorageStatus('saving');
    const timer = setTimeout(() => { void writeState({ schemaVersion: 1, draft, scenarios, reports }, namespace).then(() => setStorageStatus('saved')).catch(() => {
      setStorageStatus('memory');
      if (!storageWarning.current) { storageWarning.current = true; notify('Penyimpanan perangkat penuh atau tidak diizinkan. Ekspor JSON untuk menyimpan input Anda.', 'error'); }
    }); }, 700);
    return () => clearTimeout(timer);
  }, [ready, draft, scenarios, reports, notify, namespace]);
  useEffect(() => { if (ready) { void import('@/lib/report'); void import('jspdf'); } }, [ready]);
  useEffect(() => () => { workerRef.current?.terminate(); if (timeoutRef.current) clearTimeout(timeoutRef.current); }, []);

  const dirty = useMemo(() => Boolean(draft && (!draft.run || canonical(canonicalInput(draft.input)) !== canonical(canonicalInput(draft.run.input)))), [draft]);
  const updateInput = useCallback((patch: Partial<ScenarioInput>) => {
    if (patch.waterLevelMm !== undefined) audioRef.current?.play('water', patch.waterLevelMm - (draft?.input.waterLevelMm ?? 750));
    else if (patch.subsidenceMm !== undefined) audioRef.current?.play('land');
    else if (patch.interventions) audioRef.current?.play('intervention');
    setDraft(current => current ? { ...current, input: { ...current.input, ...patch }, updatedAt: new Date().toISOString() } : current);
  }, [draft?.input.waterLevelMm]);
  const cancelSimulation = useCallback(() => { workerRef.current?.terminate(); workerRef.current = null; jobRef.current = null; if (timeoutRef.current) clearTimeout(timeoutRef.current); setRunning(false); setProgress(''); }, []);
  const runSimulation = useCallback(async () => {
    if (!draft || jobRef.current) return;
    try { validate(DEMO, draft.input); } catch (e) { notify(e instanceof Error ? e.message : 'Input tidak valid.', 'error'); return; }
    const snapshot = structuredClone(draft), jobId = crypto.randomUUID();
    jobRef.current = jobId; setRunning(true); setProgress('Menyiapkan simulasi…');
    const finish = (run: SimulationRun) => {
      if (jobRef.current !== jobId) return;
      setDraft(current => current?.id === snapshot.id ? { ...current, run, updatedAt: run.createdAt } : current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      jobRef.current = null; setRunning(false); setProgress('');
      notify('Simulasi selesai. Peta dan analisis sudah diperbarui.');
      audioRef.current?.play('complete');
    };
    try {
      const worker = workerRef.current ?? new Worker(new URL('../workers/simulation.worker.ts', import.meta.url), { type: 'module' }); workerRef.current = worker;
      timeoutRef.current = setTimeout(() => { if (jobRef.current === jobId) { cancelSimulation(); notify('Simulasi melewati batas waktu. Coba jalankan kembali.', 'error'); } }, 10000);
      worker.onmessage = event => {
        if (event.data.id !== jobRef.current) return;
        if (event.data.type === 'progress') setProgress(event.data.phase);
        else if (event.data.type === 'result') finish(event.data.run);
        else { cancelSimulation(); notify(event.data.message, 'error'); }
      };
      worker.onerror = () => { cancelSimulation(); notify('Simulasi terhenti. Input Anda tetap tersimpan; silakan coba kembali.', 'error'); };
      worker.postMessage({ id: jobId, dataset: DEMO, input: snapshot.input });
    } catch { try { finish(await createRun(DEMO, snapshot.input)); } catch (e) { cancelSimulation(); notify(e instanceof Error ? e.message : 'Simulasi gagal.', 'error'); } }
  }, [draft, notify, cancelSimulation]);
  const selectScenario = useCallback((id: string) => {
    const scenario = scenarios.find(s => s.id === id); if (!scenario) return;
    cancelSimulation(); setDraft(structuredClone(scenario)); setUndoStack([]); setRedoStack([]); setSelectedAsset(null);
  }, [scenarios, cancelSimulation]);
  const duplicate = useCallback((id?: string) => {
    const source = id ? scenarios.find(s => s.id === id) : draft;
    if (!source) return;
    cancelSimulation();
    const now = new Date().toISOString();
    const copy: Scenario = { ...structuredClone(source), id: crypto.randomUUID(), name: `${source.name.slice(0, 68)} — Salinan`, run: null, revision: 1, revisions: [], isExample: false, createdAt: now, updatedAt: now };
    setDraft(copy); setUndoStack([]); setRedoStack([]); setSelectedAsset(null); notify('Salinan siap diedit. Jalankan simulasi untuk mendapatkan hasil baru.', 'info');
  }, [draft, scenarios, cancelSimulation, notify]);
  const saveScenario = useCallback(async () => {
    if (!draft) return;
    if (draft.name.trim().length < 3 || draft.name.length > 80) { notify('Nama skenario harus 3–80 karakter.', 'error'); return; }
    try { validate(DEMO, draft.input); } catch (e) { notify((e as Error).message, 'error'); return; }
    const previous = scenarios.find(s => s.id === draft.id);
    if (!previous && scenarios.length >= 50) { notify('Maksimal 50 skenario lokal. Ekspor atau hapus skenario lama.', 'error'); return; }
    const changed = previous && canonical(previous.input) !== canonical(draft.input);
    const revision = changed ? previous.revision + 1 : draft.revision;
    const revisions = [...(previous?.revisions ?? [])];
    if (changed) revisions.push({ revision: previous.revision, input: structuredClone(previous.input), run: previous.run, createdAt: previous.updatedAt });
    if (revisions.length > 20) { notify('Batas 20 revisi tercapai. Simpan sebagai skenario baru.', 'error'); return; }
    const saved: Scenario = { ...structuredClone(draft), name: draft.name.trim(), run: dirty ? null : draft.run, revision, revisions, updatedAt: new Date().toISOString() };
    const next = previous ? scenarios.map(s => s.id === saved.id ? saved : s) : [...scenarios, saved];
    setScenarios(next); setDraft(saved);
    try { await writeState({ schemaVersion: 1, draft: saved, scenarios: next, reports }, namespace); notify('Skenario disimpan di perangkat ini.'); }
    catch { setStorageStatus('memory'); notify('Skenario tersedia di sesi ini. Penyimpanan browser gagal; ekspor JSON untuk menyimpan.', 'error'); }
  }, [draft, dirty, scenarios, notify, namespace, reports]);
  const removeScenario = useCallback((id: string) => { setScenarios(current => current.filter(s => s.id !== id)); notify('Skenario dihapus dari daftar perangkat.'); }, [notify]);
  const changeInterventions = useCallback((next: Intervention[]) => {
    if (!draft) return;
    setUndoStack(s => [...s.slice(-19), structuredClone(draft.input.interventions)]); setRedoStack([]); updateInput({ interventions: next });
  }, [draft, updateInput]);
  const addIntervention = useCallback((item: Intervention) => { if (!draft) return; validateIntervention(DEMO, item); validate(DEMO, { ...draft.input, interventions: [...draft.input.interventions, item] }); if(item.enabled)setLayers(current=>({...current,interventions:true})); changeInterventions([...draft.input.interventions, item]); notify('Intervensi ditambahkan. Perbarui analisis untuk menyimpan hasil perhitungannya.'); }, [draft, changeInterventions, notify]);
  const undo = useCallback(() => { if (!draft || !undoStack.length) return; setRedoStack(s => [...s, structuredClone(draft.input.interventions)]); updateInput({ interventions: undoStack[undoStack.length - 1] }); setUndoStack(s => s.slice(0, -1)); }, [draft, undoStack, updateInput]);
  const redo = useCallback(() => { if (!draft || !redoStack.length) return; setUndoStack(s => [...s, structuredClone(draft.input.interventions)]); updateInput({ interventions: redoStack[redoStack.length - 1] }); setRedoStack(s => s.slice(0, -1)); }, [draft, redoStack, updateInput]);
  const importScenario = useCallback((text: string) => {
    const parsed = parseImport(text); validate(DEMO, parsed.input); const now = new Date().toISOString();
    setSelectedAsset(null); setUndoStack([]); setRedoStack([]);
    cancelSimulation(); setDraft({ id: crypto.randomUUID(), name: parsed.name, description: 'Diimpor dari paket input TERRA. Hasil perlu dihitung ulang.', input: parsed.input, run: null, revision: 1, createdAt: now, updatedAt: now }); notify('Input diimpor. Jalankan simulasi untuk memeriksa hasilnya.', 'info');
  }, [notify, cancelSimulation]);
  const signOut = useCallback(async () => { cancelSimulation(); if (user) await clearState(`account:${user.id}`).catch(() => {}); await cloudClient()?.auth.signOut({ scope: 'local' }); setUser(null); notify('Anda sudah keluar. Cache akun dibersihkan; workspace tamu tetap terpisah.'); }, [notify, user, cancelSimulation]);
  const saveCloud = useCallback(async () => {
    if (!draft) return;
    const ownerNamespace = namespace;
    try {
      const result = await saveCloudScenario(draft);
      if (activeNamespace.current !== ownerNamespace) return;
      if (result.run) {
        setDraft(current => current?.id === draft.id && canonical(current.input) === canonical(draft.input) ? { ...current, run: result.run } : current);
        notify('Input tersimpan dan hasil cocok dengan perhitungan server.');
      } else notify('Input tersimpan di akun. Verifikasi hasil server belum tersedia.', 'info');
    } catch (e) { if (activeNamespace.current === ownerNamespace) notify((e as Error).message, 'error'); }
  }, [draft, notify, namespace]);
  const loadCloud = useCallback(async () => {
    const ownerNamespace = namespace;
    try {
      const remote = await loadCloudScenarios();
      for (const s of remote) { validate(DEMO, s.input); if (typeof s.name !== 'string' || s.name.length > 80 || !s.id) throw new Error('Metadata skenario akun tidak valid.'); }
      if (activeNamespace.current !== ownerNamespace) return;
      setScenarios(current => {
        const next = [...current];
        for (const s of remote) {
          const index = next.findIndex(local => local.id === s.id);
          if (index < 0) next.push(s);
          else if (canonical(next[index].input) === canonical(s.input)) next[index] = s;
          else next.push({ ...s, id: crypto.randomUUID(), name: `${s.name.slice(0, 65)} — Cloud` });
        }
        return next.slice(0, 50);
      });
      notify(remote.length ? `${remote.length} skenario akun dimuat; perubahan lokal tetap dipertahankan.` : 'Belum ada skenario di akun ini.', 'info');
    } catch (e) { if (activeNamespace.current === ownerNamespace) notify((e as Error).message, 'error'); }
  }, [namespace, notify]);

  return <TerraContext.Provider value={{ ready, draft, scenarios, reports, dirty, running, progress, storageStatus, layers,
    soundEnabled, toggleSound, motionEnabled, toggleMotion: () => setMotionEnabled(value => !value),
    setLayer: (key, value) => setLayers(s => ({ ...s, [key]: value })), mode, setMode, selectedAsset, setSelectedAsset, modal, setModal, toast, notify, dismissToast: () => setToast(null), user, signOut, saveCloud, loadCloud,
    updateInput, rename: name => setDraft(s => s ? { ...s, name } : s), runSimulation, cancelSimulation, selectScenario, duplicate, saveScenario, removeScenario, addIntervention,
    editIntervention: item => { if (!draft) return; validateIntervention(DEMO, item); changeInterventions(draft.input.interventions.map(i => i.id === item.id ? item : i)); notify('Intervensi diperbarui. Perbarui analisis untuk menerapkan hasilnya ke laporan.'); },
    removeIntervention: id => draft && changeInterventions(draft.input.interventions.filter(x => x.id !== id)),
    toggleIntervention: id => draft && changeInterventions(draft.input.interventions.map(x => x.id === id ? { ...x, enabled: !x.enabled } : x)),
    undo, redo, canUndo: !!undoStack.length, canRedo: !!redoStack.length, importScenario,
    addReport: record => setReports(s => [record, ...s].slice(0, 100)), reset: async () => { cancelSimulation(); const examples = await makeExamples(); setScenarios(examples); setDraft(structuredClone(examples[0])); setReports([]); setUndoStack([]); setRedoStack([]); await writeState({ schemaVersion: 1, scenarios: examples, draft: examples[0], reports: [] }, namespace).catch(() => {}); notify('Workspace demo sudah dikembalikan ke kondisi awal.'); },
  }}>{children}</TerraContext.Provider>;
}
export function useTerra() { const context = useContext(TerraContext); if (!context) throw new Error('TerraProvider tidak tersedia.'); return context; }
