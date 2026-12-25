# Raschpëtzer Wiki

## Structure

- `originals/` — the source figure images (full-resolution JPEGs) used in the brochure.
- `responsive/` — generated web-optimized versions of each image, for responsive `<picture>`/`srcset` delivery.
- `Raschpëtzer Brochure_en.pdf` — the printed brochure.
- `scripts/generate-responsive-images.js` — the script that builds `responsive/` from `originals/`.

## Facts (shared fact repo)

The numbers in the articles come from [`raschpetzer-database`](https://github.com/MentalGear/raschpetzer-database),
a git submodule at `vendor/raschpetzer-database`, pinned to a commit of its `main`.

```
git submodule update --init      # after cloning
```

- `app/src/lib/ssot` reads its `data/*.json` at build time: `fact('shafts.P5.depthM')`,
  `factRange(...)`, `records('shafts.shafts')` and `citeSSOT(path)` (a citation from the fact's
  provenance). An unknown path fails the build and the tests.
- Facts are changed in the database repo, never here. Moving the pin is a deliberate PR:
  `git -C vendor/raschpetzer-database checkout <commit>`, rebuild `docs/`, commit both.
- CI (`.github/workflows/ssot.yml`) checks that the submodule is clean and at the pinned commit,
  runs the database's validator there, the helper and article tests, and the build.

## Responsive images

For each file in `originals/`, `responsive/` contains:

- `<name>-480w.webp`, `<name>-960w.webp`, `<name>-1920w.webp` — WebP variants at those widths (widths larger than the source are skipped).
- `<name>-fallback.jpg` — a single optimized JPEG (max 1920px wide) for browsers without WebP support.

Example usage in HTML:

```html
<picture>
  <source
    type="image/webp"
    srcset="responsive/Fig1-01-480w.webp 480w,
            responsive/Fig1-01-960w.webp 960w,
            responsive/Fig1-01-1920w.webp 1920w"
    sizes="(max-width: 600px) 100vw, 50vw"
  />
  <img src="responsive/Fig1-01-fallback.jpg" alt="…" />
</picture>
```

## Regenerating

```
npm install
npm run generate:responsive
```

This re-derives everything in `responsive/` from `originals/`; it's safe to delete and rebuild the folder at any time.
