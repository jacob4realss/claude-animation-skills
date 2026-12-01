// Cut list for "In This Town, Everyone Rides an Electric Scooter", derived from the measured voice (src/beats.json).
export function timeline(B) {
  const L = i => B.lines.find(l => l.i === i), H = n => B.huss.find(h => h.n === n);
  const lineWords = i => B.words.filter(w => w.s >= L(i).start - 0.01 && w.s <= L(i).end);
  const W = (i, word, k = 0) => lineWords(i).filter(w => w.w.toLowerCase().replace(/[^a-z]/g, '') === word)[k].s;
  const T = {
    except: W(0, 'except'), sixty: W(1, 'sixty'), grandma: W(1, 'grandmas'), heated: W(1, 'heated'),
    so: W(2, 'so'), trained: W(2, 'trained'), everyone3: W(3, 'everyone'), plugged: W(3, 'plugged'), i3: W(3, 'i'),
    finish: W(4, 'finish'), the4: W(4, 'the', 1), charging: W(4, 'charging'),
    asked: W(5, 'asked'), i5: W(5, 'i'), legs: W(5, 'legs'), now6: W(6, 'now'),
    h1: H(1).beats, h2: H(2).beats, h3: H(3).beats, h4: H(4).beats, L, H,
  };
  const C = [
    ['town', 0, 'low'], ['feetCU', T.except - 0.12, 'top'],
    ['h1a', H(1).start - 0.2, 'top'], ['h1b', T.h1[1] - 0.3, 'top'], ['h1c', T.h1[2] - 0.28, 'low'],
    ['kevin', L(1).start - 0.15, 'top'], ['grandma', T.grandma - 0.12, 'top'],
    ['legs', L(2).start - 0.15, 'top'],
    ['h2a', H(2).start - 0.25, 'top'], ['h2b', T.h2[1] - 0.35, 'top'], ['h2c', T.h2[2] - 0.35, 'top'],
    ['plugged', L(3).start - 0.15, 'top'], ['stretch', T.i3 - 0.15, 'top'],
    ['h3a', H(3).start - 0.2, 'top'], ['h3b', T.h3[1] - 0.3, 'top'], ['h3c', T.h3[2] - 0.3, 'top'],
    ['tape', H(3).end + 0.05, 'top'], ['charging', T.the4 - 0.1, 'low'],
    ['secret', L(5).start - 0.16, 'top'], ['legsCU', T.i5 - 0.12, 'top'],
    ['lineup', L(6).start - 0.18, 'top'], ['coach', T.now6 + 1.4, 'top'],
    ['class', H(4).start - 0.15, 'top'], ['unimpressed', T.h4[2] + 0.8, 'low'],
  ];
  const cuts = C.map(([id, start, cap]) => ({ id, start: Math.round(start * 30) / 30, cap }));
  cuts.forEach((c, k) => c.end = k + 1 < cuts.length ? cuts[k + 1].start : 40.0);
  return { T, cuts };
}
