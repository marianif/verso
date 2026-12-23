# Verso — launch film

A 10-second, 1920×1080, 60 fps silent launch film for X, built as a HyperFrames
project (HTML + GSAP timeline, rendered frame by frame).

- **Film:** [`verso-launch-10s.mp4`](verso-launch-10s.mp4)
- **Poster (end card frame):** [`verso-launch-poster.png`](verso-launch-poster.png)

## Storyboard

| Time | Beat |
| --- | --- |
| 0.0–0.9 s | Brand cold open: mark + *verso* + “Give it another turn.”, zoom-through |
| 0.8–3.2 s | X-style composer: the Italian post types itself in, words get selected, the pill `Translate → EN` springs under the caret |
| 3.2–6.0 s | Translation card: skeleton, English streams in, meta `DeepSeek V4.1 Flash 1214 · Fast`, cursor clicks `Replace` |
| 6.0–7.4 s | Post flips to English word by word; card shrinks to `✓ Text replaced` and leaves |
| 7.4–10.0 s | End card: mark + `verso.`, tagline, `29 models · 25 languages · Free models included`, CTA `github.com/marianif/verso` + `Early access · Brave & Chrome` |

Copy on screen is English. The demo post is Italian on purpose (it is the text being translated).

## Files

```
index.html                  root composition (10 s, 1920×1080, 60 fps, mounts the film scene)
compositions/film.html      the whole film: styles, markup and the paused GSAP timeline
assets/vendor/gsap.min.js   GSAP 3.15, vendored so renders need no network
assets/grain.png            grain overlay tile
verso-launch-10s.mp4        rendered film (H.264, silent)
verso-launch-poster.png     last-frame poster
```

## Render locally

From this folder, using the HyperFrames CLI:

```sh
node ~/.config/opencode/skills/hyperframes/scripts/plugin-cli.mjs check
node ~/.config/opencode/skills/hyperframes/scripts/plugin-cli.mjs render -o verso-launch-10s.mp4 --fps 60 --quality delivery --format mp4
```

Notes:
- Typography uses the brand faces **Avenir Next** and **Iowan Old Style**, declared with
  `@font-face` `local()` sources: the render machine must have them installed (macOS does).
  The HyperFrames lint reports this as `font_face_local_only` warnings; that is expected.
- The film is silent by request (no audio track).
