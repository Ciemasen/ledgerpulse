# ADR-003: Zoneless Angular 22 Feature-Sliced Frontend

- **Status:** Accepted
- **Date:** 2026-04-01
- **Authors:** Ciemasen Engineering

---

## Context

Operational B2B dashboards—covering tenant switching, live usage metering tables, invoice previews, webhook simulation, and audit logs—update frequently in response to user actions and asynchronous API calls. Historically, Angular applications relied on `zone.js` monkey-patching browser APIs to trigger top-down change detection across the entire component tree. That model adds bundle weight, obscures which state mutations actually drive view updates, and complicates predictable rendering in data-dense workspaces.

Additionally, enterprise operations tools are used for hours at a time in bright office environments. A dark-only aesthetic often reduces legibility for tables, numeric billing breakdowns, and audit records.

---

## Decision

1. **Angular 22 with Zoneless Change Detection:**
   - Bootstrap the application with `provideZonelessChangeDetection()` and remove `zone.js` from polyfills and runtime dependencies.
   - Use standalone components exclusively (no `NgModule`s), `inject()` dependency injection, and Angular's built-in control flow (`@if`, `@for`, `@switch`).

2. **Signal-First Reactive State:**
   - Represent UI state, selected tenant context, filter criteria, and derived billing totals with `signal()`, `computed()`, and `input()`/`output()`.
   - Keep components thin: components bind directly to signal stores/facades and delegate HTTP transport to typed API services in `core/`.

3. **Feature-Sliced Directory Structure:**
   - Organize `frontend/src/app/` by business capability rather than technical layer:
     - `core/`: Auth/session state, tenant context service, HTTP interceptors (attaching Bearer tokens and `X-Tenant-Id`), route guards, and typed API clients.
     - `shared/`: Reusable, domain-agnostic UI primitives (status badges, data tables, confirmation dialogs, theme toggle).
     - `features/`: Self-contained lazy-loaded routes (`dashboard`, `usage`, `billing`, `webhooks`, `audit`, `security-guard`, `settings`).

4. **Light-First Interactive UI with Theme Tokens:**
   - Design the default interface around a crisp, high-contrast light-first palette optimized for tabular numbers (`tabular-nums`), clear visual hierarchy, and WCAG AA contrast ratios.
   - Define all surface, border, text, and semantic status colors as CSS custom properties (theme tokens) so branding or optional dark-mode themes can be adjusted without modifying component templates.

---

## Consequences

### Positive
- **Predictable rendering and smaller runtime:** Eliminating `zone.js` reduces bundle overhead and ensures views re-render only when signals or bound inputs change.
- **Modular ownership:** Feature slices align directly with backend Minimal API route groups, making it straightforward to add, modify, or replace a SaaS vertical slice.
- **Operational readability:** Light-first surfaces and tokenized styling keep dense financial tables and audit logs legible across desktop and tablet viewports.

### Negative / Trade-offs
- **Strict reactivity discipline:** Third-party libraries or callbacks that mutate plain object properties outside signals will not trigger view updates; all reactive state must flow through signals or explicit change notifications.
- **Modern browser baseline:** Angular 22 targets evergreen browsers and requires Node 24 in CI and local development.
