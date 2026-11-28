#!/usr/bin/env bash
# Renders the picture one shot per chunk (frame-aligned) into seg/, skipping chunks that already exist.
# Re-render a shot by deleting its seg/NN.mp4.   Usage: bash render_all.sh
set -e
cd "$(dirname "$0")"
FPS=30
readarray -t B < <(node -e "
import('./src/beats.js').then(({BEATS:b})=>{const k=['s1','s2','s3a','s3b','s4','s5','s6','s7a','s7b','s8','s9','s10','s11','s12','s13','end'];console.log(k.map(x=>Math.round(b[x]*$FPS)).join('\n'))})")
mkdir -p seg
for i in $(seq 0 $((${#B[@]} - 2))); do
  f0=${B[$i]}; f1=${B[$((i+1))]}; out=$(printf 'seg/%02d.mp4' $i)
  [ -s "$out" ] && continue
  from=$(python3 -c "print($f0/$FPS)"); to=$(python3 -c "print(($f1+0.5)/$FPS)")
  echo "shot $i frames $f0-$((f1-1))"
  node render.mjs video "$out.tmp.mp4" $FPS "$from" "$to" 2>&1 | grep -v "GPU stall" | tail -1
  mv "$out.tmp.mp4" "$out"
done
ls seg/ | grep -E '^[0-9]+\.mp4$' | sed "s/^/file /" > seg/list.txt
ffmpeg -v error -y -f concat -safe 0 -i seg/list.txt -c copy silent.mp4
echo "frames: $(ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames -of csv=p=0 silent.mp4)"
