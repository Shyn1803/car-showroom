// Every car speaks with its own recording (see CREDITS and pipeline/sounds.py): one loop for each engine speed, mixed by the revs, and one
// uncut rev. Nothing is downloaded until the visitor asks for sound.
import { VOICES } from './voices.js';
const RISE = [2.6, 1.35, 0.85, 0.6, 0.45, 0.36]; // how fast the revs climb in each gear
const bank = new Map(), clamp = (x) => Math.min(1, Math.max(0, x));
let ctx, master, engine, duck, tone, voice = null, clip = null, id = null, on = false, idling = true, speed = 0, target = 0, last = 0, quick = false, gear = 0, cut = 0, failed = () => {}, wake = () => {};
function noise(sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; return s; }
function build() {
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  engine = ctx.createGain(); engine.gain.value = 0; duck = ctx.createGain(); tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.3; tone.frequency.value = 9000; duck.connect(tone).connect(engine).connect(master);
}
const load = (car) => { if (!bank.has(car)) bank.set(car, fetch(`${import.meta.env.BASE_URL}snd/${car}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { bank.delete(car); throw e; })); return bank.get(car); };
const ramp = (g, v, tc) => g.setTargetAtTime(v, ctx.currentTime, tc);
function hush(v, tc = 0.06) { if (!v) return; ramp(v.gain.gain, 0, tc); for (const s of v.src) s.stop(ctx.currentTime + tc * 6); }
function seat(car, buffer) { // the loops of this car take over from those of the last one
  const gain = ctx.createGain(), V = VOICES[car]; gain.gain.value = 0; gain.connect(duck); hush(voice);
  const src = [], mix = V.loops.map(([, at, len]) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = at; s.loopEnd = at + len; g.gain.value = 0; s.connect(g).connect(gain); s.start(0, at + Math.random() * len); src.push(s); return g; });
  voice = { car, V, buffer, gain, src, mix }; ramp(gain.gain, 1, 0.05); last = 0; revs();
}
function revs() { // which loops are heard, and how fast they run
  const { V, src, mix } = voice, t = ctx.currentTime, f = V.idle + (V.top - V.idle) * clamp(speed); let k = 0; while (k < V.loops.length - 2 && f > V.loops[k + 1][0]) k++;
  const a = V.loops[k][0], b = V.loops[k + 1][0], x = clamp(Math.log(f / a) / Math.log(b / a)) * Math.PI / 2;
  mix.forEach((g, i) => { g.gain.setTargetAtTime(i === k ? Math.cos(x) : i === k + 1 ? Math.sin(x) : 0, t, 0.03); src[i].playbackRate.setTargetAtTime(f / V.loops[i][0], t, 0.03); });
}
function blip() { // the recording itself, as it was: the throttle opened once and let go
  if (!voice) return; const [at, len] = voice.V.rev, t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(); hush(clip, 0.03);
  s.buffer = voice.buffer; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02); g.gain.setValueAtTime(1, t + len - 0.35); g.gain.linearRampToValueAtTime(0, t + len); s.connect(g).connect(master); s.start(t, at, len);
  const mine = clip = { gain: g, src: [s] }; s.onended = () => { if (clip === mine) clip = null; };
  duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0, t, 0.02); duck.gain.setTargetAtTime(1, t + len - 0.4, 0.12); speed = target = 1; quick = false; gear = 0; wake(); // the page may be asleep by the time a recording has arrived
}
function lift() { if (!clip) return; hush(clip, 0.05); clip = null; duck.gain.cancelScheduledValues(ctx.currentTime); ramp(duck.gain, 1, 0.05); } // the rev is cut short
function speak(roar) { // fetch the car's voice, then let it answer
  const car = id; if (!on || !car) return; if (voice?.car === car) { if (roar) blip(); return; }
  load(car).then((b) => { if (!on || id !== car) return; if (voice?.car !== car) seat(car, b); if (roar) blip(); for (const other of Object.keys(VOICES)) load(other).catch(() => {}); }, () => { if (on && id === car && !voice) { sound.toggle(); failed(); } });
}
// An iPhone with its ring switch off mutes web pages unless they say they play media. Let go of it again when the sound is off.
const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not offered here */ } };
const level = () => { const idle = idling ? 0.34 : 0; return speed < 0.012 ? idle : Math.max(idle, 0.3 + speed * 0.6) * (cut > 0 ? 0.4 : 1); };
export const sound = {
  get on() { return on; }, get level() { return on ? speed : 0; }, get voice() { return on && voice ? voice.car : null; }, set onfail(f) { failed = f; }, set onwake(f) { wake = f; },
  car(v) { id = v; },
  toggle() {
    if (!ctx) build(); on = !on; session(on ? 'playback' : 'auto'); ctx.resume(); ramp(master.gain, on ? 0.8 : 0, 0.08);
    if (on) { speed = target = 0; last = 0; ramp(engine.gain, level(), 0.1); speak(true); } else { speed = target = 0; lift(); ramp(engine.gain, 0, 0.05); } return on;
  },
  drive(v) { target = clamp(v); quick = false; if (target > 0.35) lift(); },
  idle(v) { if (v === idling) return; idling = v; last = 0; if (on && ctx) ramp(engine.gain, level(), 0.12); }, // the engine ticks over while the visitor is with the car
  rest() { target = 0; quick = true; if (ctx) lift(); }, // the drive is over: let go of the throttle fast, without a click
  tick(dt) {
    if (!on || !voice) return false; const heard = speed > 0.004 || target > 0.004; cut -= dt;
    if (target > speed) { if (cut <= 0) speed = Math.min(target, speed + RISE[gear] * dt); } else speed += (target - speed) * (1 - Math.exp(-dt * (quick ? 9 : 1.8)));
    if (!clip && gear < RISE.length - 1 && speed > 0.93 && target > 0.93) { gear++; speed *= 0.7; cut = 0.1; last = 0; } else if (speed < 0.3) gear = 0; // next gear: the revs drop and climb again
    const open = target > speed - 0.02 || speed < 0.05; target *= Math.exp(-dt * 6);
    if (ctx.currentTime - last < 0.03) return heard; last = ctx.currentTime; revs(); tone.frequency.setTargetAtTime(open ? 9000 : 1500 + speed * 2500, last, 0.08); engine.gain.setTargetAtTime(level(), last, cut > 0 ? 0.02 : 0.07); return heard;
  },
  shift() {
    if (!on) return; const t = ctx.currentTime; lift();
    for (const [at, f, g] of [[0, 2600, 0.2], [0.09, 900, 0.3]]) { const n = noise(0.05), b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 3; k.gain.setValueAtTime(g, t + at); k.gain.exponentialRampToValueAtTime(0.001, t + at + 0.05); n.connect(b).connect(k).connect(master); n.start(t + at); }
    speak(true);
  },
  rev() { if (on) speak(true); },
  mute(h) { if (!ctx) return; if (h) { speed = target = 0; lift(); engine.gain.cancelScheduledValues(0); engine.gain.setValueAtTime(0, ctx.currentTime); ctx.suspend(); } else if (on) { last = 0; ctx.resume(); ramp(engine.gain, level(), 0.1); } },
};
