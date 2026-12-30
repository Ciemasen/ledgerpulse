import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import {
  formatCurrencyCents,
  formatNumber,
  formatShortDate,
  formatTimestamp,
} from '../../core/format';
import { InvoiceItem, ProblemDetails, WebhookTestResponse } from '../../core/models';
import { Toast } from '../../core/toast';

const WEBHOOK_EVENTS = [
  'invoice.paid',
  'usage.threshold_reached',
  'subscription.upgraded',
] as const;

interface WebhookExecutionLog {
  httpStatus: number;
  deduplicated: boolean;
  idempotencyKey: string;
  eventType: string;
  invoiceNumber?: string | null;
  message: string;
  timestamp: string;
}

@Component({
  selector: 'app-invoices',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold tracking-tight" style="color: var(--lp-ink)">
          Invoices &amp; Webhook Idempotency
        </h1>
        <p class="mt-1 text-sm" style="color: var(--lp-ink-muted)">
          Inspect itemized billing statements and verify idempotent Stripe-style webhook ingestion.
        </p>
      </div>

      <!-- Invoices Table -->
      <section class="lp-card p-5">
        <div class="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 class="text-base font-semibold" style="color: var(--lp-ink)">
              Billing Statements
            </h2>
            <p class="text-xs" style="color: var(--lp-ink-muted)">
              Select any invoice to open line-item details, print, or export JSON.
            </p>
          </div>
          <span class="lp-mono-num text-xs font-medium" style="color: var(--lp-ink-subtle)">
            {{ invoices().length }} statements
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm border-collapse">
            <thead>
              <tr
                class="border-b text-[11px] font-semibold uppercase tracking-wider"
                style="border-color: var(--lp-border); color: var(--lp-ink-subtle)"
              >
                <th class="py-2.5 pr-4">Invoice</th>
                <th class="py-2.5 pr-4">Period</th>
                <th class="py-2.5 pr-4">Status</th>
                <th class="py-2.5 pr-4 text-right">Base</th>
                <th class="py-2.5 pr-4 text-right">Overage</th>
                <th class="py-2.5 pr-4 text-right">Total</th>
                <th class="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y" style="border-color: var(--lp-border)">
              @if (loading() && invoices().length === 0) {
                <tr>
                  <td colspan="7" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                    Loading invoices…
                  </td>
                </tr>
              } @else if (invoices().length === 0) {
                <tr>
                  <td colspan="7" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                    No invoices generated for this workspace yet.
                  </td>
                </tr>
              } @else {
                @for (inv of invoices(); track inv.id) {
                  <tr
                    class="cursor-pointer hover:bg-slate-500/5 transition-colors"
                    (click)="selectInvoice(inv)"
                  >
                    <td class="lp-mono-num py-3.5 pr-4 font-semibold" style="color: var(--lp-ink)">
                      {{ inv.invoiceNumber }}
                    </td>
                    <td class="py-3.5 pr-4 text-xs" style="color: var(--lp-ink-muted)">
                      {{ inv.billingPeriod }}
                    </td>
                    <td class="py-3.5 pr-4">
                      <span
                        class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        [style.background-color]="statusBg(inv.status)"
                        [style.color]="statusFg(inv.status)"
                      >
                        {{ inv.status }}
                      </span>
                    </td>
                    <td class="lp-mono-num py-3.5 pr-4 text-right text-xs" style="color: var(--lp-ink-muted)">
                      {{ formatCurrencyCents(inv.baseAmountCents) }}
                    </td>
                    <td
                      class="lp-mono-num py-3.5 pr-4 text-right text-xs"
                      [style.color]="inv.overageAmountCents > 0 ? 'var(--lp-rose)' : 'var(--lp-ink-muted)'"
                    >
                      {{ formatCurrencyCents(inv.overageAmountCents) }}
                    </td>
                    <td class="lp-mono-num py-3.5 pr-4 text-right font-semibold" style="color: var(--lp-ink)">
                      {{ formatCurrencyCents(inv.totalAmountCents) }}
                    </td>
                    <td class="py-3.5 text-right">
                      <button
                        type="button"
                        (click)="selectInvoice(inv); $event.stopPropagation()"
                        class="text-xs font-semibold hover:underline cursor-pointer"
                        style="color: var(--lp-accent)"
                      >
                        Inspect →
                      </button>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Interactive Billing Webhook & Idempotency Tester -->
      <section class="lp-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base font-semibold" style="color: var(--lp-ink)">
              Billing Webhook &amp; Idempotency Tester
            </h2>
            <p class="mt-0.5 text-xs" style="color: var(--lp-ink-muted)">
              Fire <code class="lp-mono-num">POST /api/webhooks/billing</code> with an
              <code class="lp-mono-num">Idempotency-Key</code> header, then replay the exact same
              key to prove duplicate suppression (<code class="lp-mono-num">201 Processed</code>
              vs. <code class="lp-mono-num">200 Deduplicated</code>).
            </p>
          </div>
          @if (!auth.canTriggerWebhooks()) {
            <span
              class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style="background-color: var(--lp-amber-soft); color: var(--lp-amber)"
            >
              Requires Owner or Admin
            </span>
          }
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <label
              for="webhook-event"
              class="block text-xs font-medium mb-1.5"
              style="color: var(--lp-ink-muted)"
            >
              Webhook Event
            </label>
            <select
              id="webhook-event"
              class="lp-input w-full px-3 py-2 text-sm"
              [ngModel]="webhookEvent()"
              (ngModelChange)="webhookEvent.set($event)"
            >
              @for (ev of webhookEvents; track ev) {
                <option [value]="ev">{{ ev }}</option>
              }
            </select>
          </div>

          <div>
            <label
              for="webhook-invoice"
              class="block text-xs font-medium mb-1.5"
              style="color: var(--lp-ink-muted)"
            >
              Target Invoice (optional)
            </label>
            <select
              id="webhook-invoice"
              class="lp-input w-full px-3 py-2 text-sm"
              [ngModel]="webhookInvoiceNumber()"
              (ngModelChange)="webhookInvoiceNumber.set($event)"
            >
              <option value="">Auto / Latest open invoice</option>
              @for (inv of invoices(); track inv.id) {
                <option [value]="inv.invoiceNumber">
                  {{ inv.invoiceNumber }} ({{ inv.status }})
                </option>
              }
            </select>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label
                for="idempotency-key"
                class="text-xs font-medium"
                style="color: var(--lp-ink-muted)"
              >
                Idempotency-Key Header
              </label>
              <button
                type="button"
                (click)="regenerateKey()"
                class="text-[11px] font-semibold hover:underline cursor-pointer"
                style="color: var(--lp-accent)"
              >
                New key
              </button>
            </div>
            <input
              id="idempotency-key"
              type="text"
              class="lp-input lp-mono-num w-full px-3 py-2 text-xs"
              [ngModel]="idempotencyKey()"
              (ngModelChange)="idempotencyKey.set($event)"
            />
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            (click)="sendWebhook(false)"
            [disabled]="sendingWebhook() || !idempotencyKey().trim()"
            class="lp-btn-primary px-4 py-2 text-xs sm:text-sm cursor-pointer"
          >
            {{ sendingWebhook() ? 'Sending…' : 'Send Webhook' }}
          </button>

          <button
            type="button"
            (click)="sendWebhook(true)"
            [disabled]="sendingWebhook() || !lastSentKey()"
            class="lp-btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
          >
            Replay Same Key
          </button>

          @if (lastSentKey()) {
            <span class="lp-mono-num text-xs" style="color: var(--lp-ink-subtle)">
              Last key: {{ lastSentKey() }}
            </span>
          }
        </div>

        @if (webhookLog().length > 0) {
          <div class="mt-4 space-y-2">
            @for (entry of webhookLog(); track entry.timestamp + entry.idempotencyKey + entry.httpStatus) {
              <div
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
                style="background-color: var(--lp-surface-subtle); border-color: var(--lp-border)"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="lp-mono-num rounded-full px-2 py-0.5 font-semibold"
                    [style.background-color]="
                      entry.httpStatus === 403
                        ? 'var(--lp-rose-soft)'
                        : entry.deduplicated
                          ? 'var(--lp-amber-soft)'
                          : 'var(--lp-emerald-soft)'
                    "
                    [style.color]="
                      entry.httpStatus === 403
                        ? 'var(--lp-rose)'
                        : entry.deduplicated
                          ? 'var(--lp-amber)'
                          : 'var(--lp-emerald)'
                    "
                  >
                    {{ entry.httpStatus }}
                    {{
                      entry.httpStatus === 403
                        ? 'Forbidden'
                        : entry.deduplicated
                          ? 'Deduplicated'
                          : 'Processed'
                    }}
                  </span>
                  <span class="lp-mono-num font-medium" style="color: var(--lp-ink)">
                    {{ entry.eventType }}
                  </span>
                  <span class="lp-mono-num" style="color: var(--lp-ink-subtle)">
                    key={{ entry.idempotencyKey }}
                  </span>
                </div>
                <div class="flex items-center gap-3">
                  <span style="color: var(--lp-ink-muted)">{{ entry.message }}</span>
                  <span class="lp-mono-num text-[11px]" style="color: var(--lp-ink-subtle)">
                    {{ entry.timestamp }}
                  </span>
                </div>
              </div>
            }
          </div>
        }
      </section>

      <!-- Slide-Over Invoice Detail Drawer -->
      @if (selectedInvoice(); as inv) {
        <div
          class="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          (click)="selectedInvoice.set(null)"
        >
          <aside
            class="flex h-full w-full max-w-lg flex-col overflow-y-auto p-6 shadow-2xl"
            style="background-color: var(--lp-surface); border-left: 1px solid var(--lp-border)"
            (click)="$event.stopPropagation()"
            aria-label="Invoice details"
          >
            <div class="flex items-start justify-between gap-4 border-b pb-4" style="border-color: var(--lp-border)">
              <div>
                <div class="flex items-center gap-2">
                  <h2 class="lp-mono-num text-lg font-bold" style="color: var(--lp-ink)">
                    {{ inv.invoiceNumber }}
                  </h2>
                  <span
                    class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    [style.background-color]="statusBg(inv.status)"
                    [style.color]="statusFg(inv.status)"
                  >
                    {{ inv.status }}
                  </span>
                </div>
                <p class="mt-1 text-xs" style="color: var(--lp-ink-muted)">
                  Billing Period: {{ inv.billingPeriod }} · Issued
                  {{ formatShortDate(inv.issuedAtUtc) }} · Due {{ formatShortDate(inv.dueAtUtc) }}
                </p>
              </div>
              <button
                type="button"
                (click)="selectedInvoice.set(null)"
                class="no-print rounded-md p-1.5 text-sm cursor-pointer"
                style="color: var(--lp-ink-muted)"
                aria-label="Close invoice drawer"
              >
                ✕
              </button>
            </div>

            <!-- Usage Summary Strip -->
            <div
              class="mt-4 grid grid-cols-3 gap-3 rounded-lg p-3 text-center border"
              style="background-color: var(--lp-surface-subtle); border-color: var(--lp-border)"
            >
              <div>
                <div class="text-[11px]" style="color: var(--lp-ink-subtle)">Metered</div>
                <div class="lp-mono-num mt-0.5 text-sm font-semibold" style="color: var(--lp-ink)">
                  {{ formatNumber(inv.meteredEvents) }}
                </div>
              </div>
              <div>
                <div class="text-[11px]" style="color: var(--lp-ink-subtle)">Included</div>
                <div class="lp-mono-num mt-0.5 text-sm font-semibold" style="color: var(--lp-ink)">
                  {{ formatNumber(inv.includedEvents) }}
                </div>
              </div>
              <div>
                <div class="text-[11px]" style="color: var(--lp-ink-subtle)">Overage</div>
                <div
                  class="lp-mono-num mt-0.5 text-sm font-semibold"
                  [style.color]="inv.overageEvents > 0 ? 'var(--lp-rose)' : 'var(--lp-emerald)'"
                >
                  {{ formatNumber(inv.overageEvents) }}
                </div>
              </div>
            </div>

            <!-- Line Items -->
            <div class="mt-6 flex-1">
              <h3 class="text-xs font-semibold uppercase tracking-wider mb-3" style="color: var(--lp-ink-subtle)">
                Line Items
              </h3>
              <div class="divide-y rounded-lg border" style="border-color: var(--lp-border)">
                @for (line of inv.lineItems; track line.id) {
                  <div class="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                    <div>
                      <div class="font-medium" style="color: var(--lp-ink)">
                        {{ line.description }}
                      </div>
                      <div class="lp-mono-num text-xs" style="color: var(--lp-ink-subtle)">
                        Qty {{ formatNumber(line.quantity) }} ×
                        {{ formatCurrencyCents(line.unitPriceCents) }}
                      </div>
                    </div>
                    <div class="lp-mono-num font-semibold" style="color: var(--lp-ink)">
                      {{ formatCurrencyCents(line.amountCents) }}
                    </div>
                  </div>
                }
              </div>

              <div class="mt-4 space-y-1.5 text-sm">
                <div class="flex justify-between" style="color: var(--lp-ink-muted)">
                  <span>Base subscription</span>
                  <span class="lp-mono-num">{{ formatCurrencyCents(inv.baseAmountCents) }}</span>
                </div>
                <div class="flex justify-between" style="color: var(--lp-ink-muted)">
                  <span>Metered overage</span>
                  <span class="lp-mono-num">{{ formatCurrencyCents(inv.overageAmountCents) }}</span>
                </div>
                <div
                  class="flex justify-between border-t pt-2.5 text-base font-bold"
                  style="border-color: var(--lp-border); color: var(--lp-ink)"
                >
                  <span>Total Due</span>
                  <span class="lp-mono-num">{{ formatCurrencyCents(inv.totalAmountCents) }}</span>
                </div>
              </div>
            </div>

            <!-- Drawer Actions -->
            <div
              class="no-print mt-6 flex items-center gap-2.5 border-t pt-4"
              style="border-color: var(--lp-border)"
            >
              <button
                type="button"
                (click)="printInvoice()"
                class="lp-btn-secondary flex-1 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Print Statement
              </button>
              <button
                type="button"
                (click)="downloadInvoiceJson(inv)"
                class="lp-btn-primary flex-1 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Download JSON
              </button>
            </div>
          </aside>
        </div>
      }
    </div>
  `,
})
export class Invoices {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  protected readonly webhookEvents = WEBHOOK_EVENTS;
  protected readonly formatCurrencyCents = formatCurrencyCents;
  protected readonly formatNumber = formatNumber;
  protected readonly formatShortDate = formatShortDate;
  protected readonly formatTimestamp = formatTimestamp;

  readonly invoices = signal<InvoiceItem[]>([]);
  readonly selectedInvoice = signal<InvoiceItem | null>(null);
  readonly loading = signal<boolean>(false);

  readonly webhookEvent = signal<string>('invoice.paid');
  readonly webhookInvoiceNumber = signal<string>('');
  readonly idempotencyKey = signal<string>(this.generateKey());
  readonly lastSentKey = signal<string | null>(null);
  readonly sendingWebhook = signal<boolean>(false);
  readonly webhookLog = signal<WebhookExecutionLog[]>([]);

  constructor() {
    effect(() => {
      const version = this.auth.sessionVersion();
      if (version > 0 && this.auth.token()) {
        this.selectedInvoice.set(null);
        this.webhookLog.set([]);
        this.lastSentKey.set(null);
        this.idempotencyKey.set(this.generateKey());
        void this.loadInvoices();
      }
    });
  }

  async loadInvoices(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await firstValueFrom(this.api.getInvoices());
      this.invoices.set(list);
    } catch {
      this.toast.error('Failed to load invoices', 'Could not fetch /api/invoices.');
    } finally {
      this.loading.set(false);
    }
  }

  selectInvoice(invoice: InvoiceItem): void {
    this.selectedInvoice.set(invoice);
  }

  regenerateKey(): void {
    this.idempotencyKey.set(this.generateKey());
  }

  async sendWebhook(replayLast: boolean): Promise<void> {
    const key = replayLast ? this.lastSentKey() : this.idempotencyKey().trim();
    if (!key) {
      return;
    }

    this.sendingWebhook.set(true);
    try {
      const response = await firstValueFrom(
        this.api.sendBillingWebhook(
          {
            eventType: this.webhookEvent(),
            invoiceNumber: this.webhookInvoiceNumber() || undefined,
            payloadNote: replayLast ? 'Idempotency replay test' : 'Live webhook dispatch',
          },
          key
        )
      );

      const body: WebhookTestResponse | null = response.body;
      const deduplicated = body?.deduplicated ?? response.status === 200;
      this.lastSentKey.set(key);

      this.webhookLog.update((logs) => [
        {
          httpStatus: response.status,
          deduplicated,
          idempotencyKey: key,
          eventType: body?.eventType ?? this.webhookEvent(),
          invoiceNumber: body?.invoiceNumber,
          message:
            body?.message ??
            (deduplicated
              ? 'Duplicate Idempotency-Key safely ignored.'
              : 'Webhook processed and persisted.'),
          timestamp: new Date().toLocaleTimeString(),
        },
        ...logs.slice(0, 9),
      ]);

      if (deduplicated) {
        this.toast.info('200 Deduplicated', `Replay suppressed for key ${key}.`);
      } else {
        this.toast.success('201 Processed', `Webhook ${this.webhookEvent()} accepted.`);
        await this.loadInvoices();
      }
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) {
        const detail =
          (err.error as ProblemDetails | null)?.detail ??
          'Only Owner or Admin roles can trigger billing webhooks.';
        this.webhookLog.update((logs) => [
          {
            httpStatus: 403,
            deduplicated: false,
            idempotencyKey: key,
            eventType: this.webhookEvent(),
            message: detail,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...logs.slice(0, 9),
        ]);
        this.toast.error('403 Forbidden (RBAC Enforced)', detail);
      } else {
        this.toast.error('Webhook dispatch failed', 'Could not reach /api/webhooks/billing.');
      }
    } finally {
      this.sendingWebhook.set(false);
    }
  }

  printInvoice(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  downloadInvoiceJson(invoice: InvoiceItem): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      return;
    }
    const blob = new Blob([JSON.stringify(invoice, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${invoice.invoiceNumber}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  statusBg(status: string): string {
    switch (status.toLowerCase()) {
      case 'paid':
        return 'var(--lp-emerald-soft)';
      case 'open':
        return 'var(--lp-amber-soft)';
      default:
        return 'var(--lp-surface-subtle)';
    }
  }

  statusFg(status: string): string {
    switch (status.toLowerCase()) {
      case 'paid':
        return 'var(--lp-emerald)';
      case 'open':
        return 'var(--lp-amber)';
      default:
        return 'var(--lp-ink-muted)';
    }
  }

  private generateKey(): string {
    const rand = Math.random().toString(36).slice(2, 10);
    return `wh_evt_${rand}`;
  }
}
