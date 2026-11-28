#!/usr/bin/env bash
# Final assembly: 720p picture -> 1080x1920, HyperFrames title overlay, voice + bed mixed to -14 LUFS.
set -e
cd "$(dirname "$0")"
OUT=${1:-../../out/will-it-break.mp4}
../../kit/.venv/bin/python audio/mix.py
ffmpeg -v error -y -i silent.mp4 -i overlay/title.mov -i audio/vo.wav -i audio/bed.wav -filter_complex "\
[0:v]scale=1080:1920:flags=lanczos,format=yuv420p[bg];\
[bg][1:v]overlay=0:0:eof_action=pass:format=auto,format=yuv420p[v];\
[2:a]volume=12dB,apad=whole_dur=60.5[vo];[3:a]volume=-6dB[bed];\
[vo][bed]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 44100 -movflags +faststart -t 59.9 "$OUT"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height -of compact "$OUT"
