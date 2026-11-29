import Link from 'next/link';
import { MapPin } from 'lucide-react';
export default function NotFound() { return <div className="panel empty-state not-found"><MapPin size={38} /><p className="eyebrow">DI LUAR KAWASAN EKSPLORASI</p><h1>Halaman ini belum terpetakan.</h1><p>Kembali ke workspace untuk melanjutkan eksplorasi iklim Anda.</p><Link className="button button-primary" href="/">Buka ringkasan</Link></div>; }
