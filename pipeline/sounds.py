"""Real engine recordings -> public/snd/<car>.mp3 and src/voices.js.   python -X utf8 pipeline/sounds.py [car ...]
Needs numpy and ffmpeg, and the recordings of SOURCES in assets-src/raw/snd/<name>.opus (see CREDITS in src/data.js for where they come from).
For each engine speed the script takes every moment of the recording near it, plays it at the rate that makes the note constant, and joins the
pieces into a loop where their waveforms agree. Nothing is synthesised. The page glides between the loops; the "rev" is left as recorded."""
import json, os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
SR = 32000; HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = HERE + '/assets-src/raw/snd/'; OUT = HERE + '/public/snd/'

# name: recording, start, length, lowest and highest note to look for, scale to the firing note, (second, note) the line is known to pass
SOURCES = {
    'r8': ('r8-ragazzon', 22.6, 2.6, 45, 420, 1, [(23.19, 333), (25.0, 52)]), 'huridle': ('hur-chip', .2, 2.6, 90, 108, 1 / 3, []), 'huracan': ('hur-chip', 2.7, 10.8, 45, 330, 1, [(4.4, 205), (5.2, 294), (6.4, 301), (8.0, 296), (11.6, 282)]),
    'm4idle': ('m4-comp', 2.6, 2.3, 50, 66, 1, []), 'm4': ('m4-comp', 6.6, 8.6, 60, 200, 2, [(6.8, 72), (9.5, 177), (10.0, 124), (13.7, 181), (14.0, 138)]), 'm3': ('m3-comp-fi', 29.4, 3.2, 55, 260, 1, []),
    'amgidle': ('amg-fi', 19.5, 4.0, 120, 140, 8 / 12, []), 'amg1': ('amg-fi', 29.4, 2.4, 110, 420, 1, [(30.2, 310), (30.6, 310), (31.5, 135)]), 'amg2': ('amg-fi', 38.2, 1.4, 110, 420, 1, [(38.36, 310), (39.41, 134)]),
    'amg3': ('amg-fi', 52.2, 1.1, 110, 420, 1, [(52.35, 306), (53.12, 138)]), 'amg4': ('amg-fi', 61.4, 1.1, 110, 420, 1, [(61.59, 303), (62.37, 130)]), 'amg5': ('amg-fi', 80.7, 1.8, 110, 420, 1, [(80.84, 301), (81.61, 177), (82.38, 138)]),
    'e63': ('e63-w213', 536.4, 4.2, 290, 500, 1, [(536.8, 312), (540.2, 464)]),
    'gt3idle': ('gt3-992-fi', 113.2, 2.0, 138, 156, .5, []), 'gt3blip': ('gt3-992-fi', 119.8, 2.4, 60, 260, 2, [(120.5, 185), (121.2, 95)]),
    'gt3rs': ('gt3rs-991', 123.0, 11, 60, 430, 1, [(124.6, 154), (125.9, 106), (128.2, 114), (128.45, 83), (130.08, 134), (130.7, 300), (131.7, 400), (132.2, 386), (132.4, 229), (133.3, 294)]),
    'sf90': ('sf90-nov', 149.6, 9.6, 62, 420, 1, []),
    'chiron1': ('chiron', 16.4, 9, 80, 240, 1, [(16.6, 88), (18.1, 90), (19.19, 214), (19.64, 150), (20.45, 189), (20.84, 171), (21.5, 200), (22.1, 224), (22.37, 186), (23.0, 205), (23.75, 224), (24.08, 183), (25.2, 190)]),
    'chiron2': ('chiron', 80.8, 1.95, 140, 230, 16 / 9, [(80.95, 153), (81.8, 182), (82.6, 211)]),
}
# car: lines of the spectrum up to the firing note (one every half turn of the crank), note at tick-over and at the red line, the uncut rev (source,
# from, to), cut: nothing below this share of the note is kept (wind), and the loops: note, half width of the band, where to take it from
CARS = {
    'audi-r8': dict(lines=5, idle=34, top=330, rev=('r8', 22.92, 24.9), loops=[(33, 1.1, [('huridle', .25, 2.7)]), (78, 1.25, [('huracan', 2.85, 3.9)]), (115, 1.22, [('huracan', 3.2, 5.1)]), *[(f, w, [('huracan', a, b) for a, b in ((3.2, 5.18), (5.45, 6.45), (6.75, 8.1), (8.4, 9), (10.2, 12.05), (12.4, 13.3))]) for f, w in ((160, 1.2), (215, 1.2), (285, 1.12))]]),
    'bmw-m4': dict(lines=6, idle=58, top=370, rev=('m3', 29.75, 32.4), loops=[(58, 1.12, [('m4idle', 2.75, 4.6)]), *[(f, w, [('m4', 6.7, 9.6), ('m4', 9.95, 13.8), ('m4', 14.05, 15.1)]) for f, w in ((155, 1.2), (205, 1.2), (265, 1.12), (330, 1.12))]]),
    'amg-gt': dict(lines=8, idle=76, top=465, rev=('amg1', 29.62, 31.65), loops=[(87, 1.12, [('amgidle', 19.6, 23.4)]), *[(f, w, [('amg1', 29.7, 31.7), ('amg2', 38.3, 39.5), ('amg3', 52.3, 53.2), ('amg4', 61.5, 62.4), ('amg5', 80.8, 82.4)]) for f, w in ((145, 1.2), (190, 1.2), (250, 1.15))], *[(f, w, [('e63', 536.65, 537.3), ('e63', 537.65, 539.65)]) for f, w in ((335, 1.12), (415, 1.12))]]),
    'porsche-gt3': dict(lines=6, idle=64, top=455, cut=.7, rev=('gt3blip', 119.98, 121.75), loops=[(73, 1.1, [('gt3idle', 113.3, 115.1)]), *[(f, w, [('gt3rs', 123.8, 128.25), ('gt3rs', 128.5, 132.25), ('gt3rs', 132.5, 133.9)]) for f, w in ((112, 1.15), (160, 1.3), (270, 1.18), (385, 1.1))]]),
    'ferrari-sf90': dict(lines=8, idle=67, top=490, rev=('sf90', 150.62, 152.5), loops=[(67, 1.08, [('sf90', 152.2, 153.2)]), (120, 1.12, [('sf90', 153.2, 154.4)]), *[(f, w, [('sf90', 154.3, 159.1)]) for f, w in ((180, 1.25), (280, 1.1), (335, 1.08))]]),
    'bugatti-chiron': dict(lines=16, idle=88, top=560, rev=('chiron1', 18.0, 19.95), loops=[(89, 1.06, [('chiron1', 16.5, 18.15)]), (130, 1.25, [('chiron1', 18.2, 19.1)]), (165, 1.12, [('chiron1', 19.4, 25.2)]), (208, 1.1, [('chiron1', 19.4, 25.2)]), (295, 1.1, [('chiron2', 80.95, 82.4)]), (340, 1.1, [('chiron2', 80.95, 82.4)])]),
}

