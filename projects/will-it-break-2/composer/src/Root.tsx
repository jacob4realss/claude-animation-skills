import React from 'react';
import {AbsoluteFill, Composition, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Video} from '@remotion/media';
import {loadFont} from '@remotion/fonts';
import WORDS from './data/words.json';
import B from './data/beats.json';
import FALL from './data/phone_fall.json';
import RACE from './data/race.json';

loadFont({family: 'Inter Tight', url: staticFile('inter-tight-latin-800-normal.woff2'), weight: '800'});
loadFont({family: 'Inter', url: staticFile('inter-700-normal.woff2'), weight: '700'});

type W = {w: string; s: number; e: number};
const FPS = 30;
const SAFE = {left: 70, right: 170};             // keep clear of the right-hand button column
const stroke = (px: number) => ({WebkitTextStroke: `${px}px #111`, paintOrder: 'stroke fill' as const});
const MPH = 2.23694;

// ---------------- captions: 1-3 words, the spoken word lights up ----------------
const SMALL = new Set(['a', 'an', 'the', 'at', 'to', 'of', 'in', 'on', 'and', 'or', 'but', 'so', 'it', 'is', 'out']);
function chunks(words: W[]) {
  const out: W[][] = []; let cur: W[] = [];
  words.forEach((w, i) => {
    cur.push(w);
    const text = cur.map(x => x.w).join(' ');
    const stop = /[.,?!;:]$/.test(w.w);
    const dangling = SMALL.has(w.w.toLowerCase()) && i + 1 < words.length;
    if (stop || ((cur.length >= 3 || text.length >= 16) && !dangling)) { out.push(cur); cur = []; }
  });
  if (cur.length) out.push(cur);
  return out;
}
const GROUPS = chunks(WORDS as W[]);
const Caption: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const gi = GROUPS.findIndex((g, i) => t >= g[0].s && (i + 1 >= GROUPS.length || t < GROUPS[i + 1][0].s) && t < g[g.length - 1].e + 0.6);
  if (gi < 0) return null;
  const g = GROUPS[gi];
  const pop = spring({frame: frame - Math.round(g[0].s * FPS), fps: FPS, config: {damping: 12, stiffness: 220}});
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: 1215, textAlign: 'center', scale: String(interpolate(pop, [0, 1], [0.82, 1])), opacity: pop}}>
      {g.map((w, i) => {
        const on = t >= w.s - 0.02;
        return <span key={i} style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 82, lineHeight: 1.05, color: on ? '#ffffff' : 'rgba(255,255,255,0.55)', ...stroke(9),
          textShadow: '0 8px 0 rgba(0,0,0,.28)', marginRight: 18, display: 'inline-block', translate: `0px ${on ? 0 : 6}px`}}>
          {w.w.replace(/[.,;:]$/, '').replace('2024', '2024').toUpperCase()}</span>;
      })}
    </div>
  );
};

