# Art direction notes

## Age bands

| Age | Story shape | Sentence length | Visual density |
| --- | --- | --- | --- |
| `3-5` | One character, one want, one gentle obstacle. Repetition is a feature. | 8–16 words per sentence. | One clear subject per image, large shapes, high contrast. |
| `6-8` | A small problem that requires two or three attempts. A friend or helper can appear. | 12–22 words per sentence. | A little environmental detail; keep the character large in frame. |
| `9-12` | A real trade-off, a consequence, and a resolution the character chooses. | 18–30 words per sentence. | More atmosphere and secondary characters; still keep the protagonist readable. |

The default is `6-8` because it gives the model enough room for a real arc without turning the book into a chapter novel.

## Six-spread spine

1. **Invitation** — character, place, and the small problem.
2. **First attempt** — the character tries the obvious thing.
3. **Complication** — the obvious thing does not work, or costs something.
4. **Turn** — a new detail, helper, or idea changes the approach.
5. **Dark moment** — the storm, the doubt, the moment before the choice.
6. **Resolution** — the character chooses, and the lesson is shown rather than preached.

If you ask for 4 spreads, the script keeps the invitation, two middle beats, and the resolution. If you ask for 8, it inserts two quiet "after" beats before the resolution.

## Character consistency

The text model returns a `characters` paragraph. The script prepends it to every image prompt. A good paragraph names:

- species or human silhouette,
- two or three colours,
- one piece of clothing or carried object,
- one distinguishing feature.

Example:

> Milo, a small rust-orange fox with a cream chest, a patched moss-green scarf, bright dark eyes, and a brass lantern with a star-shaped handle.

Keep the character description short enough to survive in a prompt, but specific enough that the model does not reinvent the scarf every page.

## Image prompt formula

```
[characters] + [scene: place, action, mood] + [art direction]
```

The scene should mention what the character is doing, not only where they are. "Milo lifts the lantern from the ferns, a moth circling the glass" is stronger than "a forest at night."

Avoid asking for text in the image. The reader supplies the typography; generated lettering is usually the weakest part of an illustration.

## Art styles

- **Gouache** — warm, tactile, classic picture-book. Best for bedtime stories and nature.
- **Papercut** — bold shapes and layered depth. Best for young readers and high-contrast screens.
- **Pencil** — quiet, handmade, editorial. Best for gentle or reflective stories.
- **Clay** — playful and dimensional. Best for funny or slightly absurd stories.

## Print notes

The reader includes a print stylesheet:

- landscape page size,
- one cover and one spread per page,
- navigation and audio controls hidden,
- all spreads forced visible even if the screen is showing only one.

Use the browser's **Print → Save as PDF** for a quick proof. For a professional print file, export at a larger image size and replace the JPEGs in `images/` with higher-resolution versions; the HTML references the files by name.

## Customising

- Change `ART_STYLES` in `scripts/build-storybook.mjs` to add a palette or a new prompt.
- Change `buildPrompt` to adjust the story contract, but keep the `spreads` array shape so `validateStory` and the reader continue to work.
- The reader is intentionally dependency-free; add features in `renderStorybookHtml` rather than pulling in a framework.