def load(name, a, d):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), '-t', str(d), '-i', f'{RAW}{name}.opus', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(b, np.float32).astype(float); X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (35 / np.maximum(f, 1e-6)) ** 6) ** .5, len(x))  # rumble below the engine is cut
def ridge(x, lo, hi, hints, hop=.01, win=.09, jump=.05, smooth=10., second=.35, step=.006):
    """the brightest line of the spectrum between lo and hi, followed through time (Viterbi)"""
    n = int(win * SR); H = int(hop * SR); N = 16384; w = np.hanning(n); T = (len(x) - n) // H; grid = np.exp(np.arange(np.log(lo), np.log(hi), step)); G = len(grid); fr = np.fft.rfftfreq(N, 1 / SR); S = np.zeros((T, G))
    for t in range(T):
        m = 20 * np.log10(np.abs(np.fft.rfft(x[t * H:t * H + n] * w, N)) + 1e-6); a = np.interp(grid, fr, m); b = np.interp(grid * 2, fr, m); S[t] = np.maximum(a - a.max(), -40) + second * np.maximum(b - b.max(), -40)
    S /= S.std() + 1e-9
    for s, f in hints: t = min(T - 1, max(0, int((s - win / 2) / hop))); S[max(0, t - 3):t + 4] -= 6 * np.minimum(np.abs(np.log(grid / f)) / .05, 6)
    R = int(jump / step); cost = smooth * (np.arange(-R, R + 1) / R) ** 2 * .25; D = S[0].copy(); B = np.zeros((T, G), int)
    for t in range(1, T):
        P = np.full((2 * R + 1, G), -1e9)
        for k in range(-R, R + 1):
            if k >= 0: P[k + R, k:] = D[:G - k] - cost[k + R]
            else: P[k + R, :k] = D[-k:] - cost[k + R]
        b = P.argmax(0); B[t] = np.arange(G) - (b - R); D = P.max(0) + S[t]
    p = np.zeros(T, int); p[-1] = D.argmax()
    for t in range(T - 1, 0, -1): p[t - 1] = B[t, p[t]]
    k = np.hanning(9); return (np.arange(T) * H + n / 2) / SR, np.convolve(np.pad(grid[p], 4, 'edge'), k / k.sum(), 'valid')
