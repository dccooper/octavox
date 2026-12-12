# Feature: song categories, worn casing, GitHub Pages

**Goal:** the growing song library is easy to browse; the unit looks like a 1975–80 machine used ever since; the app can be shared as a GitHub Pages URL.

## Acceptance criteria
- Every `<option>` in `select#song` sits inside an `<optgroup>`, and every optgroup label is one of: Holiday, Hymns & chorales, Bach chorales, Opera & stage, Folk & part-songs.
- Wear is added only in CSS, using inline SVG noise and gradients, with no image files: yellowed putty toward the edges, faint scuffs, a rubbed Play key and slightly faded silkscreen. Text contrast stays the same as today. Nothing animates.
- `vite.config.ts` sets `base: '/octavox/'` for builds only, so dev keeps serving at `/`. Songs are fetched as `import.meta.env.BASE_URL + file`, with no absolute `/` fetches.
- `.github/workflows/pages.yml` builds with `vite build` and deploys `dist` with the official Pages actions, on a push to main or a manual dispatch.

## Out of scope
- Search or filtering in the picker, and storing song metadata in a manifest.
- Enabling Pages in the repository settings. That is a manual step.
