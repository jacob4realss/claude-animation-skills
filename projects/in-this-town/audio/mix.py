"""Score + sound design for "In This Town", all synthesized here (original), placed on the measured timeline.
Writes audio/bed.wav (music + SFX, ducked under the voice). Run from the project folder:
    ../../kit/.venv/bin/python audio/mix.py
"""
import json
import numpy as np, soundfile as sf
from scipy import signal

SR = 44100
TL = json.load(open('audio/timeline.json'))
T = TL['T']; CUT = {c['id']: c for c in TL['cuts']}; HU = {h['n']: h for h in TL['huss']}
DUR = 40.0
N = int(DUR * SR)
rng = np.random.default_rng(11)
tt = lambda n: np.arange(n) / SR

def place(buf, x, at, g=1.0):
    i = int(round(at * SR))
    if i >= len(buf): return
    if i < 0: x = x[-i:]; i = 0
    j = min(len(buf), i + len(x)); buf[i:j] += x[:j - i] * g
def bp(x, lo, hi, o=2): b, a = signal.butter(o, [lo / (SR / 2), min(hi / (SR / 2), .99)], 'band'); return signal.lfilter(b, a, x)
def lp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'low'); return signal.lfilter(b, a, x)
def hp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def noise(d): return rng.standard_normal(int(d * SR))
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def env(n, a=.005, r=.05):
    t = tt(n); d = n / SR; return np.minimum(1, t / max(a, 1e-4)) * np.minimum(1, (d - t) / max(r, 1e-4))
def sweep(f0, f1, d, shape='exp'):
    n = int(d * SR); k = np.linspace(0, 1, n); f = f0 * (f1 / f0) ** k if shape == 'exp' else f0 + (f1 - f0) * k
    return np.sin(2 * np.pi * np.cumsum(f) / SR)

# ---------------- instruments ----------------
def marimba(m, d=.5, g=1.0):
    n = int(d * SR); t = tt(n); f = midi(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 9) + .3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 30) + .12 * np.sin(2 * np.pi * f * 9.9 * t) * np.exp(-t * 60)
    return x * np.minimum(1, t / .002) * g
def pizz(m, d=.4, g=1.0):
    n = int(d * SR); t = tt(n); f = midi(m)
    x = sum(np.sin(2 * np.pi * f * h * t) / h ** 1.3 * np.exp(-t * (7 + h * 3)) for h in range(1, 7))
    return lp(x, 2200) * np.minimum(1, t / .003) * g * .8
def glock(m, d=1.0, g=1.0):
    n = int(d * SR); t = tt(n); f = midi(m)
    x = np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 6) + .15 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 12)
    return x * np.exp(-t * 3.5) * np.minimum(1, t / .002) * .5 * g
def brass(ms, d, g=1.0):
    n = int(d * SR); t = tt(n); x = np.zeros(n)
    for m in ms:
        for dt in (-.003, .003):
            ph = np.cumsum(midi(m) * (1 + dt) * (1 + .004 * np.sin(2 * np.pi * 5.5 * t))) / SR; x += 2 * (ph % 1) - 1
    cut = 600 + 2200 * np.minimum(1, t / .08) * np.exp(-t * 1.2)
    y = np.zeros(n); s = 0.0
    a = 1 - np.exp(-2 * np.pi * cut / SR)
    xs = x / (len(ms) * 2)
    for i in range(n): s += a[i] * (xs[i] - s); y[i] = s
    return y * np.minimum(1, t / .03) * np.minimum(1, (d - t) / .12) * g
def pad(ms, d, g=1.0, cut=1400):
    n = int(d * SR); t = tt(n); x = np.zeros(n)
    for m in ms:
        for dt in (-.004, 0, .005):
            ph = np.cumsum(midi(m) * (1 + dt)) / SR; x += 2 * (ph % 1) - 1
    return lp(x / (len(ms) * 3), cut) * np.minimum(1, t / .4) * np.minimum(1, (d - t) / .4) * g
def kick(g=1.0):
    n = int(.35 * SR); t = tt(n); f = 50 * (1 + 2.5 * np.exp(-t * 35))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * g
def hat(g=1.0): n = int(.05 * SR); t = tt(n); return hp(noise(.05), 7500) * np.exp(-t * 80) * .3 * g
def snare(g=1.0):
    n = int(.2 * SR); t = tt(n); return (bp(noise(.2), 1500, 7000) * np.exp(-t * 25) * .6 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .4) * g
