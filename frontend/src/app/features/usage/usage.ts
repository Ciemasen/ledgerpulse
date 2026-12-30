import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import { formatNumber, formatTimestamp } from '../../core/format';
import { ProblemDetails, UsageEventItem } from '../../core/models';
import { Toast } from '../../core/toast';

const EVENT_TYPES = [
  'api.inference',
  'workflow.run',
  'webhook.deliver',
  'report.export',
] as const;

@Component({
  selector: 'app-usage',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold tracking-tight" style="color: var(--lp-ink)">
          Usage Metering
        </h1>
        <p class="mt-1 text-sm" style="color: var(--lp-ink-muted)">
          Ingest metered billing events in real time and inspect tenant-scoped usage streams.
        </p>
      </div>

      <div class="grid gap-6 lg:grid-cols-3">
        <!-- Record Metered Event Form -->
        <section class="lp-card p-5 h-fit">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-semibold" style="color: var(--lp-ink)">
              Record Metered Event
            </h2>
            @if (!auth.canRecordUsage()) {
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style="background-color: var(--lp-amber-soft); color: var(--lp-amber)"
              >
                Viewer: Read-only
              </span>
            }
          </div>
          <p class="mt-1 text-xs" style="color: var(--lp-ink-muted)">
            Posts directly to <code class="lp-mono-num">POST /api/usage</code> and updates
            billing projections immediately.
          </p>

          @if (rbacError()) {
            <div
              class="mt-4 rounded-lg border p-3 text-xs"
              style="
                background-color: var(--lp-rose-soft);
                border-color: var(--lp-rose);
                color: var(--lp-rose);
              "
            >
              <div class="font-semibold">HTTP 403 Forbidden</div>
              <div class="mt-0.5">{{ rbacError() }}</div>
            </div>
          }

          <form class="mt-4 space-y-4" (ngSubmit)="submitUsage()">
            <div>
              <label
                for="event-type"
                class="block text-xs font-medium mb-1.5"
                style="color: var(--lp-ink-muted)"
              >
                Event Type
              </label>
              <select
                id="event-type"
                name="eventType"
                class="lp-input w-full px-3 py-2 text-sm"
                [ngModel]="eventType()"
                (ngModelChange)="eventType.set($event)"
              >
                @for (type of eventTypes; track type) {
                  <option [value]="type">{{ type }}</option>
                }
              </select>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label
                  for="event-quantity"
                  class="text-xs font-medium"
                  style="color: var(--lp-ink-muted)"
                >
                  Quantity
                </label>
                <span class="lp-mono-num text-xs font-semibold" style="color: var(--lp-accent)">
                  {{ formatNumber(quantity()) }} events
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="5000"
                step="10"
                name="quantityRange"
                class="w-full accent-indigo-600 cursor-pointer"
                [ngModel]="quantity()"
                (ngModelChange)="quantity.set(+$event)"
              />
              <input
                id="event-quantity"
                type="number"
                min="1"
                max="100000"
                name="quantity"
                class="lp-input lp-mono-num mt-2 w-full px-3 py-2 text-sm"
                [ngModel]="quantity()"
                (ngModelChange)="quantity.set(+$event)"
              />
            </div>

            <div>
              <label
                for="event-metadata"
                class="block text-xs font-medium mb-1.5"
                style="color: var(--lp-ink-muted)"
              >
                Metadata Note (optional)
              </label>
              <input
                id="event-metadata"
                type="text"
                name="metadata"
                placeholder="e.g. batch-worker-us-east-1"
                class="lp-input w-full px-3 py-2 text-sm"
                [ngModel]="metadata()"
                (ngModelChange)="metadata.set($event)"
              />
            </div>

            <button
              type="submit"
              [disabled]="submitting() || quantity() <= 0"
              class="w-full px-4 py-2.5 text-sm font-semibold rounded-lg cursor-pointer transition-colors"
              [class.lp-btn-primary]="auth.canRecordUsage()"
              [style.background-color]="!auth.canRecordUsage() ? 'var(--lp-rose-soft)' : null"
              [style.color]="!auth.canRecordUsage() ? 'var(--lp-rose)' : null"
              [style.border]="!auth.canRecordUsage() ? '1px solid var(--lp-rose)' : null"
            >
              @if (submitting()) {
                Recording event…
              } @else if (auth.canRecordUsage()) {
                Record Metered Event
              } @else {
                Test RBAC Guard (Expect 403)
              }
            </button>
          </form>
        </section>

        <!-- Searchable & Filterable Recent Events Table -->
        <section class="lp-card p-5 lg:col-span-2 flex flex-col">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 class="text-base font-semibold" style="color: var(--lp-ink)">
                Recent Metered Events
              </h2>
              <p class="text-xs" style="color: var(--lp-ink-muted)">
                Showing <span class="lp-mono-num font-semibold">{{ filteredEvents().length }}</span>
                events · Total shown:
                <span class="lp-mono-num font-semibold">{{ formatNumber(filteredTotal()) }}</span>
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by event type"
                class="lp-input px-2.5 py-1.5 text-xs"
                [ngModel]="filterType()"
                (ngModelChange)="filterType.set($event)"
              >
                <option value="all">All event types</option>
                @for (type of eventTypes; track type) {
                  <option [value]="type">{{ type }}</option>
                }
              </select>
              <input
                type="search"
                aria-label="Search usage events"
                placeholder="Search actor or metadata…"
                class="lp-input px-3 py-1.5 text-xs w-48"
                [ngModel]="searchTerm()"
                (ngModelChange)="searchTerm.set($event)"
              />
            </div>
          </div>

          <div class="mt-4 overflow-x-auto">
            <table class="w-full text-left text-sm border-collapse">
              <thead>
                <tr
                  class="border-b text-[11px] font-semibold uppercase tracking-wider"
                  style="border-color: var(--lp-border); color: var(--lp-ink-subtle)"
                >
                  <th class="py-2.5 pr-4">Event Type</th>
                  <th class="py-2.5 pr-4 text-right">Quantity</th>
                  <th class="py-2.5 pr-4">Actor</th>
                  <th class="py-2.5 pr-4">Metadata</th>
                  <th class="py-2.5 text-right">Recorded</th>
                </tr>
              </thead>
              <tbody class="divide-y" style="border-color: var(--lp-border)">
                @if (loading() && events().length === 0) {
                  <tr>
                    <td colspan="5" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                      Loading usage stream…
                    </td>
                  </tr>
                } @else if (filteredEvents().length === 0) {
                  <tr>
                    <td colspan="5" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                      No usage events match the current filter.
                    </td>
                  </tr>
                } @else {
                  @for (ev of filteredEvents(); track ev.id) {
                    <tr class="hover:bg-slate-500/5 transition-colors">
                      <td class="py-3 pr-4">
                        <span
                          class="lp-mono-num inline-flex rounded-md px-2 py-0.5 text-xs font-medium"
                          style="background-color: var(--lp-accent-soft); color: var(--lp-accent)"
                        >
                          {{ ev.eventType }}
                        </span>
                      </td>
                      <td
                        class="lp-mono-num py-3 pr-4 text-right font-semibold"
                        style="color: var(--lp-ink)"
                      >
                        +{{ formatNumber(ev.quantity) }}
                      </td>
                      <td class="py-3 pr-4 text-xs" style="color: var(--lp-ink-muted)">
                        {{ ev.actorEmail }}
                      </td>
                      <td class="py-3 pr-4 text-xs max-w-[200px] truncate" style="color: var(--lp-ink-subtle)">
                        {{ ev.metadata || '—' }}
                      </td>
                      <td
                        class="lp-mono-num py-3 text-right text-xs whitespace-nowrap"
                        style="color: var(--lp-ink-subtle)"
                      >
                        {{ formatTimestamp(ev.recordedAtUtc) }}
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  `,
})
export class Usage {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  protected readonly eventTypes = EVENT_TYPES;
  protected readonly formatNumber = formatNumber;
  protected readonly formatTimestamp = formatTimestamp;

  readonly events = signal<UsageEventItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly submitting = signal<boolean>(false);
  readonly rbacError = signal<string | null>(null);

  readonly eventType = signal<string>('api.inference');
  readonly quantity = signal<number>(250);
  readonly metadata = signal<string>('');

  readonly filterType = signal<string>('all');
  readonly searchTerm = signal<string>('');

  readonly filteredEvents = computed(() => {
    const type = this.filterType();
    const term = this.searchTerm().trim().toLowerCase();
    return this.events().filter((item) => {
      if (type !== 'all' && item.eventType !== type) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        item.eventType.toLowerCase().includes(term) ||
        item.actorEmail.toLowerCase().includes(term) ||
        (item.metadata ?? '').toLowerCase().includes(term)
      );
    });
  });

  readonly filteredTotal = computed(() =>
    this.filteredEvents().reduce((sum, item) => sum + item.quantity, 0)
  );

  constructor() {
    effect(() => {
      const version = this.auth.sessionVersion();
      if (version > 0 && this.auth.token()) {
        this.rbacError.set(null);
        void this.loadEvents();
      }
    });
  }

  async loadEvents(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await firstValueFrom(this.api.getUsageEvents());
      this.events.set(list);
    } catch {
      this.toast.error('Failed to load usage events', 'Could not fetch /api/usage.');
    } finally {
      this.loading.set(false);
    }
  }

  async submitUsage(): Promise<void> {
    const qty = Number(this.quantity());
    if (!Number.isFinite(qty) || qty <= 0) {
      return;
    }

    this.submitting.set(true);
    this.rbacError.set(null);
    try {
      const created = await firstValueFrom(
        this.api.recordUsage({
          eventType: this.eventType(),
          quantity: qty,
          metadata: this.metadata().trim() || undefined,
        })
      );
      this.events.update((current) => [created, ...current]);
      this.metadata.set('');
      this.toast.success(
        'Usage event recorded',
        `+${formatNumber(created.quantity)} ${created.eventType}`
      );
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) {
        const detail =
          (err.error as ProblemDetails | null)?.detail ??
          'Your current role (Viewer) does not have permission to record usage events.';
        this.rbacError.set(detail);
        this.toast.error('403 Forbidden (RBAC Enforced)', detail);
      } else {
        this.toast.error('Failed to record usage', 'The API rejected the usage payload.');
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
