import numpy as np, soundfile as sf, sys
x, sr = sf.read('audio/vo_raw.wav')
# (approx time between words, seconds of silence to insert)
cuts = [(7.52, .5), (22.08, .5), (34.96, .6), (46.32, .4), (48.24, .8)]
def quiet(t):
    w = int(.02 * sr); best, bt = 1e9, t
    for c in np.arange(t - .15, t + .15, .005):
        i = int(c * sr); e = np.sqrt(np.mean(x[i:i + w] ** 2))
        if e < best: best, bt = e, c + .01
    return bt, best
out, last = [], 0
for t, pad in cuts:
    c, e = quiet(t); i = int(c * sr)
    print(f'cut {t} -> {c:.3f} rms {e:.4f}')
    out += [x[last:i], np.zeros(int(pad * sr))]; last = i
out += [x[last:], np.zeros(int(0.5 * sr))]
y = np.concatenate(out); sf.write('audio/vo.wav', y, sr); print('dur', len(y) / sr)