def level(x, ms=160): n = min(int(SR * ms / 1000), max(8, len(x) // 2)); k = np.hanning(n); return np.sqrt(np.convolve(x ** 2, k, 'same') / np.convolve(np.ones(len(x)), k, 'same') + 1e-9)
def flat(x, T, a, b, f):
    """seconds a..b, resampled so that the engine note is f all the way, evened out in level"""
    i, j = int(a * SR), int(b * SR); ph = np.cumsum(np.interp(np.arange(i, j) / SR, *T)) / SR; X = np.fft.rfft(x[i:j]); n = j - i; y = np.fft.irfft(np.concatenate([X, np.zeros(2 * n - len(X) + 1)]), 4 * n) * 4
    v = np.interp(np.interp(np.arange(0, ph[-1], f / SR), ph, np.arange(n)) * 4, np.arange(4 * n), y); return v / level(v)
def spans(T, lo, hi, a, b, least=.1):
    ok = np.concatenate([[False], (T[1] >= lo) & (T[1] <= hi) & (T[0] >= a) & (T[0] <= b), [False]]); e = np.flatnonzero(np.diff(ok.astype(int))); return [(T[0][p], T[0][q - 1]) for p, q in zip(e[::2], e[1::2]) if T[0][q - 1] - T[0][p] >= least]
def weave(parts, secs, piece, lap):
    """pieces laid end to end where the waveforms agree, closed into a circle; also how well each join agrees (1 = perfectly)"""
    O = int(lap * SR); P = int(piece * SR); w = np.sin(np.linspace(0, np.pi / 2, O)) ** 2; parts = [p for p in parts if len(p) > O * 3]; n = int(np.argmax([len(p) for p in parts])); P = min(P, max(O * 2, int(len(parts[n]) * .6))); out = parts[n][:P].copy(); used = [(n, 0)]; q = []
    agree = lambda p, tail: np.correlate(p, tail, 'valid') / (np.sqrt(np.convolve(p ** 2, np.ones(O), 'valid') * (tail ** 2).sum()) + 1e-9)
    while len(out) < secs * SR + O:
        top = (-9, 0, 0, 0)
        for n, p in enumerate(parts):
            if len(p) <= P: continue
            c = agree(p[:len(p) - P + O - 1], out[-O:]); d = c.copy()
            for m, s in used[-6:]:
                if m == n: d[max(0, s - P // 3):s + P // 3] -= .25  # not the same moment over and over
            i = int(d.argmax()); top = max(top, (float(d[i]), float(c[i]), n, i))
        _, c, n, i = top; g = parts[n][i:i + P]; out[-O:] = out[-O:] * (1 - w) + g[:O] * w; out = np.concatenate([out, g[O:]]); used.append((n, i)); q.append(c)
    a = int(secs * SR * .82); c = agree(out[a:], out[:O]); L = a + int(c.argmax()); y = out[:L].copy(); y[:O] = out[L:L + O] * (1 - w) + out[:O] * w; return y, q + [float(c.max())]
def wobble(x, ms=25): n = int(SR * ms / 1000); return float((10 * np.log10(np.convolve(x ** 2, np.ones(n) / n, 'valid')[::n // 2] + 1e-9)).std())

def tune(y, f, lines):
    """the note the loop really has: the one that puts its ten strongest lines nearest to whole numbers, within 2%"""
    z = np.tile(y, 4); W = 20 * np.log10(np.abs(np.fft.rfft(z * np.hanning(len(z)))) + 1e-6); u = np.fft.rfftfreq(len(z), 1 / SR) * lines / f; n = int(.4 / u[1]); W -= np.convolve(W, np.ones(6 * n) / (6 * n), 'same')
    pk = sorted(((W[i], u[i]) for i in range(int(1.6 / u[1]), int((2.3 * lines + 1) / u[1])) if W[i] == W[i - n:i + n + 1].max()), reverse=True)[:10]; v, q = np.array(pk).T; m = np.arange(.98, 1.0201, .001)
    return f * m[int(np.argmax([(v * np.exp(-((q / k - np.round(q / k)) / .08) ** 2)).sum() * (1 - 4 * abs(k - 1)) for k in m]))]
def whole(y, step=320):
    """stretched by a hair (0.3% at most) to a length that is a whole number of samples at 32, 44.1 and 48 kHz: no click where the loop closes"""
    n = round(len(y) / step) * step; Y = np.fft.rfft(y); Z = np.zeros(n // 2 + 1, complex); m = min(len(Y), len(Z)) - 1; Z[:m] = Y[:m]; return np.fft.irfft(Z, n) * n / len(y)

def voice(car):
    c = CARS[car]; src = {}; say = [car]
    for n in {c['rev'][0], *(s for _, _, w in c['loops'] for s, _, _ in w)}: f, a, d, lo, hi, k, h = SOURCES[n]; x = load(f, a, d); t, v = ridge(x, lo, hi, [(s - a, q) for s, q in h]); src[n] = (x, (t, v * k), a)
    pad = int(.09 * SR); gap = np.zeros(int(.12 * SR)); n, a, b = c['rev']; x, _, o = src[n]; r = x[int((a - o) * SR):][:int((b - a) * 100) * 320].copy(); i, j = int(.015 * SR), int(.25 * SR); r[:i] *= np.linspace(0, 1, i); r[-j:] *= np.linspace(1, 0, j) ** 1.5; r *= 10 ** (-13.5 / 20) / level(r, 300).max()
    out = [gap, r, gap]; pos = sum(map(len, out)); meta = dict(idle=c['idle'], top=c['top'], rev=[round(len(gap) / SR, 4), round(len(r) / SR, 4)], loops=[])
    for f, w, where in c['loops']:
        parts = []
        for n, a, b in where: x, T, o = src[n]; parts += [flat(x, T, p, q, f) for p, q in spans(T, f / w, f * w, a - o, b - o)]
        best = None
        for piece, lap in ((.5, .05), (.5, .03), (.34, .05), (.34, .03), (.24, .03), (.17, .05), (.17, .03)):
            try: y, q = weave(parts, 1.5, piece, lap)
            except ValueError: continue
            s = wobble(y) + max(0, .5 - min(q)) * 2 + (.15 if piece < .2 else 0)
            if best is None or s < best[0]: best = (s, y, q)
        if best is None: raise SystemExit(f'{car}: nothing usable near {f} Hz ({sum(map(len, parts)) / SR:.2f}s)')
        _, y, q = best; say.append(f'  {f:>4} Hz  from {sum(map(len, parts)) / SR:4.1f}s  joins worst {min(q):.2f} mean {np.mean(q):.2f}  wobble {wobble(y):.2f} dB, recording {np.mean([wobble(p) for p in parts]):.2f}')
        n = len(y); y = whole(y); Y = np.fft.rfft(y); Y /= (1 + (c.get('cut', .01) * f / np.maximum(np.fft.rfftfreq(len(y), 1 / SR), 1e-6)) ** 8) ** .5; y = np.fft.irfft(Y, len(y)); f = round(tune(y, f * n / len(y), c['lines']), 1); say[-1] += f'  note {f}'; y = y * 10 ** (-17 / 20) / np.sqrt((y ** 2).mean()); z = np.concatenate([y[-pad:], y, y[:pad]]); out += [z, gap]; meta['loops'].append([f, round((pos + pad) / SR, 5), round(len(y) / SR, 5)]); pos += len(z) + len(gap)  # some of itself on both sides: decoders shift mp3 a little
    s = np.concatenate(out); s = np.where(np.abs(s) > .8, np.sign(s) * (.8 + .19 * np.tanh((np.abs(s) - .8) / .19)), s); os.makedirs(OUT, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', f'{OUT}{car}.mp3'], input=s.astype(np.float32).tobytes(), check=True)
    say.append(f'  rev {meta["rev"][1]}s, file {len(s) / SR:.1f}s, {os.path.getsize(f"{OUT}{car}.mp3") // 1024} KB'); return car, meta, '\n'.join(say)

if __name__ == '__main__':
    todo = [a for a in sys.argv[1:] if a in CARS] or list(CARS); table = HERE + '/src/voices.js'; old = {}
    if os.path.exists(table): old = json.loads('{' + open(table, encoding='utf-8').read().split('VOICES = {')[1].split('\n};')[0].rstrip().rstrip(',') + '}')
    with ProcessPoolExecutor(3) as ex:
        for car, meta, text in ex.map(voice, todo): old[car] = meta; print(text)
    rows = ',\n'.join(f'  "{c}": {json.dumps(old[c])}' for c in CARS if c in old)
    open(table, 'w', encoding='utf-8', newline='\r\n').write('// Written by pipeline/sounds.py. idle, top: the engine note (Hz) at tick-over and at the red line. rev: start and length (s) of the uncut rev\n// in the file. loops: note (Hz), start, length (s).\nexport const VOICES = {\n' + rows + ',\n};\n')
