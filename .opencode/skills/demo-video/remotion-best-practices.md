# Remotion Best Practices

Apply these rules to ALL Remotion video projects on this machine.

## Font Loading

Never rely on Google Fonts CDN links or `@import` in Remotion. Headless rendering captures frames before fonts load.

```ts
// Install: npm install @remotion/google-fonts
import { loadFont } from '@remotion/google-fonts/DmMono';
import { loadFont as loadSerif } from '@remotion/google-fonts/Fraunces';
const { fontFamily: mono } = loadFont();
const { fontFamily: serif } = loadSerif();
```

Always call `loadFont()` at the top level of the component tree (Root or main composition component). Use the returned `fontFamily` string — never hardcode font names.

## Static Assets

Use `staticFile()` for all assets (images, audio, video, JSON data).

```ts
import { staticFile } from 'remotion';
// Place files in public/ directory
<Img src={staticFile('logo.png')} />
```

Never use relative paths or hardcoded URLs for assets.

## Motion — Use `spring()` Over `interpolate()` for Entrances

`interpolate()` with clamp produces mechanical motion. Use `spring()` for natural feel.

```ts
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';

const frame = useCurrentFrame();
const { fps } = useVideoConfig();

// Entrance
const scale = spring({ frame, fps, from: 0.93, to: 1, config: { damping: 20 } });
const opacity = spring({ frame, fps, from: 0, to: 1, config: { damping: 30 } });
```

Reserve `interpolate()` for:
- Progress bars, countdowns, linear scrubs
- Values that map frame ranges to output ranges (e.g., scroll position)
- Combining with `spring()` for exit animations

Never scale from 0. Minimum `from: 0.93`.

## Sequential Sections — Use `<Series>`

Don't manually calculate `from` offsets. Use `<Series>` for sequential content.

```tsx
import { Series } from 'remotion';

<Series>
  <Series.Sequence durationInFrames={15 * fps}>
    <ColdOpen />
  </Series.Sequence>
  <Series.Sequence durationInFrames={15 * fps}>
    <Solution />
  </Series.Sequence>
  <Series.Sequence durationInFrames={60 * fps}>
    <CreWorkflow />
  </Series.Sequence>
</Series>
```

This makes reordering and retiming trivial. Each child's `useCurrentFrame()` starts at 0.

## Duration — Read From Config

Don't hardcode `FPS` or section durations in components. Use `useVideoConfig()`.

```ts
const { fps, durationInFrames } = useVideoConfig();
```

Pass section-specific timing as props, not global constants.

## Data — Use `calculateMetadata` for Async Data

If a video needs API data (signals, prices, stats), fetch it in `calculateMetadata`:

```ts
export const MyComposition = () => { /* render */ };

export const calculateMetadata: CalculateMetadataFunction<Props> = async () => {
  const data = await fetch('...').then(r => r.json());
  return { props: { data } };
};
```

Register in Root.tsx:
```tsx
<Composition
  id="MyVideo"
  component={MyComposition}
  calculateMetadata={calculateMetadata}
  ...
/>
```

## Color Tokens — Single Source of Truth

Define all colors in a `constants.ts` and keep them synced with the frontend design tokens. Never hardcode hex values in component styles.

```ts
export const COLORS = {
  bg:     '#0a0a0c',
  accent: '#a1f4c5',
  // ... match frontend vars
};
```

## Animation Timing Rules

- Never use linear easing for UI entrances — `spring()` or `cubic-bezier(0.22, 1, 0.36, 1)`
- Fade-ins: 15-25 frames (0.5-0.8s at 30fps)
- Stagger between sequential elements: 6-10 frames
- Exit animations: faster than entrances (10-15 frames)
- Respect the viewer: don't animate everything. Key moments only.
- Never bounce on serious/professional content

## Structure

```
video/
  public/           # Static assets (staticFile() reads from here)
  src/
    index.ts        # RemotionRoot — all Compositions registered here
    constants.ts    # Colors, fonts, timing, demo data
    [VideoName].tsx # Main composition component
    components/     # Reusable pieces (FadeIn, TypeWriter, etc.)
```

## Rendering

- Default: 30fps, 1920x1080
- Use `--concurrency` flag for faster renders on multi-core machines
- For GIFs: `--image-format png --every-nth-frame 2`
- Test with `remotion studio` before rendering — scrub through every section

## Checklist Before Render

- [ ] Fonts loaded via `@remotion/google-fonts` (not CDN)
- [ ] Assets via `staticFile()` (not relative paths)
- [ ] Colors synced with frontend tokens
- [ ] `spring()` for entrances, `interpolate()` for progress/linear values
- [ ] `<Series>` for sequential sections (no manual `from` offsets)
- [ ] Scrubbed through every frame in Studio — no flash/pop/missing content
- [ ] No text cut off at edges (safe zone: 60px padding minimum)
