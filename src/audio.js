// Everything is synthesised, no samples. Off until the visitor asks for it.
const IDLE = 0.075; // engine volume while the car stands still
let ctx, master, engine, on = false, idling = true, speed = 0, target = 0, last = 0, quick = false;
function noise(sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; return s; }
function build() {
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0; const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
  const gain = ctx.createGain(), lp = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(); gain.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 2;
  const c = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; c[i] = Math.tanh(x * 2.6); } sh.curve = c;
  const osc = [['sawtooth', 1, 0.5], ['sawtooth', 1.007, 0.4], ['square', 0.5, 0.35], ['sine', 0.25, 0.5]].map(([type, r, g]) => { const o = ctx.createOscillator(), k = ctx.createGain(); o.type = type; k.gain.value = g; o.connect(k).connect(sh); o.start(); return { o, r }; });
  // the engine note is too low for a phone's speaker: a second band carries its overtones
  const mid = ctx.createBiquadFilter(), mg = ctx.createGain(); mid.type = 'bandpass'; mid.frequency.value = 700; mid.Q.value = 0.8; mg.gain.value = 3; sh.connect(mid).connect(mg).connect(gain);
  sh.connect(lp).connect(gain).connect(master); engine = { gain, lp, mid, mg, osc };
}
// An iPhone with its ring switch off mutes web pages unless they say they play media. Let go of it again when the sound is off.
const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not offered here */ } };
const level = () => (speed < 0.012 ? (idling ? IDLE : 0) : Math.max(idling ? IDLE : 0, 0.07 + speed * 0.3));
export const sound = {
  get on() { return on; }, get level() { return on ? speed : 0; },
  toggle() { if (!ctx) build(); on = !on; session(on ? 'playback' : 'auto'); ctx.resume(); if (on) { speed = 0.3; target = 1; quick = false; last = 0; } /* a short blip of the throttle: proof that it is on */ else { speed = target = 0; engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } master.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.08); return on; },
  drive(v) { target = Math.min(1, v); quick = false; },
  idle(v) { if (v === idling) return; idling = v; last = 0; if (on && engine) engine.gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.12); }, // the engine ticks over while the visitor is with the car
  rest() { target = 0; quick = true; }, // the drive is over: let go of the throttle fast, without a click
  tick(dt) {
    if (!on || !engine) return false; const heard = speed > 0.004 || target > 0.004; speed += (target - speed) * (1 - Math.exp(-dt * (target > speed ? 5 : quick ? 9 : 1.8))); target *= Math.exp(-dt * 6);
    if (ctx.currentTime - last < 0.03) return heard; last = ctx.currentTime; const f = 42 + speed * 165;
    for (const { o, r } of engine.osc) o.frequency.setTargetAtTime(f * r, last, 0.04); engine.lp.frequency.setTargetAtTime(240 + speed * 2200, last, 0.05); engine.mid.frequency.setTargetAtTime(700 + speed * 900, last, 0.05); engine.mg.gain.setTargetAtTime(3 - speed * 1.8, last, 0.05); engine.gain.gain.setTargetAtTime(level(), last, 0.09); return heard;
  },
  shift() {
    if (!on) return; quick = false; const t = ctx.currentTime;
    for (const [at, f, g] of [[0, 2600, 0.32], [0.09, 900, 0.5]]) { const n = noise(0.05), b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 3; k.gain.setValueAtTime(g, t + at); k.gain.exponentialRampToValueAtTime(0.001, t + at + 0.05); n.connect(b).connect(k).connect(master); n.start(t + at); }
    speed = Math.max(speed, 0.5); target = 0.35;
  },
  rev() {
    if (!on) return; quick = false; speed = 1; target = 1; const t = ctx.currentTime;
    for (let i = 0; i < 9; i++) { const at = 0.12 + Math.random() * 0.75, n = noise(0.04), b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = 'lowpass'; b.frequency.value = 700 + Math.random() * 1500; k.gain.setValueAtTime(0.5 * Math.random() + 0.25, t + at); k.gain.exponentialRampToValueAtTime(0.001, t + at + 0.06); n.connect(b).connect(k).connect(master); n.start(t + at); }
  },
  mute(h) { if (!ctx) return; if (h) { speed = target = 0; const g = engine.gain.gain; g.cancelScheduledValues(0); g.setValueAtTime(0, ctx.currentTime); ctx.suspend(); } else if (on) { last = 0; ctx.resume(); } },
};