def clap(g=1.0):
    n = int(.2 * SR); t = tt(n); e = sum(np.exp(-np.maximum(0, t - k * .011) * 60) * (t >= k * .011) for k in range(3))
    return bp(noise(.2), 1000, 5000) * e * .5 * g
def timpani(m, g=1.0):
    n = int(1.4 * SR); t = tt(n); f = midi(m)
    return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t * 3)) * np.exp(-t * 2.5) * np.minimum(1, t / .004) * g * .8

# ---------------- sfx ----------------
def flap(g=1.0):   # a slipper slapping the ground
    n = int(.09 * SR); t = tt(n); return (bp(noise(.09), 600, 3500) * np.exp(-t * 70) + np.sin(2 * np.pi * 140 * t) * np.exp(-t * 50) * .5) * g
def step(g=1.0):
    n = int(.12 * SR); t = tt(n); return (lp(noise(.12), 900) * np.exp(-t * 45) * .8 + np.sin(2 * np.pi * 90 * t) * np.exp(-t * 40) * .6) * g
def squeak(g=1.0, f0=2300):
    d = .11; n = int(d * SR); t = tt(n); f = f0 * (1 + .35 * t / d) * (1 + .05 * np.sin(2 * np.pi * 70 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) ** 1.5 * .35 * g
def thud(g=1.0, f0=70, d=.35):
    n = int(d * SR); t = tt(n); f = f0 * (1 + 1.5 * np.exp(-t * 30))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11) + lp(noise(d), 700) * np.exp(-t * 35) * .5) * g
def whumpf(g=1.0):  # landing on the big mat
    n = int(.6 * SR); t = tt(n)
    return (lp(noise(.6), 500) * np.exp(-t * 9) * 1.2 + np.sin(2 * np.pi * np.cumsum(45 * (1 + np.exp(-t * 20))) / SR) * np.exp(-t * 7)) * g
def whoosh(d=.4, g=1.0, up=True):
    n = int(d * SR); t = tt(n); x = noise(d); k = np.linspace(0, 1, n) if up else np.linspace(1, 0, n)
    return (bp(x, 300, 1400) * (1 - k) + bp(x, 1500, 6000) * k) * np.sin(np.pi * t / d) ** 1.5 * 1.2 * g
def ding(g=1.0):
    n = int(2.2 * SR); t = tt(n); f = midi(88)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dcy) for r, a, dcy in [(1, 1, 1.6), (2.0, .5, 2.4), (2.76, .35, 3.5), (5.4, .2, 6), (8.9, .1, 9)])
    return x * np.minimum(1, t / .001) * .5 * g
def sparkle(g=1.0):
    out = np.zeros(int(1.2 * SR))
    for k, m in enumerate([84, 88, 91, 96, 100]): place(out, glock(m, .8, .5), k * .055)
    return out * g
def rocket(d, g=1.0):
    n = int(d * SR); t = tt(n)
    x = lp(noise(d), 1800) * (1 + .6 * np.sin(2 * np.pi * 23 * t)) + bp(noise(d), 2000, 6000) * .25 * (rng.random(n) > .985) * 8
    return x * np.minimum(1, t / .12) * np.minimum(1, (d - t) / .05) * .5 * g
def beep(f=1800, d=.09, g=1.0): n = int(d * SR); t = tt(n); return np.sin(2 * np.pi * f * t) * env(n, .003, .02) * .3 * g
def cricket(d, g=1.0):
    out = np.zeros(int(d * SR))
    for k in range(int(d / .45)):
        for q in range(3):
            n = int(.018 * SR); tq = tt(n); place(out, np.sin(2 * np.pi * 4700 * tq) * np.sin(np.pi * tq / .018) * .25, k * .45 + q * .03)
    return out * g
def bonk(g=1.0):
    n = int(.5 * SR); t = tt(n)
    wood = np.sin(2 * np.pi * 820 * t) * np.exp(-t * 40) + np.sin(2 * np.pi * 1640 * t) * np.exp(-t * 60) * .4
    boing = np.sin(2 * np.pi * np.cumsum(320 * np.exp(-t * 3) + 110) / SR) * np.exp(-t * 5) * .6 * (1 + .3 * np.sin(2 * np.pi * 18 * t))
    return (wood + boing) * np.minimum(1, t / .001) * g
