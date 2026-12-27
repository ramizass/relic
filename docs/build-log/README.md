# relic — build log

A step-by-step record of how relic was built: what was done, which commands were run,
why, and what went wrong along the way. It is written so the whole project can be
rebuilt from scratch by following it in order.

relic is a personal project to refresh cloud / DevOps skills (Git, Docker, CI/CD, AWS,
Kubernetes, security) by taking a real app of my own from a laptop to the cloud.
Each stage is also shared on LinkedIn.

## Stages

| # | Stage | Status | Log |
|---|---|---|---|
| 01 | From a poster to a web app (p5.js) | done | [01-from-poster-to-app.md](01-from-poster-to-app.md) |
| 02 | Interface v2 (Figma) and the name *relic* | done | [02-interface-v2.md](02-interface-v2.md) |
| 03 | Git and GitHub | done | [03-git-and-github.md](03-git-and-github.md) |
| 04 | Docker: run relic in a container | done | [04-docker.md](04-docker.md) |
| 05 | Nginx configuration and Docker Compose | done | [05-nginx-and-compose.md](05-nginx-and-compose.md) |
| 06 | CI/CD with GitHub Actions, image on GHCR | done | [06-ci-cd.md](06-ci-cd.md) |
| 07 | Deploy: Cloudflare Workers (done), AWS S3 + CloudFront (postponed) | part 1 done | [07-deploy.md](07-deploy.md) |
| 08 | Backend (FastAPI + MongoDB Atlas) | planned | — |
| 09 | Security scanning (Trivy), Dependabot and monitoring | done | [09-security-scanning.md](09-security-scanning.md) |
| 10 | Kubernetes (kind / k3d), autoscaling and load tests | planned | — |
| 11 | Branding, website, video and text layers, SEO, a home page for everyone | done | [11-branding-website.md](11-branding-website.md) |

## Environment

| | |
|---|---|
| OS | Windows 11, 16 GB RAM |
| Editor | VS Code (+ Live Server, Docker extension) |
| Shell | PowerShell |
| Git | Git for Windows, repo at `D:\Design\Claude\relic` |
| Docker | Docker Desktop 29.9 on WSL 2, installed on drive D: |
| Budget | 0 (free tiers only, max ~10 USD) |

## How each log is written

Every stage file follows the same shape:

1. **Goal** — what the stage should achieve.
2. **Concepts** — the few ideas needed to understand the commands.
3. **Steps** — commands in order, each with what it does and what you should see.
4. **Problems I hit** — real errors, their cause and the fix.
5. **Result** — what exists at the end of the stage.
