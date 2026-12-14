import { Rarity } from '../types/game';

export type MusicScene = 'silent' | 'lobby' | 'early' | 'mid' | 'late';

const LOBBY_MELODY = [523.25, 0, 659.25, 587.33, 0, 783.99, 659.25, 0, 587.33, 523.25, 440, 0, 523.25, 587.33, 659.25, 0];
const LOBBY_BASS = [261.63, 0, 0, 0, 196.0, 0, 0, 0, 220.0, 0, 0, 0, 196.0, 0, 246.94, 0];

const EARLY_MELODY = [523.25, 587.33, 659.25, 0, 783.99, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 659.25, 783.99, 0, 880.0, 783.99];
const EARLY_BASS = [261.63, 0, 261.63, 0, 196.0, 0, 196.0, 0, 220.0, 0, 220.0, 0, 174.61, 0, 196.0, 0];

const MID_MELODY = [659.25, 783.99, 880.0, 659.25, 783.99, 987.77, 880.0, 783.99, 587.33, 659.25, 783.99, 587.33, 659.25, 783.99, 1046.5, 880.0];
const MID_BASS = [164.81, 164.81, 246.94, 164.81, 196.0, 196.0, 293.66, 196.0, 146.83, 146.83, 220.0, 146.83, 196.0, 246.94, 261.63, 196.0];

