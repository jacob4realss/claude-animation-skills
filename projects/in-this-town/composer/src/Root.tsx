import React from 'react';
import {AbsoluteFill, Composition, Sequence, interpolate, spring, staticFile, useCurrentFrame} from 'remotion';
import {Video} from '@remotion/media';
import {loadFont} from '@remotion/fonts';
import WORDS from './data/words.json';
import B from './data/beats.json';
import {timeline} from './data/cuts.js';

loadFont({family: 'Inter Tight', url: staticFile('inter-tight-latin-800-normal.woff2'), weight: '800'});

type W = {w: string; s: number; e: number};
const FPS = 30;
const {T, cuts} = timeline(B as any) as {T: any; cuts: {id: string; start: number; end: number; cap: string}[]};
const SAFE = {left: 70, right: 170};
// caption band per shot, measured on the rendered frames (y of the top of the text block, 1080x1920)
const Y: Record<string, number> = {top: 300, low: 1190};
const YOVER: Record<string, number> = {kevin: 640, examine: 1150, laugh: 1190, silver: 1190, reveal1st: 230, lineup: 1190, coach: 1190};
// HUSS! placement per shot where the default band would cover a head (y, x offset, scale)
const HPOS: Record<string, {y: number; x: number; s: number}> = {h2a: {y: 770, x: 190, s: 0.8}, h2b: {y: 770, x: 190, s: 0.8}, class: {y: 1290, x: 0, s: 0.85}};
const cutAt = (t: number) => cuts.find(c => t >= c.start && t < c.end) || cuts[cuts.length - 1];
const capY = (t: number) => { const c = cuts.find(c => t >= c.start && t < c.end) || cuts[cuts.length - 1]; return YOVER[c.id] ?? Y[c.cap]; };

// short phrase groups (max two lines), spelled from the script; yellow = emphasis
const GROUPS_TXT = [
  'In this town,', 'everyone buys expensive shoes.', 'Except me.',
  'Kevin bought shoes', 'with rocket boosters.', 'Grandma bought', 'the premium subscription.',
  'I had slippers.', 'So I practiced.',
  'On competition day,', 'everyone laughed.', 'Then I jumped.',
  'I cleared the bar.', 'My slipper', 'cleared the stadium.',
  'The mayor gave me silver.', 'He gave my slipper gold.',
  'Now everyone wants', 'my training program.',
];
const EMPH = new Set(['expensive', 'except', 'me', 'rocket', 'boosters', 'premium', 'subscription', 'slippers', 'practiced', 'laughed', 'jumped', 'bar', 'stadium', 'silver', 'gold', 'training', 'program']);
const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const GROUPS: W[][] = (() => {
  const ws = WORDS as W[]; let i = 0;
  return GROUPS_TXT.map(g => { const n = g.split(' ').length; const out = ws.slice(i, i + n); i += n;
    if (out.map(w => clean(w.w)).join(' ') !== g.split(' ').map(clean).join(' ')) throw new Error('caption/word mismatch at: ' + g);
    return out; });
})();
const LINE_END = (B as any).lines.map((l: any) => l.end) as number[];

const Caption: React.FC = () => {
  const frame = useCurrentFrame(); const t = frame / FPS;
  const gi = GROUPS.findIndex((g, i) => {
    const endOfLine = LINE_END.find(e => e >= g[g.length - 1].s - 0.01) ?? 99;
    const next = i + 1 < GROUPS.length ? GROUPS[i + 1][0].s : 99;
    return t >= g[0].s - 0.05 && t < Math.min(next - 0.03, endOfLine + 0.35);
  });
  if (gi < 0) return null;
  const g = GROUPS[gi];
  const f0 = Math.round((g[0].s - 0.05) * FPS);
  const pop = spring({frame: frame - f0, fps: FPS, config: {damping: 13, stiffness: 240}});
  const y = capY(g[0].s);
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: y, textAlign: 'center', scale: String(interpolate(pop, [0, 1], [0.8, 1])), opacity: Math.min(1, pop * 1.4)}}>
      {g.map((w, i) => (
        <span key={i} style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 84, lineHeight: 1.08, color: EMPH.has(clean(w.w)) ? '#ffd83a' : '#ffffff',
          WebkitTextStroke: '11px #141018', paintOrder: 'stroke fill', textShadow: '0 7px 0 rgba(0,0,0,.35)', marginRight: 20, display: 'inline-block'}}>
          {w.w.replace(/[,]$/, '').toUpperCase()}</span>
      ))}
    </div>
  );
};

// "HUSS!" on every exhalation
const HUSS = (B as any).huss.flatMap((h: any) => h.beats as number[]) as number[];
const Huss: React.FC = () => {
  const frame = useCurrentFrame(); const t = frame / FPS;
  const k = HUSS.findIndex((b, i) => t >= b - 0.03 && t < Math.min(b + 0.62, HUSS[i + 1] ?? 99) - 0.02);
  if (k < 0) return null;
  const b = HUSS[k], n = k % 3;
  const pop = spring({frame: frame - Math.round((b - 0.03) * FPS), fps: FPS, config: {damping: 9, stiffness: 320}});
  const hp = HPOS[cutAt(b).id];
  const y = hp ? hp.y : capY(b) + (capY(b) < 900 ? 0 : -30);
  const x = hp ? hp.x : [-150, 0, 150][n];
  const sc = hp ? hp.s : 1;
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: y, display: 'flex', justifyContent: 'center'}}>
      <div style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 150, color: '#ffd83a', WebkitTextStroke: '14px #141018', paintOrder: 'stroke fill',
        textShadow: '0 10px 0 rgba(0,0,0,.35)', translate: `${x}px 0px`, rotate: `${[-6, 4, -3][n]}deg`, scale: String(interpolate(pop, [0, 1], [0.4, (1 + 0.12 * n) * sc]))}}>HUSS!</div>
    </div>
  );
};

export const Town: React.FC = () => (
  <AbsoluteFill style={{background: 'black'}}>
    <Video src={staticFile('silent.mp4')} style={{width: 1080, height: 1920, objectFit: 'cover'}} />
    <Caption />
    <Huss />
  </AbsoluteFill>
);
export const RemotionRoot: React.FC = () => (
  <Composition id="Town" component={Town} durationInFrames={1200} fps={FPS} width={1080} height={1920} />
);
