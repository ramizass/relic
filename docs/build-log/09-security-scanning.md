# 09 — Security scanning with Trivy, and pinning actions

**Date:** 17 Dec 2026 · **Status:** part 1 (image scanning in CI) done; monitoring later

## Goal

Check every image for known security holes before it is published, so a vulnerable
image never reaches GHCR. Harden the pipeline itself against supply-chain attacks.

## Concepts

### The image is mostly other people's code

relic's image is `nginx:stable-alpine` plus our files. The base brings a small Alpine
Linux with ~70 packages (OpenSSL, zlib, BusyBox, ...). When a security hole is found in
any of them it is published as a **CVE** (e.g. `CVE-2026-38754`) with a severity:
LOW, MEDIUM, HIGH, CRITICAL.

### Trivy

Trivy unpacks an image, lists every package and version, and matches them against a
CVE database. Like a routine health check: our own code can be fine while an
ingredient has been recalled.

### Security gate and shift-left

The scan runs in CI right after the build. If it finds a HIGH or CRITICAL hole that has
a fix, the step fails, and every later step — smoke test, login, **publish** — is
skipped. Problems are caught as early as possible in the pipeline ("shift left"),
not after release.

### Tags can move, commit SHAs cannot

A tag like `@v5` is a label pointing at a commit, and it can be moved. On 19 Mar 2026
attackers with stolen credentials force-pushed 76 of 77 tags of
`aquasecurity/trivy-action` to a credential stealer (CVE-2026-33634). Workflows that
referenced a tag ran malware without changing a line. The fix is to pin every action
to a full **commit SHA** — the fingerprint of the content, which cannot be changed
silently. A comment keeps the version readable for humans.

## Steps

### 1. Find each action's latest version and commit SHA

Latest versions from each repo's **Releases** page, then ask Git which commit the tag
points to (no clone needed):

```powershell
git ls-remote https://github.com/aquasecurity/trivy-action "refs/tags/v0.36.0*"
git ls-remote https://github.com/actions/checkout "refs/tags/v7.0.1*"
git ls-remote https://github.com/docker/login-action "refs/tags/v4.8.0*"
```

```
a9c7b0f06e461e9d4b4d1711f154ee024b8d7ab8  refs/tags/v0.36.0
ed142fd0673e97e23eac54620cfb913e5ce36c25  refs/tags/v0.36.0^{}
3d3c42e5aac5ba805825da76410c181273ba90b1  refs/tags/v7.0.1
8aa5831fb8d48d8f76594c7ddde61ae58019f550  refs/tags/v4.8.0
```

Two lines = an **annotated tag**: the first SHA is the tag object, the `^{}` line is the
commit it points to — use that one. One line = that SHA is already the commit.
The `*` at the end of the pattern is what makes the `^{}` line show up.

### 2. Pin the actions and add the scan to `ci.yml`

```yaml
      - name: Check out the code
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

      - name: Build the image
        run: docker build -t relic:ci .

      - name: Scan the image with Trivy
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with:
          image-ref: relic:ci
          severity: CRITICAL,HIGH
          ignore-unfixed: true
          exit-code: 1
```

and the login step:

```yaml
        uses: docker/login-action@8aa5831fb8d48d8f76594c7ddde61ae58019f550 # v4.8.0
```

- `severity: CRITICAL,HIGH` — only serious findings, no LOW/MEDIUM noise.
- `ignore-unfixed: true` — skip CVEs that have no fix yet (nothing we can do but wait).
- `exit-code: 1` — fail the step on any finding: the security gate.
- Placed right after the build to **fail fast**: no point testing an image that will be rejected.

### 3. Read the report

First run: red. Trivy (v0.70.0, the action's pinned default) found, on Alpine 3.24.4:

```
Total: 6 (HIGH: 6, CRITICAL: 0)
busybox / busybox-binsh / ssl_client   CVE-2026-140044   1.37.0-r31 -> fixed in 1.37.0-r32
busybox / busybox-binsh / ssl_client   CVE-2026-38754    1.37.0-r31 -> fixed in 1.37.0-r33
```

Only **2 CVEs**, each counted three times because BusyBox ships as three packages.
BusyBox provides the basic shell commands in Alpine (`sh`, `wget`, ...).
Status `fixed` means Alpine already has the fix; the base image was built before it.
Real risk to relic is low (one is in BusyBox's own HTTP server, which relic does not
use), but the fix is one line, so fix rather than argue.

How to choose a fix:

| What the report shows | Action |
|---|---|
| Alpine package, *Fixed Version* filled in | `RUN apk upgrade --no-cache` in the Dockerfile |
| Hole in nginx itself | newer base image tag, or wait for the official image |
| No fix, or not relevant | list it in `.trivyignore` with the reason (accepted risk) |

### 4. Fix: upgrade Alpine packages at build time

`Dockerfile`, right under `LABEL` and above every `COPY`:

```dockerfile
# Pull in security fixes released after the base image was built
RUN apk upgrade --no-cache
```

- `apk` is Alpine's package manager; `upgrade` moves every package to its latest fixed version.
- `--no-cache` keeps the package index out of the image (smaller image).
- Above the `COPY` lines because it does not depend on relic's files, so the layer cache
  keeps it when only app code changes.

### 5. Make the log step safe

`docker logs relic` runs with `if: always()`, but when the scan stops the run the
container was never created, so the step failed with *No such container*:

```yaml
        run: docker logs relic || echo "No container to show (an earlier step stopped the run)"
```

`||` = "if the left command fails, run the right one".

```powershell
git add .
git commit -m "Upgrade Alpine packages to fix BusyBox CVEs"
git push
```

Second run: `Total: 0 (HIGH: 0, CRITICAL: 0)`, all steps green, clean image published.

## Problems I hit

| Problem | Cause | Fix |
|---|---|---|
| `git ls-remote` printed nothing | typo `ref/tags` instead of `refs/tags`; Git stays silent when nothing matches | correct the path |
| no `^{}` line shown | pattern without `*` at the end | add `*` |
| run red at *Scan the image with Trivy*, publish skipped | 6 HIGH findings in BusyBox (base image older than the fix) | `RUN apk upgrade --no-cache` |
| *Show the container log* failed: *No such container* | scan stopped the run before the container started | `docker logs relic \|\| echo ...` |

## Result

- Every push: build → **Trivy scan** → start → smoke test → publish. A HIGH/CRITICAL
  hole with a fix blocks publishing.
- All actions pinned to commit SHAs (supply-chain hardening).
- The image is rebuilt with the latest Alpine fixes on every build.

## Next ideas

- **Dependabot** for GitHub Actions: opens a pull request when a pinned action has a new
  version, updating SHA and comment together.
- Scheduled scan (e.g. weekly) of the published image, since new CVEs appear even when
  the code does not change.
- Monitoring (uptime checks) for the live site.
