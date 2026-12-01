// The cut list, derived from the measured voice track (src/beats.json). Shared by the 3D renderer,
// the render script and the Remotion caption layer, so picture, captions and sound stay in sync.
// cap: where captions sit in that shot ('top' or 'low'), chosen to keep faces and action clear.
export function timeline(B) {
  const L = i => B.lines.find(l => l.i === i), H = n => B.huss.find(h => h.n === n);
  const lineWords = i => B.words.filter(w => w.s >= L(i).start - 0.01 && w.s <= L(i).end);
  const W = (i, word, k = 0) => lineWords(i).filter(w => w.w.toLowerCase().replace(/[^a-z]/g, '') === word)[k].s;
  const T = {
    except: W(0, 'except'), grandma: W(1, 'grandma'), boosters: W(1, 'boosters'), subscription: W(1, 'subscription'),
    so: W(2, 'so'), practiced: W(2, 'practiced'), everyone3: W(3, 'everyone'), laughed: W(3, 'laughed'), then: W(3, 'then'),
    my4: W(4, 'my'), stadium: W(4, 'stadium'), he5: W(5, 'he'), gold: W(5, 'gold'), now6: W(6, 'now'),
    h1: H(1).beats, h2: H(2).beats, h3: H(3).beats, h4: H(4).beats,
    L, H,
  };
  const C = [
    ['town', 0, 'low'],
    ['slipperCU', T.except - 0.12, 'top'],
    ['h1a', H(1).start - 0.2, 'top'], ['h1b', T.h1[1] - 0.28, 'top'], ['h1c', T.h1[2] - 0.28, 'low'],
    ['kevin', L(1).start - 0.15, 'top'], ['grandma', T.grandma - 0.12, 'low'],
    ['examine', L(2).start - 0.15, 'top'],
    ['h2a', H(2).start - 0.2, 'top'], ['h2b', T.h2[1] - 0.3, 'top'], ['h2c', T.h2[2] - 0.3, 'top'],
    ['reveal', L(3).start - 0.15, 'low'], ['laugh', T.everyone3 - 0.1, 'top'],
    ['run', T.then - 0.15, 'top'], ['lookup', T.h3[0] - 0.85, 'low'],
    ['h3a', T.h3[0] - 0.25, 'top'], ['h3b', T.h3[1] - 0.3, 'low'], ['h3c', T.h3[2] - 0.3, 'top'],
    ['landing', H(3).end + 0.03, 'top'], ['flight', T.my4 - 0.1, 'low'], ['stunned', T.stadium + 0.3, 'top'],
    ['silver', L(5).start - 0.16, 'top'], ['reveal1st', T.he5 - 0.25, 'top'],
    ['lineup', L(6).start - 0.18, 'top'], ['coach', T.now6 + 1.45, 'top'],
    ['class', H(4).start - 0.15, 'top'], ['unimpressed', T.h4[2] + 0.72, 'low'],
  ];
  const cuts = C.map(([id, start, cap], k) => ({ id, start: Math.round(start * 30) / 30, cap }));
  cuts.forEach((c, k) => c.end = k + 1 < cuts.length ? cuts[k + 1].start : 40.0);
  return { T, cuts };
}
