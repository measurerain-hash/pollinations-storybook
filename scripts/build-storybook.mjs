#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const API_BASE = "https://gen.pollinations.ai";
export const TEXT_MODEL = "openai/gpt-5.4-nano";
export const IMAGE_MODEL = "tongyi-mai/z-image-turbo";
export const TTS_MODEL = "openai/tts-1";
export const DEFAULT_PAGES = 6;
export const AGE_RANGES = ["3-5", "6-8", "9-12"];

export const ART_STYLES = {
  gouache: {
    label: "Warm gouache",
    prompt:
      "soft gouache children's book illustration, visible paper grain, warm limited palette of cream, terracotta, moss green and dusk blue, gentle lantern light, no text, no watermark",
    colors: {
      paper: "#f7efe1",
      card: "#fffdf8",
      ink: "#2f2a24",
      accent: "#c2683f",
      soft: "#8aa07a",
      glow: "#f2c879",
      line: "#d9c9b2",
    },
  },
  papercut: {
    label: "Layered papercut",
    prompt:
      "layered papercut collage illustration, textured cardstock, soft drop shadows, bold simple shapes, warm cream and forest green palette, no text, no watermark",
    colors: {
      paper: "#f4f1e8",
      card: "#fffef9",
      ink: "#24312a",
      accent: "#b5523b",
      soft: "#6f8f6a",
      glow: "#e7c36a",
      line: "#d8d2c4",
    },
  },
  pencil: {
    label: "Soft pencil",
    prompt:
      "soft graphite and colored pencil children's book illustration, sketchbook texture, gentle hatching, muted earthy palette, no text, no watermark",
    colors: {
      paper: "#fbf8f1",
      card: "#fffdf9",
      ink: "#2c2a28",
      accent: "#a65b45",
      soft: "#7d8b72",
      glow: "#e6c98d",
      line: "#ddd5c8",
    },
  },
  clay: {
    label: "Clay diorama",
    prompt:
      "handmade claymation still, sculpted polymer clay characters and set, soft studio light, tactile fingerprints, warm pastel palette, no text, no watermark",
    colors: {
      paper: "#f6eee6",
      card: "#fffaf5",
      ink: "#332b28",
      accent: "#c26a4a",
      soft: "#8fa58d",
      glow: "#f0c987",
      line: "#e0d2c6",
    },
  },
};

const GOUACHE = ART_STYLES.gouache;

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

export function parseArgs(argv = []) {
  const args = {
    theme: "The Lantern Fox",
    age: "6-8",
    art: "gouache",
    pages: DEFAULT_PAGES,
    out: "./storybook-output",
    audio: false,
    demo: false,
    seed: 42,
    title: "",
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--theme") args.theme = argv[++i] ?? args.theme;
    else if (token === "--age") args.age = argv[++i] ?? args.age;
    else if (token === "--art") args.art = argv[++i] ?? args.art;
    else if (token === "--pages") args.pages = Number(argv[++i]);
    else if (token === "--out") args.out = argv[++i] ?? args.out;
    else if (token === "--audio") args.audio = true;
    else if (token === "--demo") args.demo = true;
    else if (token === "--seed") args.seed = Number(argv[++i]);
    else if (token === "--title") args.title = argv[++i] ?? "";
    else if (token === "--help" || token === "-h") args.help = true;
  }

  if (!ART_STYLES[args.art]) args.art = "gouache";
  if (!AGE_RANGES.includes(args.age)) args.age = "6-8";
  if (!Number.isInteger(args.pages) || args.pages < 4 || args.pages > 8) args.pages = DEFAULT_PAGES;
  if (!Number.isFinite(args.seed)) args.seed = 42;
  return args;
}

