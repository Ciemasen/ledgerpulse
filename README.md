# LedgerPulse — Multi-Tenant B2B Usage Billing & Operations Platform

Built by **Ciemasen Engineering**, LedgerPulse is a production-oriented B2B SaaS reference platform for multi-tenant usage metering, hybrid subscription billing, role-based access control, and operational auditability.

It demonstrates how to build a commercial SaaS backend and frontend where tenant isolation, billing determinism, and audit trails are enforced by the application architecture rather than by developer convention.

---

## Architecture Overview

LedgerPulse separates transport, business rules, and persistence using an inward-only Clean Architecture backend paired with a zoneless, signal-driven Angular 22 frontend.

```mermaid
flowchart LR
    UI["Angular 22 Zoneless UI\n(Signals, Feature Slices, Light-First Theme)"]
    API["ASP.NET Core 10 Minimal API\n+ TenantResolutionMiddleware + RBAC"]
    APP["Application Layer\n(Use Cases, BillingCalculator, Validators)"]
    DOM["Domain Layer\n(Entities, Policies, Tenant Contracts)"]
    INF["Infrastructure Layer\n(EF Core Global Query Filters, Repositories)"]
    DB[("SQLite (Dev / Demo)\nPostgreSQL (Production)")]

    UI -->|"HTTP / JSON\nBearer JWT + X-Tenant-Id"| API
    API --> APP
    APP --> DOM
    INF --> APP
    INF --> DOM
    INF -->|"Tenant-Scoped Queries"| DB
```

### Core Architectural Decisions

Detailed rationale and trade-offs are documented in `docs/adr/`:

- [ADR-001: Clean Architecture and Pipeline-Enforced Tenant Isolation](docs/adr/001-clean-architecture-and-tenant-isolation.md)
- [ADR-002: Hybrid Usage Metering and Idempotent Webhooks](docs/adr/002-hybrid-usage-metering-and-idempotent-webhooks.md)
- [ADR-003: Zoneless Angular 22 Feature-Sliced Frontend](docs/adr/003-zoneless-angular-feature-slices.md)

---

## Capabilities

- **Pipeline-Enforced Multi-Tenancy:** Every authenticated request resolves a scoped `ITenantContext` inside `TenantResolutionMiddleware`. EF Core global query filters automatically apply `TenantId` predicates to all tenant-owned entities so cross-tenant reads cannot occur by omission.
- **Role-Based Access Control (RBAC):** Four hierarchical workspace roles (`Owner`, `Admin`, `Member`, `Viewer`) govern billing configuration, seat management, usage ingestion, webhook simulation, and audit inspection.
- **Hybrid Seat + Metered Overage Billing:** Supports base subscription plans with included seat and usage quotas, append-only `UsageEvent` metering, and deterministic mid-cycle or end-of-cycle invoice calculation via `BillingCalculator`.
- **Idempotent Billing Webhooks:** Inbound billing events are deduplicated with a database-level unique constraint on `(TenantId, IdempotencyKey)`, guaranteeing safe retries and exact-once financial state transitions.
- **Immutable Audit Log:** Sensitive mutations (plan changes, role assignments, webhook deliveries, and blocked cross-tenant probes) write append-only audit records with actor, tenant, action, resource, and timestamp metadata.
- **Live Cross-Tenant Guard Tester:** Built-in diagnostic endpoint and UI workflow that intentionally attempts a cross-tenant resource lookup to prove isolation controls hold under real requests.
- **Light-First Interactive UI:** Angular 22 standalone application using Zoneless change detection, fine-grained signals, CSS theme tokens, and accessible high-contrast light-first surfaces.

---

## Quickstart

### Option 1: Docker Compose (Full Stack)

Requires Docker Desktop or Docker Engine with Compose v2.

```bash
docker compose up --build
```

- **Web UI:** `http://localhost:4200` (Nginx serves the Angular bundle and proxies `/api` and `/health` to the API container)
- **API:** `http://localhost:5080`
- **Health Probes:** `http://localhost:5080/health/live` and `http://localhost:5080/health/ready`

To run with PostgreSQL instead of the default SQLite volume:

```bash
docker compose --profile postgres up --build
```

### Option 2: Local Development (.NET 10 + Angular 22)

