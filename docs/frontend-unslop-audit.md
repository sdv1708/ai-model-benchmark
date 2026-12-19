# Unslop audit: Performance Studio frontend

Scope: `frontend/src` before the Astryx rebuild. The before screenshots were taken at 1440px and 390px with the sample workbooks loaded.
Method: [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0. Each line below is one sign from its `references/signs.md`, with where it lives in this app.

## Verdict

**Heavy slop.** Signs appear in every group: surfaces, type, icons, spacing, copy, components, the hero, visuals, and motion.
That calls for the full nine-pass process. The features, content, and section order stay the same.

## Signs found

### Surfaces and color

- Radial color wash behind the hero: `.hero-glow` and the `radial-gradient` in `.graphic-orbit`, `styles.css`
- Colored glow on dots: `.tag-dot`, `.pulse-dot` (`box-shadow: 0 0 0 5px rgba(189,248,104,.13)`), and the orbit dots (`box-shadow: 0 0 18px #bdf868`)
- Hue gradient on a surface: `.graphic-core` (`linear-gradient(145deg,#223d3d,#102a32)`) and a masked grid background on `.hero`
- Navy with lime neon accent (`#bdf868`). Lime fails text contrast on white and has nothing to do with the product
- No ramp: 185 hex literals (95 distinct) and 10 `rgba` values in `styles.css`, none from tokens
- Colored shadows on cards: `.upload-card` (`0 18px 60px rgba(14,38,51,.065)`) and `.graphic-core` (`0 26px 70px #010a13`)
- Tinted panels everywhere (success, verdict, and evidence backgrounds), so nothing stands out

### Type

- Uppercase tracked labels: `.eyebrow` (10 uses), `.section-index`, `.header-tag`, `.hero-kicker`, `.step-label`, `.graphic-label`, table headers
- Negative tracking down to -0.065em on headings, and -0.04em on medium text
- 19 font sizes and 16 letter-spacing values on one page
- Italic for emphasis: `<em>real clarity.</em>` in the hero headline
- A Space Grotesk and DM Sans pairing that nobody chose for this product, loaded with a render-blocking Google Fonts `@import`

### Icons

- A sparkle as the logo mark: `Icon name="spark"` in `.brand-mark`
- Icons in tinted tiles: `.upload-icon`, `.empty-visual`, `.note-icon`, `.error-icon`
- A hand-drawn icon set at 15, 16, 17, 18, 19, 20, 26, and 30px, with no single size

### Spacing

- One-off values off the 4px grid: 78px header, 9px and 7px radii, 13px and 15px gaps (see `styles.css`)
- Panels with uneven padding side by side: `.metric-card` beside `.metric-card-accent`, and `.configuration-panel` beside `.context-panel`
- The upload card overlaps the hero with a negative offset, leaving a dead band beside it

### Copy

- A headline that could fit any product: "From raw projections to _real clarity._"
- Hype kicker: "WORKBOOK ANALYSIS, SIMPLIFIED"
- Marketing labels in a tool: "Start with a sweep.", "Bring your data in", "Your workspace is ready", "Batch size changes the picture"
- A claim that is not a feature: "LIVE ANALYSIS"
- Trailing periods on headlines: "Start with a sweep.", "From raw projections to real clarity."
- Meaningless meta: "MODEL INTELLIGENCE • 01"

### Components

- A logo as a lime sparkle tile with a split wordmark `PERFORMANCE/STUDIO`
- Glowing pills for counts: `.profile-badge` ("2 models · 2 shared configurations"), `.panel-count`, `.success-badge` ("Workbook ready"), `.batch-pill`
- Equal stat cards with one dark "hero" card: `MetricCard` × 3. Each shows a maximum from a different row, so side by side they suggest one configuration does everything
- Mini bars in a table with a 4% minimum width, so a near-zero value still draws a bar: `.bar-cell`
- Evidence as cards with colored left borders: `.evidence-item`
- Twelve equal bordered cards for engineering metrics: `.engineering-metrics`

### Landing pages and heroes

- A pill-style kicker with a pulsing dot above the headline: `.hero-kicker`
- A fake stepper under the copy that is not interactive and skips two of the four stages: `.hero-rule`
- Decorative orbit graphic with fake axis labels ("THROUGHPUT / TOK·S", "LATENCY / MS") in place of a product view: `.hero-graphic`

### Visuals

- A filler hero visual: orbit rings, glowing dots, and a tilted "PERF ↗" tile, `.graphic-*`
- A dashed empty state with an icon tile that repeats the upload area: `.empty-panel`

### Motion

- Looping motion on content that is not live: `.pulse-dot` in the hero kicker
- Bare `transition` declarations (all properties) on buttons and links

## Direction

- **Product:** a workbench where a solutions engineer uploads performance projection workbooks and checks whether a model meets a customer's throughput, latency, and cost limits.
- **Character:** exact, sober, accountable.
- **World:** a test bench and its spec sheet. Instrument readouts in fixed-width figures, ruled tables, and a pass or fail stamp on each check.
- **Moments:** (1) the verdict: GO, NO GO, or NEEDS DATA set large, with the one configuration that earned it; (2) the check readouts under it, each showing the projected value against the customer's limit.
- **Signature:** the readout `projected ≥ limit`, in mono, with the comparison sign colored by its outcome. It appears only where a projection is checked against a limit.

## System

- [Astryx](https://github.com/meta/astryx) `@astryxdesign/core` 0.7.30. The local `bench` theme extends `neutral` with Inter for text and Geist Mono for figures (both self-hosted). Inter is the closest free match to Söhne, the typeface ChatGPT uses, a cobalt accent, and heading weights of 500.
- Layout, type, tables, banners, buttons, metadata lists, and collapsibles are Astryx components.
- The file input and `<select>` stay native, wrapped in Astryx `Field`. They work best on phones, and the browser tests drive them directly. They are styled only with Astryx tokens in `src/app.css`.