// ---------------- tags / readouts / cards ----------------
const Pill: React.FC<{text: string; color: string; top?: number; size?: number; dur: number}> = ({text, color, top = 250, size = 50, dur}) => {
  const frame = useCurrentFrame();
  const inS = spring({frame, fps: FPS, config: {damping: 14, stiffness: 190}});
  const outS = spring({frame: frame - (dur * FPS - 9), fps: FPS, config: {damping: 20}});
  const v = Math.max(0, inS - outS);
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top, display: 'flex', justifyContent: 'center'}}>
      <div style={{background: color, color: 'white', fontFamily: 'Inter', fontWeight: 700, fontSize: size, letterSpacing: 2, padding: `${size * 0.28}px ${size * 0.7}px`,
        borderRadius: 999, boxShadow: '0 10px 30px rgba(0,0,0,.25)', opacity: v, scale: String(interpolate(v, [0, 1], [0.6, 1])), translate: `0px ${interpolate(inS, [0, 1], [30, 0])}px`}}>{text}</div>
    </div>
  );
};
const Big: React.FC<{value: string; unit?: string; label?: string; top?: number; dur: number}> = ({value, unit, label, top = 360, dur}) => {
  const frame = useCurrentFrame();
  const inS = spring({frame, fps: FPS, config: {damping: 12}});
  const outS = spring({frame: frame - (dur * FPS - 9), fps: FPS, config: {damping: 20}});
  const v = Math.max(0, inS - outS);
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top, textAlign: 'center', color: 'white', opacity: v, scale: String(interpolate(v, [0, 1], [0.7, 1]))}}>
      <div style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 132, lineHeight: 1, fontVariantNumeric: 'tabular-nums', ...stroke(8)}}>
        {value}{unit ? <span style={{fontSize: 62}}> {unit}</span> : null}
      </div>
      {label ? <div style={{fontFamily: 'Inter', fontWeight: 700, fontSize: 38, marginTop: 12, textShadow: '0 3px 12px rgba(0,0,0,.7)'}}>{label}</div> : null}
    </div>
  );
};
// live readouts driven by the baked physics
const FallHUD: React.FC = () => { // S2: the phone's real fall: speed climbs then flattens while height keeps dropping
  const f = useCurrentFrame();
  const i = Math.min(FALL.speeds.length - 1, f);
  const mph = FALL.speeds[i] * MPH, ft = 16000 + FALL.y[i] * 3.28084;
  const inS = spring({frame: f, fps: FPS, config: {damping: 14}});
  const row = (label: string, value: string) => (
    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 24}}>
      <span style={{fontFamily: 'Inter', fontWeight: 700, fontSize: 36, color: 'rgba(255,255,255,.85)'}}>{label}</span>
      <span style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 76, color: 'white', fontVariantNumeric: 'tabular-nums', ...stroke(6)}}>{value}</span>
    </div>
  );
  return (
    <div style={{position: 'absolute', left: 120, right: 220, top: 250, padding: '22px 34px', borderRadius: 28, background: 'rgba(12,18,28,.55)', opacity: inS, translate: `0px ${interpolate(inS, [0, 1], [-30, 0])}px`}}>
      {row('HEIGHT', `${Math.round(ft).toLocaleString('en-US')} ft`)}
      {row('SPEED', `${Math.round(mph)} mph`)}
    </div>
  );
};
const PhoneSpeed: React.FC<{tr0: number; dur: number}> = ({tr0, dur}) => {
  const f = useCurrentFrame();
  const i = Math.min(FALL.speeds.length - 1, Math.round(tr0 * FPS) + f);
  return <Big value={String(Math.round(FALL.speeds[i] * MPH))} unit="mph" label="this tumble (simulated) · range 30–100 mph" dur={dur} />;
};
const MelonSpeed: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const tr = 0.6 + (f / FPS) * 2, i = Math.min(RACE.melon.length - 1, Math.round(tr * FPS));
  return <Big value={String(Math.round(RACE.melon[i] * MPH))} unit="mph" label="watermelon, still speeding up (est.)" dur={dur} />;
};
const Title: React.FC = () => {
  const f = useCurrentFrame();
  const a = spring({frame: f, fps: FPS, config: {damping: 10, stiffness: 160}});
  const b = spring({frame: f - 8, fps: FPS, config: {damping: 9, stiffness: 170}});
  const c = spring({frame: f - 18, fps: FPS, config: {damping: 14}});
  const out = spring({frame: f - 72, fps: FPS, config: {damping: 18}});
  const w = (s: number, txt: string, col: string, top: number, rot: number) => (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top, textAlign: 'center', fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 140, color: col, ...stroke(11),
      textShadow: '0 14px 0 rgba(0,0,0,.3)', opacity: Math.min(1, s * 2) * (1 - out), scale: String(interpolate(s, [0, 1], [2.2, 1])), rotate: `${rot}deg`, translate: `0px ${-out * 500}px`}}>{txt}</div>
  );
  return (<>
    {w(a, 'WILL IT', '#ffffff', 300, -2)}
    {w(b, 'BREAK?', '#ffd23f', 445, 2)}
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: 630, display: 'flex', justifyContent: 'center', opacity: c * (1 - out), translate: `0px ${-out * 480}px`}}>
      <span style={{background: '#e5443a', color: 'white', fontFamily: 'Inter', fontWeight: 700, fontSize: 44, letterSpacing: 3, padding: '14px 34px', borderRadius: 999}}>EP. 2 · THE PHONE</span>
    </div>
  </>);
};
const InfoCard: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const inS = spring({frame: f, fps: FPS, config: {damping: 14}});
  const outS = spring({frame: f - (dur * FPS - 10), fps: FPS, config: {damping: 20}});
  const v = Math.max(0, inS - outS);
  const line = (k: number, txt: string, big = false) => {
    const s = spring({frame: f - 6 - k * 7, fps: FPS, config: {damping: 14}});
    return <div style={{fontFamily: big ? 'Inter Tight' : 'Inter', fontWeight: big ? 800 : 700, fontSize: big ? 64 : 40, color: big ? '#111' : '#333', opacity: s, translate: `${(1 - s) * 40}px 0px`, marginTop: big ? 0 : 12}}>{txt}</div>;
  };
  return (
    <div style={{position: 'absolute', left: 110, right: 210, top: 300, background: 'rgba(255,255,255,.94)', borderRadius: 34, padding: '34px 40px', boxShadow: '0 20px 60px rgba(0,0,0,.3)',
      opacity: v, scale: String(interpolate(v, [0, 1], [0.85, 1]))}}>
      <div style={{fontFamily: 'Inter', fontWeight: 700, fontSize: 30, letterSpacing: 4, color: '#e5443a'}}>REAL STORY</div>
      {line(0, 'January 2024', true)}
      {line(1, 'Portland, Oregon')}
      {line(2, 'A door plug blew off a plane')}
      {line(3, 'at about 16,000 ft')}
    </div>
  );
};
const Split: React.FC = () => {
  const f = useCurrentFrame();
  const s = spring({frame: f, fps: FPS, config: {damping: 16}});
  const lab = (txt: string, sub: string, col: string, top: number) => (
    <div style={{position: 'absolute', left: 60, top, opacity: s, translate: `${(1 - s) * -60}px 0px`}}>
      <div style={{display: 'inline-block', background: col, color: 'white', fontFamily: 'Inter', fontWeight: 700, fontSize: 40, letterSpacing: 2, padding: '10px 26px', borderRadius: 999}}>{txt}</div>
      <div style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 56, color: 'white', marginTop: 10, ...stroke(6)}}>{sub}</div>
    </div>
  );
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 958, overflow: 'hidden'}}>
        <Video src={staticFile('insertA.mp4')} style={{width: 1080, height: 1920, translate: '0px -480px'}} />
      </div>
      <div style={{position: 'absolute', left: 0, top: 962, width: 1080, height: 958, overflow: 'hidden'}}>
        <Video src={staticFile('insertB.mp4')} style={{width: 1080, height: 1920, translate: '0px -560px'}} />
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: 956, height: 8, background: 'white', scale: `${s} 1`}} />
      <div style={{position: 'absolute', right: 60, top: 250, opacity: s, background: '#e5443a', color: 'white', fontFamily: 'Inter', fontWeight: 700, fontSize: 34, letterSpacing: 2, padding: '8px 22px', borderRadius: 999}}>BOTH 4× SLOW-MO</div>
      {lab('CONCRETE', 'stops in a split second', '#e5443a', 250)}
      {lab('BUSH', 'stops over inches', '#2bb37a', 1000)}
    </AbsoluteFill>
  );
};

