export type RenderQuality = 'auto' | 'detail' | 'light';
export const QUALITY_LABELS: Record<RenderQuality, string> = { auto: 'Otomatis', detail: 'Detail', light: 'Ringan' };

/** Resolution is the inexpensive adjustment: asset placement and hydrology do
 * not change with quality. Hysteresis avoids oscillation around 60 FPS.
 */
export class ResolutionBudget {
  private slow = 0;
  private fast = 0;
  ratio: number;
  constructor(readonly deviceRatio: number, readonly quality: RenderQuality) {
    this.ratio = quality === 'light' ? Math.min(1, deviceRatio) : Math.min(1.5, deviceRatio);
  }
  sample(frameMs: number, eligible: boolean) {
    if (this.quality !== 'auto' || !eligible) { this.slow = 0; this.fast = 0; return false; }
    this.slow = frameMs > 20 ? this.slow + 1 : 0;
    this.fast = frameMs < 17.8 ? this.fast + 1 : 0;
    const previous = this.ratio, ceiling = Math.min(1.5, this.deviceRatio), floor = Math.min(.75, this.deviceRatio);
    if (this.slow >= 2) { this.ratio = Math.max(floor, Math.round((this.ratio - .15) * 100) / 100); this.slow = 0; this.fast = 0; }
    if (this.fast >= 10) { this.ratio = Math.min(ceiling, Math.round((this.ratio + .1) * 100) / 100); this.fast = 0; }
    return previous !== this.ratio;
  }
}
