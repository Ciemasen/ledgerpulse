import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { TenantRole } from './models';

interface PreviewPlan {
  name: string;
  basePriceCents: number;
  includedEvents: number;
  overagePerThousandCents: number;
  seatLimit: number;
}

interface PreviewUsageEvent {
  id: string;
  eventType: string;
  quantity: number;
  actorEmail: string;
  metadata: string | null;
  recordedAtUtc: string;
}

interface PreviewMember {
  id: string;
  fullName: string;
  email: string;
  role: TenantRole;
  status: string;
  joinedAtUtc: string;
}

interface PreviewInvoice {
  id: string;
  invoiceNumber: string;
  billingPeriod: string;
  status: 'Paid' | 'Open' | 'Draft';
  baseAmountCents: number;
  meteredEvents: number;
  includedEvents: number;
  overageEvents: number;
  overageAmountCents: number;
  totalAmountCents: number;
  issuedAtUtc: string;
  dueAtUtc: string;
  lineItems: {
    id: string;
    description: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
  }[];
}

interface PreviewAuditLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  correlationId: string;
  createdAtUtc: string;
}

interface PreviewTenantState {
  id: string;
  name: string;
  slug: string;
  industry: string;
  plan: PreviewPlan;
  dailySeries: { date: string; eventCount: number }[];
  usageEvents: PreviewUsageEvent[];
  members: PreviewMember[];
  invoices: PreviewInvoice[];
  auditLogs: PreviewAuditLog[];
  webhooks: Map<
    string,
    {
      id: string;
      idempotencyKey: string;
      eventType: string;
      invoiceNumber: string | null;
      payloadNote: string | null;
      processedAtUtc: string;
    }
  >;
}

const NORTHSTAR_ID = '11111111-1111-1111-1111-111111111111';
const HARBORVIEW_ID = '22222222-2222-2222-2222-222222222222';

function makeDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function makeIsoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3600_000).toISOString();
}

function computeBilling(totalEvents: number, plan: PreviewPlan) {
  const overageEvents = Math.max(0, totalEvents - plan.includedEvents);
  const overageBlocks = overageEvents > 0 ? Math.ceil(overageEvents / 1000) : 0;
  const overageCents = overageBlocks * plan.overagePerThousandCents;
  const totalCents = plan.basePriceCents + overageCents;
  const utilization =
    plan.includedEvents > 0 ? Math.round((totalEvents / plan.includedEvents) * 1000) / 10 : 0;
  return { overageEvents, overageCents, totalCents, utilization };
}

