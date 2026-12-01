'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, FileDown, X, SlidersHorizontal, Building2, Construction, Undo2 } from 'lucide-react';
import { useTerra } from './terra-provider';
import { ScenarioPanel, MetricsCards, LoadingWorkspace, RegionButton, NewScenarioButton } from './panels';
import { MapViewport } from './map-viewport';
import { ProtectionList } from './protection-panel';
import { AssetDetails } from './asset-details';
import { ACTIVE_DATASET as DEMO } from '@/lib/dataset';
import { protectionPriorities, type ProtectionZone } from '@/lib/priorities';
import { parseMeters } from '@/lib/format';
import {assertLeveeClearance,suggestCoastalAlignment,leveeConflicts} from '@/lib/levee-placement';
import {validateIntervention,interventionCells} from '@/lib/simulation/engine';
import type { Point } from '@/lib/types';

export function CoastalWorkspace({ view = 'overview' }: { view?: 'overview' | 'simulation' | 'twin' }) {
  const terra = useTerra(), [mobilePanel,setMobilePanel] = useState(false), [tab,setTab] = useState<'scenario'|'asset'|'protection'>('scenario'), [zone,setZone] = useState<ProtectionZone|null>(null);
  const [drawing,setDrawing]=useState(false),[drawPoints,setDrawPoints]=useState<Point[]>([]),[leveeHeight,setLeveeHeight]=useState('2,00'),[drawError,setDrawError]=useState('');
  const[aligning,setAligning]=useState(false);
  const activeDraft=useRef('');activeDraft.current=`${terra.user?.id??'guest'}:${terra.draft?.id}`;
  const overlapping=useMemo(()=>terra.draft?.input.interventions.find(item=>item.enabled&&item.kind==='levee'&&leveeConflicts(DEMO,item.coordinates).length),[terra.draft?.input.interventions]);
  const marineLevee=useMemo(()=>terra.draft?.input.interventions.some(item=>item.enabled&&item.kind==='levee'&&interventionCells(DEMO,item).some(i=>DEMO.domain[i]===2)),[terra.draft?.input.interventions]);
  const zones = useMemo(() => terra.draft?.run ? protectionPriorities(DEMO,terra.draft.run) : [], [terra.draft?.run]);
  useEffect(() => { if (terra.selectedAsset) { setTab('asset'); setMobilePanel(true); } else setTab(previous => previous === 'asset' ? 'scenario' : previous); }, [terra.selectedAsset]);
  useEffect(()=>{setDrawing(false);setDrawPoints([]);setDrawError('');},[terra.draft?.id]);
  useEffect(()=>{if(!drawing)return;const cancel=(event:KeyboardEvent)=>{if(event.key==='Escape'){setDrawing(false);setDrawPoints([]);setDrawError('');}};window.addEventListener('keydown',cancel);return()=>window.removeEventListener('keydown',cancel);},[drawing]);
  function chooseTab(next:'scenario'|'asset'|'protection'){setTab(next);if(next!=='scenario'){setDrawing(false);setDrawPoints([]);setDrawError('');}}
  function placeLevee(point:Point){
    try{
      const heightMm=parseMeters(leveeHeight);
      if(heightMm===null||heightMm<0||heightMm>10000)throw new Error('Masukkan elevasi puncak 0–10 m dengan langkah 0,01 m.');
      const cell=Math.min(DEMO.height-1,Math.floor(point[1]/DEMO.cellSizeM))*DEMO.width+Math.min(DEMO.width-1,Math.floor(point[0]/DEMO.cellSizeM));
      if(![1,2].includes(DEMO.domain[cell]))throw new Error('Pilih daratan atau perairan yang terpetakan; area NoData tidak dapat dipakai.');
      assertLeveeClearance(DEMO,{id:'preview',name:'Pratinjau tanggul',kind:'levee',heightMm,coordinates:drawPoints.length?[drawPoints[0],point]:[point],enabled:true});
      if(!drawPoints.length){setDrawPoints([point]);setDrawError('');return;}
      terra.addIntervention({id:crypto.randomUUID(),name:`Tanggul ${1+(terra.draft?.input.interventions.filter(i=>i.kind==='levee').length??0)}`,kind:'levee',heightMm,coordinates:[drawPoints[0],point],enabled:true});
      setDrawing(false);setDrawPoints([]);setDrawError('');
    }catch(error){setDrawError((error as Error).message);}
  }
  async function followCoast(){
    if(aligning)return;setAligning(true);setDrawError('');const key=activeDraft.current;
    try{const coordinates=await suggestCoastalAlignment(DEMO),heightMm=parseMeters(leveeHeight);if(key!==activeDraft.current)return;if(heightMm===null||heightMm<0||heightMm>10000)throw Error('Masukkan elevasi puncak 0–10 m.');
      const item={id:crypto.randomUUID(),name:'Tanggul sisi laut',kind:'levee' as const,heightMm,coordinates,enabled:true};validateIntervention(DEMO,item);assertLeveeClearance(DEMO,item);terra.addIntervention(item);setDrawing(false);setDrawPoints([]);
    }catch(error){setDrawError((error as Error).message);}finally{setAligning(false);}
  }
  async function moveOffshore(){
    if(!overlapping||aligning)return;setAligning(true);const key=activeDraft.current;
    try{const item={...overlapping,coordinates:await suggestCoastalAlignment(DEMO)};if(key!==activeDraft.current)return;validateIntervention(DEMO,item);assertLeveeClearance(DEMO,item);terra.editIntervention(item);}
    catch(error){terra.notify((error as Error).message,'error');}finally{setAligning(false);}
  }
  if (!terra.ready) return <LoadingWorkspace/>;
  const title = view === 'overview' ? 'Ruang eksplorasi iklim' : 'Simulasi Iklim';
  return <div className={`coastal-workspace coastal-clean ${mobilePanel ? 'mobile-panel-open' : ''}`}>
    <h1 className="sr-only">{title}</h1>
    <MapViewport immersive zoneBounds={zone?.bounds} title="Simulasi pesisir" drawKind="levee" drawPoints={drawPoints} onPoint={drawing?placeLevee:undefined}/>
    <div className="coastal-map-context"><RegionButton/><span className="demo-pill">Data pemetaan nyata</span></div>
    <aside className={`coastal-scenario-dock ${mobilePanel ? 'open' : ''}`} aria-label="Panel analisis kanan">
      <button className="mobile-dock-handle" aria-label={mobilePanel ? 'Tutup konfigurasi skenario' : 'Buka konfigurasi skenario'} aria-expanded={mobilePanel} onClick={() => setMobilePanel(value => !value)}><SlidersHorizontal size={18}/><strong>{tab === 'asset' ? 'Detail bangunan' : tab === 'protection' ? 'Prioritas wilayah' : 'Konfigurasi skenario'}</strong><span>{mobilePanel ? <X size={18}/> : `${(terra.draft?.input.waterLevelMm ?? 0)/1000} m`}</span></button>
      <div className="coastal-dock-content">
        <div className="dock-tabs" role="tablist" aria-label="Isi panel analisis" onKeyDown={event => { const tabs=['scenario','asset','protection'] as const;const index=tabs.indexOf(tab);const next=event.key==='ArrowRight'?(index+1)%3:event.key==='ArrowLeft'?(index+2)%3:event.key==='Home'?0:event.key==='End'?2:-1;if(next<0)return;event.preventDefault();chooseTab(tabs[next]);document.getElementById(`${tabs[next]}-tab`)?.focus(); }}>
          <button role="tab" tabIndex={tab === 'scenario' ? 0 : -1} id="scenario-tab" aria-controls="scenario-content" aria-selected={tab === 'scenario'} onClick={() => chooseTab('scenario')}><SlidersHorizontal size={15}/>Skenario</button>
          <button role="tab" tabIndex={tab === 'asset' ? 0 : -1} id="asset-tab" aria-controls="asset-content" aria-selected={tab === 'asset'} onClick={() => chooseTab('asset')}><Building2 size={15}/>Bangunan</button>
          <button role="tab" tabIndex={tab === 'protection' ? 0 : -1} id="protection-tab" aria-controls="protection-content" aria-selected={tab === 'protection'} onClick={() => chooseTab('protection')}><ShieldCheck size={15}/>Prioritas</button>
        </div>
        {tab === 'scenario' && <div id="scenario-content" role="tabpanel" aria-labelledby="scenario-tab">{drawing?<section className="quick-levee-panel" aria-label="Gambar tanggul"><div className="quick-levee-heading"><span><Construction size={21}/></span><div><h2>Gambar tanggul</h2><p>Rancang di darat atau sisi laut.</p></div></div><label className="form-field">Elevasi puncak tanggul (m)<input aria-label="Elevasi puncak tanggul (m)" inputMode="decimal" maxLength={5} value={leveeHeight} onChange={event=>setLeveeHeight(event.target.value)}/></label><p className="form-note">Puncak absolut terhadap EGM2008. Pilih daratan atau perairan terpetakan. Jalur diberi jarak visual 2 m dari footprint rumah.</p><button className="button button-secondary full-width" disabled={aligning} onClick={()=>void followCoast()}><Construction size={16}/>{aligning?'Menyiapkan jalur…':'Ikuti sisi laut'}</button><p className="form-note">Jalur usulan mengikuti pantai sumber dan menghindari rumah; bukan desain teknik. Tanggul di laut belum memodelkan peredaman gelombang atau pengurasan air.</p><ol className="levee-draw-steps"><li className={drawPoints.length?'complete':'current'}><span>1</span><div><strong>Tentukan titik awal</strong><small>{drawPoints.length?`${drawPoints[0][0]}, ${drawPoints[0][1]} m`:'Klik lokasi pertama di peta'}</small></div></li><li className={drawPoints.length?'current':''}><span>2</span><div><strong>Tentukan titik akhir</strong><small>Klik untuk membangun tanggul</small></div></li></ol><p className="draw-live-status" role="status">{drawPoints.length?'Pilih titik akhir tanggul.':'Pilih titik awal tanggul.'}</p>{drawError&&<p className="field-error" role="alert">{drawError}</p>}<div className="quick-levee-buttons"><button className="button button-secondary" disabled={!drawPoints.length} onClick={()=>{setDrawPoints([]);setDrawError('');}}><Undo2 size={15}/>Ulangi titik</button><button className="button button-secondary" onClick={()=>{setDrawing(false);setDrawPoints([]);setDrawError('');}}><X size={15}/>Batal</button></div><Link href="/mitigation/" className="text-link">Edit titik & koordinat di Studio Mitigasi</Link></section>:<><div className="coastal-dock-actions"><NewScenarioButton/><button className="icon-button" aria-label="Ekspor hasil" onClick={() => terra.setModal('export')}><FileDown size={17}/></button></div>{overlapping&&<div className="coastal-alignment-note" role="status"><strong>Jalur tanggul terlalu dekat dengan bangunan.</strong><p>Geser ke sisi laut agar kaki tanggul tidak menyentuh rumah.</p><button className="button button-secondary full-width" disabled={aligning} onClick={()=>void moveOffshore()}>{aligning?'Menyiapkan jalur…':'Geser tanggul ke sisi laut'}</button></div>}{marineLevee&&<p className="coastal-alignment-note">Rancangan di perairan. Efek peredaman gelombang dan pengurasan air belum dihitung; penempatan di laut tidak otomatis mengurangi genangan.</p>}<ScenarioPanel onDrawLevee={()=>{terra.setSelectedAsset(null);setDrawing(true);setDrawPoints([]);setDrawError('');setMobilePanel(false);}}/></>}</div>}
        {tab === 'asset' && <div id="asset-content" role="tabpanel" aria-labelledby="asset-tab"><AssetDetails onConfigure={() => setTab('scenario')}/></div>}
        {tab === 'protection' && <div id="protection-content" role="tabpanel" aria-labelledby="protection-tab" className="dock-protection"><div className="panel-heading"><div><h2>Fokus perlindungan</h2><p>Hasil simulasi terakhir.</p></div></div><ProtectionList zones={zones} selected={zone?.id} onSelect={setZone}/><p className="priority-disclaimer">Prioritas kajian untuk enam sektor kajian; bukan batas administrasi.</p><Link className="button button-primary" href="/preparedness/">Prioritas & tips kesiapsiagaan</Link></div>}
      </div>
    </aside>
    <div className="coastal-metrics"><MetricsCards compact/></div>
    <div className="flood-marker-legend"><span/>Bangunan terpapar{terra.dirty && <small>Pratinjau · analisis belum diperbarui</small>}</div>
  </div>;
}
