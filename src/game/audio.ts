/**
 * 100% procedural Web Audio API sound engine for SKYBOUND.
 * Generates wind ambience, warm distant festival crowd texture, kite flutter,
 * pentatonic Raag-inspired star chimes, boost whooshes, storm thunder, and celebration fireworks.
 */
export class FestivalAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private flutterGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private unlocked = false;

  public muted = false;
  public ambienceVolume = 0.55;
  public sfxVolume = 0.78;

  private createNoiseBuffer(ctx: AudioContext, seconds = 2.5, pink = true): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (pink) {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
    } else {
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.45;
      }
    }
    return buffer;
  }

  public unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 1;
      master.connect(ctx.destination);
      this.masterGain = master;

      const amb = ctx.createGain();
      amb.gain.value = this.ambienceVolume;
      amb.connect(master);
      this.ambienceGain = amb;

      const sfx = ctx.createGain();
      sfx.gain.value = this.sfxVolume;
      sfx.connect(master);
      this.sfxGain = sfx;

      const pinkBuf = this.createNoiseBuffer(ctx, 3.0, true);

      // Continuous wind layer modulated by flight speed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = pinkBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 380;
      windFilter.Q.value = 0.85;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.18;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(amb);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Subtle kite fabric flutter layer (activates when moving fast or turning)
      const flutterSrc = ctx.createBufferSource();
      flutterSrc.buffer = pinkBuf;
      flutterSrc.loop = true;
      const flutterFilter = ctx.createBiquadFilter();
      flutterFilter.type = 'highpass';
      flutterFilter.frequency.value = 1100;
      const flutterGain = ctx.createGain();
      flutterGain.gain.value = 0.0;
      flutterSrc.connect(flutterFilter);
      flutterFilter.connect(flutterGain);
      flutterGain.connect(amb);
      flutterSrc.start();
      this.flutterGain = flutterGain;

      // Warm distant festival rooftop crowd ambience
      const crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = this.createNoiseBuffer(ctx, 3.5, true);
      crowdSrc.loop = true;
      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'lowpass';
      crowdFilter.frequency.value = 620;
      const crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.08;
      crowdSrc.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(amb);
      crowdSrc.start();
      this.crowdGain = crowdGain;

      this.unlocked = true;
    } catch {
      // Ignore audio failures on restricted contexts
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.05);
    }
  }

  public setAmbienceVolume(vol: number) {
    this.ambienceVolume = Math.max(0, Math.min(1, vol));
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume, this.ctx.currentTime, 0.05);
    }
  }

  public setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  public updateFlight(speedNorm: number, altitudeNorm: number, boosting: boolean) {
    if (!this.ctx || !this.windFilter || !this.windGain || !this.flutterGain || !this.crowdGain) return;
    const t = this.ctx.currentTime;
    const freq = 260 + speedNorm * 580 + (boosting ? 320 : 0) + altitudeNorm * 140;
    const wGain = 0.14 + speedNorm * 0.24 + (boosting ? 0.18 : 0);
    const fGain = Math.max(0, (speedNorm - 0.35) * 0.12 + (boosting ? 0.11 : 0));
    const cGain = 0.04 + (1 - altitudeNorm) * 0.10;

    this.windFilter.frequency.setTargetAtTime(freq, t, 0.08);
    this.windGain.gain.setTargetAtTime(wGain, t, 0.08);
    this.flutterGain.gain.setTargetAtTime(fGain, t, 0.06);
    this.crowdGain.gain.setTargetAtTime(cGain, t, 0.15);
  }

  public playStarCollect(combo: number, isGolden = false) {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Indian pentatonic (Bhupali-like) ascending frequencies
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const baseIdx = Math.min(scale.length - 1, Math.max(0, combo - 1));

    if (isGolden) {
      [0, 2, 4, 5].forEach((offset, i) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(scale[(offset) % scale.length] * (i === 3 ? 1.5 : 1), t + i * 0.065);
        gain.gain.setValueAtTime(0.001, t + i * 0.065);
        gain.gain.exponentialRampToValueAtTime(0.24, t + i * 0.065 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.55);
        osc.connect(gain);
        gain.connect(this.sfxGain!);
        osc.start(t + i * 0.065);
        osc.stop(t + i * 0.065 + 0.6);
      });
      return;
    }

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    const f = scale[baseIdx];
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.14);
    osc2.frequency.setValueAtTime(f * 2, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.36);
    osc2.stop(t + 0.36);
  }

  public playBoost() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(this.ctx, 0.55, false);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(1650, t + 0.25);
    filter.frequency.exponentialRampToValueAtTime(520, t + 0.52);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.32, t + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.54);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
  }

  public playMagnetPulse() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.28);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playStormHit() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(this.ctx, 0.7, true);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(90, t + 0.65);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.68);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
  }

  public playCountdownTick(go = false) {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = go ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(go ? 880 : 440, t);
    if (go) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, t + 0.12);
    }
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(go ? 0.28 : 0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (go ? 0.55 : 0.2));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + (go ? 0.6 : 0.24));
  }

  public playFireworkPop() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(this.ctx, 0.35, false);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.32);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
  }

  public playVictoryFanfare() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.1);
      gain.gain.setValueAtTime(0.001, t + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.22, t + i * 0.1 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 1.1);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t + i * 0.1);
      osc.stop(t + i * 0.1 + 1.15);
    });
  }

  public dispose() {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
