class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.08, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public select() {
    this.tone(520, 0.06, 'triangle', 0.07);
  }

  public operator() {
    this.tone(660, 0.06, 'sine', 0.06);
  }

  public merge() {
    this.tone(440, 0.08, 'triangle', 0.07, 0);
    this.tone(660, 0.09, 'triangle', 0.06, 0.04);
  }

  public undo() {
    this.tone(380, 0.07, 'sine', 0.06);
  }

  public error() {
    this.tone(190, 0.12, 'sawtooth', 0.05);
  }

  public hint() {
    this.tone(587.33, 0.09, 'sine', 0.06, 0);
    this.tone(880, 0.14, 'sine', 0.06, 0.07);
  }

  public win() {
    // Crisp ascending arpeggio + warm celebratory chord shimmer
    this.tone(523.25, 0.13, 'triangle', 0.09, 0);
    this.tone(659.25, 0.13, 'triangle', 0.09, 0.06);
    this.tone(783.99, 0.14, 'triangle', 0.09, 0.12);
    this.tone(987.77, 0.15, 'sine', 0.08, 0.18);
    this.tone(1046.5, 0.34, 'triangle', 0.11, 0.24);
    this.tone(1318.51, 0.32, 'sine', 0.06, 0.27);
    this.tone(1567.98, 0.3, 'sine', 0.05, 0.3);
  }

  public finish() {
    this.tone(523.25, 0.14, 'sine', 0.08, 0);
    this.tone(659.25, 0.14, 'sine', 0.08, 0.1);
    this.tone(783.99, 0.26, 'sine', 0.09, 0.2);
  }
}

export const soundFX = new SoundFX();
