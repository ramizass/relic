# 09 — Security scanning with Trivy, and pinning actions

**Date:** 17 Dec 2026 · **Status:** part 1 (image scanning in CI) done 17 Dec; part 2 (Dependabot and weekly scan) done 21 Dec; part 3 (security policy and uptime monitoring) done 27 Dec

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

# Part 2 — Dependabot and a weekly scan

**Date:** 20–21 Dec 2026

## Goal

Part 1 only scans when I push. Security holes are found every week, even in code that
has not changed, and pinned versions never update themselves. Part 2 keeps watching the
project between pushes.

## Concepts

### Pinning has a cost

Pinning actions to commit SHAs (part 1) stops a moved tag from sneaking in new code,
but it also means nothing updates on its own. The base image has the same problem:
`nginx:stable-alpine` is a moving tag, just like `v4`.

### Pin the base image by digest

A **digest** (`sha256:…`) is the fingerprint of one exact image. Writing the tag *and*
the digest keeps it readable for people while Docker uses the exact image:

```dockerfile
FROM nginx:stable-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
```

### Dependabot

A GitHub bot that checks, on a schedule, whether anything I depend on has a newer
version, and opens a pull request when it does. CI then tests the PR, and I only have to
read and merge. It understands SHA pins (it updates the SHA and the `# vX.Y.Z` comment
together) and image digests.

### Scheduled workflow and SARIF

A workflow can run on a timer with `on: schedule` and a `cron` line (always in UTC).
**SARIF** is a standard file format for scanner results. Uploading it to GitHub turns the
findings into a list in the **Security and quality → Code scanning** tab, instead of
lines buried in a log.

The weekly scan reports, it does not block: `exit-code: 0`, and it also lists MEDIUM
findings. Blocking stays the job of `ci.yml` (CRITICAL and HIGH only).

| | `ci.yml` | `scan.yml` |
|---|---|---|
| When | every push | every Monday, or by hand |
| On findings | run fails, nothing published | run passes, findings listed |
| Output | log | Security tab (SARIF) |
| Severity | CRITICAL, HIGH | CRITICAL, HIGH, MEDIUM |

## Steps

### 1. Pin the base image by digest

```powershell
docker pull nginx:stable-alpine
docker inspect --format='{{index .RepoDigests 0}}' nginx:stable-alpine
```

Copy the `sha256:…` part into the first line of the `Dockerfile` (see above), then test:

```powershell
docker build -t relic:test .
```

### 2. Add `.github/dependabot.yml`

```yaml
version: 2
updates:
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
    commit-message:
      prefix: "ci"

  - package-ecosystem: "docker"
    directory: "/"
    schedule:
      interval: "weekly"
    commit-message:
      prefix: "docker"
```

Check it under **Insights → Dependency graph → Dependabot**: both ecosystems should be
listed with a "last checked" time. Then turn on **Dependabot alerts** and **Dependabot
security updates** in the repository settings.

### 3. Find the SHA for the upload action

Release page of `github/codeql-action`, latest non-pre-release: **v4.39.7**, commit
`536ab0c`. Clicking the short hash gives the full SHA in the address bar.

Trap: `git ls-remote … refs/tags/v4.39.7` returned `faf3e3d…`. That is the **tag object**
of an annotated tag, not the commit. The commit is the line ending in `^{}` (or the hash
on the release page). Always pin the commit.

### 4. Add `.github/workflows/scan.yml`

```yaml
name: Weekly security scan

on:
  schedule:
    - cron: "43 1 * * 1" # 08:43 WIB
  workflow_dispatch:

permissions:
  contents: read
  security-events: write

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - name: Check out the code
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

      - name: Build the image
        run: docker build -t relic:scan .

      - name: Scan the image with Trivy
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with:
          image-ref: relic:scan
          severity: CRITICAL,HIGH,MEDIUM
          ignore-unfixed: true
          format: 'sarif'
          output: trivy-results.sarif
          exit-code: 0

      - name: Upload results to GitHub Security tab
        if: always()
        uses: github/codeql-action/upload-sarif@536ab0cf61cdc964bbc218ac93b5274e7c297b2c # v4.39.7
        with:
          sarif_file: trivy-results.sarif
```

- `security-events: write` lets the workflow write to the Security tab.
- `workflow_dispatch` adds a **Run workflow** button, so I don't have to wait for Monday.
- `if: always()` uploads whatever exists even if an earlier step failed.

### 5. Run it by hand

**Actions → Weekly security scan → Run workflow.** Run #4 went green: check out →
build → scan → upload. The Code scanning tab switches on after the first upload.
Note: the **Enable code scanning** button there turns on CodeQL (a scanner for the
JavaScript itself). That is a different tool and was left for later.