const LATE_MELODY = [880.0, 1046.5, 1174.66, 880.0, 1318.51, 1174.66, 1046.5, 987.77, 880.0, 987.77, 1046.5, 1318.51, 1567.98, 1318.51, 1174.66, 1046.5];
const LATE_BASS = [110.0, 220.0, 110.0, 220.0, 130.81, 261.63, 130.81, 261.63, 146.83, 293.66, 146.83, 293.66, 164.81, 329.63, 196.0, 220.0];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.52;
  private musicVolume = 0.16;

  private lastShotTime = 0;
  private lastShotByUnit: Record<number, number> = {};
  private lastHitTime = 0;
  private lastSummonTime = 0;

  private musicScene: MusicScene = 'silent';
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private unlockBound = false;

  constructor() {
    this.bindAutoUnlock();
  }

  private bindAutoUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'running' && this.musicScene !== 'silent' && this.musicTimerId === null) {
        this.startMusicLoop();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopMusicLoop();
      } else if (!this.muted && this.musicScene !== 'silent') {
        this.startMusicLoop();
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);

      const sfx = ctx.createGain();
      sfx.gain.value = this.volume;
      sfx.connect(comp);
      this.sfxBus = sfx;

      const mus = ctx.createGain();
      mus.gain.value = this.musicVolume;
      mus.connect(ctx.destination);
      this.musicBus = mus;

      // Pre-generate 0.65s white/pink noise buffer for crisp pops, thuds, sizzles, and explosions
      const len = Math.floor(ctx.sampleRate * 0.65);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.72 * b0 + 0.28 * white;
        data[i] = b0 * 1.35;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(m ? 0 : this.musicVolume, this.ctx.currentTime, 0.03);
    }
    if (m) {
      this.stopMusicLoop();
    } else if (this.musicScene !== 'silent') {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.sfxBus && this.ctx && !this.muted) {
      this.sfxBus.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMusicScene(scene: MusicScene) {
    if (this.musicScene === scene) return;
    this.musicScene = scene;
    this.musicStep = 0;
    this.stopMusicLoop();
    if (!this.muted && scene !== 'silent') {
      this.startMusicLoop();
    }
  }

  private stopMusicLoop() {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private startMusicLoop() {
    if (this.muted || this.musicScene === 'silent' || typeof window === 'undefined') return;
    this.stopMusicLoop();
    const stepMs =
      this.musicScene === 'lobby'
        ? 290
        : this.musicScene === 'early'
        ? 240
        : this.musicScene === 'mid'
        ? 200
        : 165;

    this.musicTimerId = window.setInterval(() => {
      if (this.muted || this.musicScene === 'silent' || document.hidden) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.playMusicTick();
    }, stepMs);
  }

  private playMusicTick() {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus || ctx.state !== 'running') return;

    const idx = this.musicStep % 16;
    this.musicStep += 1;

    let melody = LOBBY_MELODY;
    let bass = LOBBY_BASS;
    let melType: OscillatorType = 'sine';
    let bassType: OscillatorType = 'triangle';
    let melGain = 0.28;

    if (this.musicScene === 'early') {
      melody = EARLY_MELODY;
      bass = EARLY_BASS;
      melType = 'triangle';
      melGain = 0.25;
    } else if (this.musicScene === 'mid') {
      melody = MID_MELODY;
      bass = MID_BASS;
      melType = 'triangle';
      bassType = 'sawtooth';
      melGain = 0.26;
    } else if (this.musicScene === 'late') {
      melody = LATE_MELODY;
      bass = LATE_BASS;
      melType = 'sawtooth';
      bassType = 'sawtooth';
      melGain = 0.22;
    }

    const now = ctx.currentTime;
    const mFreq = melody[idx];
    if (mFreq > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = melType;
      osc.frequency.setValueAtTime(mFreq, now);
      if (this.musicScene === 'late') {
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1900, now);
        osc.connect(filt);
        filt.connect(g);
      } else {
        osc.connect(g);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(melGain, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 0.23);
    }

    const bFreq = bass[idx];
    if (bFreq > 0) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = bassType;
      osc.frequency.setValueAtTime(bFreq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(this.musicScene === 'late' ? 580 : 380, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(filt);
      filt.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // Subtle crisp hi-hat shaker on Mid & Late intensity scenes
    if ((this.musicScene === 'mid' || this.musicScene === 'late') && idx % 2 === 1 && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5200, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      src.connect(hp);
      hp.connect(g);
      g.connect(bus);
      src.start(now);
      src.stop(now + 0.05);
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainMult = 0.25,
    delay = 0,
    jitterSpan = 0.14
  ) {
    const ctx = this.ensureContext();
    const bus = this.sfxBus;
    if (!ctx || !bus) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const jitter = 1 - jitterSpan * 0.5 + Math.random() * jitterSpan;
    osc.frequency.setValueAtTime(Math.max(24, freqStart * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * jitter), now + duration);

    const peak = Math.max(0.001, gainMult);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainMult = 0.2,
    delay = 0,
    q = 1.4
  ) {
    const ctx = this.ensureContext();
    const bus = this.sfxBus;
    if (!ctx || !bus || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, gainMult), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // === UI & HUB SOUND EFFECTS ===

  public playUiTap() {
    this.playTone(540, 720, 0.05, 'triangle', 0.14, 0, 0.06);
  }

  public playEquip() {
    this.playTone(392, 587.33, 0.09, 'triangle', 0.2, 0, 0.04);
    this.playTone(783.99, 987.77, 0.08, 'sine', 0.15, 0.045, 0.04);
  }

  public playPlace() {
    this.playTone(170, 80, 0.09, 'sine', 0.26, 0, 0.08);
    this.playTone(320, 620, 0.11, 'triangle', 0.24, 0.015, 0.06);
    this.playTone(640, 880, 0.09, 'sine', 0.16, 0.055, 0.05);
  }

  public playUpgrade(level = 2) {
    const base = 392 * (1 + (level - 2) * 0.12);
    this.playTone(base, base * 1.25, 0.1, 'triangle', 0.22, 0, 0.02);
    this.playTone(base * 1.25, base * 1.5, 0.11, 'triangle', 0.22, 0.065, 0.02);
    this.playTone(base * 1.5, base * 2.0, 0.18, 'sine', 0.25, 0.13, 0.02);
  }

  public playSell() {
    this.playTone(640, 420, 0.1, 'triangle', 0.2, 0, 0.04);
    this.playTone(880, 1180, 0.12, 'sine', 0.18, 0.05, 0.04);
  }

  // === UNIQUE PLANT DEFENDER SOUND PROFILES (#3 to #20) ===

  public playPlantShoot(unitId: number) {
    const nowMs = performance.now();
    const minUnitGap = unitId === 10 || unitId === 14 ? 52 : 75;
    if (nowMs - (this.lastShotByUnit[unitId] || 0) < minUnitGap) return;
    if (nowMs - this.lastShotTime < 26) return;
    this.lastShotByUnit[unitId] = nowMs;
    this.lastShotTime = nowMs;

    switch (unitId) {
      case 3: // Peashooter Sprout — crisp hollow pop
        this.playTone(260, 520, 0.045, 'sine', 0.2);
        this.playTone(480, 150, 0.06, 'triangle', 0.16, 0.015);
        this.playNoise('bandpass', 1400, 600, 0.04, 0.1, 0, 3.0);
        break;

      case 4: // Thorn Bramble — 360-deg thorn snap burst
        this.playNoise('highpass', 2400, 900, 0.09, 0.18, 0, 1.8);
        this.playTone(760, 260, 0.075, 'triangle', 0.18);
        this.playTone(980, 340, 0.075, 'triangle', 0.12, 0.02);
        break;

      case 5: // Clover Dart-Shooter — breezy wind-needle zip
        this.playTone(1180, 540, 0.065, 'sine', 0.13);
        this.playNoise('bandpass', 3200, 1600, 0.05, 0.09, 0, 2.5);
        break;

      case 6: // Pebble Moss-Catapult — elastic wooden twang
        this.playTone(165, 340, 0.08, 'triangle', 0.24);
        this.playTone(240, 115, 0.1, 'sine', 0.18, 0.03);
        break;

      case 7: // Dandelion Flak Cannon — deep mortar whump
        this.playTone(210, 68, 0.14, 'sine', 0.28);
        this.playNoise('lowpass', 950, 260, 0.11, 0.16);
        break;

      case 8: // Thumper Mandrake — seismic bass slam
        this.playTone(125, 28, 0.3, 'sine', 0.38);
        this.playTone(88, 32, 0.24, 'triangle', 0.24);
        this.playNoise('lowpass', 340, 75, 0.22, 0.24);
        break;

      case 9: // Pitcher Acid-Trap — bubbly squelch launch
        this.playTone(320, 790, 0.09, 'sine', 0.18);
        this.playTone(780, 260, 0.08, 'triangle', 0.14, 0.04);
        this.playNoise('bandpass', 1800, 3200, 0.08, 0.1, 0.02, 4.0);
        break;

      case 10: // Cactus Needle-Gatling — rapid crisp needle punch
        this.playTone(1450, 410, 0.042, 'square', 0.09);
        this.playNoise('highpass', 3600, 1800, 0.032, 0.09);
        break;

      case 11: // Mushroom Spore-Mortar — hollow fungal bwoomp
        this.playTone(290, 95, 0.15, 'sine', 0.24);
        this.playTone(580, 430, 0.12, 'sine', 0.1, 0.03);
        break;

      case 12: // Bamboo Railgun — piercing laser crack + sub
        this.playTone(520, 1480, 0.045, 'sine', 0.15);
        this.playTone(1750, 150, 0.24, 'sawtooth', 0.24, 0.03);
        this.playTone(140, 42, 0.22, 'sine', 0.28, 0.03);
        this.playNoise('bandpass', 2800, 450, 0.18, 0.18, 0.03);
        break;

      case 13: // Quake-Root Oak — subterranean root crackle
        this.playTone(145, 48, 0.22, 'triangle', 0.3);
        this.playNoise('bandpass', 720, 180, 0.18, 0.24, 0, 1.5);
        break;

      case 14: // Snapdragon Inferno — roaring dragon-flame jet
        this.playNoise('lowpass', 1400, 380, 0.14, 0.2);
        this.playTone(210, 88, 0.11, 'sawtooth', 0.1);
        break;

      case 15: // Lotus Prism Tower — crystalline harmonic beam
        this.playTone(880, 1320, 0.12, 'sine', 0.18);
        this.playTone(1320, 1760, 0.13, 'triangle', 0.14, 0.025);
        this.playTone(1760, 980, 0.14, 'sine', 0.11, 0.05);
        break;

      case 16: // Venus Void-Snapper — heavy cosmic jaw CHOMP
        this.playTone(290, 58, 0.16, 'sawtooth', 0.28);
        this.playTone(140, 36, 0.2, 'sine', 0.34);
        this.playNoise('bandpass', 1600, 420, 0.09, 0.26, 0.015, 2.2);
        break;

      case 17: // Tectonic Bonsai — massive boulder slam
        this.playTone(98, 24, 0.34, 'sine', 0.4);
        this.playNoise('lowpass', 580, 90, 0.28, 0.28);
        this.playTone(185, 52, 0.22, 'triangle', 0.22, 0.02);
        break;

      case 18: // Orchid Tesla Coil — jagged high-voltage zap
        this.playTone(1580, 340, 0.11, 'square', 0.13);
        this.playTone(920, 1840, 0.06, 'sawtooth', 0.12, 0.025);
        this.playNoise('highpass', 3200, 1200, 0.09, 0.15, 0.01);
        break;

      case 19: // Solar Helios Sunflower — radiant orbital beam impact
        this.playTone(1120, 145, 0.34, 'sawtooth', 0.23);
        this.playTone(190, 40, 0.36, 'sine', 0.36);
        this.playTone(880, 1320, 0.24, 'sine', 0.16, 0.02);
        this.playNoise('bandpass', 2200, 320, 0.28, 0.2);
        break;

      case 20: // World-Tree Yggdrasil Sapling — celestial barrage chord
        this.playTone(523.25, 261.63, 0.28, 'triangle', 0.22);
        this.playTone(659.25, 329.63, 0.28, 'sine', 0.18, 0.02);
        this.playTone(783.99, 196.0, 0.3, 'sawtooth', 0.14, 0.03);
        this.playTone(150, 38, 0.32, 'sine', 0.34);
        break;

      default:
        this.playTone(520, 240, 0.07, 'triangle', 0.14);
        break;
    }
  }

  public playShoot(style: 'light' | 'laser' | 'seismic' | 'electric' | 'orbital' = 'light') {
    const id =
      style === 'laser'
        ? 12
        : style === 'seismic'
        ? 8
        : style === 'electric'
        ? 18
        : style === 'orbital'
        ? 19
        : 3;
    this.playPlantShoot(id);
  }

  // === IMPACT, SUMMON, PHASE & OUTCOME SOUNDS ===

  public playImpact(kind: 'direct' | 'lob' | 'flak' | 'acid' | 'spore' = 'direct') {
    const nowMs = performance.now();
    if (nowMs - this.lastHitTime < 38) return;
    this.lastHitTime = nowMs;

    if (kind === 'flak') {
      this.playNoise('bandpass', 2600, 750, 0.1, 0.22, 0, 1.6);
      this.playTone(320, 110, 0.08, 'triangle', 0.16);
    } else if (kind === 'lob') {
      this.playTone(145, 45, 0.14, 'sine', 0.28);
      this.playNoise('lowpass', 620, 140, 0.11, 0.18);
    } else if (kind === 'acid') {
      this.playNoise('highpass', 2400, 4200, 0.16, 0.16, 0, 2.2);
      this.playTone(420, 180, 0.1, 'sine', 0.14);
    } else if (kind === 'spore') {
      this.playTone(180, 58, 0.16, 'sine', 0.26);
      this.playNoise('bandpass', 900, 280, 0.14, 0.16);
    } else {
      this.playTone(230, 95, 0.045, 'triangle', 0.12);
    }
  }

  public playHit() {
    this.playImpact('direct');
  }

  public playBugSquish() {
    this.playTone(360, 88, 0.11, 'sawtooth', 0.18);
    this.playNoise('bandpass', 1500, 420, 0.07, 0.15);
  }

  public playSummon(isBoss = false) {
    const nowMs = performance.now();
    if (!isBoss && nowMs - this.lastSummonTime < 140) return;
    this.lastSummonTime = nowMs;

    if (isBoss) {
      this.playTone(130, 65, 0.38, 'sawtooth', 0.32);
      this.playTone(196, 98, 0.36, 'triangle', 0.26, 0.06);
      this.playNoise('lowpass', 600, 140, 0.3, 0.22);
    } else {
      this.playTone(220, 410, 0.07, 'triangle', 0.1);
      this.playNoise('bandpass', 1200, 2100, 0.05, 0.06);
    }
  }

  public playErupt() {
    this.playTone(140, 520, 0.18, 'sawtooth', 0.24);
    this.playNoise('bandpass', 900, 2600, 0.18, 0.24);
  }

  public playPhaseTransition(phase: 'bloom' | 'overgrowth') {
    if (phase === 'bloom') {
      this.playTone(440, 440, 0.14, 'triangle', 0.24, 0, 0.02);
      this.playTone(554.37, 554.37, 0.14, 'triangle', 0.24, 0.09, 0.02);
      this.playTone(659.25, 880, 0.24, 'sine', 0.28, 0.18, 0.02);
    } else {
      this.playTone(329.63, 329.63, 0.14, 'sawtooth', 0.2, 0, 0.02);
      this.playTone(493.88, 493.88, 0.14, 'triangle', 0.24, 0.08, 0.02);
      this.playTone(659.25, 659.25, 0.16, 'triangle', 0.26, 0.16, 0.02);
      this.playTone(987.77, 1046.5, 0.32, 'sine', 0.3, 0.25, 0.02);
    }
  }

  public playDewdropChime() {
    this.playTone(660, 880, 0.09, 'sine', 0.17, 0, 0.04);
    this.playTone(987.77, 1318.5, 0.14, 'sine', 0.16, 0.05, 0.04);
  }

  public playTreeDamage() {
    this.playTone(155, 38, 0.28, 'sawtooth', 0.34);
    this.playNoise('lowpass', 520, 110, 0.24, 0.24);
  }

  public playGachaPod() {
    this.playTone(240, 640, 0.26, 'sine', 0.24, 0, 0.04);
    this.playNoise('bandpass', 800, 2200, 0.2, 0.1);
  }

  public playPodTap(tapCount: number) {
    const base = 440 + tapCount * 140;
    this.playTone(base, base * 1.35, 0.12, 'triangle', 0.22, 0, 0.03);
    this.playNoise('highpass', 2600, 4200, 0.06, 0.12);
  }

  public playGachaReveal(rarity: Rarity) {
    if (rarity === 'Mythic' || rarity === 'Legendary') {
      this.playTone(523.25, 523.25, 0.14, 'triangle', 0.26, 0, 0.02);
      this.playTone(659.25, 659.25, 0.14, 'triangle', 0.26, 0.09, 0.02);
      this.playTone(783.99, 783.99, 0.16, 'triangle', 0.28, 0.18, 0.02);
      this.playTone(1046.5, 1046.5, 0.36, 'sine', 0.34, 0.28, 0.02);
      this.playNoise('highpass', 2400, 900, 0.25, 0.18, 0.25);
    } else if (rarity === 'Epic' || rarity === 'Rare') {
      this.playTone(440, 554.37, 0.14, 'triangle', 0.22, 0, 0.02);
      this.playTone(659.25, 880, 0.24, 'sine', 0.25, 0.1, 0.02);
    } else {
      this.playTone(440, 660, 0.16, 'sine', 0.18, 0, 0.03);
    }
  }

  public playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone(freq, freq * 1.02, 0.24, 'triangle', 0.28, idx * 0.11, 0.02);
    });
  }

  public playDefeat() {
    [392, 349.23, 311.13, 261.63].forEach((freq, idx) => {
      this.playTone(freq, freq * 0.94, 0.26, 'sawtooth', 0.2, idx * 0.14, 0.02);
    });
  }
}

export const soundEngine = new SoundEngine();
