# ADR-002: Hybrid Usage Metering and Idempotent Webhooks

- **Status:** Accepted
- **Date:** 2026-04-01
- **Authors:** Ciemasen Engineering

---

## Context

By 2026, most B2B SaaS products have moved away from pure flat-rate seat subscriptions toward **hybrid pricing**: a predictable base subscription with included seats and usage allowances, paired with metered overage charges (API calls, compute units, AI tokens, or processed records).

Hybrid billing introduces two common failure modes:
1. **Non-reproducible invoices:** Mutable counters (e.g., `UPDATE subscriptions SET usage = usage + 1`) lose historical context, suffer from race conditions under concurrent requests, and make invoice disputes impossible to audit.
2. **Duplicate webhook processing:** Payment gateways and external billing providers deliver webhooks with at-least-once semantics. Network retries or timeouts frequently send the same event multiple times. Without strict idempotency, a single webhook retry can double-credit an account, duplicate an invoice state transition, or emit duplicate audit records.

---

## Decision

1. **Append-Only `UsageEvent` Ledger:**
   - Record every billable metering signal as an immutable `UsageEvent` row containing `TenantId`, `MetricKey`, `Quantity`, `OccurredAtUtc`, and optional `IdempotencyKey` / metadata.
   - Never mutate or delete historical usage events; corrections are modeled as compensating entries.

2. **Deterministic `BillingCalculator`:**
   - Encapsulate all pricing math inside a pure, side-effect-free `BillingCalculator` in `LedgerPulse.Application` (or `Domain`).
   - Given a subscription plan (base price, included seats, per-seat rate, included usage units, overage unit rate), active seat count, and aggregated `UsageEvent` totals for a billing window, `BillingCalculator` produces a deterministic invoice breakdown (`BaseAmount`, `SeatOverageAmount`, `UsageOverageAmount`, `TotalAmount`) using `decimal` arithmetic with explicit midpoint rounding.
   - Because `BillingCalculator` has no I/O dependencies, edge cases (zero usage, exact quota boundary, mid-cycle proration, multi-metric overages) are exhaustively covered by fast unit tests.

3. **Database-Enforced Webhook Idempotency:**
   - Persist inbound billing webhooks in a `WebhookEvent` table with a composite unique index on `(TenantId, IdempotencyKey)`.
   - On webhook receipt, check and insert within a database transaction. If the unique constraint is violated (or an existing processed record is found for `(TenantId, IdempotencyKey)`), return a deterministic `200 OK` / idempotent replay response without re-applying state mutations.
   - Log every accepted and deduplicated webhook delivery to the immutable audit log.

---

## Consequences

### Positive
- **Auditability and dispute resolution:** Every dollar on a tenant invoice traces back to an immutable set of `UsageEvent` rows and a deterministic calculation.
- **Retry safety:** Concurrent or repeated webhook deliveries cannot corrupt subscription state or double-apply charges, even across multiple horizontally scaled API instances.
- **Fast, reliable billing tests:** Pure `decimal` pricing logic avoids floating-point drift and runs independently of database state.

### Negative / Trade-offs
- **Storage growth:** An append-only `UsageEvent` table grows continuously. For high-throughput production workloads, periodic rollups, table partitioning (in PostgreSQL), and retention policies should be added.
- **Caller contract:** Webhook producers and metering clients must supply a stable `IdempotencyKey` per logical event; missing keys are rejected at the API boundary.
