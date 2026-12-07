// audio.js: every sound is synthesised with WebAudio in code.
// No audio files, no network: whistle, kick thump and crowd cheer are
// oscillators and filtered noise built at the moment they play.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._cheerGain = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _noiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  kick(power) {
    // Low thump: a sine dropping fast from 160 Hz to 45 Hz.
    this._tone(160, 0.16, 'sine', 0.5 * power + 0.15, 45);
    this._tone(90, 0.1, 'triangle', 0.25 * power, 50);
  }

  whistle(times) {
    // Pea whistle: two close high tones, blown in short bursts.
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < times; i++) {
      const delay = i * 0.28;
      const t0 = this.ctx.currentTime + delay;
      for (const f of [2350, 2480]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.06, t0 + 0.02);
        gain.gain.setValueAtTime(0.06, t0 + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      }
    }
  }

  cheer(big) {
    // Crowd roar: band-passed noise swelling up, then fading over 2 seconds.
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(2.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, t0);
    filter.frequency.linearRampToValueAtTime(1100, t0 + 0.4);
    filter.frequency.linearRampToValueAtTime(800, t0 + 2.0);
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    const peak = big ? 0.5 : 0.28;
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 2.1);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + 2.2);
  }

  click() {
    this._tone(660, 0.06, 'triangle', 0.18, 520);
  }

  tackle() {
    this._tone(120, 0.12, 'sawtooth', 0.2, 60);
  }
}
