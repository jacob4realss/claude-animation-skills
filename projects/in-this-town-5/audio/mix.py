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

def hum(d, f0=420, g=1.0, f1=None):   # electric scooter whine
    n = int(d * SR); t = tt(n); f = np.linspace(f0, f1 or f0, n) * (1 + .01 * np.sin(2 * np.pi * 6 * t))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + .3 * np.sin(2 * np.pi * np.cumsum(2 * f) / SR)
    return x * np.minimum(1, t / .08) * np.minimum(1, (d - t) / .08) * .12 * g
def pop(g=1.0):
    n = int(.25 * SR); t = tt(n); return (hp(noise(.25), 800) * np.exp(-t * 40) + np.sin(2 * np.pi * 120 * t) * np.exp(-t * 25) * .8) * g
def snap(g=1.0):
    n = int(.15 * SR); t = tt(n); return (np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 60) + bp(noise(.15), 2000, 8000) * np.exp(-t * 50)) * .6 * g
def snore(d, g=1.0):
    out = np.zeros(int(d * SR))
    for k in range(int(d / 1.6)):
        n = int(.7 * SR); t = tt(n); saw = 2 * ((t * 85) % 1) - 1
        place(out, lp(saw + .4 * noise(.7), 500) * np.sin(np.pi * t / .7) ** 2 * .25, k * 1.6)
    return out * g
def cheer(d, g=1.0):
    n = int(d * SR); t = tt(n); x = bp(noise(d), 400, 3000) * (1 + .4 * np.sin(2 * np.pi * 3.1 * t))
    return x * np.minimum(1, t / .3) * np.minimum(1, (d - t) / .8) * .25 * g

def bark(g=1.0, f0=420, small=False):
    d = .16 if small else .22; n = int(d * SR); t = tt(n)
    f = (f0 * (1.6 if small else 1)) * (1 + .5 * np.exp(-t * 25)) * (1 - .25 * t / d)
    saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
    x = bp(saw, 400, 2500) + .4 * bp(noise(d), 800, 3000) * np.exp(-t * 20)
    return x * np.sin(np.pi * np.minimum(1, t / d)) ** .6 * .5 * g
def rattle(g=1.0):  # googly eyes clattering
    out = np.zeros(int(.25 * SR))
    for k in range(6): n = int(.012 * SR); place(out, hp(noise(.012), 3000) * np.exp(-tt(n) * 200) * .4, k * .035 + rng.random() * .01)
    return out * g
def chitter(d=.5, g=1.0):
    out = np.zeros(int(d * SR))
    for k in range(int(d / .045)): n = int(.025 * SR); tq = tt(n); place(out, np.sin(2 * np.pi * (3200 + 600 * rng.random()) * tq) * np.exp(-tq * 120) * .3, k * .045)
    return out * g
def whine(d=.6, g=1.0):
    n = int(d * SR); t = tt(n); f = 900 + 250 * np.sin(2 * np.pi * 2.5 * t)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) * .12 * g
def rumble(d=.4, g=1.0):
    n = int(d * SR); t = tt(n); return lp(noise(d), 300) * np.sin(np.pi * t / d) * .9 * g
def wind(d, g=1.0):
    n = int(d * SR); t = tt(n); return bp(noise(d), 300, 1200) * (1 + .4 * np.sin(2 * np.pi * .5 * t)) * np.minimum(1, t / .3) * np.minimum(1, (d - t) / .3) * .25 * g

CT = {c['id']: c for c in TL['cuts']}
SQT0 = T['h3'][1] - 0.25; FLEE = HU[3]['end'] + 0.05; STEAL = T['h4'][2] + 0.05

