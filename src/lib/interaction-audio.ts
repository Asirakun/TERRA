export type InteractionSound = 'water' | 'land' | 'intervention' | 'complete' | 'click';

/** Quiet procedural sounds, created only inside a user interaction. No network audio. */
export class InteractionAudio {
  private context: AudioContext | null = null;
  private lastPlayed = -Infinity;
  private active = new Set<AudioScheduledSourceNode>();
  enabled = false;

  async enable(): Promise<boolean> {
    try {
      this.context ??= new AudioContext();
      await this.context.resume();
      this.enabled = this.context.state === 'running';
      if (this.enabled) this.play('click');
      return this.enabled;
    } catch { this.enabled = false; return false; }
  }

  mute() {
    this.enabled = false;
    this.active.forEach(node => { try { node.stop(); } catch { /* already ended */ } });
    this.active.clear();
  }

  play(kind: InteractionSound, direction = 1) {
    const ctx = this.context;
    if (!this.enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.lastPlayed < .09 && kind !== 'complete') return;
    this.lastPlayed = now;
    const gain = ctx.createGain(); gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(kind === 'water' ? .045 : .025, now + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .4);
    if (kind === 'water' || kind === 'land') {
      const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .45), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource(); source.buffer = buffer;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
      filter.frequency.setValueAtTime(kind === 'land' ? 190 : 650, now);
      filter.frequency.exponentialRampToValueAtTime(kind === 'land' ? 90 : direction > 0 ? 1600 : 300, now + .35);
      source.connect(filter); filter.connect(gain); this.active.add(source);
      source.onended = () => { this.active.delete(source); filter.disconnect(); gain.disconnect(); };
      source.start(now); source.stop(now + .43);
    } else {
      const source = ctx.createOscillator(); source.type = 'sine';
      source.frequency.setValueAtTime(kind === 'complete' ? 523.25 : kind === 'intervention' ? 360 : 440, now);
      source.frequency.exponentialRampToValueAtTime(kind === 'complete' ? 783.99 : 620, now + .18);
      source.connect(gain); this.active.add(source);
      source.onended = () => { this.active.delete(source); gain.disconnect(); };
      source.start(now); source.stop(now + .42);
    }
  }

  dispose() { this.mute(); void this.context?.close(); this.context = null; }
}