export function resolveApiKey() {
  const fromEnv = process.env.POLLINATIONS_API_KEY?.trim();
  if (fromEnv) return fromEnv;

  try {
    const token = execFileSync("polli", ["auth", "token"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (token) return token;
  } catch {
    // Polli CLI may not be installed or signed in. The caller can still use --demo.
  }

  return "";
}

export function extractJson(text) {
  if (typeof text !== "string") throw new Error("Expected the model response to be text.");
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in the model response.");
  }
  return JSON.parse(raw.slice(start, end + 1));
}

export function validateStory(story, pages = DEFAULT_PAGES) {
  if (!story || typeof story !== "object" || Array.isArray(story)) {
    throw new Error("Story must be a JSON object.");
  }

  const title = String(story.title ?? "").trim();
  if (!title) throw new Error("Story title is required.");
  if (!Array.isArray(story.spreads)) throw new Error("Story spreads must be an array.");
  if (story.spreads.length !== pages) {
    throw new Error(`Expected ${pages} spreads, received ${story.spreads.length}.`);
  }

  const spreads = story.spreads.map((spread, index) => {
    if (!spread || typeof spread !== "object" || Array.isArray(spread)) {
      throw new Error(`Spread ${index + 1} must be an object.`);
    }
    const heading = String(spread.heading ?? "").trim();
    const text = String(spread.text ?? "").trim();
    const imagePrompt = String(spread.imagePrompt ?? "").trim();
    if (!heading || !text || !imagePrompt) {
      throw new Error(`Spread ${index + 1} needs heading, text, and imagePrompt.`);
    }
    return { heading, text, imagePrompt };
  });

  return {
    title,
    subtitle: String(story.subtitle ?? "").trim(),
    dedication: String(story.dedication ?? "").trim(),
    characters: String(story.characters ?? "").trim(),
    spreads,
  };
}

export function buildPrompt({ theme, age, art, pages }) {
  const style = ART_STYLES[art] ?? GOUACHE;
  return `You are a children's picture-book author and editor. Write a ${pages}-spread storybook for ages ${age} about: "${theme}".

Return ONLY a valid JSON object with this shape:
{
  "title": "short title, max 8 words",
  "subtitle": "one warm line, max 14 words",
  "dedication": "one short dedication, max 16 words",
  "characters": "one paragraph describing the main characters' visual appearance for consistent illustrations: species, colors, clothing, distinguishing features",
  "spreads": [
    { "heading": "max 5 words", "text": "35-60 words, read-aloud friendly", "imagePrompt": "a visual scene with the characters, setting, action, mood; no text" }
  ]
}

Rules:
- Exactly ${pages} spreads.
- Spread 1 introduces the character, place, and a small problem.
- Each middle spread advances the action with one clear beat.
- The final spread resolves the problem with a gentle, earned lesson.
- Keep the prose warm, concrete, and easy to read aloud. No forced rhyme.
- Use the same characters and visual details across every image prompt.
- Art direction for illustrations: ${style.prompt}.
- No markdown, no code fences, no commentary outside JSON.`;
}

function fitSpreads(base, pages) {
  if (pages === base.length) return base;
  if (pages < base.length) return [...base.slice(0, pages - 1), base[base.length - 1]];
  const extras = [
    {
      heading: "A New Morning",
      text: "Milo wakes to the smell of rain on moss. The lantern sits on the windowsill, still warm. He opens the door and finds the whole forest waiting, bright and wide and full of small, ordinary wonders.",
      imagePrompt:
        "a small rust-orange fox with a patched green scarf opens a round wooden door at sunrise, the brass lantern on the windowsill, rain on moss, soft morning light",
    },
    {
      heading: "The Lantern Garden",
      text: "Milo plants the lantern in the garden and covers it with ferns. By evening, tiny lights rise from the leaves like fireflies. He does not know what they are, but he knows they are not his to keep, and that is all right.",
      imagePrompt:
        "a small fox in a green scarf kneels in a fern garden at dusk, a brass lantern half hidden by leaves, tiny warm lights rising into the air, soft gouache",
    },
  ];
  return [...base.slice(0, -1), ...extras.slice(0, pages - base.length), base[base.length - 1]];
}

export function makeDemoStory({ theme = "The Lantern Fox", age = "6-8", pages = DEFAULT_PAGES, title = "" } = {}) {
  const base = [
    {
      heading: "The Lantern in the Ferns",
      text: "On the edge of the sleeping forest, a small fox named Milo finds a lantern half buried in the ferns. It is still warm. When he lifts it, a moth circles the glass twice, then flies toward the dark trees as if it expects him to follow.",
      imagePrompt:
        "a small rust-orange fox with a cream chest and a patched green scarf lifts a brass lantern from a bed of ferns at dusk, a pale moth circling the glass, deep blue forest behind",
    },
    {
      heading: "A Path of Warm Light",
      text: "Milo follows the moth down a path he has never noticed before. The lantern makes a small pool of gold around his paws. At the edge of the pool, the shadows lean in, curious but not unkind. He walks slowly and lets them look.",
      imagePrompt:
        "a small fox with a brass lantern walks a narrow forest path at night, a pool of warm gold light around his paws, curious shadows between tall trees, a moth leading the way",
    },
    {
      heading: "The Whispering Bridge",
      text: "The path ends at a bridge made of woven branches. The bridge whispers when Milo steps on it. \"Who goes there?\" it asks. \"Milo,\" he says. \"I am looking for the moth's home.\" The bridge creaks, thought about it, and lets him pass.",
      imagePrompt:
        "a small fox with a lantern stands on a bridge woven from living branches over a dark stream, the bridge curves like a whisper, moonlight and warm lantern glow, soft gouache",
    },
    {
      heading: "The Moonlit Garden",
      text: "On the other side, a garden opens under the moon. Hundreds of moths dance above the flowers, and every flower holds a tiny light. Milo sets the lantern down. The moths gather around it, and for a moment the whole garden beats like a single heart.",
      imagePrompt:
        "a small fox in a green scarf sets a brass lantern among moonlit flowers, hundreds of pale moths dancing above, each flower holding a tiny light, wide magical garden",
    },
    {
      heading: "The Storm Arrives",
      text: "Then the wind changes. Clouds swallow the moon. The little lights flicker and dive for cover. Milo holds the lantern high, but the rain comes anyway. He is small and the storm is large, and for a moment he does not know what to do.",
      imagePrompt:
        "a small fox holds a brass lantern high in a sudden night storm, rain slanting across a moonlit garden, moths sheltering under leaves, dramatic wind and dark clouds",
    },
    {
      heading: "Home Before Morning",
      text: "Milo remembers the bridge, the path, the ferns. He does not run. He walks, one careful step at a time, and the lantern keeps a small circle of gold around him. By the time he reaches his door, the storm has softened to rain, and the moth is waiting on the step.",
      imagePrompt:
        "a small fox with a brass lantern reaches a round wooden door at the edge of the forest in soft rain, a pale moth waiting on the step, warm window light, gentle dawn",
    },
  ];

  const fitted = fitSpreads(base, pages);
  return validateStory(
    {
      title: title || (theme && theme !== "The Lantern Fox" ? theme : "The Lantern Fox"),
      subtitle: "A small light for the longest night.",
      dedication: "For everyone who keeps a small light on.",
      characters:
        "Milo, a small rust-orange fox with a cream chest, a patched moss-green scarf, bright dark eyes, and a brass lantern with a star-shaped handle.",
      spreads: fitted,
    },
    pages,
  );
}

function demoStars(count, width, height) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    const x = ((i * 137 + 53) % width) + 20;
    const y = ((i * 89 + 31) % Math.max(1, Math.floor(height * 0.55))) + 24;
    const r = i % 7 === 0 ? 2.6 : 1.3;
    stars.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff8e8" opacity="${i % 5 === 0 ? 0.9 : 0.55}"/>`);
  }
  return stars.join("");
}

