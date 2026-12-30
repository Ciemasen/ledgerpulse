# ADR-001: Clean Architecture and Pipeline-Enforced Tenant Isolation

- **Status:** Accepted
- **Date:** 2026-04-01
- **Authors:** Ciemasen Engineering

---

## Context

Multi-tenant B2B SaaS platforms carry a strict data-isolation requirement: a defect in a single query handler must never leak records from Tenant A to Tenant B. In conventional layered applications where every repository or controller manually adds `.Where(x => x.TenantId == currentTenantId)`, isolation depends on developer memory and code review vigilance. As the number of endpoints and domain entities grows, a single omitted predicate causes a severe security incident.

At the same time, business rules (such as billing calculations, seat quotas, and role checks) must remain testable without spinning up a database or web host, and the persistence layer must support both SQLite (for zero-dependency local development and CI) and PostgreSQL (for production deployments).

---

## Decision

1. **Inward-Only Clean Architecture:**
   - Organize the backend into four projects with strict inward dependencies:
     - `LedgerPulse.Domain`: Core entities, value objects, domain exceptions, and `ITenantScoped` contracts. Zero external framework dependencies.
     - `LedgerPulse.Application`: Use cases, deterministic domain services (e.g., `BillingCalculator`), DTOs, and persistence abstractions (`IAppDbContext`, `ITenantContext`).
     - `LedgerPulse.Infrastructure`: EF Core `DbContext`, migrations, query filters, and provider configuration (SQLite / PostgreSQL).
     - `LedgerPulse.Api`: ASP.NET Core 10 Minimal API route groups, authentication, RBAC policies, and HTTP middleware.

2. **Request-Scoped Tenant Resolution (`TenantResolutionMiddleware`):**
   - Resolve the active tenant once per HTTP request in ASP.NET Core middleware from the authenticated token claims (with controlled header/demo overrides only when explicitly permitted).
   - Reject unauthenticated or unresolvable tenant requests on protected routes before endpoint handlers execute.
   - Store the resolved `TenantId` in a scoped `ITenantContext` service injected into `DbContext` and application services.

3. **EF Core Global Query Filters:**
   - Every tenant-owned entity implements `ITenantScoped` (`Guid TenantId`).
   - `AppDbContext.OnModelCreating` registers a global query filter (`e => e.TenantId == _tenantContext.TenantId`) for every entity implementing `ITenantScoped`.
   - `SaveChangesAsync` enforces `TenantId` assignment on added entities and blocks cross-tenant updates or deletes.
   - `IgnoreQueryFilters()` is restricted to explicit platform-level maintenance or cross-tenant diagnostic routines and is audited in code review.

4. **Automated Cross-Tenant Integration Tests:**
   - Maintain integration tests that seed two distinct tenants, authenticate as Tenant A, and attempt direct reads and writes against Tenant B resource IDs.
   - Provide a live Cross-Tenant Guard Tester endpoint so operators and reviewers can verify isolation behavior interactively.

---

## Consequences

### Positive
- **Defense by default:** New queries written by engineers are automatically tenant-scoped without repeating `.Where(x => x.TenantId == ...)` clauses.
- **High testability:** Domain and Application logic run in milliseconds without database infrastructure, while EF Core filters are verified end-to-end in integration tests.
- **Provider portability:** Swapping SQLite for PostgreSQL is isolated to `LedgerPulse.Infrastructure` configuration.

### Negative / Trade-offs
- **Explicit bypass discipline:** Background jobs, migrations, and system-wide reporting tasks do not have an HTTP `TenantResolutionMiddleware` context and must explicitly set a scoped `ITenantContext` or use a documented bypass path.
- **Project ceremony:** Four projects introduce more initial boilerplate than a single-project Minimal API, which is justified by long-term maintainability and clear module boundaries.
