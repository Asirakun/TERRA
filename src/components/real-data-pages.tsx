'use client';
import Link from 'next/link';
import { Database, Mountain, MapPin, ExternalLink, ShieldCheck, Waves, Building2 } from 'lucide-react';
import { ACTIVE_DATASET as DATA } from '@/lib/dataset';
import { PageHeading, ModelNotice } from './panels';
import { useTerra } from './terra-provider';
import { MarineConditions, AssemblyPoints } from './regional-conditions';
import { COPERNICUS_NOTICE } from '@/lib/data-attribution';

export function RealSourcesPage(){
  const terra=useTerra();
  return <><PageHeading eyebrow="TERRA / SUMBER DATA ERETAN" title="Kenali data di balik setiap skenario." description="Posisi, elevasi, sumber, dan batas ketelitian dapat ditelusuri."/>
    <section className="panel dataset-detail"><div className="dataset-detail-heading"><span className="dataset-icon"><Database size={30}/></span><div><span className="status-pill green">Data pemetaan nyata</span><h2>{DATA.name}</h2><p>{DATA.version} · kotak kajian 960 × 720 m</p></div></div>
      <div className="metadata-grid wide-grid"><span>Grid<strong>{DATA.width} × {DATA.height} sel</strong></span><span>Spasi analisis<strong>{DATA.cellSizeM} m</strong></span><span>Footprint<strong>{DATA.assets.length.toLocaleString('id-ID')} bangunan</strong></span><span>Fasilitas bertag<strong>{DATA.assets.filter(a=>a.isPublicFacility).length} bangunan</strong></span><span>CRS horizontal<strong>{DATA.crs}</strong></span><span>Datum vertikal<strong>{DATA.verticalDatum}</strong></span><span>Jenis elevasi<strong>DSM Copernicus GLO-30</strong></span><span>Tinggi bangunan tercatat<strong>{DATA.assets.filter(a=>a.heightM!==null).length} tersedia</strong></span></div>
      <div className="checksum-box"><span>SHA-256 DATASET AKTIF</span><code>{terra.draft?.run?.datasetChecksum??'Memuat checksum…'}</code></div>
      <p className="form-note">Cakupan adalah area kajian, bukan seluruh batas desa. Nama dan fungsi bangunan hanya mengikuti atribut sumber. Bangunan tanpa nama ditampilkan memakai ID OpenStreetMap.</p>
    </section>
    <h2 className="section-title">Sumber yang digunakan</h2><div className="source-cards">{DATA.sources?.map(source=><article className="panel source-card" key={source.id}><span className="source-icon">{source.id==='osm'?<MapPin size={24}/>:<Mountain size={24}/>}</span><span className="status-pill">{source.license}</span><h2>{source.title}</h2><small>{source.publisher}</small><p>{source.attribution}</p><p>Diakses {new Date(source.retrievedAt).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'})}.</p><a href={source.metadataUrl??source.url} className="button button-secondary" target="_blank" rel="noopener noreferrer">Buka sumber<ExternalLink size={14}/></a></article>)}</div>
    <p className="form-note">{COPERNICUS_NOTICE}. <a href="/data/eretan/LICENSE.md" target="_blank" rel="noopener noreferrer">Lisensi dan atribusi data</a></p>
    <section className="panel real-data-limitations"><h2>Lingkungan 3D yang dibuat di Blender</h2><p>Bentuk pantai mengikuti garis pantai OpenStreetMap. Mesh tanah dihaluskan dari DSM Copernicus dengan skala meter 1:1; warna rumput dan pasir merupakan desain visual. Jalan serta footprint rumah mempertahankan posisi sumber. Penghalusan tidak meningkatkan ketelitian elevasi atau hasil genangan pada grid 30 m.</p><p>Pohon tropis, kelapa, tiang, dan kabel listrik merupakan ilustrasi tata lingkungan. Koordinat, jenis, dan tinggi objek tersebut belum tersedia sebagai inventaris lapangan. Dasar laut dangkal dan peralihan pantai juga merupakan ilustrasi; batimetri terukur belum tersedia. Detail dekorasi tidak ikut menghitung paparan bangunan, fasilitas, atau indeks prioritas.</p><a className="text-link" href="/models/eretan-world/manifest.json" target="_blank" rel="noopener noreferrer">Manifest aset lingkungan Blender</a></section>
    <MarineConditions/><AssemblyPoints/>
    <section className="panel real-data-limitations"><h2>Batas data yang perlu dibaca</h2><ul>{DATA.qualityNotes?.map(note=><li key={note}>{note}</li>)}</ul><p>DEMNAS diperiksa tetapi sampel Eretan yang diterima bernilai NoData. Sampel tersebut ditolak; tidak ada elevasi buatan untuk menutupinya.</p><a className="text-link" href="/data/eretan/sources.json" target="_blank" rel="noopener noreferrer">Lihat manifest sumber dan pengolahan</a></section>
  </>;
}

export function RealMethodologyPage(){
  return <><PageHeading eyebrow="TERRA / METODE & KETELITIAN" title="Pahami model. Baca batasannya." description="Data geografis nyata dipakai untuk menguji skenario muka air, bukan untuk menyatakan kondisi banjir saat ini."/>
    <section className="panel methodology-hero"><span className="methodology-mark"><Waves size={32}/></span><span className="status-pill">Model genangan statis · konektivitas 4 tetangga</span><h2>Pemetaan paparan berbasis elevasi</h2><p>Setiap sel mewakili {DATA.cellSizeM} × {DATA.cellSizeM} m. Muka air dibandingkan dengan elevasi dalam EGM2008. Penurunan dan peninggian yang Anda masukkan merupakan perubahan hipotetis terhadap sumber elevasi.</p><div className="formula-box">z efektif = elevasi − penurunan + peninggian</div></section>
    <div className="methodology-grid">{[
      {icon:Database,title:'Elevasi dan datum',body:'Copernicus GLO-30 adalah model permukaan yang mencakup bangunan dan vegetasi. Spasi sekitar 30 m tidak menyediakan ketelitian kedalaman banjir submeter. Model perlu DTM lokal dan kalibrasi sebelum dipakai untuk analisis rinci.'},
      {icon:Waves,title:'Air yang terhubung',body:'BFS dimulai dari mask laut berdasarkan garis pantai OpenStreetMap. Sel daratan dilalui hanya bila W melampaui elevasi efektif dan puncak penghalang. Cekungan terisolasi tidak otomatis terisi.'},
      {icon:Building2,title:'Paparan bangunan',body:'Titik representatif footprint menentukan sel paparan. Fasilitas merupakan subset bangunan. Status dan nama yang tidak tercatat tidak diisi dengan nama atau fungsi rekaan. Tinggi vertikal 3D merupakan ilustrasi bila sumber tidak mencatatnya.'},
      {icon:ShieldCheck,title:'Perbandingan skenario',body:'Tanggul dan peninggian adalah intervensi virtual. Bandingkan skenario dengan dataset serta versi metode yang sama. Model tidak menghitung redistribusi volume, kegagalan tanggul, atau perpindahan risiko dinamis.'},
    ].map(item=><article className="panel methodology-card" key={item.title}><span><item.icon size={23}/></span><h2>{item.title}</h2><p>{item.body}</p></article>)}</div>
    <section className="panel real-data-limitations"><h2>Mengapa pasut BMKG tidak langsung menaikkan air di peta?</h2><p>Nilai pasut BMKG tersedia, tetapi hubungan datum stasiunnya dengan EGM2008 belum terdokumentasi pada data yang diambil. Menggabungkan keduanya tanpa offset yang terukur dapat menghasilkan genangan keliru. Panel BMKG menampilkan prakiraan resmi secara terpisah; muka air peta tetap parameter skenario yang dinyatakan dalam EGM2008.</p><h2>Prioritas dan kesiapsiagaan</h2><p>Enam sektor kajian berasal dari pembagian kotak model, bukan batas administratif. Indeks menggunakan proporsi area, bangunan, fasilitas, dan kedalaman. Data penduduk, kelompok rentan, kapasitas evakuasi, serta keamanan akses belum tersedia. Skor tidak menetapkan urutan penyelamatan.</p><h2>Verifikasi perhitungan</h2><p>Hash dan verifikasi server menguji konsistensi input dan hasil engine. Keduanya tidak menggantikan verifikasi lapangan, kalibrasi hidraulik, atau validasi ketelitian elevasi.</p><Link href="/sources/" className="button button-secondary">Periksa sumber data<ExternalLink size={14}/></Link></section>
    <ModelNotice/>
  </>;
}