# ---------------- score ----------------
groove(0.0, CT['show']['start'], g=1.0, drums=0.0)
place(music, pad([65, 69, 72], CT['h2c']['end'] - CT['rockTalk']['start'], .06), CT['rockTalk']['start'])
groove(CT['show']['start'], T['stay'] - 0.05, g=0.9, drums=0.6, mel=False)
# "stay": the music holds its breath; tense pizzicato on the exhalations
for k, bb in enumerate(T['h3']): place(music, pizz(41 + k * 2, .5, .7) + pizz(53 + k * 2, .5, .4), bb)
place(music, pad([53, 56, 60], FLEE - T['stay'], .07, 900), T['stay'] + 0.1)
# the chase: everything at once
groove(FLEE, T['my4'] - 0.1, g=1.0, drums=1.0, mel=True)
# "My rock stayed": dead stop, wind
place(music, brass([65, 69, 72], 1.2, .12), CT['gold']['start'] + 0.1); place(music, timpani(41, .8), CT['gold']['start'] + 0.08)
place(music, brass([65, 69, 72, 77], 1.6, .2), CT['gold']['start'] + 1.3)
groove(CT['lineup']['start'], CT['class']['start'], g=1.0, drums=0.5)
groove(CT['class']['start'], STEAL + 0.1, g=1.0, drums=0.8, mel=False)

# ---------------- sound effects ----------------
for i, a in enumerate([0.4, 1.1, 1.9, 2.6]): place(sfx, bark(.5, 380 + i * 60, small=i % 2 == 1), a)
place(sfx, rattle(.7), T['except'] + 0.35)
b = T['h1']
place(sfx, whoosh(.3, .4), b[0] - 0.02); place(sfx, thud(.25, 160, .15), b[0] + 0.6); place(sfx, thud(.18, 180, .12), b[0] + 0.85)
place(sfx, thud(.9, 70, .4), b[1] + 0.3); place(sfx, rattle(.6), b[2] + 0.02)
place(sfx, glock(100, .5, .6), T['sunglasses'] + 0.15)
for k in range(6): place(sfx, step(.15), CT['kevin']['start'] + 0.2 + k * 0.38)
place(sfx, bark(.6, 520, small=True), T['grandma'] + 0.35); place(sfx, bark(.5, 560, small=True), T['grandma'] + 0.6)
place(sfx, thud(.45, 60, .35), T['bodyguard'] - 0.22); place(sfx, whoosh(.25, .22), T['bodyguard'] - 0.15)
place(sfx, rattle(.6), T['so'] + 0.15)
place(sfx, glock(96, .5, .5), T['h2'][0] + 0.32)
for k in range(3): place(sfx, flap(.3), T['h2'][1] + 0.05 + k * 0.3)
place(sfx, rumble(.45, .9), T['h2'][2]); place(sfx, thud(.6, 90, .3), T['h2'][2] + 0.42); place(sfx, rattle(.7), T['h2'][2] + 0.45)
place(amb, murmur(T['my4'] - CT['show']['start'], 1.0), CT['show']['start'])
place(sfx, laughter(2.0, .9), T['laughed'] - 0.35)
place(sfx, whine(.6, .8), T['h3'][0] + 0.05)
place(sfx, chitter(.5, .8), SQT0 + 0.5)
place(sfx, whoosh(.2, .6, up=False), T['h3'][2] - 0.05); place(sfx, bonk(.25), T['h3'][2])
for k in range(10): place(sfx, bark(.3, 350 + (k % 5) * 70, small=k % 4 == 1), FLEE + 0.1 + k * 0.17)
for k in range(14): place(sfx, step(.25), FLEE + k * 0.11)
place(sfx, chitter(.6, .7), FLEE + 0.05)
place(amb, wind(CT['gold']['start'] - T['my4'] + 0.2, 1.0), T['my4'] - 0.05)
place(sfx, cricket(CT['gold']['start'] - T['stayed'] - 0.2, .4), T['stayed'] + 0.1)
place(sfx, ding(.45), CT['gold']['start'] - 0.05)
for k in range(5): place(sfx, clap(.22), CT['gold']['start'] + 0.4 + k * 0.62)
for tb in [T['blink'] + 0.1, T['blink'] + 0.45]: place(sfx, glock(108, .25, .25), tb)
for bb in T['h4']: place(sfx, flap(.3), bb + 0.05)
place(sfx, chitter(.5, .8), STEAL); place(sfx, whoosh(.4, .6), STEAL + 0.45); place(sfx, bark(.7, 420), STEAL + 0.6)
place(sfx, bonk(.35), CT['unimpressed']['start'] + 0.05)
TL_LAND = FLEE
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
