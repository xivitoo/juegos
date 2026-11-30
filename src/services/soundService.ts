import { storageService } from './storageService';

class SoundService {
  private ctx: AudioContext | null = null;
  private muted: boolean = storageService.getMuted();

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    storageService.setMuted(muted);
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, duration = 0.05, type: OscillatorType = 'sine', volume = 0.05): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore audio errors
    }
  }

  public tap(): void {
    this.tone(420, 0.035, 'triangle', 0.035);
  }

  public step(): void {
    this.tone(540, 0.04, 'sine', 0.03);
  }

  public hit(): void {
    this.tone(620, 0.045, 'square', 0.025);
  }

  public win(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    setTimeout(() => this.tone(523.25, 0.09, 'sine', 0.05), 0);
    setTimeout(() => this.tone(659.25, 0.09, 'sine', 0.05), 80);
    setTimeout(() => this.tone(783.99, 0.16, 'sine', 0.05), 160);
  }

  public error(): void {
    this.tone(180, 0.11, 'sawtooth', 0.035);
  }
}

export const soundService = new SoundService();
