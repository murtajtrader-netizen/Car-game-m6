import { GameSettings } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  // Continuous engine nodes
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Nitro noise loop
  private nitroSource: AudioBufferSourceNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;

  // Brake screech loop
  private brakeOsc: OscillatorNode | null = null;
  private brakeGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private isPlayingDriveAudio = false;
  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.settings.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.settings.musicEnabled ? this.settings.musicVolume * 0.25 : 0;
      this.musicGain.connect(this.masterGain);

      // Shared white noise buffer for nitro, gravel, brakes, landings
      const bufferSize = this.ctx.sampleRate * 1.5;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.setupContinuousLoops();
      this.startMusicScheduler();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.05);
    this.musicGain.gain.setTargetAtTime(
      settings.musicEnabled ? settings.musicVolume * 0.25 : 0,
      now,
      0.08
    );
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    // Engine rumble (V8 monster truck dual oscillator)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;
    this.engineFilter.Q.value = 2.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 48;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 96;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Nitro whoosh noise
    this.nitroSource = this.ctx.createBufferSource();
    this.nitroSource.buffer = this.noiseBuffer;
    this.nitroSource.loop = true;

    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 720;
    this.nitroFilter.Q.value = 1.4;

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0.0001;

    this.nitroSource.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.sfxGain);
    this.nitroSource.start();

    // Brake squeal
    this.brakeOsc = this.ctx.createOscillator();
    this.brakeOsc.type = 'sawtooth';
    this.brakeOsc.frequency.value = 640;

    const brakeFilter = this.ctx.createBiquadFilter();
    brakeFilter.type = 'bandpass';
    brakeFilter.frequency.value = 1200;
    brakeFilter.Q.value = 6;

    this.brakeGain = this.ctx.createGain();
    this.brakeGain.gain.value = 0.0001;

    this.brakeOsc.connect(brakeFilter);
    brakeFilter.connect(this.brakeGain);
    this.brakeGain.connect(this.sfxGain);
    this.brakeOsc.start();
  }

  public setDrivingActive(active: boolean): void {
    this.isPlayingDriveAudio = active;
    if (!this.ctx || !this.engineGain || !this.nitroGain || !this.brakeGain) return;
    if (!active) {
      const now = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.nitroGain.gain.setTargetAtTime(0.0001, now, 0.06);
      this.brakeGain.gain.setTargetAtTime(0.0001, now, 0.05);
    }
  }

  public updateVehicleAudio(
    speedRatio: number,
    throttle: boolean,
    braking: boolean,
    boosting: boolean,
    grounded: boolean
  ): void {
    if (!this.ctx || !this.isPlayingDriveAudio) return;
    if (!this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) return;

    const now = this.ctx.currentTime;
    const clampedSpeed = Math.min(1.4, Math.max(0, speedRatio));
    const baseFreq = 44 + clampedSpeed * 82 + (throttle ? 16 : 0) + (boosting ? 28 : 0);

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(
      210 + clampedSpeed * 520 + (throttle ? 180 : 0) + (boosting ? 350 : 0),
      now,
      0.06
    );
    const engineVol = 0.09 + (throttle ? 0.07 : 0) + clampedSpeed * 0.05;
    this.engineGain.gain.setTargetAtTime(engineVol, now, 0.06);

    if (this.nitroGain && this.nitroFilter) {
      this.nitroGain.gain.setTargetAtTime(boosting ? 0.24 : 0.0001, now, 0.05);
      this.nitroFilter.frequency.setTargetAtTime(boosting ? 880 + clampedSpeed * 420 : 500, now, 0.08);
    }

    if (this.brakeGain && this.brakeOsc) {
      const screeching = braking && grounded && clampedSpeed > 0.22;
      this.brakeGain.gain.setTargetAtTime(screeching ? 0.045 : 0.0001, now, 0.04);
      this.brakeOsc.frequency.setTargetAtTime(580 + clampedSpeed * 280, now, 0.04);
    }
  }

  public playCoin(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, now); // B5
    osc.frequency.setValueAtTime(1318.51, now + 0.065); // E6

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playImpact(strength = 0.6): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const clamped = Math.min(1, Math.max(0.15, strength));

    // Low thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    oscGain.gain.setValueAtTime(0.28 * clamped, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);

    // Filtered gravel/chassis crunch
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.14 * clamped, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.16);
  }

  public playBoostPad(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1600;

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playCheckpoint(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playLevelComplete(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playUiClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.05);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private startMusicScheduler(): void {
    if (this.musicTimer !== null) return;
    // Energetic alpine rock/synth bass & arpeggio pattern (124 BPM sixteenth/eighth feel)
    const bassLine = [110, 110, 146.83, 130.81, 98, 98, 130.81, 146.83];
    const leadLine = [440, 523.25, 659.25, 587.33, 440, 392, 523.25, 659.25];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.settings.musicEnabled || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.musicStep % 8;
      this.musicStep++;

      // Bass pulse
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      const bassFilter = this.ctx.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 340;
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(bassLine[step], now);
      bassGain.gain.setValueAtTime(0.28, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.musicGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.24);

      // Melodic pluck on alternating beats
      if (this.isPlayingDriveAudio || step % 2 === 0) {
        const leadOsc = this.ctx.createOscillator();
        const leadGain = this.ctx.createGain();
        leadOsc.type = 'triangle';
        leadOsc.frequency.setValueAtTime(leadLine[step], now);
        leadGain.gain.setValueAtTime(0.14, now);
        leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        leadOsc.connect(leadGain);
        leadGain.connect(this.musicGain);
        leadOsc.start(now);
        leadOsc.stop(now + 0.22);
      }
    }, 240);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.nitroSource?.stop();
      this.brakeOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
