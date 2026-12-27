# Security policy

relic is a static web app: the editor runs entirely in your browser, and nothing you
import is uploaded to a server. Security issues are still taken seriously.

## Supported versions

Only the live site and the latest commit on `main` are supported.

| Version | Supported |
|---|---|
| Live site (relic.userelic.workers.dev) and `main` | ✅ |
| Older commits and images | ❌ |

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately instead:

1. Go to the **Security and quality** tab of this repository.
2. Click **Report a vulnerability**.
3. Describe what you found, how to reproduce it, and what it affects.

You can also email **sankaradewaa@gmail.com** with the subject "relic security".

## What to expect

- A first reply within **7 days**.
- If the report is confirmed, a fix is released as soon as possible and you are credited
  in the advisory, unless you prefer to stay anonymous.

## How relic is kept safe

- Every push: the Docker image is scanned with Trivy; a HIGH or CRITICAL issue with a
  known fix blocks publishing.
- Every week: a scheduled scan reports to the Security tab, and Dependabot proposes
  updates for GitHub Actions and the base image.
- GitHub Actions are pinned to commit SHAs and the base image to a digest.
- The site sends a strict Content Security Policy and other security headers.