export function demoSvg({ index = 0, art = "gouache" } = {}) {
  const colors = (ART_STYLES[art] ?? GOUACHE).colors;
  const moonX = 760 - (index % 3) * 90;
  const moonY = 150 + (index % 2) * 34;
  const foxX = 360 + (index % 4) * 70;
  const foxY = 600 - (index % 3) * 24;
  const lanternX = foxX + 62;
  const lanternY = foxY - 54;
  const hillShift = (index % 3) * 40;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 768" role="img" aria-label="Illustrated storybook scene">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${colors.soft}" stop-opacity=".42"/>
      <stop offset=".55" stop-color="${colors.paper}"/>
      <stop offset="1" stop-color="${colors.paper}"/>
    </linearGradient>
    <radialGradient id="glow">
      <stop offset="0" stop-color="${colors.glow}" stop-opacity=".95"/>
      <stop offset=".45" stop-color="${colors.glow}" stop-opacity=".35"/>
      <stop offset="1" stop-color="${colors.glow}" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <rect width="1024" height="768" fill="url(#sky)"/>
  <circle cx="${moonX}" cy="${moonY}" r="62" fill="${colors.glow}" opacity=".82"/>
  <circle cx="${moonX}" cy="${moonY}" r="92" fill="${colors.glow}" opacity=".12" filter="url(#soft)"/>
  ${demoStars(34, 1024, 768)}
  <path d="M0 ${520 + hillShift} Q 220 ${430 + hillShift} 470 ${505 + hillShift} T 1024 ${470 + hillShift} V768 H0Z" fill="${colors.soft}" opacity=".48"/>
  <path d="M0 ${610 - hillShift} Q 280 ${530 - hillShift} 610 ${590 - hillShift} T 1024 ${560 - hillShift} V768 H0Z" fill="${colors.ink}" opacity=".16"/>
  <path d="M0 ${690 + hillShift} Q 330 ${625 + hillShift} 720 ${675 + hillShift} T 1024 ${650 + hillShift} V768 H0Z" fill="${colors.ink}" opacity=".1"/>
  <g opacity=".7">
    <path d="M160 560 L195 430 L230 560Z" fill="${colors.soft}"/>
    <path d="M205 560 L245 395 L285 560Z" fill="${colors.ink}" opacity=".55"/>
    <path d="M760 545 L800 410 L840 545Z" fill="${colors.soft}"/>
    <path d="M815 545 L850 380 L885 545Z" fill="${colors.ink}" opacity=".5"/>
    <rect x="192" y="558" width="10" height="70" fill="${colors.ink}" opacity=".45"/>
    <rect x="242" y="558" width="10" height="70" fill="${colors.ink}" opacity=".45"/>
    <rect x="797" y="543" width="9" height="66" fill="${colors.ink}" opacity=".4"/>
    <rect x="847" y="543" width="9" height="66" fill="${colors.ink}" opacity=".4"/>
  </g>
  <circle cx="${lanternX}" cy="${lanternY}" r="88" fill="url(#glow)" filter="url(#soft)"/>
  <g transform="translate(${foxX},${foxY})">
    <path d="M-8 44 Q 54 4 86 38 Q 66 66 22 58" fill="${colors.accent}" opacity=".92"/>
    <ellipse cx="0" cy="38" rx="54" ry="34" fill="${colors.accent}"/>
    <circle cx="-38" cy="-2" r="31" fill="${colors.accent}"/>
    <polygon points="-58,-19 -50,-56 -30,-29" fill="${colors.accent}"/>
    <polygon points="-29,-26 -18,-58 -8,-26" fill="${colors.accent}"/>
    <circle cx="-49" cy="-6" r="3.2" fill="${colors.ink}"/>
    <circle cx="-30" cy="-6" r="3.2" fill="${colors.ink}"/>
    <path d="M-54 20 Q -38 28 -22 20" fill="none" stroke="${colors.soft}" stroke-width="11" stroke-linecap="round"/>
    <path d="M-54 20 Q -38 28 -22 20" fill="none" stroke="${colors.ink}" stroke-width="2" stroke-linecap="round" opacity=".25"/>
  </g>
  <g transform="translate(${lanternX},${lanternY})">
    <path d="M-15 -26 Q 0 -40 15 -26" fill="none" stroke="${colors.ink}" stroke-width="6" stroke-linecap="round"/>
    <rect x="-20" y="-24" width="40" height="48" rx="9" fill="${colors.ink}"/>
    <rect x="-13" y="-17" width="26" height="34" rx="5" fill="${colors.glow}"/>
    <rect x="-13" y="-17" width="26" height="34" rx="5" fill="none" stroke="${colors.paper}" stroke-width="2" opacity=".5"/>
  </g>
  <g opacity=".72">
    <path d="M70 736 Q 120 665 175 730" fill="none" stroke="${colors.soft}" stroke-width="4" stroke-linecap="round"/>
    <path d="M110 742 Q 165 680 225 738" fill="none" stroke="${colors.soft}" stroke-width="3" stroke-linecap="round"/>
    <path d="M840 742 Q 890 670 950 736" fill="none" stroke="${colors.soft}" stroke-width="4" stroke-linecap="round"/>
    <path d="M890 748 Q 940 690 995 744" fill="none" stroke="${colors.soft}" stroke-width="3" stroke-linecap="round"/>
  </g>
</svg>`;
}

function writeDemoImages(story, art, outDir) {
  return story.spreads.map((_, index) => {
    const rel = `images/spread-${index + 1}.svg`;
    fs.writeFileSync(path.join(outDir, rel), demoSvg({ index, art }));
    return rel;
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}, attempts = 3, timeoutMs = 120000) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`HTTP ${response.status}: ${await response.text()}`);
        if (attempt < attempts - 1) {
          await sleep(700 * (attempt + 1));
          continue;
        }
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await sleep(700 * (attempt + 1));
        continue;
      }
    }
  }
  throw lastError;
}

export async function generateStory({ theme, age, art, pages, apiKey }) {
  if (!apiKey) {
    throw new Error(
      "No Pollinations API key. Run `polli auth login`, set POLLINATIONS_API_KEY, or use --demo.",
    );
  }

  const prompt = buildPrompt({ theme, age, art, pages });
  let lastError;

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetchWithRetry(`${API_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: TEXT_MODEL,
        temperature: 0.8,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a careful children's picture-book editor. Return valid JSON only, with no markdown fences.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      lastError = new Error(`Text generation failed (${response.status}): ${await response.text()}`);
      continue;
    }

    const data = await response.json();
    const message = data?.choices?.[0]?.message?.content;
    const content = typeof message === "string" ? message : JSON.stringify(message ?? "");
    try {
      return validateStory(extractJson(content), pages);
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(`Story generation failed: ${lastError?.message ?? "unknown error"}`);
}

export async function generateImages({ story, art, outDir, apiKey, seed = 42, warnings = [] }) {
  const style = ART_STYLES[art] ?? GOUACHE;
  const paths = [];

  for (let index = 0; index < story.spreads.length; index++) {
    const spread = story.spreads[index];
    const prompt = [story.characters, spread.imagePrompt, style.prompt].filter(Boolean).join(". ");
    const url = `${API_BASE}/image/${encodeURIComponent(prompt)}?model=${encodeURIComponent(
      IMAGE_MODEL,
    )}&width=1024&height=768&nologo=true&seed=${seed + index}`;

    try {
      const response = await fetchWithRetry(url, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      }
      const mime = response.headers.get("content-type") || "image/jpeg";
      const ext = mime.includes("png") ? "png" : "jpg";
      const rel = `images/spread-${index + 1}.${ext}`;
      const buffer = Buffer.from(await response.arrayBuffer());
      fs.writeFileSync(path.join(outDir, rel), buffer);
      paths.push(rel);
    } catch (error) {
      const rel = `images/spread-${index + 1}.svg`;
      fs.writeFileSync(path.join(outDir, rel), demoSvg({ index, art }));
      paths.push(rel);
      warnings.push(`Spread ${index + 1}: image fallback used (${error.message}).`);
    }

    await sleep(250);
  }

  return paths;
}

export async function generateAudio({ story, outDir, apiKey, warnings = [] }) {
  const paths = [];

  for (let index = 0; index < story.spreads.length; index++) {
    const spread = story.spreads[index];
    const rel = `audio/spread-${index + 1}.mp3`;
    try {
      const response = await fetchWithRetry(`${API_BASE}/v1/audio/speech`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: TTS_MODEL,
          voice: "alloy",
          input: `${spread.heading}. ${spread.text}`,
        }),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      }
      fs.writeFileSync(path.join(outDir, rel), Buffer.from(await response.arrayBuffer()));
      paths.push(rel);
    } catch (error) {
      paths.push(null);
      warnings.push(`Spread ${index + 1}: narration skipped (${error.message}).`);
    }

    await sleep(200);
  }

  return paths;
}

