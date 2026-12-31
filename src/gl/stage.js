// Where things stand. The gear-lever room is the first stretch of the road: its right-hand wall is the mouth of the tunnel,
// so the car on show can drive out of the room without a cut. Room axes: x along the wall, z towards the visitor.
// World axes: the road runs along +z. room x -> world z, room z -> world -x.
import { clamp } from './core.js';

export const T0 = -84, T1 = 176; // tunnel ends
export const HALF = 6.2, SHOULDER = 2.7, TOP = 6.4, FLAT = 2.5; // tunnel section: an octagon cut off by the road
export const ROOM = { left: -22, mouth: 14, back: -4.6, front: 14, high: 11 };
export const HOME_X = 0.3, HOME_Z = 0.7, YAW = 57 * Math.PI / 180, TURN = -Math.PI / 2;
export const ZR = T0 - ROOM.mouth, ZH = ZR + HOME_X; // room origin and parked car, along the road

// The way out: heading eases from the parked angle to straight ahead, and the sideways drift is its integral,
// so the car always points exactly where it is going.
const N = 96, L = 9.5, PSI = YAW + TURN, X = new Float64Array(N + 1), ease = (t) => t * t * (3 - 2 * t);
const psi = (t) => PSI * (1 - ease(t));
for (let i = N - 1; i >= 0; i--) X[i] = X[i + 1] - Math.tan(psi((i + 0.5) / N)) * L / N;
export const X0 = X[0], PX = X0 + HOME_Z; // PX: world x of the room's z = 0

const out = { x: 0, yaw: 0, steer: 0 };
export function lane(z) {
  const t = clamp((z - ZH) / L), f = t * N, i = Math.min(N - 1, Math.floor(f));
  out.x = X[i] + (X[i + 1] - X[i]) * (f - i); out.yaw = psi(t);
  out.steer = -PSI * 6 * t * (1 - t) / L * 2.7 * 1.25; // wheelbase times curvature, a touch more so it reads
  return out;
}
export const TO_ROOM = `vec3 toRoom(vec3 w){return vec3(w.z-(${ZR.toFixed(4)}),w.y,${PX.toFixed(5)}-w.x);}`;
