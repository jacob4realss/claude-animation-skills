#!/usr/bin/env bash
# Final: 3D picture (silent.mp4) -> Remotion captions + HUSS! -> voice + score/SFX bed at -14 LUFS.
set -e
cd "$(dirname "$0")"
OUT=${1:-../../out/in-this-town-orange-slippers.mp4}
mkdir -p ../../out composer/src/data
../../kit/.venv/bin/python audio/mix.py
cp src/cuts.js src/beats.json composer/src/data/ && cp audio/vo.words.json composer/src/data/words.json
cp silent.mp4 composer/public/silent.mp4
(cd composer && npx remotion render Town ../../../out/itt-picture.mp4 --concurrency=2 --muted 2>&1 | grep -E "Encoded [0-9]+/[0-9]+$|rror" | tail -2)
ffmpeg -v error -y -i ../../out/itt-picture.mp4 -i audio/vo.wav -i audio/bed.wav -filter_complex "\
[1:a]aformat=sample_rates=44100:channel_layouts=mono,apad=whole_dur=40.2[vo];[2:a]aformat=sample_rates=44100:channel_layouts=mono,volume=-8dB[bed];\
[vo][bed]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,volume=2dB,alimiter=limit=0.84:level=false,aformat=channel_layouts=stereo[a]" \
  -map 0:v -map "[a]" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 44100 -movflags +faststart -t 40.0 "$OUT"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of compact "$OUT"
