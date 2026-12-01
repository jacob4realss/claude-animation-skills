// Cut list for "In This Town, Everyone Has a Fancy Dog", derived from the measured voice (src/beats.json).
export function timeline(B) {
  const L = i => B.lines.find(l => l.i === i), H = n => B.huss.find(h => h.n === n);
  const lineWords = i => B.words.filter(w => w.s >= L(i).start - 0.01 && w.s <= L(i).end);
  const W = (i, word, k = 0) => lineWords(i).filter(w => w.w.toLowerCase().replace(/[^a-z]/g, '') === word)[k].s;
  const T = {
    except: W(0, 'except'), sunglasses: W(1, 'sunglasses'), grandma: W(1, 'grandmas'), bodyguard: W(1, 'bodyguard'),
    so: W(2, 'so'), trained: W(2, 'trained'), everyone3: W(3, 'everyone'), laughed: W(3, 'laughed'), then: W(3, 'then'), stay: W(3, 'stay'),
    chased: W(4, 'chased'), my4: W(4, 'my'), stayed: W(4, 'stayed'), gold: W(5, 'gold'), the5: W(5, 'the', 1), blink: W(5, 'blink'), now6: W(6, 'now'),
    h1: H(1).beats, h2: H(2).beats, h3: H(3).beats, h4: H(4).beats, L, H,
  };
  const C = [
    ['town', 0, 'low'], ['rockCU', T.except - 0.12, 'top'],
    ['h1a', H(1).start - 0.2, 'top'], ['h1b', T.h1[1] - 0.3, 'top'], ['h1c', T.h1[2] - 0.28, 'low'],
    ['kevin', L(1).start - 0.15, 'top'], ['grandma', T.grandma - 0.12, 'top'],
    ['rockTalk', L(2).start - 0.15, 'top'],
    ['h2a', H(2).start - 0.25, 'top'], ['h2b', T.h2[1] - 0.35, 'top'], ['h2c', T.h2[2] - 0.35, 'top'],
    ['show', L(3).start - 0.15, 'top'], ['laugh', T.everyone3 - 0.1, 'top'], ['judge', T.then - 0.15, 'top'],
    ['h3a', H(3).start - 0.2, 'top'], ['h3b', T.h3[1] - 0.3, 'top'], ['h3c', T.h3[2] - 0.3, 'top'],
    ['chase', H(3).end + 0.05, 'top'], ['stayed', T.my4 - 0.1, 'top'],
    ['gold', L(5).start - 0.16, 'top'], ['blink', T.the5 - 0.15, 'top'],
    ['lineup', L(6).start - 0.18, 'top'], ['coach', T.now6 + 1.0, 'top'],
    ['class', H(4).start - 0.15, 'top'], ['unimpressed', T.h4[2] + 0.75, 'low'],
  ];
  const cuts = C.map(([id, start, cap]) => ({ id, start: Math.round(start * 30) / 30, cap }));
  cuts.forEach((c, k) => c.end = k + 1 < cuts.length ? cuts[k + 1].start : 40.0);
  return { T, cuts };
}