function buildInitialState(): Map<string, PreviewTenantState> {
  const northstarCounts = [540, 610, 580, 620, 590, 480, 450, 670, 710, 640, 680, 690, 720, 670];
  const harborviewCounts = [
    3600, 3850, 3920, 4100, 3750, 3100, 2950, 4200, 4350, 4180, 4050, 3980, 3720, 3650,
  ];

  const northstarPlan: PreviewPlan = {
    name: 'Growth',
    basePriceCents: 49900,
    includedEvents: 10000,
    overagePerThousandCents: 1500,
    seatLimit: 25,
  };

  const harborviewPlan: PreviewPlan = {
    name: 'Enterprise',
    basePriceCents: 149900,
    includedEvents: 50000,
    overagePerThousandCents: 1000,
    seatLimit: 100,
  };

  const northstarTotal = northstarCounts.reduce((a, b) => a + b, 0);
  const harborviewTotal = harborviewCounts.reduce((a, b) => a + b, 0);

  const map = new Map<string, PreviewTenantState>();

  map.set(NORTHSTAR_ID, {
    id: NORTHSTAR_ID,
    name: 'Northstar Logistics',
    slug: 'northstar-logistics',
    industry: 'Supply Chain & Freight',
    plan: northstarPlan,
    dailySeries: northstarCounts.map((eventCount, idx) => ({
      date: makeDateDaysAgo(northstarCounts.length - 1 - idx),
      eventCount,
    })),
    usageEvents: [
      {
        id: 'u-ns-1',
        eventType: 'workflow.run',
        quantity: 420,
        actorEmail: 'owner@northstar.demo',
        metadata: 'Automated freight customs clearance batch',
        recordedAtUtc: makeIsoHoursAgo(2),
      },
      {
        id: 'u-ns-2',
        eventType: 'api.inference',
        quantity: 250,
        actorEmail: 'ops@northstar.demo',
        metadata: 'Route ETA prediction sync',
        recordedAtUtc: makeIsoHoursAgo(7),
      },
      {
        id: 'u-ns-3',
        eventType: 'webhook.deliver',
        quantity: 180,
        actorEmail: 'admin@northstar.demo',
        metadata: 'Carrier milestone webhook fanout',
        recordedAtUtc: makeIsoHoursAgo(18),
      },
    ],
    members: [
      {
        id: 'm-ns-1',
        fullName: 'Elena Vance',
        email: 'owner@northstar.demo',
        role: 'Owner',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 120),
      },
      {
        id: 'm-ns-2',
        fullName: 'Marcus Chen',
        email: 'admin@northstar.demo',
        role: 'Admin',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 90),
      },
      {
        id: 'm-ns-3',
        fullName: 'Priya Patel',
        email: 'ops@northstar.demo',
        role: 'Member',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 45),
      },
      {
        id: 'm-ns-4',
        fullName: 'David Brooks',
        email: 'finance@northstar.demo',
        role: 'Viewer',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 15),
      },
    ],
    invoices: [
      {
        id: 'inv-ns-current',
        invoiceNumber: 'INV-NS-2026-12',
        billingPeriod: 'Dec 2026 (Current)',
        status: 'Open',
        baseAmountCents: northstarPlan.basePriceCents,
        meteredEvents: northstarTotal,
        includedEvents: northstarPlan.includedEvents,
        overageEvents: 0,
        overageAmountCents: 0,
        totalAmountCents: northstarPlan.basePriceCents,
        issuedAtUtc: makeIsoHoursAgo(24 * 2),
        dueAtUtc: makeIsoHoursAgo(-24 * 12),
        lineItems: [
          {
            id: 'li-ns-1',
            description: 'Growth Plan — Base Platform & 25 Seats',
            quantity: 1,
            unitPriceCents: 49900,
            amountCents: 49900,
          },
        ],
      },
      {
        id: 'inv-ns-prev',
        invoiceNumber: 'INV-NS-2026-11',
        billingPeriod: 'Nov 2026',
        status: 'Paid',
        baseAmountCents: 49900,
        meteredEvents: 9420,
        includedEvents: 10000,
        overageEvents: 0,
        overageAmountCents: 0,
        totalAmountCents: 49900,
        issuedAtUtc: makeIsoHoursAgo(24 * 32),
        dueAtUtc: makeIsoHoursAgo(24 * 18),
        lineItems: [
          {
            id: 'li-ns-2',
            description: 'Growth Plan — Base Platform & 25 Seats',
            quantity: 1,
            unitPriceCents: 49900,
            amountCents: 49900,
          },
        ],
      },
    ],
    auditLogs: [
      {
        id: 'aud-ns-1',
        actorEmail: 'owner@northstar.demo',
        actorRole: 'Owner',
        action: 'usage.recorded',
        resourceType: 'UsageEvent',
        resourceId: 'u-ns-1',
        summary: 'Recorded 420 workflow.run events',
        correlationId: 'corr-ns-9f1a2b',
        createdAtUtc: makeIsoHoursAgo(2),
      },
      {
        id: 'aud-ns-2',
        actorEmail: 'admin@northstar.demo',
        actorRole: 'Admin',
        action: 'member.invited',
        resourceType: 'UserMembership',
        resourceId: 'm-ns-4',
        summary: 'Invited finance@northstar.demo as Viewer',
        correlationId: 'corr-ns-4c8d1e',
        createdAtUtc: makeIsoHoursAgo(24),
      },
    ],
    webhooks: new Map(),
  });

  const hvCalc = computeBilling(harborviewTotal, harborviewPlan);
  map.set(HARBORVIEW_ID, {
    id: HARBORVIEW_ID,
    name: 'Harborview Health',
    slug: 'harborview-health',
    industry: 'Clinical Operations',
    plan: harborviewPlan,
    dailySeries: harborviewCounts.map((eventCount, idx) => ({
      date: makeDateDaysAgo(harborviewCounts.length - 1 - idx),
      eventCount,
    })),
    usageEvents: [
      {
        id: 'u-hv-1',
        eventType: 'api.inference',
        quantity: 2200,
        actorEmail: 'owner@harborview.demo',
        metadata: 'Prior-authorization document extraction',
        recordedAtUtc: makeIsoHoursAgo(1),
      },
      {
        id: 'u-hv-2',
        eventType: 'report.export',
        quantity: 1450,
        actorEmail: 'compliance@harborview.demo',
        metadata: 'Monthly HIPAA audit package export',
        recordedAtUtc: makeIsoHoursAgo(6),
      },
    ],
    members: [
      {
        id: 'm-hv-1',
        fullName: 'Dr. Rachel Kim',
        email: 'owner@harborview.demo',
        role: 'Owner',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 200),
      },
      {
        id: 'm-hv-2',
        fullName: 'Jordan Ellis',
        email: 'admin@harborview.demo',
        role: 'Admin',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 150),
      },
      {
        id: 'm-hv-3',
        fullName: 'Sofia Alvarez',
        email: 'compliance@harborview.demo',
        role: 'Member',
        status: 'Active',
        joinedAtUtc: makeIsoHoursAgo(24 * 60),
      },
    ],
    invoices: [
      {
        id: 'inv-hv-current',
        invoiceNumber: 'INV-HV-2026-12',
        billingPeriod: 'Dec 2026 (Current)',
        status: 'Open',
        baseAmountCents: harborviewPlan.basePriceCents,
        meteredEvents: harborviewTotal,
        includedEvents: harborviewPlan.includedEvents,
        overageEvents: hvCalc.overageEvents,
        overageAmountCents: hvCalc.overageCents,
        totalAmountCents: hvCalc.totalCents,
        issuedAtUtc: makeIsoHoursAgo(24 * 2),
        dueAtUtc: makeIsoHoursAgo(-24 * 12),
        lineItems: [
          {
            id: 'li-hv-1',
            description: 'Enterprise Plan — Base Platform & 100 Seats',
            quantity: 1,
            unitPriceCents: 149900,
            amountCents: 149900,
          },
          {
            id: 'li-hv-2',
            description: `Metered Usage Overage (${hvCalc.overageEvents.toLocaleString()} events @ $10/1k)`,
            quantity: Math.ceil(hvCalc.overageEvents / 1000),
            unitPriceCents: 1000,
            amountCents: hvCalc.overageCents,
          },
        ],
      },
      {
        id: 'inv-hv-prev',
        invoiceNumber: 'INV-HV-2026-11',
        billingPeriod: 'Nov 2026',
        status: 'Paid',
        baseAmountCents: 149900,
        meteredEvents: 48900,
        includedEvents: 50000,
        overageEvents: 0,
        overageAmountCents: 0,
        totalAmountCents: 149900,
        issuedAtUtc: makeIsoHoursAgo(24 * 32),
        dueAtUtc: makeIsoHoursAgo(24 * 18),
        lineItems: [
          {
            id: 'li-hv-3',
            description: 'Enterprise Plan — Base Platform & 100 Seats',
            quantity: 1,
            unitPriceCents: 149900,
            amountCents: 149900,
          },
        ],
      },
    ],
    auditLogs: [
      {
        id: 'aud-hv-1',
        actorEmail: 'owner@harborview.demo',
        actorRole: 'Owner',
        action: 'usage.recorded',
        resourceType: 'UsageEvent',
        resourceId: 'u-hv-1',
        summary: 'Recorded 2,200 api.inference events (overage threshold crossed)',
        correlationId: 'corr-hv-7a2e9c',
        createdAtUtc: makeIsoHoursAgo(1),
      },
    ],
    webhooks: new Map(),
  });

  return map;
}

