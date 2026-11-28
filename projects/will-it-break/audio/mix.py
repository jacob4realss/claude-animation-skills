"""Score + sound design for "Will It Break?", all synthesized, placed on the beats in src/beats.js.
Writes audio/bed.wav (music + SFX, ducked under the voice). Run from the project folder:
    ../../kit/.venv/bin/python audio/mix.py
"""
import json, re
import numpy as np, soundfile as sf
from scipy import signal

SR = 44100
B = json.loads(re.search(r'\{.*\}', open('src/beats.js').read(), re.S).group(0))
DUR = B['end'] + 0.6
N = int(DUR * SR)
rng = np.random.default_rng(7)
T = lambda n: np.arange(n) / SR


def place(buf, x, at, g=1.0):
    i = int(at * SR)
    if i >= len(buf): return
    if i < 0: x = x[-i:]; i = 0
    j = min(len(buf), i + len(x)); buf[i:j] += x[:j - i] * g
def bp(x, lo, hi, o=2): b, a = signal.butter(o, [lo / (SR / 2), min(hi / (SR / 2), .99)], 'band'); return signal.lfilter(b, a, x)
def lp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'low'); return signal.lfilter(b, a, x)
def hp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def noise(d): return rng.standard_normal(int(d * SR))
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def fade(x, a=.01, r=.05):
    n = len(x); t = T(n); return x * np.minimum(1, t / max(a, 1e-4)) * np.minimum(1, (n / SR - t) / max(r, 1e-4))

# ---------------- instruments ----------------
def thud(f0=60, d=.5, g=1.0):
    n = int(d * SR); t = T(n); f = f0 * (1 + 2.2 * np.exp(-t * 28))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
    return (x + lp(noise(d), 1200) * np.exp(-t * 45) * .5) * g
def clap(d=.25):
    n = int(d * SR); t = T(n); return bp(noise(d), 900, 6000) * np.exp(-t * 22) * .8
def hat(d=.06, g=1.0): n = int(d * SR); t = T(n); return hp(noise(d), 7000) * np.exp(-t * 70) * .35 * g
def pluck(f, d=.5):
    p = max(2, int(SR / f)); buf = rng.uniform(-1, 1, p); out = np.zeros(int(d * SR))
    for i in range(len(out)):
        out[i] = buf[i % p]; buf[i % p] = .5 * (buf[i % p] + buf[(i + 1) % p]) * .996
    return out
PC = {}
def pizz(m, d=.45, g=1.0):
    k = (m, round(d, 2))
    if k not in PC:
        x = pluck(midi(m), d); t = T(len(x)); x = bp(x, 160, 3500) * np.exp(-t * 6)
        PC[k] = x / (np.abs(x).max() + 1e-9)
    return PC[k] * g
def glock(m, d=1.2, g=1.0):
    n = int(d * SR); t = T(n); f = midi(m)
    x = np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 6) + .15 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 12)
    return x * np.exp(-t * 3.2) * np.minimum(1, t / .002) * .5 * g
def pad(ms, d, g=1.0, cut=1200):
    n = int(d * SR); t = T(n); x = np.zeros(n)
    for m in ms:
        for dt in (-.004, 0, .005):
            ph = np.cumsum(midi(m) * (1 + dt) * (1 + .003 * np.sin(2 * np.pi * 5 * t))) / SR; x += 2 * (ph % 1) - 1
    x = lp(x / (len(ms) * 3), cut)
    return x * np.minimum(1, t / .6) * np.minimum(1, (d - t) / .6) * g
def sub_drone(d, f=41.2, g=1.0):
    n = int(d * SR); t = T(n)
    x = np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 1.5 * t + 1) + .25 * np.sin(2 * np.pi * f * 2.01 * t)
    return x * (0.75 + .25 * np.sin(2 * np.pi * .4 * t)) * np.minimum(1, t / .8) * np.minimum(1, (d - t) / .6) * .4 * g
def tom(f=90, g=1.0): return thud(f, .4, g) * .9

# ---------------- sfx ----------------
def whoosh(d=.45, up=True, g=1.0):
    n = int(d * SR); t = T(n); x = noise(d); k = np.linspace(0, 1, n) if up else np.linspace(1, 0, n)
    y = bp(x, 300, 1400) * (1 - k) + bp(x, 1500, 7000) * k
    return y * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5 * 1.4 * g