export function renderStorybookHtml({ story, art, age, imagePaths, audioPaths = null, demo = false }) {
  const style = ART_STYLES[art] ?? GOUACHE;
  const colors = style.colors;
  const spreads = story.spreads;
  const dots = spreads
    .map(
      (_, index) =>
        `<button type="button" data-index="${index}" aria-label="Go to spread ${index + 1}"></button>`,
    )
    .join("");

  const spreadMarkup = spreads
    .map((spread, index) => {
      const audio = audioPaths?.[index] || "";
      const heading = escapeHtml(spread.heading);
      const text = escapeHtml(spread.text);
      return `<article class="spread" data-index="${index}" ${index === 0 ? "" : "hidden"}>
  <div class="page image-page">
    <img src="${escapeHtml(imagePaths[index])}" alt="Illustration for ${heading}" loading="${index === 0 ? "eager" : "lazy"}">
  </div>
  <div class="page text-page">
    <p class="page-kicker">Spread ${index + 1}</p>
    <h2>${heading}</h2>
    <p class="story-text">${text}</p>
    ${
      audio
        ? `<button type="button" class="audio-btn" aria-label="Read this spread aloud">▶ Read aloud</button>
    <audio preload="none" src="${escapeHtml(audio)}"></audio>`
        : ""
    }
  </div>
</article>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${escapeHtml(story.subtitle || story.title)}">
<title>${escapeHtml(story.title)} · Storybook Studio</title>
<style>
  :root {
    --paper: ${colors.paper};
    --card: ${colors.card};
    --ink: ${colors.ink};
    --accent: ${colors.accent};
    --soft: ${colors.soft};
    --glow: ${colors.glow};
    --line: ${colors.line};
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--paper);
    color: var(--ink);
    font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  body::before {
    content: "";
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 50;
    opacity: .16;
    background-image:
      radial-gradient(circle at 20% 30%, rgba(0,0,0,.08) 0 1px, transparent 1px),
      radial-gradient(circle at 70% 60%, rgba(0,0,0,.05) 0 1px, transparent 1px);
    background-size: 7px 7px, 11px 11px;
    mix-blend-mode: multiply;
  }
  button, a { -webkit-tap-highlight-color: transparent; }
  button { font: inherit; cursor: pointer; }
  a { color: var(--accent); }
  [hidden] { display: none !important; }
  :focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }

  .cover {
    min-height: 100vh;
    min-height: 100svh;
    max-width: 1180px;
    margin: 0 auto;
    padding: clamp(24px, 5vw, 64px);
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
    gap: clamp(24px, 5vw, 64px);
    align-items: center;
  }
  .cover-copy { max-width: 560px; }
  .eyebrow {
    margin: 0 0 18px;
    font: 600 .72rem/1.4 ui-sans-serif, system-ui, sans-serif;
    letter-spacing: .18em;
    text-transform: uppercase;
    color: var(--accent);
  }
  h1 {
    margin: 0;
    font-size: clamp(3rem, 8vw, 6.4rem);
    line-height: .95;
    letter-spacing: -.04em;
    font-weight: 600;
    text-wrap: balance;
  }
  .subtitle {
    margin: 24px 0 0;
    font-size: clamp(1.2rem, 2.1vw, 1.6rem);
    line-height: 1.35;
    opacity: .82;
    text-wrap: balance;
  }
  .dedication {
    margin: 28px 0 0;
    font-size: .95rem;
    font-style: italic;
    opacity: .62;
  }
  .primary {
    margin-top: 36px;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    border: 0;
    border-radius: 999px;
    padding: 16px 26px;
    background: var(--accent);
    color: #fffaf2;
    font: 600 1rem/1 ui-sans-serif, system-ui, sans-serif;
    box-shadow: 0 12px 30px rgba(47,42,36,.18);
    transition: transform .18s ease, box-shadow .18s ease;
  }
  .primary:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(47,42,36,.24); }
  .primary span { font-size: 1.2em; }
  .made-with {
    margin: 22px 0 0;
    font: 500 .8rem/1.4 ui-sans-serif, system-ui, sans-serif;
    opacity: .55;
  }
  .cover-art {
    aspect-ratio: 4 / 3;
    border-radius: 28px;
    background-size: cover;
    background-position: center;
    box-shadow: 0 30px 80px rgba(47,42,36,.22), 0 2px 0 rgba(255,255,255,.6) inset;
    border: 1px solid rgba(47,42,36,.12);
    position: relative;
    overflow: hidden;
  }
  .cover-art::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(255,255,255,.10), transparent 40%, rgba(0,0,0,.08));
  }
  .book { max-width: 1180px; margin: 0 auto; padding: clamp(18px, 4vw, 48px); }
  .book-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    margin-bottom: 22px;
  }
  .ghost {
    border: 1px solid rgba(47,42,36,.16);
    background: transparent;
    color: var(--ink);
    border-radius: 999px;
    padding: 10px 16px;
    font: 600 .8rem/1 ui-sans-serif, system-ui, sans-serif;
    opacity: .75;
  }
  .ghost:hover { opacity: 1; }
  .book-title {
    margin: 0;
    font-size: .95rem;
    font-weight: 600;
    letter-spacing: .01em;
    opacity: .7;
    text-align: center;
  }
  .counter {
    margin: 0;
    font: 600 .78rem/1 ui-sans-serif, system-ui, sans-serif;
    letter-spacing: .12em;
    color: var(--accent);
    white-space: nowrap;
  }
  .spreads { position: relative; }
  .spread {
    display: grid;
    grid-template-columns: 1.05fr .95fr;
    min-height: min(68vh, 620px);
    background: var(--card);
    border-radius: 26px;
    overflow: hidden;
    box-shadow: 0 30px 80px rgba(47,42,36,.16), 0 1px 0 rgba(255,255,255,.8) inset;
    border: 1px solid rgba(47,42,36,.10);
  }
  .page { min-width: 0; }
  .image-page { position: relative; background: var(--soft); }
  .image-page img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    min-height: 100%;
  }
  .image-page::after {
    content: "";
    position: absolute;
    inset: 0;
    box-shadow: inset -20px 0 40px rgba(47,42,36,.08);
    pointer-events: none;
  }
  .text-page {
    padding: clamp(28px, 5vw, 64px);
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .page-kicker {
    margin: 0 0 16px;
    font: 700 .7rem/1 ui-sans-serif, system-ui, sans-serif;
    letter-spacing: .2em;
    text-transform: uppercase;
    color: var(--accent);
  }
  h2 {
    margin: 0 0 20px;
    font-size: clamp(1.7rem, 3.4vw, 2.8rem);
    line-height: 1.05;
    letter-spacing: -.02em;
    font-weight: 600;
    text-wrap: balance;
  }
  .story-text {
    margin: 0;
    font-size: clamp(1.05rem, 1.45vw, 1.22rem);
    line-height: 1.8;
    max-width: 42ch;
  }
  .story-text::first-letter {
    float: left;
    font-size: 3.4em;
    line-height: .8;
    padding: .06em .12em 0 0;
    font-weight: 600;
    color: var(--accent);
  }
  .audio-btn {
    align-self: flex-start;
    margin-top: 28px;
    border: 1px solid rgba(194,104,63,.4);
    background: rgba(194,104,63,.08);
    color: var(--accent);
    border-radius: 999px;
    padding: 10px 16px;
    font: 600 .82rem/1 ui-sans-serif, system-ui, sans-serif;
  }
  .audio-btn:hover { background: rgba(194,104,63,.14); }
  .book-nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18px;
    margin-top: 26px;
  }
  .nav-btn {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 1px solid rgba(47,42,36,.14);
    background: var(--card);
    color: var(--ink);
    font-size: 1.3rem;
    line-height: 1;
    display: grid;
    place-items: center;
    transition: transform .15s ease, background .15s ease;
  }
  .nav-btn:hover { transform: translateY(-2px); background: var(--paper); }
  .dots { display: flex; align-items: center; gap: 8px; }
  .dots button {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 0;
    padding: 0;
    background: rgba(47,42,36,.18);
    transition: width .18s ease, background .18s ease;
  }
  .dots button.active {
    width: 26px;
    border-radius: 999px;
    background: var(--accent);
  }
  .book-footer {
    display: flex;
    justify-content: space-between;
    gap: 18px;
    margin-top: 28px;
    font: 500 .76rem/1.4 ui-sans-serif, system-ui, sans-serif;
    opacity: .5;
  }
  .book-footer a { color: inherit; }

  @media (max-width: 820px) {
    .cover { grid-template-columns: 1fr; padding-top: 28px; }
    .cover-art { order: -1; aspect-ratio: 16 / 10; }
    .spread { grid-template-columns: 1fr; min-height: 0; }
    .image-page img { min-height: 0; aspect-ratio: 4 / 3; }
    .text-page { padding: 28px 24px 36px; }
    .book-top { flex-wrap: wrap; }
    .book-title { order: 3; width: 100%; text-align: left; }
  }

  @media print {
    @page { size: landscape; margin: 12mm; }
    body { background: #fff; }
    body::before { display: none; }
    .cover, .spread { break-after: page; page-break-after: always; }
    .cover { min-height: auto; padding: 0; grid-template-columns: 1fr 1fr; }
    .book { padding: 0; }
    .book-top, .book-nav, .book-footer, .audio-btn, .primary, .made-with { display: none !important; }
    .spread[hidden] { display: grid !important; }
    .spread { box-shadow: none; border: 1px solid #ddd; border-radius: 0; min-height: 170mm; }
    .image-page img { min-height: 170mm; }
    .text-page { padding: 18mm; }
    .story-text { font-size: 13pt; line-height: 1.6; }
    h2 { font-size: 24pt; }
  }

  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
    *, *::before, *::after { transition: none !important; animation: none !important; }
  }
</style>
</head>
<body>
<section class="cover" id="cover">
  <div class="cover-copy">
    <p class="eyebrow">A ${spreads.length}-spread storybook · ages ${escapeHtml(age)}</p>
    <h1>${escapeHtml(story.title)}</h1>
    ${story.subtitle ? `<p class="subtitle">${escapeHtml(story.subtitle)}</p>` : ""}
    ${story.dedication ? `<p class="dedication">${escapeHtml(story.dedication)}</p>` : ""}
    <button type="button" class="primary" id="open-book">Open the book <span>→</span></button>
    <p class="made-with">Made with <a href="https://pollinations.ai/?ref=storybook-studio">Pollinations</a>${demo ? " · demo mode" : ""}</p>
  </div>
  <div class="cover-art" style="background-image:url('${escapeHtml(imagePaths[0])}')" role="img" aria-label="Cover illustration"></div>
</section>

<main class="book" id="book" hidden>
  <header class="book-top">
    <button type="button" class="ghost" id="back-cover">← Cover</button>
    <p class="book-title">${escapeHtml(story.title)}</p>
    <p class="counter" id="counter">1 / ${spreads.length}</p>
  </header>
  <div class="spreads" id="spreads">
    ${spreadMarkup}
  </div>
  <nav class="book-nav" aria-label="Story navigation">
    <button type="button" class="nav-btn" id="prev" aria-label="Previous spread">←</button>
    <div class="dots" id="dots">${dots}</div>
    <button type="button" class="nav-btn" id="next" aria-label="Next spread">→</button>
  </nav>
  <footer class="book-footer">
    <span>Storybook Studio · ${escapeHtml(style.label)}</span>
    <a href="https://pollinations.ai/?ref=storybook-studio">Made with Pollinations</a>
  </footer>
</main>

<script>
(() => {
  const cover = document.getElementById("cover");
  const book = document.getElementById("book");
  const spreads = [...document.querySelectorAll(".spread")];
  const prev = document.getElementById("prev");
  const next = document.getElementById("next");
  const counter = document.getElementById("counter");
  const dots = document.getElementById("dots");
  const open = document.getElementById("open-book");
  const back = document.getElementById("back-cover");
  let index = 0;
  let currentAudio = null;
  let touchX = null;

  const dotButtons = spreads.map((_, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", "Go to spread " + (i + 1));
    button.addEventListener("click", () => show(i));
    dots.appendChild(button);
    return button;
  });

  function stopAudio() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    document.querySelectorAll(".audio-btn").forEach((button) => {
      button.textContent = "▶ Read aloud";
    });
  }

  function show(nextIndex) {
    index = Math.max(0, Math.min(spreads.length - 1, nextIndex));
    spreads.forEach((spread, i) => {
      spread.hidden = i !== index;
    });
    counter.textContent = (index + 1) + " / " + spreads.length;
    dotButtons.forEach((dot, i) => dot.classList.toggle("active", i === index));
    prev.disabled = index === 0;
    next.disabled = index === spreads.length - 1;
    prev.style.opacity = prev.disabled ? ".35" : "1";
    next.style.opacity = next.disabled ? ".35" : "1";
    stopAudio();
  }

  function openBook() {
    cover.hidden = true;
    book.hidden = false;
    document.body.classList.add("reading");
    show(0);
    book.scrollIntoView({ block: "start" });
  }

  function closeBook() {
    book.hidden = true;
    cover.hidden = false;
    document.body.classList.remove("reading");
    stopAudio();
    cover.scrollIntoView({ block: "start" });
  }

  open.addEventListener("click", openBook);
  back.addEventListener("click", closeBook);
  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));

  document.addEventListener("keydown", (event) => {
    if (book.hidden) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openBook();
      }
      return;
    }
    if (event.key === "ArrowRight") { event.preventDefault(); show(index + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); show(index - 1); }
    if (event.key === "Home") { event.preventDefault(); show(0); }
    if (event.key === "End") { event.preventDefault(); show(spreads.length - 1); }
    if (event.key === "Escape") { event.preventDefault(); closeBook(); }
  });

  book.addEventListener("touchstart", (event) => {
    touchX = event.touches[0]?.clientX ?? null;
  }, { passive: true });

  book.addEventListener("touchend", (event) => {
    if (touchX == null) return;
    const dx = (event.changedTouches[0]?.clientX ?? touchX) - touchX;
    touchX = null;
    if (Math.abs(dx) > 55) show(index + (dx < 0 ? 1 : -1));
  }, { passive: true });

  document.querySelectorAll(".audio-btn").forEach((button) => {
    const audio = button.nextElementSibling;
    if (!audio || audio.tagName !== "AUDIO") return;
    button.addEventListener("click", () => {
      if (currentAudio && currentAudio !== audio) stopAudio();
      if (audio.paused) {
        currentAudio = audio;
        audio.play().then(() => {
          button.textContent = "❚❚ Pause";
        }).catch(() => {
          button.textContent = "▶ Read aloud";
        });
      } else {
        audio.pause();
        button.textContent = "▶ Read aloud";
      }
    });
    audio.addEventListener("ended", () => {
      button.textContent = "▶ Read aloud";
      currentAudio = null;
    });
  });

  show(0);
})();
</script>
</body>
</html>`;
}

export async function buildStorybook(options = {}) {
  const opts = { ...parseArgs([]), ...options };
  const art = ART_STYLES[opts.art] ?? GOUACHE;
  const outDir = path.resolve(opts.out);
  const warnings = [];

  fs.mkdirSync(path.join(outDir, "images"), { recursive: true });
  fs.mkdirSync(path.join(outDir, "audio"), { recursive: true });

  const apiKey = opts.apiKey || resolveApiKey();
  let story;

  if (opts.demo) {
    story = makeDemoStory({
      theme: opts.theme,
      age: opts.age,
      pages: opts.pages,
      title: opts.title,
    });
  } else {
    story = await generateStory({
      theme: opts.theme,
      age: opts.age,
      art: opts.art,
      pages: opts.pages,
      apiKey,
    });
    if (opts.title) story.title = opts.title;
  }

  if (opts.title) story.title = opts.title;

  const imagePaths = opts.demo
    ? writeDemoImages(story, opts.art, outDir)
    : await generateImages({
        story,
        art: opts.art,
        outDir,
        apiKey,
        seed: opts.seed,
        warnings,
      });

  let audioPaths = null;
  if (opts.audio && !opts.demo) {
    audioPaths = await generateAudio({ story, outDir, apiKey, warnings });
  }

  const html = renderStorybookHtml({
    story,
    art: opts.art,
    age: opts.age,
    imagePaths,
    audioPaths,
    demo: opts.demo,
  });

  fs.writeFileSync(path.join(outDir, "storybook.html"), html);
  fs.writeFileSync(
    path.join(outDir, "story.json"),
    JSON.stringify(
      {
        ...story,
        meta: {
          theme: opts.theme,
          age: opts.age,
          art: opts.art,
          pages: opts.pages,
          demo: opts.demo,
          textModel: TEXT_MODEL,
          imageModel: IMAGE_MODEL,
          ttsModel: TTS_MODEL,
          generatedAt: new Date().toISOString(),
        },
      },
      null,
      2,
    ),
  );

  return { outDir, story, imagePaths, audioPaths, warnings };
}

export function usage() {
  return `Storybook Studio — turn a theme into an illustrated read-aloud storybook.

Usage:
  node scripts/build-storybook.mjs --theme "The Lantern Fox" --age 6-8 --art gouache --out ./out --audio
  node scripts/build-storybook.mjs --demo --theme "The Lantern Fox" --out ./examples/demo

Options:
  --theme   Story theme (default: The Lantern Fox)
  --age     3-5 | 6-8 | 9-12 (default: 6-8)
  --art     gouache | papercut | pencil | clay (default: gouache)
  --pages   4-8 (default: 6)
  --out     Output directory (default: ./storybook-output)
  --audio   Generate per-spread narration with Pollinations TTS
  --demo    Build a zero-Pollen sample with vector art
  --seed    Image seed (default: 42)
  --title   Override the generated title

Auth:
  Run \`polli auth login\` once, or set POLLINATIONS_API_KEY. Never paste keys into chat.`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const result = await buildStorybook(args);
  const audioCount = result.audioPaths ? result.audioPaths.filter(Boolean).length : 0;
  console.log(`Storybook ready: ${path.join(result.outDir, "storybook.html")}`);
  console.log(`Title: ${result.story.title}`);
  console.log(
    `Spreads: ${result.story.spreads.length} · Images: ${result.imagePaths.length} · Audio: ${audioCount}`,
  );
  if (result.warnings.length) {
    console.log("Warnings:");
    for (const warning of result.warnings) console.log(`- ${warning}`);
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
