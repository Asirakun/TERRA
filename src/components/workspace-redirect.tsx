'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
export function WorkspaceRedirect(){const router=useRouter();useEffect(()=>{router.replace('/');},[router]);return <div className="loading-workspace"><p>Membuka Simulasi Iklim…</p><Link href="/">Buka Simulasi Iklim</Link></div>;}