def wind(d, g=1.0, lo=200, hi=900, gust=.25):
    n = int(d * SR); t = T(n); x = bp(noise(d), lo, hi)
    e = 1 + gust * np.sin(2 * np.pi * .23 * t) + gust * .6 * np.sin(2 * np.pi * .61 * t + 2)
    return fade(x * e * g, .5, .5)
def rush(env_fn, d, g=1.0):
    """air rushing past; env_fn(t in s) -> 0..1 speed"""
    n = int(d * SR); t = T(n); sp = np.clip(env_fn(t), 0, 1.2)
    lo = bp(noise(d), 150, 700); hi = bp(noise(d), 1200, 5000)
    return fade((lo * (0.4 + sp) + hi * sp ** 1.6) * sp * g, .15, .15)
def ping(f=2600, d=.9, g=1.0):
    n = int(d * SR); t = T(n)
    x = np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.41 * t) * np.exp(-t * 4) + .3 * np.sin(2 * np.pi * f * 3.9 * t) * np.exp(-t * 9)
    return x * np.exp(-t * 4.5) * np.minimum(1, t / .001) * .35 * g
def rattle(d=1.2, g=1.0):
    """Euler's-disk rattle: clicks speeding up while their level falls"""
    out = np.zeros(int((d + .4) * SR)); tt = 0.0; k = 0
    while tt < d:
        gap = .11 * (1 - tt / d) ** 1.6 + .012
        place(out, ping(2900 + 300 * (k % 2), .18, .5 * (1 - .6 * tt / d)), tt); tt += gap; k += 1
    place(out, ping(2800, .9, .5), d)  # final settle ring
    return out * g
def bonk(g=1.0):
    n = int(.35 * SR); t = T(n)
    wood = np.sin(2 * np.pi * 820 * t) * np.exp(-t * 30) + .6 * np.sin(2 * np.pi * 1230 * t) * np.exp(-t * 40)
    return (wood + ping(3000, .35, .7)[:n]) * g
def glass(d=1.8, g=1.0):
    n = int(d * SR); t = T(n)
    crack = hp(noise(d), 2500) * np.exp(-t * 18)
    tink = np.zeros(n)
    for i in range(28):
        at = rng.uniform(0, 1.2) ** 1.6; f = rng.uniform(3000, 7500)
        place(tink, ping(f, .25, .3 * np.exp(-at * 1.5)), at)
    out = crack * 1.1 + tink; place(out, thud(140, .3, .5), 0)
    return out * g
def boom(d=3.0, g=1.0):
    n = int(d * SR); t = T(n)
    f = 34 * (1 + 2.5 * np.exp(-t * 14))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.0)
    crunch = bp(noise(d), 300, 4000) * np.exp(-t * 9) * .9
    rumble = lp(noise(d), 160) * np.exp(-t * 2.6) * 1.8
    clat = np.zeros(n)
    for i in range(36):
        at = .05 + rng.uniform(0, 1.6) ** 1.3; place(clat, bp(noise(.05), 900, 5000) * np.exp(-T(int(.05 * SR)) * 60) * .35 * np.exp(-at), at)
    return (body * 1.4 + crunch + rumble + clat) * g
def falling_whistle(d=1.9, g=1.0):
    n = int(d * SR); t = T(n); f = 2200 * (0.42 ** (t / d))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / .2) * .3 * g
def riser(d=3.0, g=1.0):
    n = int(d * SR); t = T(n); f = 120 * 2 ** (t / d * 3)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * .35 + bp(noise(d), 600, 6000) * .45 * (t / d)
    return x * (t / d) ** 2 * g
def zing(d=.9, g=1.0):
    n = int(d * SR); t = T(n); f = 3200 * (0.25 ** (t / d))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * .3 + bp(noise(d), 1500, 7000) * .2) * np.minimum(1, t / .05) * g

music = np.zeros(N); sfx = np.zeros(N); amb = np.zeros(N)
BEAT = 60 / 100

