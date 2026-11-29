'use client';
import type { KeyboardEvent } from 'react';
import { DEMO } from '@/lib/dataset';
import type { Layers, Point, SimulationOutput, Intervention } from '@/lib/types';
import { interventionCells } from '@/lib/simulation/engine';

export function depthColor(mm: number) { return mm <= 250 ? '#70d2de' : mm <= 500 ? '#37b6d1' : mm <= 1000 ? '#168aaf' : mm <= 2000 ? '#12618c' : '#173b6a'; }
export function terrainColor(mm: number, i: number) {
  const variation = ((i * 13 + Math.floor(i / 32) * 17) % 29) / 100;
  return `hsl(${85 + mm / 220}, ${15 + variation * 38}%, ${67 + Math.min(mm / 260, 7) + variation * 9}%)`;
}
export function Map2D({ run, layers, interventions = [], zoom = 1, selectedAsset, onSelect, drawPoints, drawKind, onPoint, comparison, difference = false, compact = false }: {
  run: SimulationOutput | null; layers: Layers; interventions?: Intervention[]; zoom?: number;
  selectedAsset?: string | null; onSelect?: (id: string) => void;
  drawPoints?: Point[]; drawKind?: string | null; onPoint?: (point: Point) => void;
  comparison?: SimulationOutput | null; difference?: boolean; compact?: boolean;
}) {
  const viewW = 370 / zoom, viewH = 290 / zoom, vx = 160 - viewW / 2, vy = 120 - viewH / 2;
  const cells = DEMO.domain;
  const highlighted = new Set(interventions.filter(x => x.enabled).flatMap(x => interventionCells(DEMO, x)));
  const key = (event: KeyboardEvent<SVGGElement>, id: string) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect?.(id); } };
  return <svg className={`map-svg ${onPoint ? 'is-drawing' : ''}`} viewBox={`${vx} ${vy} ${viewW} ${viewH}`} role="img" aria-label="Peta 2D kawasan pesisir sintetis. Koordinat lokal dalam meter. Gunakan tabel aset untuk alternatif teks." onClick={event => {
    if (!onPoint) return;
    const svg = event.currentTarget, point = svg.createSVGPoint(); point.x = event.clientX; point.y = event.clientY;
    const transform = svg.getScreenCTM(); if (!transform) return;
    const local = point.matrixTransform(transform.inverse());
    if (local.x >= 0 && local.x <= 320 && local.y >= 0 && local.y <= 240) onPoint([Math.round(local.x * 100) / 100, Math.round(local.y * 100) / 100]);
  }}>
    <defs><pattern id={compact ? 'unknown-small' : 'unknown-pattern'} width="3" height="3" patternUnits="userSpaceOnUse"><path d="M-1 1L1-1M0 3L3 0M2 4L4 2" stroke="#8b9aa6" strokeWidth=".5" /></pattern><filter id="map-label-shadow"><feDropShadow dx="0" dy="1" stdDeviation="1" floodOpacity=".8" /></filter></defs>
    <rect x="-1000" y="-1000" width="2320" height="2240" fill="#c6e6f5" />
    {Array.from({ length: 12 }, (_, i) => <path key={`wave-${i}`} d={`M-50 ${i * 11 - 90} Q60 ${i * 11 - 98} 160 ${i * 11 - 91} T370 ${i * 11 - 95}`} fill="none" stroke="#85b8d4" strokeWidth=".45" opacity=".25" />)}
    {cells.map((cell, i) => {
      if (cell === 2) return null;
      const x = i % 32 * 10, y = Math.floor(i / 32) * 10;
      let fill = cell === 3 ? `url(#${compact ? 'unknown-small' : 'unknown-pattern'})` : terrainColor(run?.effectiveElevation[i] ?? DEMO.elevations[i], i);
      if (layers.elevation && cell === 1) fill = `hsl(${165 - DEMO.elevations[i] / 22}, 35%, ${32 + DEMO.elevations[i] / 180}%)`;
      return <rect key={i} x={x} y={y} width="10.1" height="10.1" fill={fill} stroke={layers.grid ? '#a4b7a645' : 'none'} strokeWidth=".25" />;
    })}
    <g fill="none" stroke="#b5bdab" strokeOpacity=".43" strokeWidth="1.8">
      {[80, 110, 140, 170, 200, 225].map(y => <path key={y} d={`M12 ${y} Q160 ${y - 2} 307 ${y}`} />)}
      {[40, 77, 112, 148, 183, 220, 255, 290].map(x => <path key={x} d={`M${x} 64 L${x + 3} 230`} />)}
    </g>
    {!compact && <g fill="none" stroke="#718e67" strokeWidth=".5" opacity=".4">{[0, 1, 2, 3].map(i => <path key={i} d={`M10 ${140 + i * 18} C60 ${105 + i * 20}, 80 ${180 + i * 18}, 130 ${135 + i * 20} S230 ${115 + i * 20}, 315 ${143 + i * 15}`} />)}</g>}
    {layers.inundation && run && cells.map((cell, i) => {
      if (cell !== 1) return null;
      let fill: string | null = run.mask[i] === 2 ? depthColor(run.depth[i]) : null;
      if (difference && comparison) {
        const a = run.mask[i] === 2, b = comparison.mask[i] === 2;
        fill = a && b ? '#288eaf' : !a && b ? '#df81a7' : a && !b ? '#55d6ac' : null;
      }
      return fill ? <rect key={`wet-${i}`} x={i % 32 * 10} y={Math.floor(i / 32) * 10} width="10.1" height="10.1" fill={fill} opacity=".79" /> : null;
    })}
    {layers.interventions && Array.from(highlighted).map(i => <rect key={`iv-${i}`} x={i % 32 * 10} y={Math.floor(i / 32) * 10} width="10" height="10" fill="#f2bc5b" opacity=".26" stroke="#f2bc5b" strokeWidth=".35" />)}
    {layers.interventions && interventions.filter(x => x.enabled).map(item => <path key={item.id} d={`${item.coordinates.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]} ${p[1]}`).join(' ')}${item.kind === 'raise_area' ? ' Z' : ''}`} fill={item.kind === 'raise_area' ? '#b6e4ac35' : 'none'} stroke={item.kind === 'levee' ? '#f7bd60' : '#b6e4ac'} strokeWidth="1.5" strokeDasharray={item.kind === 'raise_area' ? '3 2' : undefined} />)}
    {DEMO.assets.map((asset, i) => {
      if (!(asset.isPublicFacility ? layers.facilities : layers.buildings)) return null;
      const exposed = run?.exposure.find(a => a.assetId === asset.id)?.status === 'exposed';
      const chosen = selectedAsset === asset.id;
      return <g key={asset.id} role={onSelect && !onPoint ? 'button' : undefined} tabIndex={onSelect && !onPoint ? 0 : undefined} aria-label={onSelect ? `${asset.name}, ${exposed ? 'terpapar' : 'tidak terpapar dalam model'}` : undefined} onKeyDown={event => key(event, asset.id)} onClick={event => { if (onPoint) return; event.stopPropagation(); onSelect?.(asset.id); }} className="map-asset" style={{ cursor: onPoint ? 'crosshair' : 'pointer' }}>
        {chosen && <circle cx={asset.x} cy={asset.y} r="8" fill="#e9f1e833" stroke="#eaf4e5" strokeWidth=".7" />}
        <rect x={asset.x - 3.5} y={asset.y - 3} width={asset.isPublicFacility ? 8 : 6} height={asset.isPublicFacility ? 7 : 5} rx=".4" fill={exposed ? '#efb879' : '#d6d5c5'} stroke="#1c2c2a" strokeWidth=".65" transform={`rotate(${i % 3 === 0 ? -8 : 0} ${asset.x} ${asset.y})`} />
        {asset.isPublicFacility && <><circle cx={asset.x} cy={asset.y - 7.5} r="3.1" fill="#122b31" stroke="#b5e2ce" strokeWidth=".6" /><path d={`M${asset.x - 1.2} ${asset.y - 7.5}h2.4M${asset.x} ${asset.y - 8.7}v2.4`} stroke="#b5e2ce" strokeWidth=".7" /></>}
        {exposed && <g className="exposure-alert-2d" aria-hidden="true"><circle cx={asset.x} cy={asset.y-(asset.isPublicFacility?14:9)} r="3.2" fill="#e43e49" stroke="#fff" strokeWidth=".65"/><text x={asset.x} y={asset.y-(asset.isPublicFacility?14:9)+1.45} textAnchor="middle" fontFamily="sans-serif" fontSize="4.2" fontWeight="700" fill="#fff">!</text></g>}
      </g>;
    })}
    {!compact && <><text x="95" y="10" textAnchor="middle" fill="#9eb8c5" fontSize="4" letterSpacing="2.1">LAUT · BATAS SUMBER AIR</text><text x="232" y="219" fill="#c1cdb8" fontSize="3.5" letterSpacing=".9" opacity=".65">KAWASAN PESISIR SINTETIS</text></>}
    {!!drawPoints?.length && <g><polyline points={drawPoints.map(p => p.join(',')).join(' ')} fill={drawKind === 'raise_area' && drawPoints.length >= 3 ? '#e0c47e2b' : 'none'} stroke="#ffe2a0" strokeWidth="1.3" strokeDasharray="3 2" />{drawPoints.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2" fill="#f3c67b" stroke="#14242a" strokeWidth=".6" />)}</g>}
  </svg>;
}
