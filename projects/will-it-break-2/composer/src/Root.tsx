import React from 'react';
import {AbsoluteFill, Composition, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Video} from '@remotion/media';
import {loadFont} from '@remotion/fonts';

loadFont({family: 'Inter Tight', url: staticFile('inter-tight-latin-800-normal.woff2'), weight: '800'});
loadFont({family: 'Inter', url: staticFile('inter-700-normal.woff2'), weight: '700'});

// TikTok / Reels safe zone for 1080x1920: keep text inside x 60..900, y 230..1450
const SAFE = {left: 60, right: 180, top: 230, bottom: 470};

// A pill that springs in, holds, and drops out. Used for slow-mo tags and readouts.
const Pill: React.FC<{text: string; color: string; y: number; size?: number; outAt: number}> = ({text, color, y, size = 54, outAt}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const inS = spring({frame, fps, config: {damping: 14, stiffness: 180}});
  const outS = spring({frame: frame - outAt, fps, config: {damping: 20}});
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: y, display: 'flex', justifyContent: 'center'}}>
      <div style={{
        background: color, color: 'white', fontFamily: 'Inter', fontWeight: 700, fontSize: size, letterSpacing: 2,
        padding: `${size * 0.28}px ${size * 0.7}px`, borderRadius: 999, boxShadow: '0 10px 30px rgba(0,0,0,.25)',
        scale: String(interpolate(inS - outS, [0, 1], [0.6, 1])), opacity: inS - outS,
        translate: `0px ${interpolate(inS, [0, 1], [40, 0])}px`,
      }}>{text}</div>
    </div>
  );
};

// A big number readout that counts up with an ease-out and a springy landing
const Readout: React.FC<{value: number; unit: string; label: string; durationS: number}> = ({value, unit, label, durationS}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const v = interpolate(frame, [0, durationS * fps], [0, value], {extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1)});
  const pop = spring({frame, fps, config: {damping: 11}});
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: 1180, textAlign: 'center', color: 'white', scale: String(pop)}}>
      <div style={{fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 150, lineHeight: 1, WebkitTextStroke: '8px #111', paintOrder: 'stroke fill'}}>
        {v.toFixed(value < 10 ? 1 : 0)} <span style={{fontSize: 70}}>{unit}</span>
      </div>
      <div style={{fontFamily: 'Inter', fontWeight: 700, fontSize: 40, marginTop: 10, textShadow: '0 3px 10px rgba(0,0,0,.6)'}}>{label}</div>
    </div>
  );
};

const Title: React.FC<{text: string}> = ({text}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame, fps, config: {damping: 10, stiffness: 160}});
  return (
    <div style={{position: 'absolute', left: SAFE.left, right: SAFE.right, top: 300, textAlign: 'center',
      fontFamily: 'Inter Tight', fontWeight: 800, fontSize: 120, color: '#ffd23f', WebkitTextStroke: '10px #111', paintOrder: 'stroke fill',
      scale: String(interpolate(s, [0, 1], [1.8, 1])), opacity: Math.min(1, s * 2), rotate: `${interpolate(s, [0, 1], [-8, -2])}deg`}}>
      {text}
    </div>
  );
};

export const Ep2Test: React.FC = () => {
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill style={{background: 'black'}}>
      <Video src={staticFile('test_silent.mp4')} style={{width: 1080, height: 1920, objectFit: 'cover'}} />
      <Sequence from={0.2 * fps} durationInFrames={2.2 * fps}><Title text="MEET DASH" /></Sequence>
      <Sequence from={4.6 * fps} durationInFrames={3.3 * fps}><Pill text="4× SLOW-MO" color="#e5443a" y={260} outAt={3.0 * fps} /></Sequence>
      <Sequence from={5.1 * fps} durationInFrames={2.8 * fps}><Readout value={32} unit="mph" label="hits concrete (simulated)" durationS={0.6} /></Sequence>
      <Sequence from={8.1 * fps} durationInFrames={2.9 * fps}><Pill text="3× SLOW-MO" color="#2a7de1" y={260} outAt={2.6 * fps} /></Sequence>
      <Sequence from={9.0 * fps} durationInFrames={2.0 * fps}><Readout value={4.0} unit="mph" label="reaches the soil (simulated)" durationS={0.6} /></Sequence>
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition id="Ep2Test" component={Ep2Test} durationInFrames={330} fps={30} width={1080} height={1920} />
);