# ---- hook 0..s2: suspense pulse at the top of the tower ----
for i in range(int((B['s2'] - .1) / (BEAT / 2))):
    place(music, pizz(52 if i % 4 else 40, .3, .45), i * BEAT / 2)
place(music, pad([64, 67, 71], B['s2'] + .4, .22), 0)
place(amb, wind(B['s2'] + .3, .22), 0)
place(sfx, thud(70, .5, .8), .05, .35); place(sfx, clap(), .05, .2)      # title slams
place(sfx, thud(55, .6, 1.0), .32, .45); place(sfx, clap(), .32, .25)
place(sfx, whoosh(.5, False, .5), B['tiltDown'] - .1)

# ---- "like a bullet" ----
place(music, riser(B['bulletHit'] - B['s2'] + .2, .55), B['s2'])
place(sfx, zing(B['bulletHit'] - B['s2'] - .3, .4), B['s2'] + .4)
place(sfx, whoosh(.3, True, .8), B['bulletHit'] - .25)

# ---- penny section (s3a..s5): curious, playful ----
PROG = [(43, (67, 71, 74)), (40, (67, 71, 76)), (36, (67, 72, 76)), (38, (66, 69, 74))]   # G Em C D
MOTIF = [(0, 79), (.5, 83), (1, 86), (2, 84), (2.5, 83), (3, 81)]
def playful(t0, t1, g=1.0, glk=True, hats=False, bass_oct=False):
    t = t0; bar = 0
    while t < t1 - .05:
        root, ch = PROG[bar % 4]
        place(music, pizz(root, .5, .9), t, g); place(music, pizz(root + 7, .5, .6), t + 2 * BEAT, g)
        if bass_oct: place(music, pizz(root + 12, .4, .5), t + 3 * BEAT, g)
        for bt in (1, 3):
            for m in ch: place(music, pizz(m - 12, .3, .25), t + bt * BEAT, g)
        if glk and bar % 2 == 0:
            for (bt, m) in MOTIF:
                if t + bt * BEAT < t1: place(music, glock(m, 1.0, .3), t + bt * BEAT, g)
        if hats:
            for k in range(8): place(music, hat(.05, .8 if k % 2 else .5), t + k * BEAT / 2, g)
        t += 4 * BEAT; bar += 1
place(amb, wind(B['s3b'] - B['s3a'], .18), B['s3a'])
place(sfx, ping(3400, .6, .35), B['pennyRelease'] - .05)               # coin slips
playful(B['s3a'] + .1, B['bonk'] - .05, .8)
d = B['s4'] - B['s3b']
place(amb, rush(lambda t: np.tanh((t + 1) / 2.2), d, .30), B['s3b'])
place(amb, rush(lambda t: .9 + .1 * np.sin(t * 2.6), B['s5'] - B['s4'], .22), B['s4'])
for k in range(3): place(sfx, whoosh(.5, k % 2 == 0, .12), B['s4'] + .3 + k * 1.2)  # flutter swishes
place(sfx, ping(2400, .5, .3), B['label25'])

# ---- bonk + rattle: music stops for the gag ----
place(sfx, bonk(1.0), B['bonk'])
place(sfx, whoosh(.25, True, .3), B['bonk'] + .05)
place(music, glock(91, .8, .25), B['bonk'] + .45)
place(sfx, ping(3100, .5, .55), B['pennyLand']); place(sfx, ping(3200, .4, .35), B['pennyLand'] + .22); place(sfx, ping(3000, .3, .25), B['pennyLand'] + .34)
place(sfx, rattle(1.0, .8), B['pennyLand'] + .36)
playful(B['pennyLand'] + .9, B['s8'] + .72, .9, glk=True, hats=True, bass_oct=True)    # golf: energy up

# ---- golf ----
place(amb, wind(B['s7b'] - B['s7a'], .15), B['s7a'])
place(sfx, whoosh(.6, False, .5), B['golfPass'] - .2)
place(amb, rush(lambda t: np.clip(.3 + t / 6, 0, 1), B['s8'] - B['s7b'], .35), B['s7b'])
place(sfx, glass(1.8, .9), B['glassHit']); place(sfx, thud(120, .4, .6), B['glassHit'])
place(music, pad([55, 62, 67], 2.2, .25, 700), B['glassHit'])                   # slow-mo hang

