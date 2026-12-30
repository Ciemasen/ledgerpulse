import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import { formatTimestamp } from '../../core/format';
import { AuditLogItem } from '../../core/models';
import { Toast } from '../../core/toast';

@Component({
  selector: 'app-audit-log',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight" style="color: var(--lp-ink)">
            Audit Log Inspector
          </h1>
          <p class="mt-1 text-sm" style="color: var(--lp-ink-muted)">
            Immutable, tenant-scoped security and billing trail for
            <strong style="color: var(--lp-ink)">{{ auth.currentTenantName() }}</strong>.
          </p>
        </div>

        <button
          type="button"
          (click)="loadLogs()"
          [disabled]="loading()"
          class="lp-btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          {{ loading() ? 'Refreshing…' : 'Refresh Trail' }}
        </button>
      </div>

      <section class="lp-card p-5">
        <!-- Filter Bar -->
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div class="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by audit action"
              class="lp-input px-3 py-1.5 text-xs font-medium"
              [ngModel]="actionFilter()"
              (ngModelChange)="onActionFilterChange($event)"
            >
              <option value="all">All actions</option>
              @for (action of availableActions(); track action) {
                <option [value]="action">{{ action }}</option>
              }
            </select>

            <input
              type="search"
              aria-label="Search audit logs"
              placeholder="Search actor, summary, or correlation ID…"
              class="lp-input px-3 py-1.5 text-xs w-64 max-w-full"
              [ngModel]="searchTerm()"
              (ngModelChange)="searchTerm.set($event)"
              (keyup.enter)="loadLogs()"
            />

            <button
              type="button"
              (click)="loadLogs()"
              class="lp-btn-primary px-3 py-1.5 text-xs cursor-pointer"
            >
              Apply
            </button>
          </div>

          <span class="lp-mono-num text-xs" style="color: var(--lp-ink-subtle)">
            {{ logs().length }} entries
          </span>
        </div>

        <!-- Audit Table -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm border-collapse">
            <thead>
              <tr
                class="border-b text-[11px] font-semibold uppercase tracking-wider"
                style="border-color: var(--lp-border); color: var(--lp-ink-subtle)"
              >
                <th class="py-2.5 pr-4">Action</th>
                <th class="py-2.5 pr-4">Actor &amp; Role</th>
                <th class="py-2.5 pr-4">Summary</th>
                <th class="py-2.5 pr-4">Correlation ID</th>
                <th class="py-2.5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody class="divide-y" style="border-color: var(--lp-border)">
              @if (loading() && logs().length === 0) {
                <tr>
                  <td colspan="5" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                    Loading audit log…
                  </td>
                </tr>
              } @else if (logs().length === 0) {
                <tr>
                  <td colspan="5" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                    No audit entries match the current filters.
                  </td>
                </tr>
              } @else {
                @for (entry of logs(); track entry.id) {
                  <tr class="hover:bg-slate-500/5 transition-colors">
                    <td class="py-3.5 pr-4 whitespace-nowrap">
                      <span
                        class="lp-mono-num inline-flex rounded-md px-2 py-0.5 text-xs font-medium"
                        style="background-color: var(--lp-accent-soft); color: var(--lp-accent)"
                      >
                        {{ entry.action }}
                      </span>
                    </td>
                    <td class="py-3.5 pr-4 whitespace-nowrap">
                      <div class="text-xs font-medium" style="color: var(--lp-ink)">
                        {{ entry.actorEmail }}
                      </div>
                      <span
                        class="mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style="background-color: var(--lp-surface-subtle); color: var(--lp-ink-muted)"
                      >
                        {{ entry.actorRole }}
                      </span>
                    </td>
                    <td class="py-3.5 pr-4 text-xs max-w-md" style="color: var(--lp-ink-muted)">
                      {{ entry.summary }}
                    </td>
                    <td class="py-3.5 pr-4 whitespace-nowrap">
                      <button
                        type="button"
                        (click)="copyCorrelationId(entry.correlationId)"
                        class="lp-mono-num rounded px-1.5 py-0.5 text-[11px] hover:underline cursor-pointer"
                        style="background-color: var(--lp-surface-subtle); color: var(--lp-ink-muted)"
                        title="Click to copy correlation ID"
                      >
                        {{ entry.correlationId }}
                      </button>
                    </td>
                    <td
                      class="lp-mono-num py-3.5 text-right text-xs whitespace-nowrap"
                      style="color: var(--lp-ink-subtle)"
                    >
                      {{ formatTimestamp(entry.createdAtUtc) }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class AuditLog {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  protected readonly formatTimestamp = formatTimestamp;

  readonly logs = signal<AuditLogItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly actionFilter = signal<string>('all');
  readonly searchTerm = signal<string>('');

  readonly availableActions = computed(() => {
    const defaults = [
      'usage.recorded',
      'member.invited',
      'member.role_updated',
      'webhook.processed',
      'invoice.paid',
    ];
    const seen = new Set<string>(defaults);
    for (const item of this.logs()) {
      if (item.action) {
        seen.add(item.action);
      }
    }
    return Array.from(seen).sort();
  });

  constructor() {
    effect(() => {
      const version = this.auth.sessionVersion();
      if (version > 0 && this.auth.token()) {
        void this.loadLogs();
      }
    });
  }

  onActionFilterChange(next: string): void {
    this.actionFilter.set(next);
    void this.loadLogs();
  }

  async loadLogs(): Promise<void> {
    this.loading.set(true);
    try {
      const entries = await firstValueFrom(
        this.api.getAuditLogs(this.actionFilter(), this.searchTerm())
      );
      this.logs.set(entries);
    } catch {
      this.toast.error('Failed to load audit log', 'Could not fetch /api/audit-logs.');
    } finally {
      this.loading.set(false);
    }
  }

  async copyCorrelationId(correlationId: string): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(correlationId);
        this.toast.info('Correlation ID copied', correlationId);
      }
    } catch {
      // Clipboard unavailable in restricted context.
    }
  }
}
