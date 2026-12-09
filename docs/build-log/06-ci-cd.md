# 06 — CI/CD with GitHub Actions, image on GHCR

**Date:** 9 Dec 2026 · **Status:** done

## Goal

Stop building and checking relic by hand. On every push to `main`, a robot should
build the Docker image, start it, check that relic answers with the right headers,
and publish the image to a registry so it can be run anywhere with one `docker pull`.

## Concepts

### CI and CD

- **CI (Continuous Integration):** every change is built and tested automatically, so a
  broken change is caught minutes after the push, not weeks later.
- **CD (Continuous Delivery):** every change that passes is packaged and published,
  ready to deploy. Here the "package" is the Docker image.

### GitHub Actions vocabulary

| Word | Meaning in this project |
|---|---|
| **Workflow** | one YAML file in `.github/workflows/` (`ci.yml`) |
| **Trigger** (`on:`) | what starts it: push to `main`, a pull request, or the manual *Run workflow* button |
| **Job** | a group of steps on one machine (`build-test-publish`) |
| **Runner** | the fresh Ubuntu VM GitHub lends for each run; deleted afterwards |
| **Step** | one command (`run:`) or one ready-made action (`uses:`) |

GitHub only reads workflows from `.github/workflows/` **at the repository root**
(the folder that contains `.git`).

### GHCR and `GITHUB_TOKEN`

**GHCR** (GitHub Container Registry, `ghcr.io`) stores Docker images next to the code.
Each run receives a temporary `GITHUB_TOKEN`. The `permissions:` block gives it only
what it needs (*least privilege*): read the code, write packages.

The `LABEL org.opencontainers.image.source` line in the Dockerfile links the image to
the repository, so the package shows up on the repo page and inherits its access.

### Two `${...}` languages in one file

| Syntax | Read by | When | Example |
|---|---|---|---|
| `${{ ... }}` | GitHub | before the run starts | `${{ secrets.GITHUB_TOKEN }}` |
| `${...}` | bash on the runner | while the command runs | `${GITHUB_SHA::7}` = first 7 characters of the commit hash |

### Tags

Every published image gets two tags:

- `latest` — always the newest build, convenient to run.
- the short commit hash, e.g. `3fd098d` — never moves, so any version can be found
  and rolled back to.

### Smoke test

A quick "does it even turn on?" check, not a full test suite. `curl -f` makes HTTP
errors fail the step; `grep -q` fails if the expected text is missing. Runner steps use
`bash -e -o pipefail`, so any failing command fails the step.

## Steps

### 1. Link the image to the repo

Added to the `Dockerfile`, under `FROM`:

```dockerfile
LABEL org.opencontainers.image.source="https://github.com/ramizass/relic"
```

### 2. Write the workflow

File: `.github/workflows/ci.yml` (inside the `relic` folder).

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read
  packages: write

env:
  IMAGE: ghcr.io/ramizass/relic

jobs:
  build-test-publish:
    runs-on: ubuntu-latest
    steps:
      - name: Check out the code
        uses: actions/checkout@v5

      - name: Build the image
        run: docker build -t relic:ci .

      - name: Start a container
        run: docker run -d --name relic -p 8080:80 relic:ci

      - name: Smoke test
        run: |
          sleep 3
          curl -fsS http://localhost:8080/ | grep -q "<title>relic</title>"
          curl -fsSI http://localhost:8080/ | grep -qi "content-security-policy"
          curl -fsSI http://localhost:8080/libs/p5.min.js | grep -qi "max-age=2592000"
          echo "relic is up and sends the right headers"

      - name: Show the container log
        if: always()
        run: docker logs relic

      - name: Log in to GitHub Container Registry
        if: github.event_name != 'pull_request'
        uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Publish the image
        if: github.event_name != 'pull_request'
        run: |
          docker tag relic:ci $IMAGE:latest
          docker tag relic:ci $IMAGE:${GITHUB_SHA::7}
          docker push $IMAGE:latest
          docker push $IMAGE:${GITHUB_SHA::7}
```

What each part does:

- `pull_request` runs build and test only: the login and publish steps are skipped
  (`if: github.event_name != 'pull_request'`), so a pull request can never push an image.
- `if: always()` shows the Nginx log even when the smoke test fails, which is exactly
  when it is needed.

### 3. Commit, push, watch

```powershell
cd D:\Design\Claude\relic
git status            # expect: M Dockerfile, ?? .github/
git add .
git commit -m "Add CI: build, smoke test and publish to GHCR"
git push
```

Then open the **Actions** tab: `https://github.com/ramizass/relic/actions`.
Click a run, then the job, to see every step and its log.

### 4. Make the package public

A new GHCR package is private. On the package page:
**Package settings → Danger Zone → Change visibility → Public**.
In the same page, **Manage Actions access** should list `relic` with *Write* or *Admin*.

### 5. Run the published image on the laptop

No local build: the image comes straight from the registry.

```powershell
docker pull ghcr.io/ramizass/relic:latest
docker run -d --name relic-ghcr -p 8081:80 ghcr.io/ramizass/relic:latest
# open http://localhost:8081
docker rm -f relic-ghcr
```

Port 8081 avoids a clash with the Compose container on 8080.

## Problems I hit

| Problem | Cause | Fix |
|---|---|---|
| `ci.yml` not seen by Git or GitHub | VS Code had the parent folder (`D:\Design\Claude`) open, so `.github` was created outside the repo | move `.github` into `relic`; open only the `relic` folder in VS Code |
| Run #1: *Failure* instantly, no step logs | `${{GITHUB_SHA::7}}` — double braces make GitHub read it as its own (invalid) expression, so the whole workflow is rejected | single braces: `${GITHUB_SHA::7}` (bash) |
| Run #2: build and smoke test green, then `error from registry: denied` in *Publish the image* | the first push (`latest`) created the package; the second push came a second later, before the new package's permissions were in place | check *Manage Actions access* on the package, then **Re-run failed jobs** — green |
| `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine` | Docker Desktop not running after a restart | open Docker Desktop, wait for *Engine running* |

## Result

- Every push to `main`: build → start → smoke test → publish, in about 20 seconds.
- Image on GHCR, public: `ghcr.io/ramizass/relic:latest` and `ghcr.io/ramizass/relic:<short-sha>`.
- Anyone with Docker can run relic with one `docker pull` + `docker run`.
- CI status badge on the README.

The pipeline is: **push code → GitHub builds and tests → image is published → runs anywhere.**
