import type { WeaponId } from './attackRules';

// 「攻擊網站」的音效：全部用 Web Audio 即時合成，不用下載音檔（只在測試網站分支）。

type LoopId = 'flame' | 'saw';

export class AttackSound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private loops: Partial<Record<LoopId, GainNode>> = {};
  private isOn = true;

  setOn(isOn: boolean): void {
    this.isOn = isOn;
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(isOn ? 0.35 : 0, this.context.currentTime, 0.02);
  }

  /** 瀏覽器要等使用者操作後才准出聲，所以第一次攻擊時才建立。 */
  private ready(): { context: AudioContext; master: GainNode; noise: AudioBuffer } | null {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return null;
      const context = new AudioContext();
      this.context = context;
      this.master = context.createGain();
      this.master.gain.value = this.isOn ? 0.35 : 0;
      this.master.connect(context.destination);
      this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (this.context.state === 'suspended') void this.context.resume();
    return { context: this.context, master: this.master!, noise: this.noise! };
  }

  /** 一小段雜音：敲擊、槍聲、噴濺都用這個，只差頻率和長度。 */
  private burst(type: BiquadFilterType, frequency: number, seconds: number, volume: number): void {
    const audio = this.ready();
    if (!audio) return;
    const { context, master, noise } = audio;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, frequency * 0.3), now + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(now, Math.random() * 0.5, seconds);
  }

  private tone(from: number, to: number, seconds: number, volume: number, delay = 0): void {
    const audio = this.ready();
    if (!audio) return;
    const { context, master } = audio;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }

  play(weapon: WeaponId | 'splat'): void {
    if (!this.isOn) return;
    if (weapon === 'hammer') {
      this.tone(170, 50, 0.16, 1);
      this.burst('highpass', 2600, 0.28, 0.7);
      for (let i = 0; i < 5; i++) {
        const pitch = 2400 + Math.random() * 3600;
        this.tone(pitch, pitch * 0.96, 0.18, 0.12, 0.03 + Math.random() * 0.16);
      }
    } else if (weapon === 'gun') {
      this.tone(210, 60, 0.07, 0.6);
      this.burst('lowpass', 3800, 0.09, 0.8);
    } else if (weapon === 'termite') {
      for (let i = 0; i < 6; i++) this.tone(900 + Math.random() * 900, 500, 0.03, 0.18, i * 0.045);
    } else if (weapon === 'takoyaki') {
      this.tone(260, 620, 0.22, 0.3);
    } else if (weapon === 'splat') {
      this.burst('lowpass', 1300, 0.26, 1);
      this.tone(130, 55, 0.14, 0.7);
    }
  }

  /** 按住才有的聲音：噴火、電鋸。 */
  setLoop(id: LoopId, isActive: boolean): void {
    if (isActive && !this.loops[id]) this.loops[id] = this.createLoop(id);
    const gain = this.loops[id];
    if (gain && this.context)
      gain.gain.setTargetAtTime(isActive ? 0.7 : 0, this.context.currentTime, 0.05);
  }

  private createLoop(id: LoopId): GainNode | undefined {
    const audio = this.ready();
    if (!audio) return undefined;
    const { context, master, noise } = audio;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = id === 'flame' ? 'lowpass' : 'bandpass';
    filter.frequency.value = id === 'flame' ? 750 : 2200;
    source.connect(filter).connect(gain);
    source.start();
    if (id === 'saw') {
      const motor = context.createOscillator();
      motor.type = 'sawtooth';
      motor.frequency.value = 95;
      const motorGain = context.createGain();
      motorGain.gain.value = 0.35;
      motor.connect(motorGain).connect(gain);
      motor.start();
    }
    return gain;
  }

  stopLoops(): void {
    this.setLoop('flame', false);
    this.setLoop('saw', false);
  }

  close(): void {
    void this.context?.close();
    this.context = null;
    this.master = null;
    this.loops = {};
  }
}
