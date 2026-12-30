## Summary

<!-- Briefly describe what changed and why. -->

## Type of Change

- [ ] `feat:` New feature
- [ ] `fix:` Bug fix
- [ ] `refactor:` Refactoring
- [ ] `docs:` Documentation / ADR
- [ ] `chore:` CI, dependencies, or tooling

## Verification Checklist

- [ ] Backend builds and passes `dotnet test` (if `backend/` touched)
- [ ] Frontend passes `npx tsc --noEmit`, `npx ng test --watch=false`, `npm run build`, and `npm run build:preview` (if `frontend/` touched)
- [ ] No secrets, personal emails, or hardcoded credentials committed
- [ ] Cloudflare Pages preview URL checked (if UI changed)
