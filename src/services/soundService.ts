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
    if (muted) {
      this.stopSpeech();
    }
  }

  public stopSpeech(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech synthesis errors
    }
  }

  public speak(text: string, rate = 0.94): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.trim();
    if (!clean) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = 'es-ES';
      utterance.rate = rate;
      utterance.pitch = 1;
      const voices = synth.getVoices();
      const esVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('es-es')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es'));
      if (esVoice) {
        utterance.voice = esVoice;
      }
      synth.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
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

  public packTick(progress = 0): void {
    const freq = 320 + Math.min(1, Math.max(0, progress)) * 440;
    this.tone(freq, 0.028, 'triangle', 0.028);
  }

  public packTear(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const dur = 0.18;
      const sampleRate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = 1 - i / data.length;
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      this.tone(680, 0.08, 'triangle', 0.04);
    }
  }

  public cardReveal(rarity: 'normal' | 'silver' | 'gold' | 'holo', isJackpot = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    if (isJackpot || rarity === 'holo') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        setTimeout(() => this.tone(n, 0.14, 'triangle', 0.05), idx * 55);
      });
      return;
    }
    if (rarity === 'gold') {
      setTimeout(() => this.tone(587.33, 0.1, 'triangle', 0.048), 0);
      setTimeout(() => this.tone(739.99, 0.11, 'triangle', 0.048), 65);
      setTimeout(() => this.tone(880, 0.16, 'sine', 0.05), 130);
      return;
    }
    if (rarity === 'silver') {
      setTimeout(() => this.tone(523.25, 0.08, 'sine', 0.045), 0);
      setTimeout(() => this.tone(783.99, 0.13, 'sine', 0.045), 65);
      return;
    }
    this.tone(480, 0.065, 'sine', 0.04);
  }
}

export const soundService = new SoundService();
