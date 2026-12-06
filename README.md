# Storybook Studio

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

An open [Agent Skills](https://agentskills.io) package that turns a one-line theme into a six-spread illustrated children's storybook, with per-spread read-aloud narration and a page-turn HTML reader. Built with Pollinations free text, image, and TTS models.

![Storybook Studio reader](docs/screenshot.png)

**Live demo:** [open the generated example storybook](https://measurerain-hash.github.io/pollinations-storybook/demo/storybook.html) — a static, pre-generated book with images and narration.

### More examples

| Example | Spreads | Art style | Narration | Live demo |
|---|---|---|---|---|
| Lantern Fox | 6 | gouache | yes | [open](https://measurerain-hash.github.io/pollinations-storybook/demo/storybook.html) |
| Milo’s Moon Kite | 4 | papercut | no | [open](https://measurerain-hash.github.io/pollinations-storybook/demo-papercut/storybook.html) |

![Papercut example](docs/screenshot-papercut.png)

## Why it exists

Most image generators stop at one picture. A picture book needs a spine: a character who stays recognisable, a problem, six beats, a resolution, and a voice. Storybook Studio keeps that structure in one command and gives the agent a finished artifact instead of a pile of prompts.

## What it makes

- **Cover + six spreads** — a real story arc, not six unrelated images.
- **Character consistency** — the model writes a `characters` description and the script prepends it to every illustration prompt.
- **Read-aloud narration** — one MP3 per spread, generated with `openai/tts-1`.
- **Page-turn reader** — arrow keys, on-screen arrows, dots, swipe on mobile, and a print stylesheet that exports one landscape page per spread.
- **Zero-key preview** — `--demo` builds a complete sample with local vector art and no API calls.
- **Graceful fallbacks** — a failed image becomes a local vector scene; a failed TTS clip is skipped with a warning.

## Quick start

```bash
# 1. Sign in once (or export POLLINATIONS_API_KEY)
polli auth login

# 2. Preview with no API calls
node scripts/build-storybook.mjs --demo \
  --theme "The Lantern Fox" \
  --out ./examples/lantern-fox-demo

# 3. Build a real illustrated storybook
node scripts/build-storybook.mjs \
  --theme "A small fox who borrows the moon" \
  --age 6-8 \
  --art gouache \
  --out ./output/lantern-fox

# 4. Add narration
node scripts/build-storybook.mjs \
  --theme "A moon kite for Milo" \
  --age 3-5 \
  --art papercut \
  --audio \
  --out ./output/moon-kite
```

Open `storybook.html` in any browser. Use `←` / `→` or swipe to turn pages. If you generated audio, each spread has a **Read aloud** button.

## Output

```
output/lantern-fox/
├── storybook.html          # the reader + print layout
├── story.json              # story, prompts, age, art, model metadata
├── images/
│   ├── spread-1.jpg
│   └── …
└── audio/                  # only with --audio
    ├── spread-1.mp3
    └── …
```

`--demo` writes `images/spread-N.svg` instead of JPEGs and never calls an API.

## Models

| Capability | Model | Endpoint |
| --- | --- | --- |
| Story + image prompts | `openai/gpt-5.4-nano` | `POST https://gen.pollinations.ai/v1/chat/completions` |
| Illustrations | `tongyi-mai/z-image-turbo` | `GET https://gen.pollinations.ai/image/{prompt}` |
| Narration | `openai/tts-1` | `POST https://gen.pollinations.ai/v1/audio/speech` |

All three are `paid_only: false` at the time of writing. Requests use the caller's own Pollinations balance via `POLLINATIONS_API_KEY`, or the `apiKey` that `polli auth login` stores in `~/.pollinations/credentials.json`.

## Art styles

| `--art` | Look |
| --- | --- |
| `gouache` | Warm paper grain, terracotta, moss, lantern light. |
| `papercut` | Layered cardstock, soft shadows, bold shapes. |
| `pencil` | Graphite and coloured pencil, sketchbook texture. |
| `clay` | Handmade clay diorama, soft studio light. |

## How it works

1. The text model writes a JSON story with `title`, `subtitle`, `dedication`, `characters`, and exactly N spreads.
2. `validateStory` checks the shape, count, and required fields; the script retries once if the model drifts.
3. The image model illustrates each spread, with `characters` and the art-direction prompt prepended.
4. The TTS model narrates each spread when `--audio` is set.
5. `renderStorybookHtml` builds a self-contained reader with a cover, spread cards, navigation, audio controls, and print CSS.

## Agent Skills installation

Drop this repository into your agent's skills directory, for example:

```bash
git clone https://github.com/measurerain-hash/pollinations-storybook.git \
  ~/.agents/skills/storybook-studio
```

The entrypoint is [`SKILL.md`](SKILL.md); the runnable command is `scripts/build-storybook.mjs`.

## Tests

```bash
npm test
# or
node --test
```

The suite covers argument parsing, story validation, HTML escaping, audio controls, art palettes, and a full demo build.

## Quest

Built for [Pollinations Quest #20020 — An agent skill that makes something creative with Pollinations](https://github.com/pollinations/pollinations/issues/20020).

## License

MIT
