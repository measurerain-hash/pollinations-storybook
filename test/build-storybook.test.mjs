import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  ART_STYLES,
  buildStorybook,
  escapeHtml,
  makeDemoStory,
  parseArgs,
  renderStorybookHtml,
  validateStory,
} from "../scripts/build-storybook.mjs";

test("parseArgs returns safe defaults", () => {
  const args = parseArgs([]);
  assert.equal(args.theme, "The Lantern Fox");
  assert.equal(args.age, "6-8");
  assert.equal(args.art, "gouache");
  assert.equal(args.pages, 6);
  assert.equal(args.audio, false);
  assert.equal(args.demo, false);
  assert.equal(args.seed, 42);
});

test("parseArgs parses live and demo flags", () => {
  const args = parseArgs([
    "--theme",
    "A Moon Kite",
    "--age",
    "3-5",
    "--art",
    "papercut",
    "--pages",
    "8",
    "--out",
    "/tmp/book",
    "--audio",
    "--demo",
    "--seed",
    "7",
    "--title",
    "Milo's Moon Kite",
  ]);
  assert.equal(args.theme, "A Moon Kite");
  assert.equal(args.age, "3-5");
  assert.equal(args.art, "papercut");
  assert.equal(args.pages, 8);
  assert.equal(args.out, "/tmp/book");
  assert.equal(args.audio, true);
  assert.equal(args.demo, true);
  assert.equal(args.seed, 7);
  assert.equal(args.title, "Milo's Moon Kite");
});

test("parseArgs clamps invalid values", () => {
  const args = parseArgs(["--art", "nope", "--age", "99", "--pages", "99", "--seed", "abc"]);
  assert.equal(args.art, "gouache");
  assert.equal(args.age, "6-8");
  assert.equal(args.pages, 6);
  assert.equal(args.seed, 42);
});

test("escapeHtml encodes all dangerous characters", () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script> & 'quoted'`),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;quoted&#39;",
  );
});

test("validateStory accepts a complete story", () => {
  const story = makeDemoStory({ pages: 6 });
  const valid = validateStory(story, 6);
  assert.equal(valid.spreads.length, 6);
  assert.ok(valid.title.length > 0);
  assert.ok(valid.spreads[0].imagePrompt.length > 0);
});

test("validateStory rejects the wrong spread count", () => {
  const story = makeDemoStory({ pages: 6 });
  assert.throws(() => validateStory(story, 5), /Expected 5 spreads/);
});

test("makeDemoStory supports 4, 6, and 8 spreads", () => {
  for (const pages of [4, 6, 8]) {
    const story = makeDemoStory({ pages });
    assert.equal(story.spreads.length, pages);
    assert.ok(story.spreads[pages - 1].heading.length > 0);
  }
});

test("renderStorybookHtml includes every spread, image, and audio control", () => {
  const story = makeDemoStory({ pages: 6 });
  const imagePaths = story.spreads.map((_, index) => `images/spread-${index + 1}.svg`);
  const audioPaths = story.spreads.map((_, index) => `audio/spread-${index + 1}.mp3`);
  const html = renderStorybookHtml({
    story,
    art: "gouache",
    age: "6-8",
    imagePaths,
    audioPaths,
    demo: true,
  });

  assert.match(html, /The Lantern Fox/);
  assert.equal((html.match(/class="spread"/g) || []).length, 6);
  assert.equal((html.match(/class="audio-btn"/g) || []).length, 6);
  assert.match(html, /images\/spread-1\.svg/);
  assert.match(html, /audio\/spread-6\.mp3/);
  assert.match(html, /Open the book/);
  assert.match(html, /prefers-reduced-motion/);
});

test("renderStorybookHtml omits audio controls when audio is absent", () => {
  const story = makeDemoStory({ pages: 6 });
  const imagePaths = story.spreads.map((_, index) => `images/spread-${index + 1}.svg`);
  const html = renderStorybookHtml({
    story,
    art: "papercut",
    age: "6-8",
    imagePaths,
    audioPaths: null,
  });
  assert.equal((html.match(/class="audio-btn"/g) || []).length, 0);
});

test("renderStorybookHtml escapes story text", () => {
  const story = makeDemoStory({ pages: 6 });
  story.title = `<script>alert("x")</script>`;
  story.spreads[0].text = `A <b>bold</b> mistake & a "quoted" line.`;
  const imagePaths = story.spreads.map((_, index) => `images/spread-${index + 1}.svg`);
  const html = renderStorybookHtml({
    story,
    art: "gouache",
    age: "6-8",
    imagePaths,
  });
  assert.ok(!html.includes(`<script>alert("x")</script>`));
  assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
  assert.match(html, /A &lt;b&gt;bold&lt;\/b&gt; mistake &amp; a &quot;quoted&quot; line\./);
});

test("demo build writes a complete output folder", async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "storybook-studio-"));
  const result = await buildStorybook({
    ...parseArgs([]),
    demo: true,
    out,
    theme: "The Lantern Fox",
    pages: 6,
  });

  assert.ok(fs.existsSync(path.join(out, "storybook.html")));
  assert.ok(fs.existsSync(path.join(out, "story.json")));
  assert.equal(result.imagePaths.length, 6);
  for (const imagePath of result.imagePaths) {
    assert.ok(fs.existsSync(path.join(out, imagePath)));
  }
  const html = fs.readFileSync(path.join(out, "storybook.html"), "utf8");
  assert.match(html, /Open the book/);
  assert.match(html, /Spread 6/);
  assert.equal(result.warnings.length, 0);
});

test("every art style has a prompt and a palette", () => {
  for (const style of Object.values(ART_STYLES)) {
    assert.ok(style.label.length > 0);
    assert.ok(style.prompt.length > 20);
    assert.match(style.colors.paper, /^#[0-9a-f]{6}$/i);
  }
});
