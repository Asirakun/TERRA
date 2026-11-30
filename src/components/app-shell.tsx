'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { SlidersHorizontal, Construction, ChartNoAxesCombined, GitCompareArrows, FolderOpen, FileText, BookOpen, Database, Search, Bell, CircleHelp, ChevronRight, Menu, X, Check, AlertCircle, ShieldCheck, HardDrive, WifiOff, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTerra } from './terra-provider';
import { GlobalDialogs } from './global-dialogs';

export const NAV = [
  { href:'/', title:'Simulasi Iklim', icon:SlidersHorizontal },
  { href:'/mitigation/', title:'Studio Mitigasi', icon:Construction },
  { href:'/impact/', title:'Analisis Dampak', icon:ChartNoAxesCombined },
  { href:'/compare/', title:'Perbandingan', icon:GitCompareArrows },
  { href:'/preparedness/', title:'Prioritas & Siaga', icon:ShieldCheck },
  { href:'/scenarios/', title:'Skenario Saya', icon:FolderOpen },
  { href:'/reports/', title:'Laporan', icon:FileText },
];
export function TerraMark({ small=false }: { small?:boolean }) { return <img className="terra-mark" src="/brand/terra-logo.svg" width={small?25:40} height={small?25:40} alt="" aria-hidden="true"/>; }
export function AppShell({ children }: { children:ReactNode }) {
  const pathname=usePathname(),terra=useTerra();
  const[mobileOpen,setMobileOpen]=useState(false),[offline,setOffline]=useState(false),[navMode,setNavMode]=useState<'icons'|'detail'>('icons');
  const immersive=['/','/simulation/','/twin/','/workspace/'].includes(pathname);
  const current=[...NAV,{href:'/methodology/',title:'Metodologi'},{href:'/sources/',title:'Sumber Data'},{href:'/auth/',title:'Akun TERRA'}].find(item=>item.href===pathname||(item.href!=='/'&&pathname.startsWith(item.href)))?.title??'Simulasi Iklim';
  const displayName=typeof terra.user?.user_metadata?.display_name==='string'?terra.user.user_metadata.display_name.slice(0,60):'Penjelajah TERRA';
  useEffect(()=>{try{if(localStorage.getItem('terra:navigation:view')==='detail')setNavMode('detail');}catch{/* preference remains session-local */}},[]);
  function toggleNavigation(){const next=navMode==='icons'?'detail':'icons';setNavMode(next);try{localStorage.setItem('terra:navigation:view',next);}catch{/* preference is optional */}}
  useEffect(()=>{
    setMobileOpen(false);
    const frame=requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'instant'});const heading=document.querySelector<HTMLElement>('#main-content h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}});
    return()=>cancelAnimationFrame(frame);
  },[pathname]);
  useEffect(()=>{
    const change=()=>setOffline(!navigator.onLine);change();window.addEventListener('online',change);window.addEventListener('offline',change);
    const key=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();terra.setModal('search');}};
    window.addEventListener('keydown',key);return()=>{window.removeEventListener('online',change);window.removeEventListener('offline',change);window.removeEventListener('keydown',key);};
  },[terra.setModal]);
  return <div className={`app-shell nav-${navMode} ${immersive?'immersive-shell':''}`}>
    <a href="#main-content" className="skip-link">Lewati ke konten utama</a>
    {mobileOpen&&<button className="sidebar-scrim" aria-label="Tutup navigasi" onClick={()=>setMobileOpen(false)}/>}
    <aside className={`sidebar ${mobileOpen?'sidebar-open':''}`} aria-label="Sidebar navigasi">
      <Link href="/" className="brand" aria-label="TERRA Beranda"><TerraMark/><div><strong>TERRA</strong><small>CLIMATE DIGITAL TWIN</small></div></Link>
      <button className="nav-view-toggle" aria-label={navMode==='icons'?'Tampilkan navbar detail':'Tampilkan navbar ikon saja'} title={navMode==='icons'?'Tampilkan navbar detail':'Tampilkan navbar ikon saja'} aria-pressed={navMode==='detail'} onClick={toggleNavigation}>{navMode==='icons'?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}<span>{navMode==='icons'?'Mode detail':'Mode ikon saja'}</span></button>
      <nav aria-label="Navigasi utama">{NAV.map(({href,title,icon:Icon})=><Link key={href} href={href} aria-label={title} title={title} className={`nav-link ${pathname===href||(href!=='/'&&pathname.startsWith(href))?'active':''}`} aria-current={pathname===href?'page':undefined}><Icon size={20} strokeWidth={1.65}/><span>{title}</span></Link>)}</nav>
      <div className="navigation-divider"/>
      <nav aria-label="Pengetahuan"><Link href="/methodology/" aria-label="Metodologi" title="Metodologi" className={`nav-link ${pathname==='/methodology/'?'active':''}`}><BookOpen size={19}/><span>Metodologi</span></Link><Link href="/sources/" aria-label="Sumber Data" title="Sumber Data" className={`nav-link ${pathname==='/sources/'?'active':''}`}><Database size={19}/><span>Sumber Data</span></Link></nav>
      <div className="sidebar-bottom"><button className="sidebar-profile" aria-label="Profil dan penyimpanan sidebar" title={displayName} onClick={()=>terra.setModal('profile')}><span className="avatar">{terra.user?displayName.slice(0,2).toUpperCase():'TE'}</span><span><strong>{displayName}</strong><small>{terra.user?'Akun analis':'Penyimpanan lokal'}</small></span></button></div>
    </aside>
    <div className="main-shell"><header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-menu" aria-label="Buka navigasi" onClick={()=>setMobileOpen(true)}><Menu size={21}/></button><span className="breadcrumb-home">Workspace</span><ChevronRight size={13}/><strong>{current}</strong></div><div className="topbar-actions"><button className="global-search" onClick={()=>terra.setModal('search')}><Search size={15}/><span>Cari di workspace…</span><kbd>⌘ K</kbd></button><button className="icon-button help-top" aria-label="Buka panduan" onClick={()=>terra.setModal('help')}><CircleHelp size={19}/></button><button className="icon-button notification-button" aria-label="Lihat aktivitas" onClick={()=>terra.setModal('activity')}><Bell size={18}/>{terra.reports.length>0&&<span/>}</button><div className="header-divider"/><button className="top-avatar" aria-label="Profil dan penyimpanan" onClick={()=>terra.setModal('profile')}>TE</button></div></header>
      {offline&&<div className="offline-banner" role="status"><WifiOff size={15}/>Anda sedang offline. Dataset yang sudah dimuat tetap dapat disimulasikan dan diekspor.</div>}
      <main id="main-content" className="main-content">{children}<footer className="app-footer"><span><TerraMark small/>TERRA</span><span><HardDrive size={12}/>{terra.storageStatus==='saving'?'Menyimpan di perangkat…':terra.storageStatus==='memory'?'Sesi sementara':'Tersimpan di perangkat'}<i/>Data pemetaan nyata</span></footer></main>
    </div>
    {terra.toast&&<div className={`toast toast-${terra.toast.tone}`} role={terra.toast.tone==='error'?'alert':'status'}>{terra.toast.tone==='success'?<Check size={19}/>:terra.toast.tone==='error'?<AlertCircle size={19}/>:<CircleHelp size={19}/>}<span>{terra.toast.message}</span><button className="icon-button" aria-label="Tutup pemberitahuan" onClick={terra.dismissToast}><X size={16}/></button></div>}
    <GlobalDialogs/>
  </div>;
}