# ---- bowling: ominous ----
place(music, sub_drone(B['s10'] - B['s9'] + .2, 41.2, 1.0), B['s9'])
place(amb, wind(B['s10'] - B['s9'], .15), B['s9'])
place(sfx, thud(45, .9, 1.2), B['ballThud']); place(sfx, lp(noise(.6), 300) * np.exp(-T(int(.6 * SR)) * 6) * .6, B['ballThud'])
for i in range(int((B['rollOff'] - B['ballThud'] - .3) / BEAT)):
    place(music, tom(70, .6), B['ballThud'] + .6 + i * BEAT)                     # heartbeat toms
place(sfx, lp(noise(1.2), 250) * np.linspace(0, 1, int(1.2 * SR)) * .35, B['rollOff'] - 1.2)   # rolling rumble
place(sfx, whoosh(.7, False, .7), B['rollOff'] + .1)
# the fall: riser + accelerating drums + roaring air
d = B['impact'] - B['s10']
place(music, riser(d - .1, .7), B['s10'])
place(music, sub_drone(d, 41.2, .8), B['s10'])
t = B['s10']; gap = BEAT
while t < B['impact'] - .2:
    place(music, tom(80 + 40 * (t - B['s10']) / d, .4 + .5 * (t - B['s10']) / d), t); place(music, hat(.05, .7), t)
    gap = max(BEAT / 4, gap * .9); t += gap
place(amb, rush(lambda t: np.clip(.25 + t / d, 0, 1.15), d, .55), B['s10'])
for k in range(5): place(sfx, ping(1800 + k * 300, .25, .18), B['s10'] + .6 + k * .45)   # speedo ticks

# ---- impact: everything cuts to the boom, slow-mo tail ----
place(sfx, boom(3.0, .8), B['impact'])
place(sfx, whoosh(.35, True, .6), B['impact'] - .3)
place(music, pad([40, 47], 2.8, .3, 400), B['impact'] + .1)

# ---- resolve ----
place(music, pad([67, 71, 74], B['s13'] - B['s12'] + .4, .22), B['s12'])
for k, m in enumerate([79, 83, 86, 91]): place(music, glock(m, 1.4, .22), B['s12'] + .3 + k * BEAT)
for k, m in enumerate([86, 84, 83, 79]): place(music, glock(m, 1.4, .2), B['s12'] + 3.0 + k * BEAT)
playful(B['s13'], B['finalPush'] - .1, .7, glk=False)
place(sfx, ping(3300, .5, .5), B['s13'] + .27); place(sfx, ping(3000, .35, .4), B['s13'] + 1.05)   # coin flip + catch
# the button: a falling whistle and a cut to black on the thud
place(sfx, falling_whistle(B['end'] - .2 - B['finalPush'], .8), B['finalPush'])
place(music, sub_drone(B['end'] - B['finalPush'], 41.2, .8), B['finalPush'])
place(sfx, fade(thud(40, 1.0, 1.4), .005, .3)[:int(.45 * SR)], B['end'] - .45)

# ---------------- duck the bed under the voice, write ----------------
vo, sr = sf.read('audio/vo.wav')
if vo.ndim > 1: vo = vo.mean(1)
vo = np.pad(vo, (0, max(0, N - len(vo))))[:N]
env = np.sqrt(np.maximum(0, lp(vo ** 2, 6))) ; env = np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
duck = 1 - .8 * np.clip(env * 1.6, 0, 1)                  # about -14 dB under speech
dk = lp(duck, 4)
music *= dk; amb *= dk
sfx *= lp(1 - .86 * np.clip(env * 1.6, 0, 1), 10)      # effects: about -17 dB under speech (hits land in the gaps)
bed = music * .38 + amb * .5 + sfx * .8
bed = np.tanh(bed * 1.2) / 1.2
sf.write('audio/bed.wav', bed, SR)
print('bed', len(bed) / SR, 's  peak', np.abs(bed).max())
import os
if os.environ.get('STEMS'):
    for name, x in [('music', music * .38), ('amb', amb * .5), ('sfx', sfx * .8)]: sf.write(f'audio/stem_{name}.wav', x, SR)
