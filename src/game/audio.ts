export type Sfx =
  | "click"
  | "brake"
  | "hit"
  | "heal"
  | "goal"
  | "bust"
  | "win"
  | "sus"
  | "chat"
  | "tick"
  | "warn";

const LEAD = [523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 440, 392];
const BASS = [130.81, 130.81, 164.81, 196, 174.61, 164.81, 146.83, 130.81];

export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextAt = 0;

  constructor() {
    if (typeof window === "undefined") return;
    try {
      this.muted = window.localStorage.getItem("rigordie-mute") === "1";
    } catch {
      this.muted = false;
    }
  }

  get isMuted() {
    return this.muted;
  }

  unlock() {
    if (typeof window === "undefined") return;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.16;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      if (!this.muted) this.ensureMusic();
    } catch {
      this.ctx = null;
    }
  }

  toggle() {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem("rigordie-mute", this.muted ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (this.master) this.master.gain.setValueAtTime(this.muted ? 0 : 0.16, this.ctx?.currentTime ?? 0);
    if (!this.muted) {
      this.unlock();
      this.ensureMusic();
    }
    return this.muted;
  }

  sfx(kind: Sfx) {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    if (kind === "hit" || kind === "bust") this.noise(ctx, master, t, kind === "bust" ? 0.28 : 0.08, 0.12);
    const notes: Record<Sfx, Array<[number, number, number, OscillatorType]>> = {
      click: [[880, 0.04, 0.05, "square"]],
      brake: [[180, 0.08, 0.04, "square"], [90, 0.1, 0.03, "triangle"]],
      hit: [[220, 0.09, 0.07, "square"], [110, 0.14, 0.05, "sawtooth"]],
      heal: [[523, 0.08, 0.05, "square"], [659, 0.08, 0.05, "square"], [784, 0.12, 0.05, "square"]],
      goal: [[523, 0.1, 0.07, "square"], [659, 0.1, 0.07, "square"], [784, 0.1, 0.07, "square"], [1046, 0.22, 0.08, "square"]],
      bust: [[392, 0.14, 0.07, "sawtooth"], [294, 0.16, 0.07, "sawtooth"], [196, 0.22, 0.08, "square"], [98, 0.3, 0.07, "square"]],
      win: [[523, 0.1, 0.06, "square"], [659, 0.1, 0.06, "square"], [784, 0.1, 0.06, "square"], [1046, 0.24, 0.07, "square"]],
      sus: [[196, 0.12, 0.05, "square"], [233, 0.14, 0.04, "square"]],
      chat: [[990, 0.04, 0.03, "square"]],
      tick: [[1480, 0.03, 0.025, "square"]],
      warn: [[880, 0.07, 0.07, "square"], [220, 0.1, 0.08, "sawtooth"], [880, 0.08, 0.08, "square"], [1760, 0.16, 0.07, "square"]],
    };
    let when = t;
    for (const [freq, dur, gain, type] of notes[kind]) {
      this.tone(ctx, master, freq, when, dur, gain, type);
      when += kind === "goal" || kind === "win" || kind === "heal" || kind === "bust" || kind === "warn" ? dur * 0.72 : 0;
    }
  }

  private tone(
    ctx: AudioContext,
    master: GainNode,
    freq: number,
    when: number,
    dur: number,
    gain: number,
    type: OscillatorType,
  ) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private noise(ctx: AudioContext, master: GainNode, when: number, dur: number, gain: number) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, when);
    src.connect(amp);
    amp.connect(master);
    src.start(when);
    src.stop(when + dur);
  }

  private ensureMusic() {
    if (this.timer || !this.ctx) return;
    this.nextAt = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.pump(), 80);
  }

  private pump() {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.muted) return;
    const beat = 0.23;
    while (this.nextAt < ctx.currentTime + 0.25) {
      const i = this.step % LEAD.length;
      this.tone(ctx, master, LEAD[i], this.nextAt, beat * 0.85, 0.035, "square");
      if (i % 2 === 0) this.tone(ctx, master, BASS[i], this.nextAt, beat * 1.6, 0.05, "triangle");
      this.step += 1;
      this.nextAt += beat;
    }
  }
}
