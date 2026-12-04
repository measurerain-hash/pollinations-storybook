---
name: storybook-studio
description: Turn a one-line theme into a six-spread illustrated children's storybook with per-spread read-aloud narration and a page-turn HTML reader using Pollinations free text, image, and TTS models via Polli CLI.
---

# Storybook Studio

Make a small, finished picture book from a single theme. The skill writes the story, keeps the characters visually consistent, illustrates every spread, narrates each page, and renders a self-contained reader that works in any browser.

## What you get

- `storybook.html` — cover, page-turn reader, keyboard/swipe navigation, per-spread narration, print styles.
- `story.json` — the exact story, prompts, age range, art style, and model metadata.
- `images/spread-1…N.(jpg|svg)` — one illustration per spread, with a vector fallback if an image request fails.
- `audio/spread-1…N.mp3` — optional narration, one clip per spread.

## Prerequisites & authentication

1. Node.js 18 or newer (uses built-in `fetch`, `AbortSignal.timeout`, and `node:test`; zero npm dependencies).
2. Pollinations access, in this order:
   ```bash
   polli auth status
   # If not signed in:
   polli auth login
   ```
   Or set `POLLINATIONS_API_KEY` in the shell environment. Never paste a key into chat or commit it.

## Agent workflow

1. **Preview without spending anything**:
   ```bash
   node scripts/build-storybook.mjs --demo --theme "The Lantern Fox" --out ./examples/demo
   ```
   `--demo` uses a deterministic sample story and local vector art. No API calls, no Pollen.

2. **Build a real storybook**:
   ```bash
   node scripts/build-storybook.mjs \
     --theme "A small fox who borrows the moon" \
     --age 6-8 \
     --art gouache \
     --out ./output/lantern-fox
   ```
   Add `--audio` to synthesize one narration clip per spread:
   ```bash
   node scripts/build-storybook.mjs --theme "A moon kite" --age 3-5 --art papercut --audio --out ./output/moon-kite
   ```

3. **Verify the output**:
   - Open `storybook.html` in a browser.
   - Click **Open the book**, then use `←` / `→`, the arrow buttons, or swipe.
   - Click **Read aloud** on a spread if audio was generated.
   - Use the browser's Print dialog to export a landscape PDF; each spread gets its own page.

## Options

| Flag | Default | Notes |
| --- | --- | --- |
| `--theme` | `The Lantern Fox` | The one-line story seed. |
| `--age` | `6-8` | `3-5`, `6-8`, or `9-12`. |
| `--art` | `gouache` | `gouache`, `papercut`, `pencil`, or `clay`. |
| `--pages` | `6` | 4–8 spreads. |
| `--out` | `./storybook-output` | Output folder. |
| `--audio` | off | Generate per-spread MP3 narration. |
| `--demo` | off | Zero-API sample with vector art. |
| `--seed` | `42` | Image seed for reproducible illustrations. |
| `--title` | generated | Override the model's title. |
| `--help` | — | Print usage. |

## Models

| Capability | Model | Endpoint |
| --- | --- | --- |
| Story + image prompts | `openai/gpt-5.4-nano` | `POST https://gen.pollinations.ai/v1/chat/completions` |
| Illustrations | `tongyi-mai/z-image-turbo` | `GET https://gen.pollinations.ai/image/{prompt}` |
| Narration | `openai/tts-1` | `POST https://gen.pollinations.ai/v1/audio/speech` |

All three are `paid_only: false` at the time of writing. The script sends `Authorization: Bearer $POLLINATIONS_API_KEY` so a user's own balance is used when required.

## Story contract

The text model returns JSON with `title`, `subtitle`, `dedication`, `characters`, and exactly N `spreads`. Every spread has:

- `heading` — at most five words.
- `text` — 35–60 read-aloud words.
- `imagePrompt` — a scene description with the characters, setting, action, and mood.

`characters` is prepended to every image prompt so the same fox, scarf, lantern, or kite appears on every page. The script validates the shape and retries once if the model returns the wrong number of spreads.

## Failure handling

- Image failures fall back to a local vector scene for that spread and print a warning.
- TTS failures skip narration for that spread and print a warning.
- A missing API key fails with a clear message and points to `--demo` or `polli auth login`.
- The reader pauses the previous clip when a new one starts, and resets its label when a clip ends.

## Art direction

See [references/art-direction.md](references/art-direction.md) for age-band guidance, character consistency tips, and print notes.

## Quest

Built for [Pollinations Quest #20020](https://github.com/pollinations/pollinations/issues/20020).

## License

MIT.
