// WebAudio synth sounds — no audio files. Everything is an oscillator or a
// short filtered noise burst built at call time, so the game ships silent
// assets and still answers every action. The context is created lazily on
// the first key press (browsers block audio before a gesture) and every
// call is guarded, so a headless run without audio never throws.
export class AudioBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.thrustNodes = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopThrust();
    return this.muted;
  }

  _tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(gain || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  click() { this._tone(660, 0.07, 'square', 0.05); }
  launch() { this._tone(220, 0.5, 'sawtooth', 0.08, 660); }
  scanTick() { this._tone(880, 0.12, 'sine', 0.09, 1320); }
  scanDone() {
    this._tone(523, 0.12, 'sine', 0.1);
    setTimeout(() => this._tone(784, 0.16, 'sine', 0.1), 90);
  }
  surveyTick() { this._tone(392, 0.1, 'triangle', 0.07, 523); }
  surveyDone() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.22, 'sine', 0.1), i * 100);
    });
  }
  discovery() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.3, 'triangle', 0.11), i * 110);
    });
  }
  hit() { this._tone(140, 0.18, 'sawtooth', 0.12, 70); }
  refuel() { this._tone(300, 0.25, 'sine', 0.06, 600); }
  alarm() { this._tone(980, 0.15, 'square', 0.05, 740); }
  complete() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.35, 'sine', 0.11), i * 130);
    });
  }

  startThrust() {
    if (!this.ctx || this.muted || this.thrustNodes) return;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      g.gain.value = 0.045;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      osc.connect(filter).connect(g).connect(this.ctx.destination);
      osc.start();
      this.thrustNodes = { osc, g };
    } catch {
      this.thrustNodes = null;
    }
  }

  stopThrust() {
    if (!this.thrustNodes) return;
    try {
      this.thrustNodes.g.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.thrustNodes.osc.stop(this.ctx.currentTime + 0.1);
    } catch {
      // Already stopped.
    }
    this.thrustNodes = null;
  }
}
