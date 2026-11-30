'use client';
import { Building2, X, Waves, Ruler, SlidersHorizontal, MapPin, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { useTerra } from './terra-provider';
import { ACTIVE_DATASET as DEMO, CATEGORY_LABELS } from '@/lib/dataset';
import { simulate } from '@/lib/simulation/engine';
import { meters, exposureLabel } from '@/lib/format';

export function AssetDetails({ onConfigure }: { onConfigure: () => void }) {
  const terra = useTerra();
  const result = useMemo(() => { try { return terra.draft ? simulate(DEMO,terra.draft.input) : null; } catch { return null; } }, [terra.draft?.input]);
  const asset = DEMO.assets.find(item => item.id === terra.selectedAsset);
  if (!asset) return <div className="asset-details empty-asset-detail"><Building2 size={27}/><h2>Pilih bangunan pada peta</h2><p>Detail paparan akan tampil di panel ini.</p></div>;
  const exposure = result?.exposure.find(item => item.assetId === asset.id);
  const flooded = exposure?.status === 'exposed';
  return <section className="asset-details" aria-label="Detail bangunan terpilih">
    <div className="asset-details-heading"><span className={`asset-detail-symbol ${flooded ? 'is-exposed' : ''}`}><Building2 size={22}/></span><button className="icon-button" aria-label="Tutup detail bangunan" onClick={() => terra.setSelectedAsset(null)}><X size={18}/></button></div>
    <p className="eyebrow">{CATEGORY_LABELS[asset.category]}</p><h2 aria-live="polite">{asset.name}</h2>
    <span className={`asset-exposure-label ${flooded ? 'is-exposed' : exposure?.status==='unknown'?'is-unknown':''}`}>{flooded && <AlertTriangle size={14}/>} {exposure ? exposureLabel(exposure.status) : 'Belum dianalisis'}</span>
    {terra.dirty && <p className="detail-preview-note">Pratinjau parameter saat ini. Jalankan simulasi untuk menyimpan hasil analisis.</p>}
    <dl className="asset-details-values"><div><dt><Waves size={15}/>Kedalaman skenario</dt><dd>{exposure?.depthMm == null ? 'N/A' : `${meters(exposure.depthMm)} m`}</dd></div><div><dt><Ruler size={15}/>Tinggi dari sumber</dt><dd>{asset.heightM===null?'Belum tersedia':`${asset.heightM.toLocaleString('id-ID')} m`}</dd></div><div><dt><MapPin size={15}/>Koordinat WGS84</dt><dd>{asset.latitude?.toFixed(6)}, {asset.longitude?.toFixed(6)}</dd></div></dl>
    <p className="asset-detail-note">Footprint dan posisi mengikuti OpenStreetMap. Bentuk atap, warna, dan fasad merupakan ilustrasi desain; tinggi 3D juga ilustratif saat data sumber belum tersedia. Kedalaman berasal dari skenario pada DSM 30 m.</p>
    {asset.source&&<a className="text-link" href={asset.source.url} target="_blank" rel="noopener noreferrer">Lihat objek di OpenStreetMap</a>}
    <button className="button button-primary full-width" onClick={onConfigure}><SlidersHorizontal size={16}/>Atur skenario</button><Link className="button button-secondary full-width" href="/impact/">Buka analisis dampak</Link>
  </section>;
}