**Prerequisites:**
- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) (`10.0.x`)
- [Node.js 24 LTS](https://nodejs.org/) (`24.x`)

**1. Start the ASP.NET Core 10 API (`http://localhost:5080`):**

```bash
cd backend
dotnet restore
dotnet run --project src/LedgerPulse.Api --urls http://localhost:5080
```

**2. Start the Angular 22 Frontend (`http://localhost:4200`):**

```bash
cd frontend
npm ci
npm start
```

### Running Automated Tests

```bash
# Backend unit & cross-tenant integration tests
cd backend
dotnet test -c Release

# Frontend typecheck, Vitest unit suite, and production build
cd frontend
npx tsc --noEmit
npx ng test --watch=false
npm run build
```

---

## Security & Demo Mode

LedgerPulse includes an interactive Demo Mode for local evaluation and stakeholder walkthroughs (one-click tenant switching, seeded sample tenants, and simulated webhook triggers).

- **`DemoMode:Enabled` defaults to `false` in `appsettings.json`** so production deployments fail closed.
- Demo-only endpoints and seeded demo credentials are only registered when `DemoMode:Enabled=true` is explicitly configured (for example, in `appsettings.Development.json` or `docker-compose.yml`).
- Never enable `DemoMode:Enabled=true` in a production environment or expose demo tokens to untrusted networks.

---

## Zero-Cost Preview Hosting (Cloudflare Pages)

For portfolio previews with zero monthly hosting cost and zero cold starts, the Angular 22 frontend includes a dedicated `preview` build configuration (`npm run build:preview`) that runs an isolated, per-visitor in-memory API interceptor mirroring the `.NET 10` v1 contract (tenant isolation `403`, RBAC, usage metering, webhook idempotency, and audit logs). Standard production builds (`npm run build`) exclude the preview interceptor entirely.

| Cloudflare Pages Setting | Value |
| :--- | :--- |
| **Root directory** | `frontend` |
| **Build command** | `npm run build:preview` |
| **Build output directory** | `dist/ledgerpulse/browser` |
| **SPA fallback & headers** | `frontend/public/_redirects` & `frontend/public/_headers` |

---

## Repository Layout

```text
ledgerpulse/
├── .github/workflows/ci.yml      # Parallel .NET 10 & Angular 22 CI pipeline
├── backend/
│   ├── Dockerfile                # Multi-stage .NET 10 SDK -> ASP.NET 10 runtime
│   ├── src/                      # Domain, Application, Infrastructure, Api
│   └── tests/                    # Unit & cross-tenant integration tests
├── frontend/
│   ├── Dockerfile                # Multi-stage Node 24 -> Nginx 1.27 SPA + proxy
│   ├── nginx.conf                # SPA fallback & /api + /health reverse proxy
│   └── src/                      # Zoneless Angular 22 feature slices
├── docs/adr/                     # Architecture Decision Records (ADR 001-003)
├── docker-compose.yml            # Local full-stack container orchestration
└── README.md
```

---

## Reusing LedgerPulse for a New SaaS Product

LedgerPulse is structured so engineering teams can retain the multi-tenant operational foundation while replacing only the billing domain slices for a new B2B product.

### Invariant Platform Modules (Keep)

- **Authentication & RBAC:** JWT validation, role policies (`Owner`, `Admin`, `Member`, `Viewer`), and authorization handlers.
- **Multi-Tenant Pipeline:** `ITenantContext`, `TenantResolutionMiddleware`, tenant-scoped entity interfaces, and EF Core global query filters.
- **Audit Logging:** Immutable audit log entity, interceptor/service, and query endpoints.
- **Operational Readiness:** `/health/live` and `/health/ready` probes, structured logging, Dockerfiles, and GitHub Actions CI workflow.
- **Frontend Shell:** Angular 22 Zoneless bootstrap, auth/tenant HTTP interceptors, layout shell, and design token system.

### Domain Slices (Replace or Extend)

- **Domain & Application:** Swap `UsageEvent`, `Subscription`, `Invoice`, `WebhookEvent`, and `BillingCalculator` for your product's core aggregates and use cases.
- **API Endpoints:** Replace billing and usage Minimal API route groups while keeping the shared tenant and authorization endpoint filters.
- **Frontend Features:** Replace the billing, usage, and webhook feature slices under `frontend/src/app/features/` while reusing the shared HTTP client, guards, and UI primitives.
