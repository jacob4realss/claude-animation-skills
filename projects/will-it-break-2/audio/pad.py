import numpy as np, soundfile as sf
x, sr = sf.read('audio/vo_raw.wav')
cuts = [(17.2, .4), (21.85, .5), (31.6, .3), (40.55, .3), (51.35, .3)]   # (approx gap time, seconds of silence)
def quiet(t):
    w = int(.02 * sr); best, bt = 1e9, t
    for c in np.arange(t - .15, t + .15, .005):
        i = int(c * sr); e = np.sqrt(np.mean(x[i:i + w] ** 2))
        if e < best: best, bt = e, c + .01
    return bt, best
out, last = [], 0
for t, pad in cuts:
    c, e = quiet(t); i = int(c * sr); print(f'cut {t} -> {c:.3f} rms {e:.4f}')
    out += [x[last:i], np.zeros(int(pad * sr))]; last = i
out += [x[last:], np.zeros(int(0.4 * sr))]
y = np.concatenate(out); sf.write('audio/vo.wav', y, sr); print('dur', round(len(y) / sr, 2))
