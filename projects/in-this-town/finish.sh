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
# raw mix (voice + bed at -8 dB), then one static gain to -14 LUFS and a peak limiter (keeps the punchline dip and the dead stop)
ffmpeg -v error -y -i audio/vo.wav -i audio/bed.wav -filter_complex "\
[0:a]aformat=sample_rates=44100:channel_layouts=mono,apad=whole_dur=40.0[vo];[1:a]aformat=sample_rates=44100:channel_layouts=mono,volume=-8dB[bed];\
[vo][bed]amix=inputs=2:duration=longest:normalize=0[a]" -map "[a]" -t 40.0 audio/raw_mix.wav
meas() { ffmpeg -nostats -i "$1" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}'; }
lim() { ffmpeg -v error -y -i audio/raw_mix.wav -af "volume=${1}dB,alimiter=limit=0.84:level=false:attack=3:release=60" audio/final_mix.wav; }
G=$(python3 -c "print(round(-14.0 - ($(meas audio/raw_mix.wav)), 2))"); lim $G
G=$(python3 -c "print(round($G + (-14.0 - ($(meas audio/final_mix.wav))), 2))"); lim $G
echo "static gain $G dB -> $(meas audio/final_mix.wav) LUFS"
ffmpeg -v error -y -i ../../out/itt-picture.mp4 -i audio/final_mix.wav -filter_complex "[1:a]aformat=channel_layouts=stereo[a]" \
  -map 0:v -map "[a]" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 44100 -movflags +faststart -t 40.0 "$OUT"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of compact "$OUT"