let store = buildInitialState();

export function resetPreviewStore(): void {
  store = buildInitialState();
}

function decodePreviewToken(req: HttpRequest<unknown>): {
  tenantId: string;
  role: TenantRole;
  email: string;
} | null {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer preview.')) {
    return null;
  }
  const parts = auth.slice('Bearer preview.'.length).split('|');
  if (parts.length < 3) {
    return null;
  }
  return {
    tenantId: parts[0],
    role: parts[1] as TenantRole,
    email: parts[2],
  };
}

function problemError(status: number, statusText: string, title: string, detail: string) {
  return throwError(
    () =>
      new HttpErrorResponse({
        status,
        statusText,
        error: { status, title, detail },
      })
  );
}

function syncCurrentInvoice(tenant: PreviewTenantState): void {
  const totalEvents = tenant.dailySeries.reduce((sum, d) => sum + d.eventCount, 0);
  const calc = computeBilling(totalEvents, tenant.plan);
  const openInv = tenant.invoices.find((i) => i.status === 'Open');
  if (!openInv) return;

  openInv.meteredEvents = totalEvents;
  openInv.overageEvents = calc.overageEvents;
  openInv.overageAmountCents = calc.overageCents;
  openInv.totalAmountCents = calc.totalCents;
  openInv.lineItems = [
    {
      id: `${openInv.id}-base`,
      description: `${tenant.plan.name} Plan — Base Platform & ${tenant.plan.seatLimit} Seats`,
      quantity: 1,
      unitPriceCents: tenant.plan.basePriceCents,
      amountCents: tenant.plan.basePriceCents,
    },
    ...(calc.overageEvents > 0
      ? [
          {
            id: `${openInv.id}-overage`,
            description: `Metered Usage Overage (${calc.overageEvents.toLocaleString()} events)`,
            quantity: Math.ceil(calc.overageEvents / 1000),
            unitPriceCents: tenant.plan.overagePerThousandCents,
            amountCents: calc.overageCents,
          },
        ]
      : []),
  ];
}

