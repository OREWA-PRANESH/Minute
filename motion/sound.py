"""Music, hits and the films' own sound for the ad. Everything is placed from edit.json, so it always fits the picture."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

root = Path(__file__).resolve().parent.parent
work = root / '.tmp/ad'
E = json.loads((root / 'motion/edit.json').read_text(encoding='utf8'))
SR, L = 48000, E['length']
N = int(L * SR)
rng = np.random.default_rng(7)
BEAT = 60 / E['bpm']

def filt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x, axis=0)
def t_(d): return np.arange(int(d * SR)) / SR
def noise(d): return rng.standard_normal(int(d * SR))
def bus(): return np.zeros((N, 2))
def put(b, x, at, gain=1.0, pan=0.0):
    if x.ndim == 1: x = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * 1.2
    i = int(round(at * SR)); a = max(0, -i); n = min(len(x) - a, N - max(i, 0))
    if n > 0: b[max(i, 0):max(i, 0) + n] += x[a:a + n] * gain
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def saw(f, d, det=0.0): p = (t_(d) * f * (1 + det) + rng.random()) % 1; return 2 * p - 1
def fade(x, a=.003, r=.01):
    a, r = int(a * SR), int(r * SR); x = x.copy(); s = (slice(None),) + (None,) * (x.ndim - 1)
    x[:a] *= np.linspace(0, 1, a)[s]; x[-r:] *= np.linspace(1, 0, r)[s]; return x

# ---------- Instruments ----------
def kick():
    t = t_(.38); return np.tanh((np.sin(2 * np.pi * (46 * t + 118 / 34 * (1 - np.exp(-34 * t)))) * np.exp(-t * 9) + filt(noise(.38), 'highpass', 2500) * np.exp(-t * 260) * .25) * 1.7)
def clap():
    t = t_(.3); n = filt(noise(.3), 'bandpass', [900, 5200]); e = sum(np.where(t >= d, np.exp(-(t - d) * 90), 0) for d in (0, .011, .023)) * .5 + np.exp(-t * 17) * .55
    return n * e
def hat(open_=False):
    d = .22 if open_ else .06; t = t_(d); return filt(noise(d), 'highpass', 7800) * np.exp(-t * (16 if open_ else 75))
def bass(m, d):
    t = t_(d); f = hz(m); x = np.tanh((saw(f, d) * .55 + np.sin(2 * np.pi * f * t) * .9) * 1.4)
    return fade(filt(x, 'lowpass', 620) * np.minimum(1, np.exp(-(t - d * .55) * 14)), .004, .02)
def stab(notes, d, bright):
    t = t_(d); out = np.zeros((len(t), 2))
    for m in notes:
        for det, pan in ((-.0045, -.7), (.0045, .7), (0, 0)):
            x = saw(hz(m), d, det); out += np.stack([x * (1 - pan) / 2, x * (1 + pan) / 2], 1)
    out = filt(out, 'lowpass', bright) * np.exp(-t * 5.2)[:, None]
    return fade(out / len(notes), .003, .04)
def pluck(m, d=.5):
    t = t_(d); f = hz(m); return fade((np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 14) + .12 * np.sin(2 * np.pi * 3.01 * f * t) * np.exp(-t * 30)) * np.exp(-t * 8), .002, .04)

# ---------- Hits ----------
def slam(k=0):
    t = t_(.7); body = np.sin(2 * np.pi * (52 * (1 + .03 * k) * t + 2.2 * (1 - np.exp(-26 * t)))) * np.exp(-t * 7.5)
    return np.tanh((body + filt(noise(.7), 'lowpass', 1500) * np.exp(-t * 60) * .9 + filt(noise(.7), 'highpass', 3000) * np.exp(-t * 300) * .5) * 1.8)
def whoosh(d, up=True):
    t = t_(d) / d; n = noise(d); out = np.zeros(len(t)); edges = [250, 600, 1300, 2600, 5200, 9500]
    for i in range(5):
        c = (i + .5) / 5; p = t if up else 1 - t; out += filt(n, 'bandpass', [edges[i], edges[i + 1]]) * np.exp(-((p - c) * 3.4) ** 2)
    return fade(out * np.sin(np.pi * t) ** 1.3, .01, .02)
def pop(k=0):
    out = np.zeros(int(.55 * SR))
    for m, o, g in ((74, 0, .6), (81, .07, .8)): x = pluck(m + k, .4) * g; a = int(o * SR); out[a:a + len(x)] += x
    return out
def click(k=0):
    t = t_(.09); return (filt(noise(.09), 'bandpass', [1400 * (1 + .04 * k), 5200]) * np.exp(-t * 120) + np.sin(2 * np.pi * 190 * (1 + .03 * k) * t) * np.exp(-t * 60) * .8)
def riser(d):
    t = t_(d); p = t / d; n = noise(d); return fade((filt(n, 'bandpass', [500, 2400]) * (1 - p) + filt(n, 'highpass', 2600) * p) * p ** 2.4, .02, .006)

# ---------- The films' own sound ----------
def film(src, at, d):
    f = work / E['films'][src]
    raw = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(at), '-t', str(d), '-i', str(f), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)

films, music, drums, low, hits, room = bus(), bus(), bus(), bus(), bus(), bus()
for i, c in enumerate(E['clips']):
    run = c.get('run', c['to'] - c['from']); stop = run < c['to'] - c['from']
    x = film(c['film'], c.get('soundIn', c['in']), run + .22)
    n = int(run * SR); rms = np.sqrt(np.mean(filt(x[:n], 'bandpass', [250, 4000]) ** 2)) + 1e-6
    x *= min(6, .075 / rms) * c.get('sound', 1)
    if stop:  # the sound runs down like a tape when the film is paused
        m = int(.17 * SR); pos = n + np.cumsum(np.linspace(1, 0, m)); pos = np.minimum(pos, len(x) - 2); j = pos.astype(int); tail = x[j] * np.linspace(1, .2, m)[:, None]
        x = np.concatenate([x[:n], tail]); put(films, fade(x, .004, .01), c['from']); put(hits, slam(i), c['from'] + run, .62)
    else: put(films, fade(x[:n], .01, .03), c['from'])

G0, G1 = E['music']  # the groove
chords = [[53, 60, 65, 68, 72], [49, 61, 65, 68, 72], [56, 60, 63, 68, 75], [51, 58, 63, 67, 70]]  # Fm, Db, Ab, Eb
roots = [29, 25, 32, 27]
beats = int(round((G1 - G0) / BEAT)); K, C = kick(), clap()
for b in range(beats):
    at = G0 + b * BEAT; bar = b // 4; last = b >= beats - 2
    put(drums, K, at, .8)
    if b % 2: put(drums, C, at, .34); put(room, C, at, .12)
    for s in range(4): put(drums, hat(s == 2), at + s * BEAT / 4 + (.012 if s % 2 else 0), (.085, .05, .13, .055)[s] * rng.uniform(.85, 1.1), .25 if s % 2 else -.15)
    r = roots[bar % 4] + 12
    for s, o in ((1, 0), (2, 0), (3, 12)): put(low, bass(r + o, BEAT / 4 * .95), at + s * BEAT / 4, .30)
    if b % 4 == 0:
        for off, g in ((0, 1), (.75, .75), (1.5, .85), (2.5, .7), (3.25, .6)):
            if at + off * BEAT < G1: put(music, stab(chords[bar % 4], .55, 1500 + 500 * bar), at + off * BEAT, .30 * g)
    tune = [(0, 84), (.5, 82), (1, 80), (2.5, 77), (3, 80)] if bar % 2 == 0 else [(0, 79), (.75, 80), (1.5, 82), (3, 75)]
    if b % 4 == 0 and bar >= 1:
        for off, m in tune:
            if at + off * BEAT < G1: put(music, pluck(m), at + off * BEAT, .13, .2); put(room, pluck(m), at + off * BEAT, .07)
# Under the pump of the kick
duck = np.ones(N)
for b in range(beats): i = int((G0 + b * BEAT) * SR); n = int(.24 * SR); duck[i:i + n] = np.minimum(duck[i:i + n], np.linspace(.35, 1, n))
music *= duck[:, None]; low *= duck[:, None]

for h in E['hits']:
    at, kind, k = h['t'], h['what'], h.get('k', 0)
    if kind == 'riser': put(hits, riser(h['d']), at, .30)
    elif kind == 'whoosh': put(hits, whoosh(h['d'], h.get('up', True)), at - h['d'] * .5, .42)
    elif kind == 'slam': put(hits, slam(k), at, .75)
    elif kind == 'pop': put(hits, pop(k), at, .34); put(room, pop(k), at, .16)
    elif kind == 'key': put(hits, click(k), at, .62)
    elif kind == 'save':
        for i, m in enumerate((80, 84, 87)): put(hits, pluck(m, .6), at + i * .055, .2, (i - 1) * .4); put(room, pluck(m, .6), at + i * .055, .14)
    elif kind == 'tick':
        for i, m in enumerate((77, 84)): put(hits, pluck(m, .4), at + i * .07, .22)
    elif kind == 'end':
        d = L - at; t = t_(d)
        for i, m in enumerate((41, 53, 60, 65, 68, 72, 79)): put(music, fade((np.sin(2 * np.pi * hz(m) * t) + .3 * np.sin(4 * np.pi * hz(m) * t) * np.exp(-t * 3)) * np.exp(-t * .95) * np.minimum(1, t * 60), .004, .5), at, .075, (i - 3) * .22); put(room, pluck(m + 12, .8), at + i * .03, .10)

# One shared room
rt = t_(1.5); ir = np.stack([filt(noise(1.5), 'bandpass', [300, 6500]) * np.exp(-rt * 4.6) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
send = room + music * .22 + hits * .10
wet = np.stack([fftconvolve(send[:, c], ir[:, c])[:N] for c in range(2)], 1)
# The films step back while the music plays, but voices stay
level = np.ones(N); a, z = int(G0 * SR), int(G1 * SR); level[a:z] = E.get('underMusic', .8); level[z:] = 0
films = filt(films, 'highpass', 90) * level[:, None]
voice = np.zeros(N)
for c in E['clips']:
    if 'voice' in c and c['from'] >= G0 - .01:
        for s, e in c['voice']: voice[int(s * SR):int(e * SR)] = 1
w = int(.09 * SR); voice = np.convolve(voice, np.ones(w) / w, 'same')
lead = np.where(np.arange(N) < z, 3.3, 1.0)  # the tune against the drums; the closing chord is already loud enough
mix = films * 1.25 + filt(music, 'highpass', 120) * (1 - .4 * voice)[:, None] * lead[:, None] + drums * .6 * (1 - .25 * voice)[:, None] + low * .72 + filt(hits, 'highpass', 32) + filt(wet, 'highpass', 200) * .55
if '--levels' in sys.argv:
    db = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
    for a, z in ((0, 1.5), (2.5, 3.2), (6, 7), (7.1, 9), (10.2, 12), (13, 14), (16, 17), (18, 20)):
        q = slice(int(a * SR), int(z * SR)); print(f'{a:5}-{z:<5}', *(f'{n} {db(b[q]):6.1f}' for n, b in (('films', films), ('music', music * 3.3), ('drums', drums * .6), ('bass', low * .72), ('hits', hits), ('room', wet * .55))))
mix = np.tanh(mix * 1.15) / 1.15
mix[-int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR))[:, None] ** 1.5
wavfile.write(work / 'raw.wav', SR, (mix / max(1, np.abs(mix).max() / .97) * 32767).astype(np.int16))
norm = f'loudnorm=I=-14:TP=-1.5:LRA=11'
p = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-i', str(work / 'raw.wav'), '-af', norm + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
m = json.loads(p[p.rindex('{'):p.rindex('}') + 1])
subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', str(work / 'raw.wav'), '-af', f"{norm}:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}", '-ar', str(SR), '-t', str(L), str(work / 'sound.wav')], check=True)
print('sound.wav written,', L, 's')
