'use client';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { Cloud, LoaderCircle, LogIn, Mail, ShieldCheck } from 'lucide-react';
import { cloudClient, cloudConfigured } from '@/lib/cloud';
import { useTerra } from './terra-provider';
export function AuthPage() {
  const terra = useTerra(), [mode, setMode] = useState<'login' | 'register' | 'reset' | 'password'>('login'), [email, setEmail] = useState(''), [name, setName] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); const client = cloudClient(); if (!client || busy) return; setError(''); setMessage('');
    try {
      if (mode !== 'password') z.email().max(254).parse(email.trim());
      if (mode === 'register') { z.string().trim().min(2).max(60).parse(name); if (!consent) throw new Error('Konfirmasi kebijakan privasi sebelum membuat akun.'); }
      if (mode === 'register' || mode === 'password') { if (password.length < 12 || password.length > 128) throw new Error('Password harus 12–128 karakter.'); if (password !== confirm) throw new Error('Konfirmasi password belum sama.'); }
      setBusy(true);
      if (mode === 'login') {
        const result = await client.auth.signInWithPassword({ email: email.trim(), password }); if (result.error) throw new Error('Email atau password belum sesuai, atau email belum diverifikasi.'); setMessage('Anda sudah masuk. Workspace akun terpisah dari data tamu.');
      } else if (mode === 'register') {
        const result = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/auth/`, data: { display_name: name.trim(), privacy_policy_version: '2026-11-29', privacy_ack: true } } });
        if (result.error) throw new Error(result.error.status === 429 ? 'Terlalu banyak permintaan. Tunggu beberapa menit sebelum mencoba kembali.' : 'Pendaftaran belum berhasil diproses. Periksa koneksi dan persyaratan akun, lalu coba kembali.');
        setMessage('Jika alamat ini dapat didaftarkan, tautan verifikasi akan dikirim ke email Anda.');
      } else if (mode === 'reset') {
        const result = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/` });
        if (result.error) throw new Error(result.error.status === 429 ? 'Terlalu banyak permintaan. Tunggu beberapa menit sebelum mencoba kembali.' : 'Permintaan pemulihan belum berhasil dikirim. Periksa koneksi dan coba kembali.');
        setMessage('Jika alamat tersebut terdaftar, tautan pemulihan akan dikirim.');
      } else {
        const result = await client.auth.updateUser({ password }); if (result.error) throw new Error('Tautan pemulihan tidak valid atau sudah kedaluwarsa. Minta tautan baru.'); setMessage('Password berhasil diperbarui.');
      }
    } catch (e) { setError(e instanceof z.ZodError ? 'Periksa format email atau nama tampilan Anda.' : (e as Error).message); }
    finally { setBusy(false); }
  }
  if (!cloudConfigured) return <div className="panel auth-panel"><span className="dataset-icon"><Cloud size={26} /></span><h1>Mulai tanpa hambatan.</h1><p>Akun cloud belum tersedia pada demo ini. Anda tetap bisa menjalankan simulasi, menyimpan skenario di perangkat, membandingkan hasil, dan mengunduh laporan tanpa akun.</p><div className="info-callout"><ShieldCheck size={19} /><p>Simpan paket input JSON untuk membawa eksperimen Anda ke perangkat lain.</p></div><Link className="button button-primary full-width" href="/simulation/">Buka laboratorium simulasi</Link></div>;
  return <div className="panel auth-panel"><span className="dataset-icon"><Cloud size={26} /></span><h1>Ruang untuk setiap kemungkinan.</h1><p>Simpan input analisis secara pribadi. Verifikasi email diperlukan untuk penyimpanan cloud.</p><div className="segmented"><button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>Masuk</button><button className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); }}>Buat akun</button></div><form onSubmit={submit}>{mode === 'register' && <label className="form-field">Nama tampilan<input autoComplete="name" value={name} minLength={2} maxLength={60} required onChange={e => setName(e.target.value)} /></label>}{mode !== 'password' && <label className="form-field">Email<input type="email" autoComplete="email" value={email} maxLength={254} required onChange={e => setEmail(e.target.value)} /></label>}{mode !== 'reset' && <label className="form-field">Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} maxLength={128} minLength={mode === 'login' ? 1 : 12} required onChange={e => setPassword(e.target.value)} /></label>}{(mode === 'register' || mode === 'password') && <label className="form-field">Konfirmasi password<input type="password" autoComplete="new-password" value={confirm} maxLength={128} required onChange={e => setConfirm(e.target.value)} /></label>}{mode === 'register' && <label className="checkbox-label"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required />Saya memahami bahwa input akun bersifat pribadi, data lokal disimpan di browser, dan cache akun dibersihkan ketika keluar.</label>}{error && <p className="field-error" role="alert">{error}</p>}{message && <div className="info-callout" role="status"><Mail size={18} /><p>{message}</p></div>}<button className="button button-primary full-width" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <LogIn size={16} />}{mode === 'login' ? 'Masuk ke akun' : mode === 'register' ? 'Buat akun analis' : mode === 'reset' ? 'Kirim tautan pemulihan' : 'Perbarui password'}</button></form><div className="button-row" style={{ justifyContent: 'space-between', marginTop: 17 }}><button className="text-link" onClick={() => setMode('reset')}>Lupa password?</button>{terra.user && <button className="text-link" onClick={() => setMode('password')}>Ubah password</button>}</div><Link href="/" className="text-link">Lanjutkan ke workspace</Link></div>;
}
