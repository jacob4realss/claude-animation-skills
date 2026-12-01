# Will It Break? Ep. 1: the penny

A 60 s TikTok (1080x1920) built on the `zach-d-films` three.js engine, with camera rules from
`motion-doctrine` and `cartoon-3d-short`, a HyperFrames title overlay and an ElevenLabs voice
("Ethan – Energetic YouTube Narrator", eleven_v4).

| File | What |
|---|---|
| `src/beats.js` | Every shot start and action beat. Picture and sound both read it. |
| `src/shots.js` | The 15 shots. Falls share `fallRig` (drag physics: v = vt·tanh(gt/vt)). |
| `src/city.js` | Facade (with motion-blurred variants), street, car, penny, golf ball, bowling ball, arrows, labels, cracks, debris, dust, people. |
| `audio/take1.mp3` | The ElevenLabs take. `audio/pad.py` adds the pauses at the impacts and writes `audio/vo.wav`. |
| `audio/mix.py` | Synthesized score and SFX on the beats, ducked under the voice: `audio/bed.wav`. |
| `overlay/title/` | HyperFrames composition for the title card, rendered to ProRes 4444 with alpha. |

Rebuild:
```bash
../../kit/.venv/bin/python audio/pad.py                    # vo.wav from the take
node render.mjs stills 2,15.5,48.6 stills                  # check frames
bash render_all.sh                                         # picture, one chunk per shot -> silent.mp4
node <hyperframes cli> render overlay/title -o overlay/title.mov --format mov --fps 30
bash finish.sh                                             # -> ../../out/will-it-break.mp4
```

Physics used on screen: a penny's terminal speed is about 25 mph (Bloomfield; Scientific American).
The golf ball (~85 mph) and bowling ball (~180 mph) terminal speeds come from the drag formula with
Cd 0.3 / 0.47; the bowling ball reaches about 140-150 mph after a ~380 m fall.
