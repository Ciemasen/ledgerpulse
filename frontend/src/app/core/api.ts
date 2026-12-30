import { HttpClient, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import {
  AuditLogItem,
  DashboardSummary,
  HealthReadyResponse,
  InviteMemberRequest,
  InvoiceItem,
  PlanSummary,
  RecordUsageRequest,
  TeamMember,
  TenantCurrentResponse,
  TenantRole,
  UsageEventItem,
  WebhookTestRequest,
  WebhookTestResponse,
} from './models';

interface RawTenantOverviewResponse {
  id: string;
  name: string;
  slug: string;
  industry: string;
  plan: PlanSummary;
  stats: {
    activeSeats: number;
    currentMonthEvents: number;
    quotaUtilizationPercent: number;
    projectedTotalCents: number;
    projectedOverageCents: number;
    openInvoicesCount: number;
  };
}

interface RawUsageResponse {
  totalEvents: number;
  includedEvents: number;
  overageEvents: number;
  estimatedOverageCents: number;
  dailySeries: { date: string; eventCount: number }[];
  recentEvents: UsageEventItem[];
}

interface RawWebhookResponse {
  id?: string;
  idempotencyKey: string;
  eventType: string;
  invoiceNumber?: string | null;
  payloadNote?: string | null;
  deduplicated: boolean;
  processedAtUtc: string;
  status?: string;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  getHealthReady(): Observable<HealthReadyResponse> {
    return this.http.get<HealthReadyResponse>('/health/ready');
  }

  getCurrentTenant(overrideTenantId?: string): Observable<TenantCurrentResponse> {
    const headers = overrideTenantId
      ? new HttpHeaders({ 'X-Tenant-Id': overrideTenantId })
      : undefined;
    return this.http.get<TenantCurrentResponse>('/api/tenants/current', { headers });
  }

  getDashboard(): Observable<DashboardSummary> {
    return forkJoin({
      overview: this.http.get<RawTenantOverviewResponse>('/api/tenants/current'),
      usage: this.http.get<RawUsageResponse>('/api/usage', {
        params: new HttpParams().set('days', '14'),
      }),
    }).pipe(
      map(({ overview, usage }) => ({
        tenantId: overview.id,
        tenantName: overview.name,
        planName: overview.plan.name,
        basePriceCents: overview.plan.basePriceCents,
        projectedTotalCents: overview.stats.projectedTotalCents,
        overageAmountCents: overview.stats.projectedOverageCents,
        meteredEvents: usage.totalEvents,
        includedEvents: overview.plan.includedEvents,
        overageEvents: usage.overageEvents,
        overagePerThousandCents: overview.plan.overagePerThousandCents,
        activeSeats: overview.stats.activeSeats,
        seatLimit: overview.plan.seatLimit,
        openInvoicesCount: overview.stats.openInvoicesCount,
        openInvoicesTotalCents: overview.stats.projectedTotalCents,
        dailyUsage: usage.dailySeries.map((d) => ({ date: d.date, events: d.eventCount })),
      }))
    );
  }

  getUsageEvents(eventType?: string, search?: string): Observable<UsageEventItem[]> {
    return this.http
      .get<RawUsageResponse>('/api/usage', {
        params: new HttpParams().set('days', '14'),
      })
      .pipe(
        map((res) => {
          let items = res.recentEvents ?? [];
          if (eventType && eventType !== 'all') {
            items = items.filter((e) => e.eventType === eventType);
          }
          const q = search?.trim().toLowerCase();
          if (q) {
            items = items.filter(
              (e) =>
                e.eventType.toLowerCase().includes(q) ||
                e.actorEmail.toLowerCase().includes(q) ||
                (e.metadata ?? '').toLowerCase().includes(q)
            );
          }
          return items;
        })
      );
  }

  recordUsage(payload: RecordUsageRequest): Observable<UsageEventItem> {
    return this.http.post<UsageEventItem>('/api/usage', payload);
  }

  getInvoices(): Observable<InvoiceItem[]> {
    return this.http.get<InvoiceItem[]>('/api/invoices');
  }

  sendBillingWebhook(
    payload: WebhookTestRequest,
    idempotencyKey: string
  ): Observable<HttpResponse<WebhookTestResponse>> {
    const headers = new HttpHeaders({ 'Idempotency-Key': idempotencyKey });
    return this.http
      .post<RawWebhookResponse>('/api/webhooks/billing', payload, {
        headers,
        observe: 'response',
      })
      .pipe(
        map((res) => {
          const body = res.body;
          const mapped: WebhookTestResponse | null = body
            ? {
                status: body.status ?? (body.deduplicated ? 'Deduplicated' : 'Processed'),
                deduplicated: body.deduplicated,
                idempotencyKey: body.idempotencyKey,
                eventType: body.eventType,
                invoiceNumber: body.invoiceNumber,
                processedAtUtc: body.processedAtUtc,
                message:
                  body.message ??
                  (body.deduplicated
                    ? 'Idempotency key already processed; duplicate event safely ignored.'
                    : 'Billing webhook verified, recorded, and added to audit log.'),
              }
            : null;
          return res.clone({ body: mapped }) as HttpResponse<WebhookTestResponse>;
        })
      );
  }

  getMembers(): Observable<TeamMember[]> {
    return this.http.get<TeamMember[]>('/api/members');
  }

  inviteMember(payload: InviteMemberRequest): Observable<TeamMember> {
    return this.http.post<TeamMember>('/api/members', payload);
  }

  updateMemberRole(memberId: string, role: TenantRole): Observable<TeamMember> {
    return this.http.patch<TeamMember>(
      `/api/members/${encodeURIComponent(memberId)}/role`,
      { role }
    );
  }

  getAuditLogs(action?: string, search?: string): Observable<AuditLogItem[]> {
    let params = new HttpParams();
    if (action && action !== 'all') {
      params = params.set('action', action);
    }
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<AuditLogItem[]>('/api/audit-logs', { params });
  }
}
