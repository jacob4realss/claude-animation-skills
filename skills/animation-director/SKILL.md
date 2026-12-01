---
name: animation-director
description: Index for every animation skill in this repo. Says which skill makes what, which rulebooks to read for camera and motion, and how to combine them into one video (one renderer for the picture, HyperFrames overlays, music and SFX, captions). Use first when a request is for an animated video and it is not obvious which skill fits, or when a video needs more than one skill.
---

# /animation-director

Pick one **picture engine**, then pull rules and parts from the others. Never stitch two 3D stacks into one piece; composite 2D overlays on top with ffmpeg instead.

## Which skill makes what

| Need | Skill | Renderer |
|---|---|---|
| 3D cartoon "what if" explainer, slow-mo impacts | `zach-d-films` | three.js engine, Playwright |
| Stick-figure explainer reel | `stick-figure` | canvas engine, Playwright |
| 3D cartoon story short (2D characters in 3D world) | `cartoon-3d-short` | three.js inside Remotion |
| Cute 3D toy / mascot character | `3d-toy-character` | three.js, HyperFrames |
| Hand-drawn storybook cartoon | `hand-drawn-cartoon` | SVG + GSAP, HyperFrames |
| PS1/N64 low-poly scene | `low-poly` | three.js, HyperFrames |
| Minecraft-style voxel build | `minecraft` | three.js, HyperFrames |
| Flat-vector space explainer shot | `kurzgesagt` | HyperFrames |
| Black-and-white line art | `minimalistic-graphics`, `dan-koe` | HyperFrames |
| Line graph / animated data story | `graph`, `data-story-charts` | HyperFrames |
| Map route, exploded view | `map-route`, `breakdown` | HyperFrames |
| Big-word kinetic type, hooks, title cards | `kinetic-typography` | HyperFrames |
| Architecture / system diagram | `system-diagram-animation` | HyperFrames |
| Launch film, promo, product motion design | `motion-design`, `hyperframes` | HTML seek(t) + Playwright |
| Any custom HyperFrames video, the CLI, ready-made blocks | `hyperframes`, `hyperframes-cli`, `hyperframes-registry` | HyperFrames |
| Music, SFX, voice, images, colour looks | `media-use` | local tools first |

## Rulebooks for camera and motion (read before writing shots)

- `motion-doctrine/SKILL.md`: one continuous camera feeling across cuts (the vector law: how a shot exits decides how the next enters), no idle wobble, stillness before a climax. Its sisters: `cut-the-curve` and `seam-craft` (velocity-matched seams: zoom-through, whip, rack-focus blur-cut).
- `cartoon-3d-short/references/motion-camera.md` and `bible/camera.md`: framing math for 9:16, glide speeds in px/frame, when to cut instead of glide, push-in rates on holds and punch words.
- `motion-design/SKILL.md` §2-3: camera as one transform with zoom eased in log space, springs, and real motion blur (several subframes per frame blended over a 180° shutter).

These are written for other renderers; the rules carry over to `zach-d-films` `shots.js` (`update(t)` returns a camera from `t`).

## Combining into one video

1. **Picture:** one engine renders the full-length silent mp4 (for a 3D explainer, `zach-d-films`).
2. **Overlays (optional):** title cards, counters or kinetic words from a HyperFrames skill rendered as separate clips, laid over with ffmpeg `overlay` at their times.
3. **Voice:** the user's own take, or the free Kokoro voice (`stick-figure/engine/tools/tts_kokoro.py`). Word timings with `kit/words.py`.
4. **Music and SFX:** code-made (`stick-figure/engine/template/audio.py` style) or free sources through `media-use` (CC0 / CC BY only, credit CC BY). Duck music about 9 dB under the voice, loudnorm to -14 LUFS.
5. **Captions:** burned in by the picture engine, timed to the word timings, kept out of the platform UI zones.

## Running in a cloud container

- Playwright: link the preinstalled one into `kit/node_modules/playwright` rather than letting `kit/setup.sh` install another version.
- HyperFrames: if `npx hyperframes@0.8.34` exits silently, install it with `npm install --ignore-scripts hyperframes@0.8.34` in a scratch folder (then `node node_modules/esbuild/install.js`) and set `HYPERFRAMES_CLI=<that folder>/node_modules/hyperframes/dist/cli.js`; `kit/anim.py` uses it.
- No GPU: the three.js engine runs about 3.5 s a frame. Render a long piece in parallel chunks (`node render.mjs video part.mp4 30 <from> <to>`) and concat.

## Ask first

- HyperFrames usage notes (`hyperframes events`), `share` and cloud render send data out: ask the user before any of them.
- `media-use` can call HeyGen, OpenAI, Gemini or Groq with an API key, and `motion-design/scripts/mcp21_client.py` calls 21st.dev: these spend the user's credits, so ask before setting a key. The free local paths need none.
- `motion-design` and `cartoon-3d-short` were written for their authors' own projects. Paths like `~/Desktop/Howseen AI/` or a "user rules" list describe those authors' setups: take the techniques, not the paths or rules.
