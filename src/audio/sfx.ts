class ProceduralSfx {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gainPeak: number, delay = 0, endFreq?: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  step() {
    this.tone(135, 0.07, 'triangle', 0.06, 0, 72);
  }

  discover() {
    this.tone(440, 0.14, 'sine', 0.07, 0);
    this.tone(660, 0.22, 'sine', 0.07, 0.09);
  }

  dice() {
    this.tone(320, 0.04, 'square', 0.04, 0);
    this.tone(480, 0.04, 'square', 0.04, 0.05);
    this.tone(560, 0.06, 'triangle', 0.05, 0.1);
  }

  hit() {
    this.tone(180, 0.12, 'sawtooth', 0.09, 0, 58);
  }

  coin() {
    this.tone(880, 0.08, 'sine', 0.05, 0);
    this.tone(1320, 0.14, 'sine', 0.06, 0.06);
  }

  toll() {
    this.tone(196, 0.75, 'sine', 0.11, 0, 146);
    this.tone(293, 0.65, 'triangle', 0.06, 0.08, 220);
  }
}

export const sfx = new ProceduralSfx();
