# Static hosting guide

The portal is a fully static site. The deployable artifact is the `dist/`
directory produced by `npm run build` — never the source tree itself (source
files lack the content-hashed names that `dist/manifest.json` and the injected
`window.PP_MANIFEST` resolve against).

```
npm run build          # -> dist/  (deterministic; byte-identical for identical trees)
cp deploy/_headers dist/_headers   # only for hosts that read a _headers file
```

## What the site needs from its host

| Requirement | Why |
|---|---|
| Plain static file serving of `dist/` | three HTML entries (`index.html`, `learn.html`, `worksheets.html`), hashed `css/ js/ content/ assets/`, `manifest.json`, pre-rendered `worksheets/` and CSV `bank/` |
| Long-lived caching for `css/* js/* content/* assets/*` | file names carry a 10-hex sha256 content hash (`name.<hash10>.ext`), so `Cache-Control: immutable` is safe |
| Short TTL on `/manifest.json` | it is the lookup table; keep it revalidating (the shipped `_headers` asks for `max-age=300, must-revalidate`) |
| HTTPS for the two pinned CDNs | Pyodide v0.29.5 and KaTeX 0.19.1 are fetched from `cdn.jsdelivr.net` on first lab/math use; subresource integrity is enforced, so an intermediary cannot tamper with them |
| No build step, no server runtime | the build already happened; there is nothing to execute per-request |

## Cloudflare Pages

1. Build command `npm run build`, output directory `dist`.
2. Cloudflare Pages reads a `_headers` file **from the publish directory
   root**, so commit the copy step: add `cp deploy/_headers dist/_headers` to
   the build command (`npm run build && cp deploy/_headers dist/_headers`) or
   copy it into `dist/` in CI before publishing. The shipped `deploy/_headers`
   uses Cloudflare Pages syntax already.
3. SPA rewrites are unnecessary — every page is a real file; leave routing off.

## Netlify

1. Publish directory `dist`, build command `npm run build`.
2. Netlify supports the same `_headers` file format at the publish root — the
   same `cp deploy/_headers dist/_headers` step applies (or move it to
   `dist/_headers` via a build plugin).

## GitHub Pages

GitHub Pages does not support custom `Cache-Control` headers. Defaults are
acceptable: GitHub Pages serves with `max-age=600`, so the hashed assets are
simply re-fetched every 10 minutes — correct, just not optimal. Publish `dist/`
as the Pages source (e.g. deploy from CI with `actions/deploy-pages`, pointing
at `dist/`), and keep `manifest.json` at the root — it must resolve at
`/manifest.json`. Do **not** publish the repo root; the source tree's
unhashed references will 404.

## Any static file server (nginx, S3/CloudFront, etc.)

- Serve `dist/` as the web root; map unknown paths to 404 (no SPA fallback
  needed).
- Apply the rules in `deploy/_headers` as native config. The semantics to
  reproduce: `immutable` one-year caching on the four hashed prefixes;
  `max-age=300, must-revalidate` on `/manifest.json`; `max-age=0,
  must-revalidate` plus `nosniff` and a strict `Referrer-Policy` on HTML.
- Do not enable HTML minification/brotli-at-edge post-processing that rewrites
  inline `<script>` content — `window.PP_MANIFEST` is injected JSON and must
  survive byte-for-byte (verify with the G1 hash check: `npm run verify`).

## Local / offline serving

- `npm run serve` → http://localhost:8765 (Python `http.server` on `dist/`).
- `file://` in Chromium blocks `fetch()` for content JSON, so `learn.html`
  shows its actionable notice (serve over HTTP; Firefox renders fine from
  `file://`). The pre-rendered worksheets under `dist/worksheets/` always work
  from `file://` — they fetch nothing.
- The lab runtime needs network access **once per browser** (first *Run lab*)
  to fetch Pyodide v0.29.5; afterwards the browser cache serves it. If the CDN
  is unreachable, every lab degrades to its static code sample with pinned
  expected output and a Retry button — never a spinner (see `VERIFY.md` §C).

## Cache-invalidation strategy (summary)

1. First-party files ship under content-hashed names; changing a file changes
   its name, so stale caches are bypassed by construction and `immutable` is
   safe on them.
2. `manifest.json` is the unhashed lookup table mapping original paths to
   hashed names; it carries the injected `window.PP_MANIFEST` into every page.
   Serve it with a short TTL.
3. Third-party runtimes are version-pinned by URL (`/pyodide/v0.29.5/…`,
   `katex@0.19.1`): bumping the pin changes the URL, which invalidates every
   reader's cache automatically. SRI hashes pin the exact bytes.