export const previewApiInterceptor: HttpInterceptorFn = (req, next) => {
  const path = req.url.split('?')[0];

  if (!path.startsWith('/api/') && !path.startsWith('/health/')) {
    return next(req);
  }

  // Health probes
  if (path === '/health/live' || path === '/health/ready') {
    return of(
      new HttpResponse({
        status: 200,
        body: {
          status: 'Healthy',
          database: 'Edge Preview (In-Memory)',
          provider: 'Preview',
          timestampUtc: new Date().toISOString(),
        },
      })
    );
  }

  // Demo tenants
  if (path === '/api/auth/demo-tenants' && req.method === 'GET') {
    const tenants = Array.from(store.values()).map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      planName: t.plan.name,
      industry: t.industry,
    }));
    return of(new HttpResponse({ status: 200, body: { demoMode: true, tenants } }));
  }

  // Demo session
  if (path === '/api/auth/demo-session' && req.method === 'POST') {
    const body = req.body as { tenantId?: string; role?: TenantRole } | null;
    const tenant = body?.tenantId ? store.get(body.tenantId) : undefined;
    if (!tenant || !body?.role) {
      return problemError(400, 'Bad Request', 'Invalid demo session request', 'Unknown tenant or role.');
    }
    const email = `${body.role.toLowerCase()}@${tenant.slug.split('-')[0]}.demo`;
    const token = `preview.${tenant.id}|${body.role}|${email}`;
    return of(
      new HttpResponse({
        status: 200,
        body: {
          token,
          expiresAtUtc: new Date(Date.now() + 7200_000).toISOString(),
          user: {
            id: `usr-${body.role.toLowerCase()}`,
            email,
            fullName: `${tenant.name} ${body.role}`,
            role: body.role,
          },
          tenant: {
            id: tenant.id,
            name: tenant.name,
            slug: tenant.slug,
            planName: tenant.plan.name,
            industry: tenant.industry,
          },
        },
      })
    );
  }

  // Protected API routes — verify token & tenant header guard
  const claims = decodePreviewToken(req);
  if (!claims) {
    return problemError(401, 'Unauthorized', 'Authentication required', 'Missing or invalid bearer token.');
  }

  const headerTenantId = req.headers.get('X-Tenant-Id');
  if (headerTenantId && headerTenantId.toLowerCase() !== claims.tenantId.toLowerCase()) {
    return problemError(
      403,
      'Forbidden',
      'Cross-tenant access denied',
      'Requested tenant header does not match authenticated workspace claim.'
    );
  }

  const tenant = store.get(claims.tenantId);
  if (!tenant) {
    return problemError(404, 'Not Found', 'Workspace not found', 'Active tenant does not exist.');
  }

  // GET /api/tenants/current
  if (path === '/api/tenants/current' && req.method === 'GET') {
    const totalEvents = tenant.dailySeries.reduce((sum, d) => sum + d.eventCount, 0);
    const calc = computeBilling(totalEvents, tenant.plan);
    return of(
      new HttpResponse({
        status: 200,
        body: {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          industry: tenant.industry,
          plan: tenant.plan,
          stats: {
            activeSeats: tenant.members.length,
            currentMonthEvents: totalEvents,
            quotaUtilizationPercent: calc.utilization,
            projectedTotalCents: calc.totalCents,
            projectedOverageCents: calc.overageCents,
            openInvoicesCount: tenant.invoices.filter((i) => i.status === 'Open').length,
          },
        },
      })
    );
  }

  // GET /api/usage
  if (path === '/api/usage' && req.method === 'GET') {
    const totalEvents = tenant.dailySeries.reduce((sum, d) => sum + d.eventCount, 0);
    const calc = computeBilling(totalEvents, tenant.plan);
    return of(
      new HttpResponse({
        status: 200,
        body: {
          totalEvents,
          includedEvents: tenant.plan.includedEvents,
          overageEvents: calc.overageEvents,
          estimatedOverageCents: calc.overageCents,
          dailySeries: tenant.dailySeries.map((d) => ({ ...d })),
          recentEvents: tenant.usageEvents.map((e) => ({ ...e })),
        },
      })
    );
  }

  // POST /api/usage (Owner, Admin, Member)
  if (path === '/api/usage' && req.method === 'POST') {
    if (claims.role === 'Viewer') {
      return problemError(
        403,
        'Forbidden',
        'Insufficient role permissions',
        'Viewer role is read-only and cannot record metered usage events.'
      );
    }
    const body = req.body as { eventType?: string; quantity?: number; metadata?: string };
    const qty = Math.max(1, Number(body?.quantity ?? 0));
    const event: PreviewUsageEvent = {
      id: `u-${Date.now()}`,
      eventType: body?.eventType?.trim() || 'api.inference',
      quantity: qty,
      actorEmail: claims.email,
      metadata: body?.metadata?.trim() || null,
      recordedAtUtc: new Date().toISOString(),
    };
    tenant.usageEvents.unshift(event);
    const lastDay = tenant.dailySeries[tenant.dailySeries.length - 1];
    if (lastDay) {
      lastDay.eventCount += qty;
    }
    syncCurrentInvoice(tenant);
    tenant.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorEmail: claims.email,
      actorRole: claims.role,
      action: 'usage.recorded',
      resourceType: 'UsageEvent',
      resourceId: event.id,
      summary: `Recorded ${qty.toLocaleString()} ${event.eventType} events`,
      correlationId: `corr-${Math.random().toString(16).slice(2, 10)}`,
      createdAtUtc: new Date().toISOString(),
    });
    return of(new HttpResponse({ status: 201, body: event }));
  }

  // GET /api/invoices
  if (path === '/api/invoices' && req.method === 'GET') {
    syncCurrentInvoice(tenant);
    return of(new HttpResponse({ status: 200, body: tenant.invoices.map((i) => ({ ...i })) }));
  }

  // GET /api/members
  if (path === '/api/members' && req.method === 'GET') {
    return of(new HttpResponse({ status: 200, body: tenant.members.map((m) => ({ ...m })) }));
  }

  // POST /api/members (Owner, Admin)
  if (path === '/api/members' && req.method === 'POST') {
    if (claims.role !== 'Owner' && claims.role !== 'Admin') {
      return problemError(
        403,
        'Forbidden',
        'Insufficient role permissions',
        'Only Owner and Admin roles can invite workspace members.'
      );
    }
    const body = req.body as { fullName?: string; email?: string; role?: TenantRole };
    const member: PreviewMember = {
      id: `m-${Date.now()}`,
      fullName: body?.fullName?.trim() || 'New Member',
      email: body?.email?.trim() || 'member@demo.local',
      role: body?.role ?? 'Member',
      status: 'Invited',
      joinedAtUtc: new Date().toISOString(),
    };
    tenant.members.push(member);
    tenant.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorEmail: claims.email,
      actorRole: claims.role,
      action: 'member.invited',
      resourceType: 'UserMembership',
      resourceId: member.id,
      summary: `Invited ${member.email} as ${member.role}`,
      correlationId: `corr-${Math.random().toString(16).slice(2, 10)}`,
      createdAtUtc: new Date().toISOString(),
    });
    return of(new HttpResponse({ status: 201, body: member }));
  }

  // PATCH /api/members/:id/role (Owner, Admin)
  const roleMatch = path.match(/^\/api\/members\/([^/]+)\/role$/);
  if (roleMatch && req.method === 'PATCH') {
    if (claims.role !== 'Owner' && claims.role !== 'Admin') {
      return problemError(
        403,
        'Forbidden',
        'Insufficient role permissions',
        'Only Owner and Admin roles can modify member roles.'
      );
    }
    const memberId = decodeURIComponent(roleMatch[1]);
    const member = tenant.members.find((m) => m.id === memberId);
    if (!member) {
      return problemError(404, 'Not Found', 'Member not found', 'Member does not belong to this tenant.');
    }
    const body = req.body as { role?: TenantRole };
    const oldRole = member.role;
    member.role = body?.role ?? member.role;
    tenant.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorEmail: claims.email,
      actorRole: claims.role,
      action: 'member.role_updated',
      resourceType: 'UserMembership',
      resourceId: member.id,
      summary: `Updated ${member.email} role from ${oldRole} to ${member.role}`,
      correlationId: `corr-${Math.random().toString(16).slice(2, 10)}`,
      createdAtUtc: new Date().toISOString(),
    });
    return of(new HttpResponse({ status: 200, body: { ...member } }));
  }

  // GET /api/audit-logs
  if (path === '/api/audit-logs' && req.method === 'GET') {
    const actionFilter = req.params.get('action')?.trim();
    const search = req.params.get('search')?.trim().toLowerCase();
    let logs = tenant.auditLogs;
    if (actionFilter && actionFilter !== 'all') {
      logs = logs.filter((l) => l.action === actionFilter);
    }
    if (search) {
      logs = logs.filter(
        (l) =>
          l.summary.toLowerCase().includes(search) ||
          l.actorEmail.toLowerCase().includes(search) ||
          l.action.toLowerCase().includes(search) ||
          l.correlationId.toLowerCase().includes(search)
      );
    }
    return of(new HttpResponse({ status: 200, body: logs.map((l) => ({ ...l })) }));
  }

  // POST /api/webhooks/billing (Owner, Admin)
  if (path === '/api/webhooks/billing' && req.method === 'POST') {
    if (claims.role !== 'Owner' && claims.role !== 'Admin') {
      return problemError(
        403,
        'Forbidden',
        'Insufficient role permissions',
        'Only Owner and Admin roles can trigger billing webhooks.'
      );
    }
    const key = req.headers.get('Idempotency-Key')?.trim();
    if (!key) {
      return problemError(400, 'Bad Request', 'Missing Idempotency-Key', 'Idempotency-Key header is required.');
    }
    const existing = tenant.webhooks.get(key);
    if (existing) {
      return of(
        new HttpResponse({
          status: 200,
          body: { ...existing, deduplicated: true },
        })
      );
    }
    const body = req.body as { eventType?: string; invoiceNumber?: string; payloadNote?: string };
    const record = {
      id: `wh-${Date.now()}`,
      idempotencyKey: key,
      eventType: body?.eventType ?? 'invoice.paid',
      invoiceNumber: body?.invoiceNumber ?? null,
      payloadNote: body?.payloadNote ?? null,
      processedAtUtc: new Date().toISOString(),
    };
    tenant.webhooks.set(key, record);
    tenant.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorEmail: claims.email,
      actorRole: claims.role,
      action: 'webhook.processed',
      resourceType: 'ProcessedWebhook',
      resourceId: record.id,
      summary: `Processed ${record.eventType} webhook (key: ${key})`,
      correlationId: `corr-${Math.random().toString(16).slice(2, 10)}`,
      createdAtUtc: new Date().toISOString(),
    });
    return of(
      new HttpResponse({
        status: 201,
        body: { ...record, deduplicated: false },
      })
    );
  }

  return next(req);
};
