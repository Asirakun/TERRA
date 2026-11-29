export const number = (value: number, digits = 0) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
export const hectares = (value: number) => number(value / 10000, 2);
export const meters = (mm: number) => number(mm / 1000, 2);
export const dateTime = (date: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(date));
export const shortTime = (date: string) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(date));
export function parseMeters(text: string): number | null {
  if (!/^-?\d+(?:[.,]\d{1,2})?$/.test(text.trim())) return null;
  const value = Number(text.trim().replace(',', '.'));
  return Number.isFinite(value) ? Math.round(value * 1000) : null;
}
export const exposureLabel = (status: string) => status === 'exposed' ? 'Terpapar' : status === 'unknown' ? 'Tidak diketahui' : 'Tidak terpapar dalam model';
