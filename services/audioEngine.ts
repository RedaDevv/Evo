import { AmbientSoundKind } from '../types';

class FocusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeKind: AmbientSoundKind = 'none';
  private stopFns: Array<() => void> = [];

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(volume: number) {
    if (this.masterGain && this.ctx) {
      const clamped = Math.max(0, Math.min(1, volume));
      this.masterGain.gain.setTargetAtTime(clamped * 0.6, this.ctx.currentTime, 0.05);
    }
  }

  start(kind: AmbientSoundKind, volume = 0.45) {
    this.stop();
    if (kind === 'none') return;

    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;
    this.setVolume(volume);
    this.activeKind = kind;

    if (kind === 'whitenoise' || kind === 'rain' || kind === 'cafe' || kind === 'wind') {
      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);

      if (kind === 'whitenoise') {
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * 0.28;
        }
      } else if (kind === 'rain') {
        // Pink-filtered rain noise
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.153852;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
          b6 = white * 0.115926;
        }
      } else if (kind === 'wind') {
        // Calm modulated breeze sound
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.018 * white) / 1.018;
          const gust = 0.45 + 0.55 * Math.sin((i / this.ctx.sampleRate) * Math.PI * 0.35);
          data[i] = lastOut * 2.1 * gust;
        }
      } else {
        // Warm low-murmur cafe room ambience (soft brown noise with gentle slow modulation)
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.025 * white) / 1.025;
          const mod = 0.78 + 0.22 * Math.sin((i / this.ctx.sampleRate) * Math.PI * 0.55);
          data[i] = lastOut * 1.65 * mod;
        }
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = kind === 'cafe' || kind === 'wind' ? 'bandpass' : 'lowpass';
      filter.frequency.value = kind === 'rain' ? 1100 : kind === 'cafe' ? 420 : kind === 'wind' ? 320 : 3200;
      if (kind === 'cafe' || kind === 'wind') {
        filter.Q.value = kind === 'wind' ? 1.1 : 0.7;
      }

      source.connect(filter);
      filter.connect(this.masterGain);
      source.start();

      this.stopFns.push(() => {
        try {
          source.stop();
          source.disconnect();
          filter.disconnect();
        } catch {
          // ignore
        }
      });
    } else if (kind === 'neutral_40hz') {
      // Gentle 200Hz / 240Hz stereo binaural focus carrier (40Hz beat) at very low amplitude
      const oscLeft = this.ctx.createOscillator();
      const oscRight = this.ctx.createOscillator();
      const panLeft = this.ctx.createStereoPanner();
      const panRight = this.ctx.createStereoPanner();
      const toneGain = this.ctx.createGain();

      oscLeft.type = 'sine';
      oscRight.type = 'sine';
      oscLeft.frequency.value = 200;
      oscRight.frequency.value = 240;
      panLeft.pan.value = -0.7;
      panRight.pan.value = 0.7;
      toneGain.gain.value = 0.14;

      oscLeft.connect(panLeft).connect(toneGain);
      oscRight.connect(panRight).connect(toneGain);
      toneGain.connect(this.masterGain);

      oscLeft.start();
      oscRight.start();

      this.stopFns.push(() => {
        try {
          oscLeft.stop();
          oscRight.stop();
          oscLeft.disconnect();
          oscRight.disconnect();
          toneGain.disconnect();
        } catch {
          // ignore
        }
      });
    }
  }

  playChime() {
    try {
      this.ensureContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = [523.25, 659.25]; // C5 -> E5 soft calm chime
      freqs.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = now + idx * 0.18;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + 0.75);
      });
    } catch {
      // ignore audio autoplay restriction
    }
  }

  stop() {
    this.stopFns.forEach((fn) => fn());
    this.stopFns = [];
    this.activeKind = 'none';
  }

  getActive() {
    return this.activeKind;
  }
}

export const focusAudioEngine = new FocusAudioEngine();
