"""Lay the narration lines and the Huss take on the 40 s timeline from their measured audio.
Writes vo.wav (40.0 s), ../src/beats.json (shot timing source of truth) and vo.words.json (caption timing)."""
import json, subprocess, numpy as np
SR = 44100
def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()
def rms_db(a, hop=0.01):
    h = int(SR * hop); n = len(a) // h
    e = np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1)); return 20 * np.log10(e + 1e-7), hop
take, huss = load('take.mp3'), load('huss_b.mp3')
W = json.load(open('take.words.json'))
lines = [l.strip() for l in open('../script.txt') if l.strip()]
db, hop = rms_db(take)
# group words into lines
spans, i = [], 0
for L in lines:
    n = len(L.split()); ws = W[i:i + n]; i += n
    s = max(0, ws[0]['s'] - 0.06)
    # speech end: last frame above -42 dB before the next line's first word (or file end)
    nxt = W[i]['s'] if i < len(W) else len(take) / SR
    a0, a1 = int(ws[-1]['s'] / hop), int(nxt / hop)
    loud = np.where(db[a0:a1] > -42)[0]
    e = (a0 + (loud[-1] if len(loud) else 0)) * hop + 0.09
    spans.append((s, min(e, nxt - 0.02), ws, L))
# huss: onsets of the three bursts and its speech end
hdb, _ = rms_db(huss)
on = []
for k in range(1, len(hdb)):
    if hdb[k] > -24 and hdb[k - 1] <= -24 and (not on or k * hop - on[-1] > 0.4): on.append(k * hop)
loud = np.where(hdb > -42)[0]; h0 = max(0, loud[0] * hop - 0.03); h1 = loud[-1] * hop + 0.09
print('huss onsets', on, 'span', h0, h1)
# order and gaps after each item (seconds); dry pauses carry the comedy
seq = [('L', 0, 0.3), ('H', 1, 0.4), ('L', 1, 0.35), ('L', 2, 0.35), ('H', 2, 0.4), ('L', 3, 0.35), ('H', 3, 0.45),
       ('L', 4, 0.95), ('L', 5, 0.6), ('L', 6, 0.55), ('H', 4, 0)]
out = np.zeros(int(SR * 40.0), np.float32)
t = 0.15; B = {'lines': [], 'huss': [], 'words': []}
for kind, k, gap in seq:
    if kind == 'L':
        s, e, ws, L = spans[k]; seg = take[int(s * SR):int(e * SR)].copy()
        sh = t - s
        B['lines'].append({'i': k, 'start': round(t, 3), 'end': round(t + e - s, 3), 'text': L})
        B['words'] += [{'w': w['w'], 's': round(w['s'] + sh, 3), 'e': round(min(w['e'], e) + sh, 3)} for w in ws]
    else:
        seg = huss[int(h0 * SR):int(h1 * SR)].copy()
        B['huss'].append({'n': k, 'start': round(t, 3), 'end': round(t + h1 - h0, 3), 'beats': [round(float(t + o - h0), 3) for o in on[:3]]})
    f = int(0.006 * SR); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
    i0 = int(t * SR); out[i0:i0 + len(seg)] += seg[:len(out) - i0]
    t += len(seg) / SR + gap
print('last item ends at', round(t, 3))
B['end'] = 40.0
json.dump(B, open('../src/beats.json', 'w'), indent=1)
json.dump(B['words'], open('vo.words.json', 'w'))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', 'vo.wav'], input=out.tobytes())
for l in B['lines']: print('L%d %6.2f-%6.2f %s' % (l['i'], l['start'], l['end'], l['text']))
for h in B['huss']: print('H%d %6.2f-%6.2f beats %s' % (h['n'], h['start'], h['end'], h['beats']))
