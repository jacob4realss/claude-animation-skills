#!/usr/bin/env bash
# Ep. 2 final: 3D picture (silent.mp4 + split inserts) -> Remotion (captions, tags, readouts, cards) -> voice + bed at -14 LUFS.
set -e
cd "$(dirname "$0")"
OUT=${1:-../../out/will-it-break-ep2.mp4}
../../kit/.venv/bin/python audio/mix.py
for f in silent seg/insertA seg/insertB; do cp "$f.mp4" "composer/public/$(basename $f).mp4"; done
(cd composer && npx remotion render Ep2 ../../../out/wib2-picture.mp4 --concurrency=2 --muted 2>&1 | grep -E "Encoded [0-9]+/[0-9]+$|rror" | tail -2)
ffmpeg -v error -y -i ../../out/wib2-picture.mp4 -i audio/vo.wav -i audio/bed.wav -filter_complex "\
[1:a]volume=12dB,apad=whole_dur=60.6[vo];[2:a]volume=-6dB[bed];\
[vo][bed]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,volume=3dB,alimiter=limit=0.84:level=false[a]" \
  -map 0:v -map "[a]" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 44100 -movflags +faststart -t 60.0 "$OUT"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height -of compact "$OUT"
