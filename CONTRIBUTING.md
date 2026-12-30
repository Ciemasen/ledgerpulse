# Contributing to LedgerPulse

LedgerPulse uses **GitHub Flow** with a protected `main` branch and automated CI + Cloudflare Pages preview deployments.

---

## Branching Strategy

- **`main`** is always deployable and automatically deploys to Cloudflare Pages Production (`https://ciemasen-ledgerpulse.pages.dev`).
- **Never push directly to `main`.** All changes go through a Pull Request with passing CI checks.
- **Branch naming:**
  - `feat/<short-slug>` — new features or endpoints
  - `fix/<short-slug>` — bug fixes
  - `chore/<short-slug>` — dependencies, CI, tooling, governance
  - `docs/<short-slug>` — README, ADRs, architecture guides
  - `refactor/<short-slug>` — non-behavioral structural improvements
- Branches are automatically deleted after merge.

---

## Commit Conventions & Git Identity

Use **Conventional Commits** (`feat:`, `fix:`, `test:`, `refactor:`, `chore:`, `docs:`, `perf:`).

For public repositories under `github.com/Ciemasen/*`, configure your **repo-local** Git identity before committing:

```bash
git config user.name "Ciemasen Engineering"
git config user.email "engineering@ciemasen.com"
```

---

## Local Verification Before Opening a PR

Run both suites locally before pushing:

```bash
# Backend (.NET 10)
cd backend
dotnet build -c Release
dotnet test -c Release

# Frontend (Angular 22)
cd frontend
npx tsc --noEmit
npx ng test --watch=false
npm run build
npm run build:preview
```

---

## Release Tagging

Cut semantic version tags directly from verified commits on `main`:

```bash
git checkout main && git pull
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin v1.0.0
```
