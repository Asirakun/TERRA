'use client';
import { useEffect, useState } from 'react';
import { ExternalLink, Waves, MapPin } from 'lucide-react';
import snapshot from '../../public/data/eretan/bmkg-snapshot.json';
import assembly from '../../public/data/eretan/assembly-points.json';

interface ForecastPoint { time:string;weather?:string;wind_speed?:number;wave_height?:number;tides?:number }
interface MarineData { code:string;name:string;issued:string;valid_from:string;valid_to:string;[key:string]:unknown }
const instant=(value:string)=>Date.parse(value.replace(' UTC','Z').replace(' ','T'));
const formatTime=(value:string)=>Number.isFinite(instant(value))?new Date(instant(value)).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})+' WIB':'Belum tersedia';
const number=(value:unknown,unit:string)=>typeof value==='number'&&Number.isFinite(value)?`${value.toLocaleString('id-ID',{maximumFractionDigits:2})} ${unit}`:'Belum tersedia';
const source='https://maritim.bmkg.go.id/marine2026-data/pelabuhan/XJ021.json';

export function MarineConditions(){
  const [data,setData]=useState<MarineData>(snapshot),[status,setStatus]=useState<'snapshot'|'updated'|'offline'>('snapshot');
  useEffect(()=>{
    const controller=new AbortController();let active=true;const timeout=setTimeout(()=>controller.abort(),8000);
    void fetch(source,{cache:'no-cache',signal:controller.signal}).then(async response=>{if(!response.ok)throw Error('BMKG unavailable');const value=await response.json();if(value.code!=='XJ021'||!Number.isFinite(instant(value.issued)))throw Error('Invalid station data');if(active){setData(value);setStatus('updated');}}).catch(()=>{if(active)setStatus('offline');}).finally(()=>clearTimeout(timeout));
    return()=>{active=false;controller.abort();clearTimeout(timeout);};
  },[]);
  const points=Object.entries(data).filter(([key,value])=>key.startsWith('forecast_day')&&Array.isArray(value)).flatMap(([,value])=>value as ForecastPoint[]).filter(point=>Number.isFinite(instant(point.time))).sort((a,b)=>instant(a.time)-instant(b.time));
  const point=points.find(item=>instant(item.time)>=Date.now())??points.at(-1),expired=instant(data.valid_to)<Date.now();
  return <section className="panel regional-data-panel" aria-label="Prakiraan resmi BMKG Eretan"><div className="panel-heading"><div><h2><Waves size={18}/>Prakiraan BMKG · Pelabuhan Eretan</h2><p>Diterbitkan {formatTime(data.issued)}</p></div><span className={`status-pill ${expired?'amber':''}`}>{expired?'Periode berakhir':status==='updated'?'Sumber diperbarui':'Snapshot sumber'}</span></div>
    <div className="regional-panel-body"><p>{data.name}</p><p className="form-note">Berlaku {formatTime(data.valid_from)} sampai {formatTime(data.valid_to)}.{status==='offline'?' Pembaruan belum dapat diambil; waktu terbit snapshot tetap ditampilkan.':''}</p>
      {point&&<><p className="eyebrow">TITIK PRAKIRAAN · {formatTime(point.time)}</p><div className="regional-conditions-grid"><span>Cuaca<strong>{point.weather??'Belum tersedia'}</strong></span><span>Angin<strong>{number(point.wind_speed,'knot')}</strong></span><span>Gelombang<strong>{number(point.wave_height,'m')}</strong></span><span>Pasut<strong>{number(point.tides,'m')}</strong></span></div></>}
      <p className="form-note">Pasut ini ditampilkan terpisah. Hubungan datum stasiun dengan EGM2008 belum tersedia, sehingga nilai ini tidak diterapkan otomatis pada simulasi.</p><a href="https://maritim.bmkg.go.id/cuaca/pasut" className="text-link" target="_blank" rel="noopener noreferrer">Buka BMKG Maritim<ExternalLink size={14}/></a>
    </div></section>;
}

export function AssemblyPoints(){
  return <section className="panel regional-data-panel" aria-label="Titik kumpul tercatat BPBD"><div className="panel-heading"><div><h2><MapPin size={18}/>Titik kumpul tercatat BPBD</h2><p>Data lokasi publik Kabupaten Indramayu</p></div></div><div className="regional-panel-body">{assembly.points.map(point=><article key={`${point.latitude},${point.longitude}`} className="assembly-point"><strong>{point.address}</strong><p>{point.village} · {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}</p><small>Tahun data {point.surveyYear} · pembaruan sumber {point.updatedAt.slice(0,10)}</small><a href={`https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}#map=18/${point.latitude}/${point.longitude}`} className="text-link" target="_blank" rel="noopener noreferrer">Lihat lokasi<ExternalLink size={13}/></a></article>)}<p className="form-note">Lokasi tercatat tidak menjamin kapasitas, keamanan akses, atau status operasional saat bencana. Konfirmasikan dengan BPBD dan perangkat desa.</p><a href={assembly.source} className="text-link" target="_blank" rel="noopener noreferrer">Sumber BPBD Indramayu<ExternalLink size={14}/></a></div></section>;
}
