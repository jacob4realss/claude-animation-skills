"""Score + sound design for "Will It Break?" Ep. 2, all synthesized, placed on the beats in src/beats.js.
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

def engine_drone(d, g=1.0):        # four turboprops: a low buzz with a beating whine
    n = int(d * SR); t = T(n)
    x = sum(np.sin(2 * np.pi * f * t + k) for k, f in enumerate([92, 92.6, 184.4, 276.1])) / 4
    x = x * (0.7 + 0.3 * np.sin(2 * np.pi * 3.1 * t)) + bp(noise(d), 200, 900) * 0.6
    return fade(x * g, .3, .3)
def crunch(d=.25, g=1.0):          # eggshell crack
    n = int(d * SR); t = T(n); out = np.zeros(n)
    for i in range(14): place(out, hp(noise(.012), 2500) * np.exp(-T(int(.012 * SR)) * 300) * rng.uniform(.3, 1), rng.uniform(0, .06))
    return (out + bp(noise(d), 300, 2000) * np.exp(-t * 30) * .5) * g
def squelch(d=.6, g=1.0):          # wet splat
    n = int(d * SR); t = T(n); f = 220 * np.exp(-t * 6) + 60
    return (lp(noise(d), 1800) * np.exp(-t * 9) * 1.2 + np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 10) * .6) * g
def rustle(d=1.2, g=1.0):          # leaves
    n = int(d * SR); t = T(n); x = bp(noise(d), 1500, 7000) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 9 * t)))
    return x * np.exp(-t * 2.5) * g
def chime(g=1.0):                  # phone wakes up
    out = np.zeros(int(1.2 * SR))
    for i, m in enumerate([84, 88, 91]): place(out, glock(m, 1.0, .5), i * .09)
    return out * g
def pat(g=1.0): n = int(.08 * SR); t = T(n); return lp(noise(.08), 900) * np.exp(-t * 60) * g

# 0..s2: in the plane: engine drone, wind at the ramp, the phone slips
place(amb, engine_drone(B['s2'] + 0.3, .45), 0)
place(amb, wind(B['s2'] - B['s1b'] + 0.4, .35, 200, 1600, .4), B['s1b'] - .2)
place(music, pad([62, 66, 69], B['s2'] + .3, .25), 0)
for i in range(int(B['s2'] / (BEAT / 2))): place(music, pizz(50 if i % 4 else 38, .3, .4), i * BEAT / 2)
place(sfx, ping(3000, .5, .5), B['phoneSlip']); place(sfx, whoosh(.6, False, .8), B['phoneSlip'] + .05)
# s2: the real fall: air roars up, then holds steady (speed flattens)
place(amb, rush(lambda t: np.clip(np.tanh(t / 1.6), 0, 1), B['s3'] - B['s2'], .45), B['s2'])
place(music, riser(2.2, .35), B['s2'] + .2)
playful(B['s2'] + 2.4, B['eggHit'] - .05, .75, glk=True)
# s3: back in the plane, the toss
place(amb, engine_drone(B['s4'] - B['s3'] + .2, .3), B['s3'])
place(sfx, whoosh(.5, True, .7), B['toss'] - .1)
# s4: egg falls, splat
place(amb, rush(lambda t: np.ones_like(t) * .8, B['eggHit'] - B['s4'], .3), B['s4'])
place(sfx, crunch(.3, .9), B['eggHit']); place(sfx, squelch(.7, .8), B['eggHit'] + .02)
# s5: the race (2x): rising air
place(amb, rush(lambda t: np.clip(.4 + t / 4, 0, 1.1), B['s6'] - B['s5'], .45), B['s5'])
playful(B['s5'], B['melonHit'] - .1, .8, glk=False, hats=True, bass_oct=True)
place(music, riser(B['melonHit'] - B['s5'] - .2, .4), B['s5'] + .2)
# s6: boom
place(sfx, boom(2.4, .7), B['melonHit']); place(sfx, squelch(1.0, 1.1), B['melonHit'] + .01)
for k in range(10): place(sfx, squelch(.25, .25), B['melonHit'] + .15 + k * .09)
# s7: the phone tumbles at a steady speed
place(amb, rush(lambda t: .85 + .1 * np.sin(t * 5.3), B['s8'] - B['s7'], .35), B['s7'])
playful(B['s7'] + .3, B['concreteHit'] - .05, .75, glk=True, hats=True)
# s8 / s9: cracks
place(sfx, glass(1.4, .8), B['concreteHit']); place(sfx, thud(150, .25, .5), B['concreteHit'])
place(sfx, ping(2600, .3, .3), B['concreteHit'] + .45)
pocket_hit = B['pocketSlip'] + 0.45
place(sfx, glass(.9, .6), pocket_hit); place(sfx, thud(170, .2, .45), pocket_hit)
place(music, glock(79, .8, .25), pocket_hit + .5); place(music, glock(74, 1.0, .25), pocket_hit + .75)   # sad little "womp"
# s10: into the bush: soft, rustling, music lifts
place(sfx, rustle(1.6, .8), B['bushHit']); place(sfx, rustle(1.2, .5), B['bushHit'] + .9)
place(sfx, thud(110, .3, .3), B['bushHit'] + .6)
playful(B['s10'] + .2, B['s11'] - .1, .8, glk=True)
# s11: the real story: a quieter pad, a high plane passing
place(music, pad([62, 66, 69, 74], B['s12'] - B['s11'] + .4, .3), B['s11'])
place(amb, lp(noise(B['s12'] - B['s11']), 500) * np.sin(np.pi * np.linspace(0, 1, int((B['s12'] - B['s11']) * SR))) * .5, B['s11'])
# s12: found it: footsteps, rustle, the chime
for k in range(6): place(sfx, pat(.35), B['s12'] + .3 + k * .45)
place(sfx, rustle(1.0, .6), B['s12'] + 2.6)
place(sfx, chime(.9), B['screenOn'])
playful(B['screenOn'] + .1, B['s13'], .8, glk=True)
# s13: the lesson: two hits, hard vs soft
place(sfx, glass(.8, .5), B['s13'] + .35); place(sfx, rustle(.9, .5), B['s13'] + .35)
place(music, pad([67, 71, 74], B['s14'] - B['s13'] + .3, .25), B['s13'])
# s14: pocket pat, a happy button
place(sfx, pat(.6), B['pocketIn'] + .15); place(sfx, pat(.4), B['pocketIn'] + .3)
playful(B['s14'] + .1, B['end'] - .6, .8, glk=True)
for k, m in enumerate([79, 83, 86, 91]): place(music, glock(m, 1.2, .3), B['end'] - 1.1 + k * .12)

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
