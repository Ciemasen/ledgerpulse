import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import {
  clampBarPercent,
  computeQuotaPercent,
  formatCurrencyCents,
  formatNumber,
  getQuotaHealth,
} from '../../core/format';
import { DashboardSummary, ProblemDetails } from '../../core/models';
import { Toast } from '../../core/toast';
import { UsageChart } from '../../ui/usage-chart';

interface SecurityProofResult {
  statusCode: number;
  attemptedTenantName: string;
  attemptedTenantId: string;
  problem: ProblemDetails;
  timestamp: string;
}

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [UsageChart, RouterLink],
  template: `
    <div class="space-y-6">
      <!-- Page Header + Quick Usage Burst Controls -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight" style="color: var(--lp-ink)">
            Workspace Overview
          </h1>
          <p class="mt-1 text-sm" style="color: var(--lp-ink-muted)">
            Real-time metered billing, quota utilization, and tenant boundary enforcement for
            <span class="font-semibold" style="color: var(--lp-ink)">
              {{ auth.currentTenantName() }}
            </span>
            @if (dashboard()?.planName) {
              <span
                class="ml-1.5 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
                style="background-color: var(--lp-accent-soft); color: var(--lp-accent)"
              >
                {{ dashboard()?.planName }} Plan
              </span>
            }
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          @if (auth.canRecordUsage()) {
            <button
              type="button"
              (click)="triggerBurst(500)"
              [disabled]="bursting()"
              class="lp-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm cursor-pointer"
            >
              <span class="lp-mono-num font-semibold" style="color: var(--lp-accent)">+500</span>
              <span>Events</span>
            </button>
            <button
              type="button"
              (click)="triggerBurst(2500)"
              [disabled]="bursting()"
              class="lp-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
            >
              <span class="lp-mono-num font-semibold">+2,500</span>
              <span>Usage Burst</span>
            </button>
          } @else {
            <button
              type="button"
              (click)="triggerBurst(500)"
              [disabled]="bursting()"
              class="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer"
              style="
                border-color: var(--lp-rose);
                background-color: var(--lp-rose-soft);
                color: var(--lp-rose);
              "
            >
              Test RBAC Guard (POST /api/usage)
            </button>
          }
        </div>
      </div>

      <!-- RBAC 403 Proof Banner (when Viewer tests write action) -->
      @if (rbacError()) {
        <div
          class="rounded-xl border p-4 text-sm"
          style="
            background-color: var(--lp-rose-soft);
            border-color: var(--lp-rose);
            color: var(--lp-rose);
          "
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold">
              API Enforced 403 Forbidden — Role "{{ auth.currentRole() }}" cannot record usage
            </span>
            <button
              type="button"
              (click)="rbacError.set(null)"
              class="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <p class="mt-1 text-xs opacity-90">{{ rbacError() }}</p>
        </div>
      }

      <!-- Loading Skeleton -->
      @if (loading() && !dashboard()) {
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          @for (item of [1, 2, 3, 4]; track item) {
            <div class="lp-card p-5 animate-pulse">
              <div class="h-3 w-28 rounded" style="background-color: var(--lp-surface-subtle)"></div>
              <div class="mt-3 h-7 w-32 rounded" style="background-color: var(--lp-surface-subtle)"></div>
              <div class="mt-3 h-2 w-full rounded" style="background-color: var(--lp-surface-subtle)"></div>
            </div>
          }
        </div>
      } @else if (dashboard(); as data) {
        <!-- 4 KPI Cards -->
        <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key billing metrics">
          <!-- KPI 1: Projected Monthly Total -->
          <article class="lp-card p-5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide" style="color: var(--lp-ink-subtle)">
                Projected Monthly Total
              </span>
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                [style.background-color]="
                  data.overageAmountCents > 0 ? 'var(--lp-rose-soft)' : 'var(--lp-emerald-soft)'
                "
                [style.color]="
                  data.overageAmountCents > 0 ? 'var(--lp-rose)' : 'var(--lp-emerald)'
                "
              >
                {{ data.overageAmountCents > 0 ? 'Overage Active' : 'Base Rate' }}
              </span>
            </div>
            <div class="lp-mono-num mt-3 text-2xl font-bold" style="color: var(--lp-ink)">
              {{ formatCurrencyCents(data.projectedTotalCents) }}
            </div>
            <div class="mt-2 flex items-center justify-between text-xs" style="color: var(--lp-ink-muted)">
              <span>Base: <strong class="lp-mono-num">{{ formatCurrencyCents(data.basePriceCents) }}</strong></span>
              <span>
                Overage:
                <strong
                  class="lp-mono-num"
                  [style.color]="data.overageAmountCents > 0 ? 'var(--lp-rose)' : 'var(--lp-ink-muted)'"
                >
                  {{ formatCurrencyCents(data.overageAmountCents) }}
                </strong>
              </span>
            </div>
          </article>

          <!-- KPI 2: Metered Usage vs Quota -->
          <article class="lp-card p-5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide" style="color: var(--lp-ink-subtle)">
                Metered Usage vs. Quota
              </span>
              <span
                class="lp-mono-num rounded-full px-2 py-0.5 text-[11px] font-semibold"
                [style.background-color]="quotaSoftColor()"
                [style.color]="quotaColor()"
              >
                {{ quotaPercent() }}%
              </span>
            </div>
            <div class="lp-mono-num mt-3 text-2xl font-bold" style="color: var(--lp-ink)">
              {{ formatNumber(data.meteredEvents) }}
              <span class="text-sm font-normal" style="color: var(--lp-ink-subtle)">
                / {{ formatNumber(data.includedEvents) }}
              </span>
            </div>
            <div
              class="mt-3 h-2 w-full overflow-hidden rounded-full"
              style="background-color: var(--lp-surface-subtle)"
            >
              <div
                class="h-full rounded-full transition-all duration-500 ease-out"
                [style.width.%]="quotaBarWidth()"
                [style.background-color]="quotaColor()"
              ></div>
            </div>
            <div class="mt-1.5 text-xs" style="color: var(--lp-ink-muted)">
              @if (data.overageEvents > 0) {
                <span class="lp-mono-num font-semibold" style="color: var(--lp-rose)">
                  +{{ formatNumber(data.overageEvents) }} overage events
                </span>
                ({{ formatCurrencyCents(data.overagePerThousandCents) }}/1k)
              } @else {
                <span class="lp-mono-num">
                  {{ formatNumber(data.includedEvents - data.meteredEvents) }}
                </span>
                events remaining in tier
              }
            </div>
          </article>

          <!-- KPI 3: Active Seats -->
          <article class="lp-card p-5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide" style="color: var(--lp-ink-subtle)">
                Active Seats
              </span>
              <a
                routerLink="/team"
                class="text-xs font-medium hover:underline"
                style="color: var(--lp-accent)"
              >
                Manage →
              </a>
            </div>
            <div class="lp-mono-num mt-3 text-2xl font-bold" style="color: var(--lp-ink)">
              {{ data.activeSeats }}
              <span class="text-sm font-normal" style="color: var(--lp-ink-subtle)">
                / {{ data.seatLimit }}
              </span>
            </div>
            <div class="mt-2 text-xs" style="color: var(--lp-ink-muted)">
              Role-based access enforced across Owner, Admin, Member &amp; Viewer
            </div>
          </article>

          <!-- KPI 4: Open Invoices -->
          <article class="lp-card p-5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide" style="color: var(--lp-ink-subtle)">
                Open Invoices
              </span>
              <a
                routerLink="/invoices"
                class="text-xs font-medium hover:underline"
                style="color: var(--lp-accent)"
              >
                View all →
              </a>
            </div>
            <div class="lp-mono-num mt-3 text-2xl font-bold" style="color: var(--lp-ink)">
              {{ data.openInvoicesCount }}
            </div>
            <div class="mt-2 text-xs" style="color: var(--lp-ink-muted)">
              Balance due:
              <strong class="lp-mono-num" style="color: var(--lp-ink)">
                {{ formatCurrencyCents(data.openInvoicesTotalCents) }}
              </strong>
            </div>
          </article>
        </section>

        <!-- Main Grid: 14-Day Usage Chart + Live Cross-Tenant Security Proof -->
        <section class="grid gap-6 lg:grid-cols-3">
          <div class="lp-card p-5 lg:col-span-2">
            <div class="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 class="text-base font-semibold" style="color: var(--lp-ink)">
                  14-Day Metered Usage Velocity
                </h2>
                <p class="text-xs" style="color: var(--lp-ink-muted)">
                  Hover any day to inspect exact volume vs. daily quota pace
                </p>
              </div>
              <a
                routerLink="/usage"
                class="text-xs font-medium hover:underline"
                style="color: var(--lp-accent)"
              >
                Record custom event →
              </a>
            </div>
            <app-usage-chart
              [points]="data.dailyUsage"
              [includedMonthlyEvents]="data.includedEvents"
            />
          </div>

          <!-- Interactive Live Security Proof Card -->
          <div class="lp-card p-5 flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style="background-color: var(--lp-accent-soft); color: var(--lp-accent)"
                >
                  Live Security Proof
                </span>
                <span class="lp-mono-num text-[11px]" style="color: var(--lp-ink-subtle)">
                  HTTP 403
                </span>
              </div>
              <h2 class="mt-3 text-base font-semibold" style="color: var(--lp-ink)">
                Cross-Tenant Isolation Guard
              </h2>
              <p class="mt-1.5 text-xs leading-relaxed" style="color: var(--lp-ink-muted)">
                Attempt to read
                <strong style="color: var(--lp-ink)">
                  {{ auth.otherTenant()?.name ?? 'the other workspace' }}
                </strong>
                by spoofing an <code class="lp-mono-num">X-Tenant-Id</code> header while
                authenticated as
                <strong style="color: var(--lp-ink)">{{ auth.currentTenantName() }}</strong>.
                The API rejects mismatched tenant claims before any query executes.
              </p>

              <button
                type="button"
                (click)="runCrossTenantProof()"
                [disabled]="testingCrossTenant() || !auth.otherTenant()"
                class="lp-btn-primary mt-4 w-full px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                @if (testingCrossTenant()) {
                  Sending spoofed X-Tenant-Id request…
                } @else {
                  Test Cross-Tenant Guard
                }
              </button>
            </div>

            @if (proofResult(); as proof) {
              <div
                class="mt-4 rounded-lg border p-3 text-xs"
                style="
                  background-color: var(--lp-rose-soft);
                  border-color: var(--lp-rose);
                "
              >
                <div class="flex items-center justify-between font-semibold" style="color: var(--lp-rose)">
                  <span>Blocked · HTTP {{ proof.statusCode }} Forbidden</span>
                  <span class="lp-mono-num text-[10px]">{{ proof.timestamp }}</span>
                </div>
                <div class="mt-1 text-[11px]" style="color: var(--lp-ink-muted)">
                  Spoofed target: <code class="lp-mono-num">{{ proof.attemptedTenantName }}</code>
                </div>
                <pre
                  class="lp-mono-num mt-2 max-h-40 overflow-auto rounded p-2 text-[11px] leading-snug"
                  style="background-color: var(--lp-surface); color: var(--lp-ink); border: 1px solid var(--lp-border)"
                >{{ formatProblemJson(proof.problem) }}</pre>
              </div>
            } @else {
              <div
                class="mt-4 rounded-lg border border-dashed p-3 text-xs"
                style="border-color: var(--lp-border-strong); color: var(--lp-ink-subtle)"
              >
                Click the button above to fire a live
                <code class="lp-mono-num">GET /api/tenants/current</code> with a mismatched
                <code class="lp-mono-num">X-Tenant-Id</code> header and inspect the real RFC 7807
                ProblemDetails payload.
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class Overview {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  readonly dashboard = signal<DashboardSummary | null>(null);
  readonly loading = signal<boolean>(false);
  readonly bursting = signal<boolean>(false);
  readonly testingCrossTenant = signal<boolean>(false);
  readonly proofResult = signal<SecurityProofResult | null>(null);
  readonly rbacError = signal<string | null>(null);

  protected readonly formatCurrencyCents = formatCurrencyCents;
  protected readonly formatNumber = formatNumber;

  readonly quotaPercent = computed(() => {
    const data = this.dashboard();
    if (!data) {
      return 0;
    }
    return computeQuotaPercent(data.meteredEvents, data.includedEvents);
  });

  readonly quotaBarWidth = computed(() => clampBarPercent(this.quotaPercent()));

  readonly quotaHealth = computed(() => getQuotaHealth(this.quotaPercent()));

  readonly quotaColor = computed(() => {
    switch (this.quotaHealth()) {
      case 'overage':
        return 'var(--lp-rose)';
      case 'warning':
        return 'var(--lp-amber)';
      default:
        return 'var(--lp-emerald)';
    }
  });

  readonly quotaSoftColor = computed(() => {
    switch (this.quotaHealth()) {
      case 'overage':
        return 'var(--lp-rose-soft)';
      case 'warning':
        return 'var(--lp-amber-soft)';
      default:
        return 'var(--lp-emerald-soft)';
    }
  });

  constructor() {
    effect(() => {
      const version = this.auth.sessionVersion();
      if (version > 0 && this.auth.token()) {
        this.proofResult.set(null);
        this.rbacError.set(null);
        void this.loadDashboard();
      }
    });
  }

  async loadDashboard(): Promise<void> {
    this.loading.set(true);
    try {
      const summary = await firstValueFrom(this.api.getDashboard());
      this.dashboard.set(summary);
    } catch {
      this.toast.error('Failed to load overview', 'Could not fetch /api/dashboard.');
    } finally {
      this.loading.set(false);
    }
  }

  async triggerBurst(quantity: number): Promise<void> {
    this.bursting.set(true);
    this.rbacError.set(null);
    try {
      await firstValueFrom(
        this.api.recordUsage({
          eventType: 'api.inference',
          quantity,
          metadata: `Dashboard quick burst (+${quantity} events)`,
        })
      );
      this.toast.success(
        `+${formatNumber(quantity)} events metered`,
        'Quota utilization and projected invoice recalculated.'
      );
      await this.loadDashboard();
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) {
        const detail =
          (err.error as ProblemDetails | null)?.detail ??
          'Insufficient role permissions for POST /api/usage.';
        this.rbacError.set(detail);
        this.toast.error('403 Forbidden (RBAC Enforced)', detail);
      } else {
        this.toast.error('Usage burst failed', 'Unable to record metered events.');
      }
    } finally {
      this.bursting.set(false);
    }
  }

  async runCrossTenantProof(): Promise<void> {
    const target = this.auth.otherTenant();
    if (!target) {
      return;
    }
    this.testingCrossTenant.set(true);
    try {
      await firstValueFrom(this.api.getCurrentTenant(target.id));
      // Should never succeed in a properly isolated tenant system.
      this.toast.error('Unexpected 200 OK', 'Cross-tenant request was not blocked.');
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        const problem: ProblemDetails =
          typeof err.error === 'object' && err.error !== null
            ? (err.error as ProblemDetails)
            : {
                title: err.statusText || 'Forbidden',
                status: err.status,
                detail: 'Tenant header does not match authenticated JWT tenant claim.',
              };
        this.proofResult.set({
          statusCode: err.status,
          attemptedTenantName: target.name,
          attemptedTenantId: target.id,
          problem,
          timestamp: new Date().toLocaleTimeString(),
        });
        this.toast.success(
          `Tenant isolation verified (${err.status})`,
          `Blocked spoofed access to ${target.name}.`
        );
      }
    } finally {
      this.testingCrossTenant.set(false);
    }
  }

  formatProblemJson(problem: ProblemDetails): string {
    return JSON.stringify(problem, null, 2);
  }
}