def murmur(d, g=1.0):
    n = int(d * SR); t = tt(n); x = bp(noise(d), 250, 1600)
    e = 1 + .3 * np.sin(2 * np.pi * .7 * t) + .2 * np.sin(2 * np.pi * 1.9 * t + 1)
    return x * e * np.minimum(1, t / .5) * np.minimum(1, (d - t) / .3) * .12 * g
def laughter(d, g=1.0):  # many soft "ha" pulses from a crowd
    out = np.zeros(int(d * SR))
    for v in range(7):
        f0 = 160 + v * 35; rate = 5.2 + v * .4; ph = rng.random() * .2
        for k in range(int(d * rate)):
            at = ph + k / rate + rng.random() * .03; n = int(.11 * SR); tq = tt(n)
            voice = sum(np.sin(2 * np.pi * f0 * h * tq) / h for h in range(1, 6)) + .3 * noise(.11)
            place(out, bp(voice, 300, 2500) * np.sin(np.pi * tq / .11) ** 2 * .08 * (1 - at / d * .5), at)
    return out * g

music, sfx, amb = np.zeros(N), np.zeros(N), np.zeros(N)

# ---------------- score: bouncy toy groove in F, 110 bpm ----------------
BPM = 110; BEAT = 60 / BPM; BAR = 4 * BEAT
CH = [[53, 57, 60], [50, 53, 57], [46, 50, 53], [48, 52, 55]]   # F  Dm  Bb  C
ROOT = [41, 38, 34, 36]
MEL = [72, None, 69, 72, 74, None, 72, 69, 67, None, 65, 67, 69, None, None, None]
def groove(t0, t1, g=1.0, drums=0.0, mel=True, bass=True, stabs=True):
    t = t0; b = 0
    while t < t1 - 1e-3:
        c = (b // 4) % 4; beat = b % 4
        if bass and beat in (0, 2): place(music, pizz(ROOT[c] + (7 if beat == 2 else 0), .4, .55 * g), t)
        if stabs: place(music, sum(marimba(m + 12, .3, .22 * g) for m in CH[c]), t + BEAT / 2)
        if mel and beat % 1 == 0:
            for h in range(2):
                m = MEL[((b % 8) * 2 + h) % 16]
                if m is not None and t + h * BEAT / 2 < t1: place(music, glock(m + 12, .6, .16 * g), t + h * BEAT / 2)
        if drums > 0:
            for h in range(2): place(music, hat(.7 * drums * g), t + h * BEAT / 2)
            if beat in (0, 2): place(music, kick(.55 * drums * g), t)
            if beat in (1, 3): place(music, clap(.5 * drums * g), t)
        t += BEAT; b += 1
# town + backyard (light), Kevin and Grandma, practice
groove(0.0, CUT['reveal']['start'], g=1.0, drums=0.0)
place(music, pad([65, 69, 72], CUT['h2c']['end'] - CUT['examine']['start'], .06), CUT['examine']['start'])
# competition: drums in, a snare roll building through the run-up
groove(CUT['reveal']['start'], CUT['run']['start'], g=1.0, drums=0.6, mel=False)
groove(CUT['run']['start'], T['h3'][0], g=1.0, drums=0.9, mel=False)
r0, r1 = CUT['run']['start'], T['h3'][0]
k = 0
while r0 + k * .07 < r1: place(music, snare(.15 + .45 * (k * .07) / (r1 - r0)), r0 + k * .07); k += 1
# the hang over the bar: held chord + rising arpeggio, then the landing button
hang0, hang1 = T['h3'][0], CUT['landing']['start'] + 0.45
place(music, pad([53, 60, 65, 69], hang1 - hang0, .22, 2400), hang0)
for i, m in enumerate([65, 69, 72, 77, 81, 84, 89]): place(music, glock(m, 1.0, .22), hang0 + i * (hang1 - hang0) / 7)
place(music, timpani(41, .7), hang1 - 0.05)
groove(hang1, T['stadium'] - 0.45, g=1.0, drums=0.7, mel=True)
# punchline dip: music out, only crickets, then the ceremony fanfare
fan0 = CUT['silver']['start']
for i, (ms, d) in enumerate([([65, 69, 72], 1.0), ([65, 70, 74], 0.6), ([67, 72, 76], 0.6), ([65, 69, 72, 77], 1.4)]):
    place(music, brass(ms, d, .35), fan0 + 0.15 + sum([1.0, 0.6, 0.6, 1.4][:i]))
place(music, timpani(41, .9), CUT['reveal1st']['start'] + 0.04)
place(music, brass([65, 69, 72, 77], 2.0, .38), CUT['reveal1st']['start'] + 0.04)
# training program: groove back, stops dead on the slipper to the face
groove(CUT['lineup']['start'], CUT['class']['start'], g=1.0, drums=0.5)
groove(CUT['class']['start'], T['h4'][2] + 0.5, g=1.0, drums=0.8, mel=False)

# ---------------- sound effects ----------------
# 1. town: sneaker squeaks from the show-offs, slipper shuffle
for i, a in enumerate([0.45, 0.9, 1.35, 2.05]): place(sfx, squeak(.5, 2200 + i * 260), a)
place(sfx, flap(.35), CUT['slipperCU']['start'] + 0.42); place(sfx, flap(.3), CUT['slipperCU']['start'] + 0.62)
# 2. first attempts (H1)
b = T['h1']
place(sfx, flap(.5), b[0] - 0.02); place(sfx, flap(.6), b[0] + 0.22)
place(sfx, whoosh(.3, .5), b[1] - 0.05); place(sfx, thud(.8, 80), b[1] + 0.5); place(sfx, flap(.6), b[1] + 0.52); place(sfx, flap(.4), b[1] + 0.68)
place(sfx, whoosh(.25, .25), b[2] - 0.02)
# 3. Kevin's rockets, Grandma's subscription
ign = T['boosters'] - 0.55
place(sfx, squeak(.6, 2600), ign - 0.42); place(sfx, squeak(.6, 2900), ign - 0.18)
place(sfx, rocket(CUT['kevin']['end'] - ign - 0.05, .5), ign + 0.02)
gs = CUT['grandma']['start']; tap1 = gs + 0.35; tap2 = tap1 + 0.3; on = tap2 + 0.15; d0 = T['subscription'] - 0.05; d1 = d0 + 0.45
place(sfx, squeak(.5, 2000), tap1); place(sfx, squeak(.5, 2100), tap2)
place(sfx, sweep(500, 1400, .28) * env(int(.28 * SR), .01, .08) * .3, on)
place(sfx, sweep(1100, 140, d1 - d0 + 0.25) * env(int((d1 - d0 + .25) * SR), .01, .1) * .35, d0)
place(sfx, beep(1500, .09, .5), d1 + 0.12); place(sfx, beep(1500, .09, .5), d1 + 0.32)
# 4. "So I practiced": one brick
t0 = T['practiced'] + 0.22
place(sfx, flap(.4), t0 - 0.02); place(sfx, whoosh(.3, .35), t0); place(sfx, thud(.45), t0 + 0.46); place(sfx, flap(.5), t0 + 0.47)
# 5. montage: run-up slaps, takeoff, landing on each exhalation
cfg = [dict(zA=0.9, z0=-0.15, T=0.46), dict(zA=0.9, z0=-0.05, T=0.55), dict(zA=0.6, z0=-1.45, T=0.74)]
for i, (cid, beat) in enumerate(zip(['h2a', 'h2b', 'h2c'], T['h2'])):
    tA = CUT[cid]['start'] - 0.05; c = cfg[i]; last = -1
    for s in np.arange(tA, beat, 1 / 200):
        z = c['zA'] + (c['z0'] - c['zA']) * (s - tA) / (beat - tA); ph = int((c['zA'] - z) / 1.4 * 2)
        if ph != last and last >= 0: place(sfx, flap(.45), s)
        last = ph
    place(sfx, whoosh(.35 + .1 * i, .3 + .08 * i), beat - 0.04); place(sfx, thud(.55 + .2 * i), beat + c['T']); place(sfx, flap(.55), beat + c['T'] + 0.01)
# 6. stadium: crowd bed, laughter, the run-up
amb_start, amb_end = CUT['reveal']['start'], T['stadium'] - 0.4
place(amb, murmur(amb_end - amb_start, 1.0), amb_start)
place(sfx, laughter(2.0, .9), T['laughed'] - 0.35)
t0 = T['h3'][0]; rs = CUT['run']['start']; v = (-1.2 + 8.5) / (t0 - rs); last = None
for s in np.arange(CUT['reveal']['start'], t0, 1 / 200):
    if s < rs: continue
    x = -1.2 - v * (t0 - s); ph = int((x + 8.5) / 1.7 * 2)
    if last is not None and ph != last: place(sfx, flap(.55), s); place(sfx, step(.25), s)
    last = ph
place(sfx, squeak(.4, 2400), t0 - 0.06)
place(sfx, whoosh(1.1, .45), t0 - 0.05)
place(sfx, whoosh(.5, .45, up=False), T['h3'][2] - 0.05)            # slipper slides off
place(sfx, whoosh(1.4, .5), CUT['flight']['start'] + 0.1)           # slipper sails away
# landing on the mat (touchdown time from the same jump clock as the picture)
J = dict(t0=t0, TP=1.35, s0=T['h3'][1] - 0.22, s1=HU[3]['end'] + 0.12, slow=0.33)
sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
tau = 0.0; s = J['t0']; dt = 1 / 600
while tau < J['TP']:
    tau += (1 - (1 - J['slow']) * (sm((s - J['s0']) / .15) - sm((s - J['s1']) / .15))) * dt; s += dt
TL_LAND = s
place(sfx, whumpf(1.0), TL_LAND)
place(sfx, cricket(CUT['silver']['start'] - T['stadium'] - 0.1, .6), T['stadium'] + 0.2)
# 7. ceremony: the trophy ding on the reveal, a sparkle on "gold"
place(sfx, ding(1.0), CUT['reveal1st']['start'] + 0.06)
place(sfx, sparkle(.6), T['gold'] - 0.02)
for k in range(6): place(sfx, clap(.25), CUT['reveal1st']['start'] + 0.4 + k * 0.62)  # the mayor's slow applause
# 8. the class: hops land soft, Kevin's slippers to the face
for b in T['h4']:
    place(sfx, flap(.35), b - 0.02); place(sfx, whoosh(.2, .18), b); place(sfx, flap(.5), b + 0.36); place(sfx, thud(.25, 90, .2), b + 0.37)
hit = T['h4'][2] + 0.52
place(sfx, whoosh(.35, .3), T['h4'][2] + 0.1)
place(sfx, bonk(.8), hit); place(sfx, bonk(.55), hit + 0.08)

# ---------------- mix: duck under the voice ----------------
vo, vsr = sf.read('audio/vo.wav'); vo = vo if vo.ndim == 1 else vo.mean(1)
vo = np.pad(vo, (0, max(0, N - len(vo))))[:N]
e = np.sqrt(np.maximum(0, lp(vo ** 2, 6))); e = np.clip(e / (np.percentile(e, 98) + 1e-9), 0, 1)
e = np.maximum(0, lp(e, 3))
duck = 1 - 0.62 * np.clip(e * 1.6, 0, 1)
music *= 0.42 * (1 - 0.75 * np.clip(e * 1.6, 0, 1)); amb *= 0.8 * (1 - 0.4 * np.clip(e * 1.6, 0, 1)); sfx *= 0.8 * (1 - 0.7 * np.clip(e * 1.6, 0, 1))
bed = music + sfx + amb
fi = int(.02 * SR); bed[:fi] *= np.linspace(0, 1, fi); fo = int(.35 * SR); bed[-fo:] *= np.linspace(1, 0, fo)
pk = np.abs(bed).max(); bed *= 0.5 / pk
sf.write('audio/bed.wav', bed.astype(np.float32), SR)
# speech-band check: voice vs bed in 1-4 kHz, per 0.5 s while speaking
vb, bb = bp(vo, 1000, 4000), bp(bed, 1000, 4000); worst = 99
for i in range(0, N - SR // 2, SR // 2):
    a, b2 = vb[i:i + SR // 2], bb[i:i + SR // 2]
    if np.sqrt((a ** 2).mean()) > 0.01: worst = min(worst, 20 * np.log10(np.sqrt((a ** 2).mean()) / (np.sqrt((b2 ** 2).mean()) + 1e-9)))
print('bed written; landing at %.2f; worst voice-over-bed gap in speech band (before final gain staging) %.1f dB' % (TL_LAND, worst))
