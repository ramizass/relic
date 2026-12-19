# 07 — Deploy: Cloudflare Workers, then AWS (S3 + CloudFront)

**Date:** 17 Dec 2026 · **Status:** part 1 (Cloudflare) done, part 2 (AWS) postponed

## Goal

Give relic a public address. Until now it only ran on `localhost`, which on any other
computer points to *that* computer. Deploying means putting relic on machines that are
always on, have a public address and can be reached by anyone.

**Live:** https://relic.userelic.workers.dev (was `relic.sankaradewaa.workers.dev`, see "Changing the address")

## Concepts

### relic is a static site

relic is only files (HTML, CSS, JS, images, fonts). Every effect runs in the visitor's
browser; the server never computes anything, it just sends files. Static hosting is
therefore cheap, usually free.

### CDN and edge servers

Cloudflare has servers ("edges") in 300+ cities. On deploy, relic's files are copied to
all of them, and each visitor is served by the nearest one. The `CF-RAY` header ends with
the edge's airport code: `-SIN` = Singapore. Telecom analogy: like phones attaching to the
nearest base station instead of one central tower — lower latency, load spread out.

### Why not run the Docker image?

A container needs a server running 24/7, which usually costs money. For a static site a
CDN is free, faster and simpler. The GHCR image is still useful later (Kubernetes stage).
On Cloudflare, Nginx and `default.conf` are **not used** — the platform serves the files,
so its rules must be written in the platform's own format.

### Workers static assets (formerly Pages)

Cloudflare now steers new projects to **Workers**; for a static site it behaves like
Pages. The deploy tool is **Wrangler** (`npx wrangler deploy`). Without a config file,
Wrangler guesses the settings at build time and warns about it.

### Configuration is tied to the platform

| Job | Docker + Nginx | Cloudflare Workers |
|---|---|---|
| How to run / deploy | `compose.yaml` | `wrangler.jsonc` |
| Files to leave out | `.dockerignore` | `.assetsignore` |
| Headers and caching | `nginx/default.conf` | `_headers` |
| Compression | `gzip on;` | automatic |

### Safe deploy

A failed build never replaces the live version. The old version keeps serving until a
new build succeeds.

## Steps

### 1. Create the project (dashboard)

1. Sign up at `dash.cloudflare.com` (free, no card).
2. **Compute → Workers & Pages → Create → Import a repository**; connect GitHub with
   *Only select repositories → relic*.
3. Settings, all default: project name `relic`, build command empty, deploy command
   `npx wrangler deploy`, path `/`, API token created automatically, Cloudflare Access off.
4. Deploy → live at `https://relic.<account>.workers.dev`. Every push to `main` redeploys.

### 2. Check what is really served

```powershell
curl.exe -I https://relic.sankaradewaa.workers.dev/
curl.exe -I https://relic.sankaradewaa.workers.dev/libs/p5.min.js
curl.exe -I https://relic.sankaradewaa.workers.dev/Dockerfile
```

First result: no security headers, `p5.min.js` with `max-age=0`, and `Dockerfile`
downloadable (`200 OK`) — the whole repo was uploaded. The build log also warned that
`workers_dev` and `preview_urls` were not in a `wrangler.jsonc`.

### 3. Write the deploy as code

`wrangler.jsonc` (repo root):

```jsonc
{
  "name": "relic",
  "compatibility_date": "2026-12-17",
  "assets": {
    "directory": "./"
  },
  "workers_dev": true,
  "preview_urls": true
}
```

- `compatibility_date` pins the runtime's behaviour to this date (like pinning an image tag).
- `assets.directory` is the folder with the site files — the repo root.
- `workers_dev` / `preview_urls` state explicitly what Cloudflare had guessed.

`.assetsignore` (files never uploaded):

```
.git
.github
docs
nginx
Dockerfile
.dockerignore
compose.yaml
wrangler.jsonc
.gitignore
.gitattributes
README.md
```

`_headers` (same rules as `default.conf`; header lines indented 2 spaces):

```
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'

/libs/*
  Cache-Control: public, max-age=2592000

/fonts/*
  Cache-Control: public, max-age=2592000
```

```powershell
git add .
git commit -m "Add Cloudflare Workers config: wrangler, assetsignore, headers"
git push
```

One push now starts two pipelines: GitHub Actions (image to GHCR) and Cloudflare (deploy).

### 4. Verify

The same three `curl.exe -I` commands:

| Check | Before | After |
|---|---|---|
| `/` | no security headers | CSP, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` |
| `/libs/p5.min.js` | `max-age=0` | `max-age=2592000` |
| `/Dockerfile` | `200 OK` | `404 Not Found` |

The HTML keeps `max-age=0, must-revalidate` on purpose (like `expires -1` in Nginx), so
a new deploy reaches visitors at once. Even the 404 page carries the security headers.

Browser test (Ctrl+Shift+R, F12 → Console): import, effects, PNG and MP4 export work,
no CSP errors.

## Problems I hit

| Problem | Cause | Fix |
|---|---|---|
| Dashboard showed *Workers* setup, not *Pages* | Cloudflare now steers new projects to Workers | kept the defaults; for a static site it is equivalent |
| Security headers missing, `Dockerfile` downloadable | no config in the repo: Wrangler guessed settings and uploaded every file | added `wrangler.jsonc`, `.assetsignore`, `_headers` |
| Build **Failed**, old version still live | typo `compability_date`: Wrangler saw no `compatibility_date`, which is required | fixed the key, pushed again → Ready |
| `CF-Cache-Status: HIT` right after deploy | the edge still held a copy | wait a minute; check again |

## Result (part 1)

- relic is public: https://relic.sankaradewaa.workers.dev (HTTPS automatic), later moved to https://relic.userelic.workers.dev.
- Every push to `main` redeploys; failed builds never go live.
- Deploy settings, ignored files and headers live in the repo as code.
- Same headers and caching as the Docker + Nginx version, verified with `curl`.

## Changing the address (workers.dev subdomain)

A Worker's free address is `<worker name>.<account subdomain>.workers.dev`:

- the **worker name** is `"name"` in `wrangler.jsonc` (and must match the name in the dashboard,
  or Git builds fail),
- the **account subdomain** is set once per account and applies to every Worker.

I wanted a product-like name instead of my username, without buying a domain yet. A `.com` such as
`userelic.com` costs about USD 10 a year; `workers.dev` is free and meant for personal and hobby projects.

Steps:

1. Dashboard → **Workers & Pages** (the list, not a single Worker) → *Account details* →
   **Subdomain** → **Change** → `userelic`.
2. Wait. The new name needs its own HTTPS certificate; until it exists the browser fails the TLS
   handshake with `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`. It took a few minutes.
3. Check:

```powershell
curl.exe -I https://relic.userelic.workers.dev
```

`HTTP/1.1 200 OK` with the full security headers (CSP, `nosniff`, `X-Frame-Options`, …):
`_headers` lives in the repo, so it moved with the Worker.

| Problem | Cause | Fix |
|---|---|---|
| `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` on the new address | certificate for the new name not issued yet | wait a few minutes, retry in a private window |

Note: the old address `relic.sankaradewaa.workers.dev` stops working after the change.
A custom domain (e.g. `userelic.com`) can be added later with a `routes` entry
(`{ "pattern": "userelic.com", "custom_domain": true }`) without touching the workers.dev address.

## Part 2 — AWS (S3 + CloudFront)

Postponed: AWS sign-up asked for a payment card (USD 1 verification hold), and an
older AWS account may make a new one ineligible for the Free plan. To pick up later.
