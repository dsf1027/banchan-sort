// Tiny synthesized sound effects (Web Audio), no audio files.
export class Sound {
  constructor() { this.ctx = null; this.enabled = true; }
  _ac() {
    if (!this.enabled) return null;
    if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; this.ctx = new AC(); }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }
  _tone(freq, dur, { type = "sine", gain = 0.18, at = 0, slide = 0 } = {}) {
    const ac = this._ac(); if (!ac) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  _noise(dur, { gain = 0.25, at = 0, freq = 2400 } = {}) {
    const ac = this._ac(); if (!ac) return;
    const t = ac.currentTime + at, n = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; g.gain.value = gain;
    s.connect(f).connect(g).connect(ac.destination); s.start(t);
  }
  pick() { this._tone(660, 0.07, { type: "triangle", gain: 0.12 }); }
  pour(n = 1) { for (let i = 0; i < n; i++) this._tone(320 + i * 60, 0.12, { at: i * 0.07, slide: 0.55, gain: 0.2 }); } // "plop" per portion
  error() { this._tone(140, 0.22, { type: "square", gain: 0.08, slide: 0.8 }); }
  lid() { this._noise(0.05, { gain: 0.5, freq: 3200 }); this._tone(1800, 0.06, { type: "square", gain: 0.05, at: 0.01 }); } // "딸깍"
  clear() { [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.25, { type: "triangle", at: i * 0.11, gain: 0.16 })); }
}
