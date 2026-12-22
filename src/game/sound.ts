// Procedural Web Audio API sound effects (zero external assets)
export type SoundKind =
  | 'punch'
  | 'hit'
  | 'gun'
  | 'bow'
  | 'pickup'
  | 'door'
  | 'hurt'
  | 'blueprint'
  | 'rescue'
  | 'build'
  | 'ui'
  | 'ring'
  | 'whistle'
  | 'alarm'
  | 'zap'
  | 'dig'
  | 'fire'
  | 'mode'
  | 'wood_bash'
  | 'door_break'
  | 'water_fill'
  | 'boil'
  | 'repair'
  | 'tool_break'
  | 'hover_static'
  | 'tv_beep'
  | 'tv_static'
  | 'tv_cut'
  | 'heartbeat'
  | 'zombie_groan'
  | 'stinger'
  | 'breathing'
  | 'ambient_creak'
  | 'jump'
  | 'land_soft'
  | 'land_hard'
  | 'step_soft'
  | 'step_run'
  | 'shove'
  | 'wall_hit'
  | 'wall_break'
  | 'pant';

export class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;
  private droneGain: GainNode | null = null;
  private droneRunning = false;
  private creakTimer: number | null = null;
  private thunderTimer: number | null = null;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureCtx();
  }

  public startHorrorAmbience(volume = 0.08): void {
    if (this.muted) return;
    if (this.droneRunning) {
      this.setAmbienceVolume(volume);
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.linearRampToValueAtTime(volume, now + 1.8);
      master.connect(ctx.destination);
      this.droneGain = master;

      // Sub-bass dread drone
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(41.2, now);
      const filt1 = ctx.createBiquadFilter();
      filt1.type = 'lowpass';
      filt1.frequency.setValueAtTime(110, now);
      osc1.connect(filt1);
      filt1.connect(master);
      osc1.start();

      // Subtle dissonant beating tone
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(43.65, now);
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(0.14, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(28, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filt1.frequency);
      osc2.connect(filt1);
      osc2.start();
      lfo.start();

      // Soft howling wind noise buffer
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const nFilt = ctx.createBiquadFilter();
      nFilt.type = 'bandpass';
      nFilt.frequency.setValueAtTime(260, now);
      nFilt.Q.setValueAtTime(3.2, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      noise.connect(nFilt);
      nFilt.connect(nGain);
      nGain.connect(master);
      noise.start();

      // Subtle rain hiss bed (filtered pink-ish white noise)
      const rainBufLen = ctx.sampleRate * 2;
      const rainBuf = ctx.createBuffer(1, rainBufLen, ctx.sampleRate);
      const rData = rainBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < rainBufLen; i++) {
        const w = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.08 * w) / 1.08;
        rData[i] = lastOut * 2.2;
      }
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = rainBuf;
      rainSrc.loop = true;
      const rFilt = ctx.createBiquadFilter();
      rFilt.type = 'highpass';
      rFilt.frequency.setValueAtTime(920, now);
      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime(0.16, now);
      rainSrc.connect(rFilt);
      rFilt.connect(rGain);
      rGain.connect(master);
      rainSrc.start();

      this.droneRunning = true;
      // Occasional distant eerie wooden creak / groan while menu ambience runs
      if (this.creakTimer !== null) window.clearInterval(this.creakTimer);
      this.creakTimer = window.setInterval(() => {
        if (!this.droneRunning || this.muted || !this.ctx) return;
        if (Math.random() < 0.55) {
          this.playDistantCreak();
        }
      }, 4800);
      if (this.thunderTimer !== null) window.clearInterval(this.thunderTimer);
      this.thunderTimer = window.setInterval(() => {
        if (!this.droneRunning || this.muted || !this.ctx) return;
        if (Math.random() < 0.35) {
          this.playDistantThunder();
        }
      }, 11500);
    } catch {
      // Ignore autoplay blocks gracefully
    }
  }

  private playDistantThunder(): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    try {
      const now = ctx.currentTime;
      const dur = 2.6;
      const bl = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bl, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let acc = 0;
      for (let i = 0; i < bl; i++) {
        acc = acc * 0.92 + (Math.random() * 2 - 1) * 0.2;
        data[i] = acc * Math.pow(1 - i / bl, 0.85);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(165, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.3);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } catch {
      // ignore
    }
  }

  /**
   * Plays a positional 3D Web Audio sound using PannerNode relative to listener position & yaw.
   */
  public playSpatial(
    kind: SoundKind,
    srcX: number,
    srcZ: number,
    listenerX: number,
    listenerZ: number,
    listenerYaw: number,
    volumeScale = 1.0
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted) return;
    const dx = (srcX - listenerX) * 0.04;
    const dz = (srcZ - listenerZ) * 0.04;
    const dist = Math.hypot(dx, dz);
    if (dist > 48) return;
    try {
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3.0;
      panner.maxDistance = 46;
      panner.rolloffFactor = 1.25;
      // Rotate world delta into listener local space
      const cos = Math.cos(-listenerYaw);
      const sin = Math.sin(-listenerYaw);
      const lx = dx * sin - dz * cos;
      const lz = dx * cos + dz * sin;
      panner.positionX.value = lx;
      panner.positionY.value = 0;
      panner.positionZ.value = lz;

      const gain = ctx.createGain();
      const att = Math.max(0.04, Math.min(1, 1 - dist / 46)) * volumeScale;
      gain.gain.value = att;
      panner.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.connect(panner);
      if (kind === 'zombie_groan') {
        osc.type = 'sawtooth';
        const base = 60 + Math.random() * 24;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.linearRampToValueAtTime(base * 0.68, now + 0.55);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11 * att, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        osc.start(now);
        osc.stop(now + 0.6);
      } else if (kind === 'wood_bash') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(112, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        gain.gain.setValueAtTime(0.18 * att, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (kind === 'alarm' || kind === 'ring') {
        osc.type = kind === 'alarm' ? 'square' : 'sine';
        osc.frequency.setValueAtTime(kind === 'alarm' ? 880 : 1240, now);
        osc.frequency.setValueAtTime(kind === 'alarm' ? 660 : 1480, now + 0.12);
        gain.gain.setValueAtTime(0.12 * att, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.3);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
        gain.gain.setValueAtTime(0.1 * att, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
      }
    } catch {
      // ignore panner issues
    }
  }

  private playDistantCreak(): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const baseFreq = 68 + Math.random() * 55;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.85);
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(190 + Math.random() * 110, now);
      filt.Q.setValueAtTime(4.5, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
      osc.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    } catch {
      // ignore
    }
  }

  public setAmbienceVolume(volume: number): void {
    if (!this.droneGain || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      this.droneGain.gain.cancelScheduledValues(now);
      this.droneGain.gain.setValueAtTime(this.droneGain.gain.value, now);
      this.droneGain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), now + 0.9);
    } catch {
      // ignore
    }
  }

  public stopHorrorAmbience(): void {
    if (this.creakTimer !== null) {
      window.clearInterval(this.creakTimer);
      this.creakTimer = null;
    }
    if (this.thunderTimer !== null) {
      window.clearInterval(this.thunderTimer);
      this.thunderTimer = null;
    }
    if (!this.droneGain || !this.ctx) {
      this.droneRunning = false;
      return;
    }
    try {
      const now = this.ctx.currentTime;
      this.droneGain.gain.cancelScheduledValues(now);
      this.droneGain.gain.setValueAtTime(this.droneGain.gain.value, now);
      this.droneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      const g = this.droneGain;
      this.droneGain = null;
      this.droneRunning = false;
      setTimeout(() => {
        try {
          g.disconnect();
        } catch {}
      }, 650);
    } catch {
      this.droneRunning = false;
    }
  }

  public play(kind: SoundKind): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchVar = 0.92 + Math.random() * 0.16;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (kind) {
      case 'whistle': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2200, now);
        osc.frequency.linearRampToValueAtTime(2650, now + 0.08);
        osc.frequency.linearRampToValueAtTime(2400, now + 0.22);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.29);
        break;
      }
      case 'alarm': {
        osc.type = 'square';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.setValueAtTime(680, now + 0.12);
        osc.frequency.setValueAtTime(920, now + 0.24);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.start(now);
        osc.stop(now + 0.4);
        break;
      }
      case 'zap': {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(840, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      case 'dig': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(60, now + 0.15);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      }
      case 'fire': {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
        break;
      }
      case 'mode': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.setValueAtTime(780, now + 0.04);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
      case 'ring': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1120, now);
        osc.frequency.setValueAtTime(1480, now + 0.06);
        osc.frequency.setValueAtTime(1120, now + 0.12);
        osc.frequency.setValueAtTime(1480, now + 0.18);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.start(now);
        osc.stop(now + 0.34);
        break;
      }
      case 'punch': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.095);
        break;
      }
      case 'hit': {
        osc.disconnect();
        const thud = ctx.createOscillator();
        const thudG = ctx.createGain();
        thud.type = 'sawtooth';
        thud.frequency.setValueAtTime(125 * pitchVar, now);
        thud.frequency.exponentialRampToValueAtTime(34, now + 0.11);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(620, now);
        thudG.gain.setValueAtTime(0.22, now);
        thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        thud.connect(lp);
        lp.connect(thudG);
        thudG.connect(ctx.destination);
        thud.start(now);
        thud.stop(now + 0.13);

        // Short dry crunch noise burst
        const bufLen = Math.floor(ctx.sampleRate * 0.065);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(920 * pitchVar, now);
        bp.Q.setValueAtTime(1.4, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.14, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(ctx.destination);
        noise.start(now);
        break;
      }
      case 'gun': {
        osc.type = 'square';
        osc.frequency.setValueAtTime(460 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.start(now);
        osc.stop(now + 0.18);
        break;
      }
      case 'bow': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.start(now);
        osc.stop(now + 0.14);
        break;
      }
      case 'pickup': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520 * pitchVar, now);
        osc.frequency.setValueAtTime(760 * pitchVar, now + 0.05);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      }
      case 'door': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(130, now);
        osc.frequency.linearRampToValueAtTime(185, now + 0.11);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      }
      case 'wood_bash': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(115 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      }
      case 'door_break': {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(165 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.27);
        break;
      }
      case 'hurt': {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.linearRampToValueAtTime(85, now + 0.22);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
        osc.start(now);
        osc.stop(now + 0.24);
        break;
      }
      case 'blueprint': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554, now + 0.08);
        osc.frequency.setValueAtTime(659, now + 0.16);
        osc.frequency.setValueAtTime(880, now + 0.24);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.46);
        break;
      }
      case 'rescue': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(392, now);
        osc.frequency.setValueAtTime(523, now + 0.09);
        osc.frequency.setValueAtTime(659, now + 0.18);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      }
      case 'build': {
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.setValueAtTime(330, now + 0.05);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
      }
      case 'ui': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.07);
        break;
      }
      case 'water_fill': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(310, now);
        osc.frequency.exponentialRampToValueAtTime(690, now + 0.16);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
        break;
      }
      case 'boil': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.linearRampToValueAtTime(680, now + 0.12);
        osc.frequency.linearRampToValueAtTime(520, now + 0.24);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.27);
        break;
      }
      case 'repair': {
        osc.type = 'square';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.setValueAtTime(480, now + 0.06);
        osc.frequency.setValueAtTime(640, now + 0.12);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
        break;
      }
      case 'tool_break': {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.31);
        break;
      }
      case 'hover_static': {
        osc.disconnect();
        const bufLen = Math.floor(ctx.sampleRate * 0.055);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1400 + Math.random() * 600, now);
        filt.Q.setValueAtTime(1.8, now);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(filt);
        filt.connect(gain);
        src.start(now);
        break;
      }
      case 'tv_beep': {
        osc.type = 'square';
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.setValueAtTime(1020, now + 0.14);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.36);
        break;
      }
      case 'tv_static': {
        osc.disconnect();
        const bufLen = Math.floor(ctx.sampleRate * 0.18);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(900, now);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        src.connect(filt);
        filt.connect(gain);
        src.start(now);
        break;
      }
      case 'tv_cut': {
        osc.disconnect();
        const bufLen = Math.floor(ctx.sampleRate * 0.48);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen * 0.65);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        src.connect(gain);
        src.start(now);
        const tone = ctx.createOscillator();
        const tg = ctx.createGain();
        tone.type = 'sine';
        tone.frequency.setValueAtTime(1480, now);
        tone.frequency.exponentialRampToValueAtTime(120, now + 0.35);
        tg.gain.setValueAtTime(0.09, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        tone.connect(tg);
        tg.connect(ctx.destination);
        tone.start(now);
        tone.stop(now + 0.38);
        break;
      }
      case 'heartbeat': {
        osc.disconnect();
        const thump = (offset: number, fStart: number, peak: number) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(fStart, now + offset);
          o.frequency.exponentialRampToValueAtTime(30, now + offset + 0.14);
          g.gain.setValueAtTime(0.001, now + offset);
          g.gain.linearRampToValueAtTime(peak, now + offset + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(now + offset);
          o.stop(now + offset + 0.17);
        };
        thump(0, 62, 0.24);
        thump(0.18, 52, 0.16);
        break;
      }
      case 'zombie_groan': {
        osc.disconnect();
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        const base = 58 + Math.random() * 28;
        o1.type = 'sawtooth';
        o2.type = 'triangle';
        o1.frequency.setValueAtTime(base, now);
        o1.frequency.linearRampToValueAtTime(base * 0.72, now + 0.65);
        o2.frequency.setValueAtTime(base * 1.07, now);
        o2.frequency.linearRampToValueAtTime(base * 0.66, now + 0.65);
        lfo.frequency.setValueAtTime(17 + Math.random() * 9, now);
        lfoG.gain.setValueAtTime(12, now);
        lfo.connect(lfoG);
        lfoG.connect(o1.frequency);
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(240 + Math.random() * 140, now);
        filt.Q.setValueAtTime(3.6, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        o1.connect(filt);
        o2.connect(filt);
        filt.connect(g);
        g.connect(ctx.destination);
        o1.start(now);
        o2.start(now);
        lfo.start(now);
        o1.stop(now + 0.74);
        o2.stop(now + 0.74);
        lfo.stop(now + 0.74);
        break;
      }
      case 'stinger': {
        osc.disconnect();
        const freqs = [110, 116.54, 155.56];
        for (const f of freqs) {
          const o = ctx.createOscillator();
          const filt = ctx.createBiquadFilter();
          const g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(f * pitchVar, now);
          o.frequency.exponentialRampToValueAtTime(f * 0.78, now + 0.9);
          filt.type = 'lowpass';
          filt.frequency.setValueAtTime(1800, now);
          filt.frequency.exponentialRampToValueAtTime(260, now + 0.95);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.075, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
          o.connect(filt);
          filt.connect(g);
          g.connect(ctx.destination);
          o.start(now);
          o.stop(now + 0.98);
        }
        break;
      }
      case 'breathing': {
        osc.disconnect();
        const dur = 0.72;
        const bufLen = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const breathPhase = (offset: number, fStart: number, fEnd: number, peak: number) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(fStart, now + offset);
          bp.frequency.exponentialRampToValueAtTime(fEnd, now + offset + 0.34);
          bp.Q.setValueAtTime(2.8, now + offset);
          const bg = ctx.createGain();
          bg.gain.setValueAtTime(0.0008, now + offset);
          bg.gain.linearRampToValueAtTime(peak, now + offset + 0.08);
          bg.gain.exponentialRampToValueAtTime(0.0008, now + offset + 0.36);
          src.connect(bp);
          bp.connect(bg);
          bg.connect(ctx.destination);
          src.start(now + offset);
          src.stop(now + offset + 0.38);
        };
        breathPhase(0, 520, 760, 0.055);
        breathPhase(0.32, 680, 390, 0.075);
        break;
      }
      case 'ambient_creak': {
        osc.disconnect();
        this.playDistantCreak();
        break;
      }
      case 'jump': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(115 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(210 * pitchVar, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
      }
      case 'land_soft': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(95 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.08);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
      case 'land_hard': {
        osc.disconnect();
        const thud = ctx.createOscillator();
        const tg = ctx.createGain();
        thud.type = 'sawtooth';
        thud.frequency.setValueAtTime(108 * pitchVar, now);
        thud.frequency.exponentialRampToValueAtTime(28, now + 0.16);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(380, now);
        tg.gain.setValueAtTime(0.22, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        thud.connect(lp);
        lp.connect(tg);
        tg.connect(ctx.destination);
        thud.start(now);
        thud.stop(now + 0.19);
        break;
      }
      case 'step_soft': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(75 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.05);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.start(now);
        osc.stop(now + 0.06);
        break;
      }
      case 'step_run': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(118 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(46, now + 0.075);
        gain.gain.setValueAtTime(0.095, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
      }
      case 'shove': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(155 * pitchVar, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.1);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
      }
      case 'wall_hit': {
        osc.disconnect();
        const thud = ctx.createOscillator();
        const tg = ctx.createGain();
        thud.type = 'square';
        thud.frequency.setValueAtTime(92 * pitchVar, now);
        thud.frequency.exponentialRampToValueAtTime(28, now + 0.16);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(420, now);
        tg.gain.setValueAtTime(0.24, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        thud.connect(lp);
        lp.connect(tg);
        tg.connect(ctx.destination);
        thud.start(now);
        thud.stop(now + 0.19);
        const bl = Math.floor(ctx.sampleRate * 0.12);
        const b = ctx.createBuffer(1, bl, ctx.sampleRate);
        const d = b.getChannelData(0);
        for (let i = 0; i < bl; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / bl);
        const n = ctx.createBufferSource();
        n.buffer = b;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(520 * pitchVar, now);
        bp.Q.setValueAtTime(0.9, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.18, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(ctx.destination);
        n.start(now);
        break;
      }
      case 'wall_break': {
        osc.disconnect();
        const thud = ctx.createOscillator();
        const tg = ctx.createGain();
        thud.type = 'sawtooth';
        thud.frequency.setValueAtTime(125 * pitchVar, now);
        thud.frequency.exponentialRampToValueAtTime(22, now + 0.36);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(560, now);
        tg.gain.setValueAtTime(0.28, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        thud.connect(lp);
        lp.connect(tg);
        tg.connect(ctx.destination);
        thud.start(now);
        thud.stop(now + 0.42);
        const bl = Math.floor(ctx.sampleRate * 0.34);
        const b = ctx.createBuffer(1, bl, ctx.sampleRate);
        const d = b.getChannelData(0);
        for (let i = 0; i < bl; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bl, 1.3);
        const n = ctx.createBufferSource();
        n.buffer = b;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(640, now);
        bp.Q.setValueAtTime(0.7, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.26, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(ctx.destination);
        n.start(now);
        break;
      }
      case 'pant': {
        osc.disconnect();
        const dur = 0.56;
        const bl = Math.floor(ctx.sampleRate * dur);
        const b = ctx.createBuffer(1, bl, ctx.sampleRate);
        const d = b.getChannelData(0);
        for (let i = 0; i < bl; i++) d[i] = Math.random() * 2 - 1;
        const puff = (offset: number, f1: number, f2: number, peak: number) => {
          const src = ctx.createBufferSource();
          src.buffer = b;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(f1, now + offset);
          bp.frequency.exponentialRampToValueAtTime(f2, now + offset + 0.2);
          bp.Q.setValueAtTime(2.2, now + offset);
          const bg = ctx.createGain();
          bg.gain.setValueAtTime(0.001, now + offset);
          bg.gain.linearRampToValueAtTime(peak, now + offset + 0.05);
          bg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
          src.connect(bp);
          bp.connect(bg);
          bg.connect(ctx.destination);
          src.start(now + offset);
          src.stop(now + offset + 0.25);
        };
        puff(0, 680, 960, 0.12);
        puff(0.25, 860, 440, 0.14);
        break;
      }
    }
  }
}
