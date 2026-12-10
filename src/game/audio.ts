import { JINGLE } from './assets';

export type SfxName =
  | 'beep'
  | 'go'
  | 'crash'
  | 'scrape'
  | 'near'
  | 'nitro'
  | 'sel'
  | 'ok'
  | 'back'
  | 'buy'
  | 'no'
  | 'checkpoint'
  | 'knockout'
  | 'siren'
  | 'daily';

const CH = [
  [33, 57, 60, 64],
  [29, 53, 57, 60],
  [36, 55, 60, 64],
  [31, 55, 59, 62],
];

const mtof = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class SoundEngine {
  private AC: AudioContext | null = null;
  private master!: GainNode;
  private sfxG!: GainNode;
  private musG!: GainNode;
  private engO1!: OscillatorNode;
  private engO2!: OscillatorNode;
  private engF!: BiquadFilterNode;
  private engG!: GainNode;
  private skidG!: GainNode;
  private noiseBuf!: AudioBuffer;
  private musNext = 0;
  private musStep = 0;
  private musMode: 'race' | 'menu' | null = null;
  public sfxEnabled = true;
  public musEnabled = true;
  public vibEnabled = true;

  public init(): void {
    if (this.AC) {
      if (this.AC.state === 'suspended') this.AC.resume().catch(() => {});
      return;
    }
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.AC = new Ctor();
    } catch {
      return;
    }
    const AC = this.AC;
    this.master = AC.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(AC.destination);
    this.sfxG = AC.createGain();
    this.sfxG.connect(this.master);
    this.musG = AC.createGain();
    this.musG.connect(this.master);

    this.noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.engO1 = AC.createOscillator();
    this.engO1.type = 'sawtooth';
    this.engO2 = AC.createOscillator();
    this.engO2.type = 'square';
    this.engF = AC.createBiquadFilter();
    this.engF.type = 'lowpass';
    this.engF.frequency.value = 500;
    this.engG = AC.createGain();
    this.engG.gain.value = 0;
    this.engO1.connect(this.engF);
    this.engO2.connect(this.engF);
    this.engF.connect(this.engG);
    this.engG.connect(this.sfxG);
    this.engO1.start();
    this.engO2.start();

    const sk = AC.createBufferSource();
    sk.buffer = this.noiseBuf;
    sk.loop = true;
    const bp = AC.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 1.2;
    this.skidG = AC.createGain();
    this.skidG.gain.value = 0;
    sk.connect(bp);
    bp.connect(this.skidG);
    this.skidG.connect(this.sfxG);
    sk.start();

    this.applyVol();
    this.musNext = AC.currentTime + 0.1;
  }

  public applyVol(): void {
    if (!this.AC) return;
    this.sfxG.gain.value = this.sfxEnabled ? 1 : 0;
    this.musG.gain.value = this.musEnabled ? 0.42 : 0;
  }

  public suspend(): void {
    if (this.AC) this.AC.suspend().catch(() => {});
  }

  public resume(): void {
    if (this.AC) this.AC.resume().catch(() => {});
  }

  public silenceEngine(): void {
    if (!this.AC) return;
    this.engG.gain.value = 0;
    this.skidG.gain.value = 0;
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.vibEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // ignore unsupported browsers
    }
  }

  private tone(
    f: number,
    d: number,
    type: OscillatorType = 'square',
    v = 0.2,
    slide = 0,
    when = 0,
    dest?: AudioNode,
  ): void {
    if (!this.AC) return;
    const t = this.AC.currentTime + when;
    const o = this.AC.createOscillator();
    const g = this.AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(dest || this.sfxG);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private noise(
    d: number,
    v = 0.3,
    f = 1000,
    type: BiquadFilterType = 'lowpass',
    when = 0,
    dest?: AudioNode,
  ): void {
    if (!this.AC) return;
    const t = this.AC.currentTime + when;
    const s = this.AC.createBufferSource();
    const fl = this.AC.createBiquadFilter();
    const g = this.AC.createGain();
    s.buffer = this.noiseBuf;
    fl.type = type;
    fl.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(fl);
    fl.connect(g);
    g.connect(dest || this.sfxG);
    s.start(t, Math.random() * 0.5);
    s.stop(t + d + 0.02);
  }

  public sfx(name: SfxName): void {
    if (!this.AC || !this.sfxEnabled) return;
    switch (name) {
      case 'beep':
        this.tone(660, 0.18, 'square', 0.22);
        break;
      case 'go':
        this.tone(1320, 0.5, 'square', 0.25);
        this.tone(660, 0.5, 'sawtooth', 0.12);
        break;
      case 'crash':
        this.noise(0.45, 0.7, 700);
        this.tone(110, 0.3, 'sawtooth', 0.35, 40);
        break;
      case 'scrape':
        this.noise(0.12, 0.25, 3000, 'highpass');
        break;
      case 'near':
        this.tone(880, 0.08, 'triangle', 0.22, 1500);
        this.tone(1320, 0.12, 'triangle', 0.2, 1900, 0.07);
        break;
      case 'nitro':
        this.noise(0.6, 0.35, 2500, 'bandpass');
        this.tone(200, 0.6, 'sawtooth', 0.18, 900);
        break;
      case 'sel':
        this.tone(740, 0.05, 'square', 0.12);
        break;
      case 'ok':
        this.tone(520, 0.06, 'square', 0.14);
        this.tone(780, 0.1, 'square', 0.14, 0, 0.06);
        break;
      case 'back':
        this.tone(400, 0.08, 'square', 0.12, 260);
        break;
      case 'buy':
        this.tone(880, 0.07, 'square', 0.15);
        this.tone(1175, 0.07, 'square', 0.15, 0, 0.07);
        this.tone(1760, 0.15, 'square', 0.15, 0, 0.14);
        break;
      case 'no':
        this.tone(150, 0.18, 'sawtooth', 0.2);
        break;
      case 'checkpoint':
        this.tone(660, 0.08, 'triangle', 0.24);
        this.tone(990, 0.08, 'triangle', 0.24, 0, 0.07);
        this.tone(1320, 0.18, 'triangle', 0.24, 0, 0.14);
        break;
      case 'knockout':
        this.tone(220, 0.35, 'sawtooth', 0.28, 70);
        this.noise(0.25, 0.35, 450);
        break;
      case 'siren':
        this.tone(680, 0.16, 'triangle', 0.16, 980);
        this.tone(980, 0.16, 'triangle', 0.16, 680, 0.16);
        break;
      case 'daily':
        this.tone(523, 0.08, 'square', 0.15, 0, 0);
        this.tone(659, 0.08, 'square', 0.15, 0, 0.08);
        this.tone(784, 0.08, 'square', 0.15, 0, 0.16);
        this.tone(1046, 0.22, 'square', 0.18, 0, 0.24);
        break;
    }
  }

  public jingle(): void {
    if (!this.AC || !this.musEnabled) return;
    for (const [c, n, t, d] of JINGLE) {
      if (c === 1) this.tone(mtof(n), d * 1.4 + 0.05, 'sawtooth', 0.13, 0, t * 1.3, this.musG);
      else if (n === 36) this.tone(110, 0.1, 'sine', 0.4, 45, t * 1.3, this.musG);
      else this.noise(0.04, 0.12, 6000, 'highpass', t * 1.3, this.musG);
    }
  }

  public setMusic(m: 'race' | 'menu' | null): void {
    if (this.musMode !== m) {
      this.musMode = m;
      this.musStep = 0;
      if (this.AC) this.musNext = this.AC.currentTime + 0.05;
    }
  }

  public musicTick(): void {
    if (!this.AC || !this.musMode || !this.musEnabled) return;
    const race = this.musMode === 'race';
    const bpm = race ? 136 : 100;
    const sd = 60 / bpm / 4;
    while (this.musNext < this.AC.currentTime + 0.15) {
      const s = this.musStep;
      const ch = CH[(s >> 3) & 3];
      const t = Math.max(0, this.musNext - this.AC.currentTime);
      if (race) {
        this.tone(mtof(ch[0] + (s & 1 ? 12 : 0)), sd * 0.9, 'triangle', 0.3, 0, t, this.musG);
        if (s % 4 === 0) this.tone(120, 0.12, 'sine', 0.55, 40, t, this.musG);
        if (s % 8 === 4) this.noise(0.12, 0.35, 2500, 'bandpass', t, this.musG);
        if (s % 2 === 1) this.noise(0.03, 0.12, 7000, 'highpass', t, this.musG);
        this.tone(mtof(ch[1 + ((s * 3) % 3)] + 12), sd * 0.7, 'square', 0.07, 0, t, this.musG);
      } else {
        if (s % 2 === 0) this.tone(mtof(ch[1 + ((s >> 1) % 3)] + 12), sd * 1.6, 'triangle', 0.22, 0, t, this.musG);
        if (s % 8 === 0) this.tone(mtof(ch[0] + 12), sd * 6, 'sine', 0.3, 0, t, this.musG);
        if (s % 8 === 4) this.noise(0.05, 0.1, 6000, 'highpass', t, this.musG);
      }
      this.musNext += sd;
      this.musStep = (this.musStep + 1) & 31;
    }
  }

  public engineSound(rt: number, nit: number, skid: boolean, raceTime: number): void {
    if (!this.AC) return;
    const t = this.AC.currentTime;
    const on = this.sfxEnabled;
    const f = 48 + rt * 150 + nit * 26 + Math.sin(raceTime * 30) * 1.5;
    this.engO1.frequency.setTargetAtTime(f, t, 0.05);
    this.engO2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engF.frequency.setTargetAtTime(380 + rt * 900 + nit * 400, t, 0.08);
    this.engG.gain.setTargetAtTime(on ? 0.075 : 0, t, 0.1);
    this.skidG.gain.setTargetAtTime(skid && on ? 0.07 : 0, t, 0.05);
  }
}