const S = (k: keyof typeof B) => Math.round((B[k] as number) * FPS);
export const Ep2: React.FC = () => {
  const {fps} = useVideoConfig();
  const seg = (a: keyof typeof B, b: keyof typeof B) => ({from: S(a), durationInFrames: S(b) - S(a)});
  return (
    <AbsoluteFill style={{background: 'black'}}>
      <Video src={staticFile('silent.mp4')} style={{width: 1080, height: 1920, objectFit: 'cover'}} />
      <Sequence {...seg('s13', 's14')}><Split /></Sequence>
      <Sequence from={0.15 * fps} durationInFrames={2.7 * fps}><Title /></Sequence>
      <Sequence {...seg('s2', 's3')}><FallHUD /></Sequence>
      <Sequence from={S('eggHit')} durationInFrames={S('s5') - S('eggHit')}><Pill text="4× SLOW-MO" color="#e5443a" dur={(S('s5') - S('eggHit')) / fps} /></Sequence>
      <Sequence {...seg('s5', 's6')}><Pill text="2× SPEED" color="#2a7de1" dur={(S('s6') - S('s5')) / fps} /></Sequence>
      <Sequence {...seg('s5', 's6')}><MelonSpeed dur={(S('s6') - S('s5')) / fps} /></Sequence>
      <Sequence from={S('melonHit')} durationInFrames={S('s7') - S('melonHit')}><Pill text="4× SLOW-MO" color="#e5443a" dur={(S('s7') - S('melonHit')) / fps} /></Sequence>
      <Sequence from={S('s7') + 6} durationInFrames={S('s8') - S('s7') - 6}><PhoneSpeed tr0={5} dur={(S('s8') - S('s7') - 6) / fps} /></Sequence>
      <Sequence from={S('concreteHit')} durationInFrames={S('s9') - S('concreteHit')}><Pill text="4× SLOW-MO" color="#e5443a" dur={(S('s9') - S('concreteHit')) / fps} /></Sequence>
      <Sequence from={S('concreteHit') + 4} durationInFrames={S('s9') - S('concreteHit') - 4}><Big value="32" unit="mph" label="hits concrete (simulated)" dur={(S('s9') - S('concreteHit') - 4) / fps} /></Sequence>
      <Sequence {...seg('s10', 's11')}><Pill text="4× SLOW-MO" color="#2bb37a" dur={(S('s11') - S('s10')) / fps} /></Sequence>
      <Sequence from={S('bushHit') + 45} durationInFrames={S('s11') - S('bushHit') - 45}><Big value="4" unit="mph" label="when it reaches the soil (simulated)" dur={(S('s11') - S('bushHit') - 45) / fps} /></Sequence>
      <Sequence from={S('s11') + 6} durationInFrames={S('s12') - S('s11') + 30}><InfoCard dur={(S('s12') - S('s11') + 30) / fps} /></Sequence>
      <Sequence from={S('screenOn')} durationInFrames={S('s13') - S('screenOn')}><Pill text="STILL WORKING ✓" color="#2bb37a" top={300} size={56} dur={(S('s13') - S('screenOn')) / fps} /></Sequence>
      <Caption />
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition id="Ep2" component={Ep2} durationInFrames={Math.round(B.end * FPS)} fps={FPS} width={1080} height={1920} />
);