## Problems I hit

| Problem | Cause | Fix |
|---|---|---|
| `failed to parse stage name … invalid reference format` | the placeholder `<digest-mu>` was pasted as is | paste the real `sha256:…` |
| Dependabot: *additional properties ["commit message"]* | key written with a space | `commit-message` |
| run red, *Invalid workflow file* | `if: always()` and `uses:` ended up on one line | split into two lines |
| *Path does not exist: trivy-results.sarif* | the *Build the image* step was missing, so Trivy found no image and wrote no file | add the build step; the first red step is the real cause, later ones are knock-on effects |
| Code scanning said *not enabled* | nothing had been uploaded yet (scheduled workflows don't run on push) | run the workflow by hand |

## Result

- Dependabot checks GitHub Actions and the base image every week and opens PRs.
- Every Monday the image is rebuilt and scanned; findings land in the Security tab.
- Base image pinned by digest, actions pinned by commit SHA.

# Part 3 — Security policy and uptime monitoring

**Date:** 27 Dec 2026

## Goal

Give people a safe way to report security problems, and find out when the live site
breaks, even when I haven't pushed anything.

## Concepts

### A public repo needs a private door

Without a policy, someone who finds a hole can only open a public issue, which shows the
hole to everyone. **Private vulnerability reporting** adds a *Report a vulnerability*
button that only I can see the reports from. `SECURITY.md` tells people to use it.

### Synthetic monitoring

CI tests the image *before* deploy. After deploy, things can still break on their own:
the edge network, an expired or pending certificate (it happened when the subdomain
changed), a wrong file deployed, a missing header. A **synthetic check** is a robot that
visits the site on a timer like a real visitor and raises an alarm when something is off.

Two layers, both free:

| Layer | Tool | What it checks | How often |
|---|---|---|---|
| 1 | GitHub Actions (`uptime.yml`) | all 5 pages answer 200, the title, the CSP header, response time | every 30 min |
| 2 | UptimeRobot | site up or down, email alert | every 5 min |

Why two: GitHub's scheduled runs can start several minutes late and stop if GitHub itself
has problems. UptimeRobot watches from outside and is more reliable for alerts; the
Actions check looks deeper at what the page actually serves.

## Steps

### 1. Security policy

- `SECURITY.md` in the repository root: supported versions (live site and `main`), report
  privately (not as an issue), first reply within 7 days, and how relic is kept safe.
- **Security and quality → Overview → Enable vulnerability reporting.**

After the push, *Security policy* shows **Enabled**.

### 2. Uptime check with GitHub Actions

`.github/workflows/uptime.yml`:

```yaml
name: Uptime check

on:
  schedule:
    - cron: "*/30 * * * *"   # every 30 minutes
  workflow_dispatch:

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    env:
      SITE: https://relic.userelic.workers.dev
    steps:
      - name: Every page answers 200
        run: |
          for path in / /app/ /gallery/ /guide/ /about/; do
            code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 15 "$SITE$path")
            echo "$path -> $code"
            if [ "$code" != "200" ]; then
              echo "::error::$path returned $code"
              exit 1
            fi
          done

      - name: The right page and headers are served
        run: |
          curl -fsS --max-time 15 "$SITE/" | grep -q "<title>relic</title>"
          curl -fsSI --max-time 15 "$SITE/" | grep -qi "content-security-policy"
          echo "Title and CSP header are there"

      - name: Response time
        run: |
          t=$(curl -s -o /dev/null -w "%{time_total}" --max-time 15 "$SITE/")
          echo "Home page answered in ${t}s"
```

- `curl -w "%{http_code}"` / `"%{time_total}"` print the status code and how long the
  answer took.
- `::error::` turns a line into a red annotation on the run page.
- `timeout-minutes: 5` stops a hung check.
- Alerts: when a scheduled workflow fails, GitHub emails the person who last changed its
  cron line. No extra setup.

Run #1 by hand: all five pages `-> 200`, title and CSP found.

### 3. UptimeRobot

Free account → **New monitor** → HTTP(s), `https://relic.userelic.workers.dev`, every
5 minutes, email alert. First check: **Up**, 100%.

## Result

- Security reports have a private channel and a written policy.
- The live site is checked every 5 minutes from outside and every 30 minutes in depth.
- Stage 09 is complete: scan on every push, weekly scan, Dependabot, security policy,
  uptime monitoring.

## Next ideas

- ~~A public status page~~ done: [relic status](https://stats.uptimerobot.com/Wlnfg0mFfk), linked from the README and the site footer.
- CodeQL for the JavaScript in the editor.
