export type TenantRole = 'Owner' | 'Admin' | 'Member' | 'Viewer';

export const TENANT_ROLES: readonly TenantRole[] = ['Owner', 'Admin', 'Member', 'Viewer'];

export const DEFAULT_DEMO_TENANT_ID = '11111111-1111-1111-1111-111111111111';

export interface DemoTenant {
  id: string;
  name: string;
  slug: string;
  industry: string;
  planName: string;
  basePriceCents?: number;
  includedEvents?: number;
}

export interface DemoSessionRequest {
  tenantId: string;
  role: TenantRole;
  actorEmail?: string;
}

export interface DemoSessionResponse {
  accessToken: string;
  expiresAtUtc: string;
  tenantId: string;
  tenantName: string;
  role: TenantRole;
  actorEmail: string;
  demoMode?: boolean;
}

export interface PlanSummary {
  name: string;
  basePriceCents: number;
  includedEvents: number;
  overagePerThousandCents: number;
  seatLimit: number;
}

export interface TenantCurrentResponse {
  id: string;
  name: string;
  slug: string;
  industry: string;
  plan: PlanSummary;
  demoMode?: boolean;
}

export interface DailyUsagePoint {
  date: string;
  events: number;
}

export interface DashboardSummary {
  tenantId: string;
  tenantName: string;
  planName: string;
  basePriceCents: number;
  projectedTotalCents: number;
  overageAmountCents: number;
  meteredEvents: number;
  includedEvents: number;
  overageEvents: number;
  overagePerThousandCents: number;
  activeSeats: number;
  seatLimit: number;
  openInvoicesCount: number;
  openInvoicesTotalCents: number;
  dailyUsage: DailyUsagePoint[];
  demoMode?: boolean;
}

export interface UsageEventItem {
  id: string;
  tenantId?: string;
  eventType: string;
  quantity: number;
  actorEmail: string;
  metadata?: string | null;
  recordedAtUtc: string;
}

export interface RecordUsageRequest {
  eventType: string;
  quantity: number;
  metadata?: string;
}

export interface UsageListResponse {
  items: UsageEventItem[];
  totalEvents: number;
  includedEvents: number;
  overageEvents: number;
  projectedTotalCents: number;
  dailyUsage?: DailyUsagePoint[];
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
}

export interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  billingPeriod: string;
  status: 'Paid' | 'Open' | 'Draft' | string;
  baseAmountCents: number;
  meteredEvents: number;
  includedEvents: number;
  overageEvents: number;
  overageAmountCents: number;
  totalAmountCents: number;
  issuedAtUtc: string;
  dueAtUtc: string;
  lineItems: InvoiceLineItem[];
}

export interface WebhookTestRequest {
  eventType: string;
  invoiceNumber?: string;
  payloadNote?: string;
}

export interface WebhookTestResponse {
  status: 'Processed' | 'Deduplicated' | string;
  deduplicated: boolean;
  idempotencyKey: string;
  eventType: string;
  invoiceNumber?: string | null;
  processedAtUtc: string;
  message?: string;
}

export interface TeamMember {
  id: string;
  fullName: string;
  email: string;
  role: TenantRole;
  status: string;
  joinedAtUtc: string;
}

export interface InviteMemberRequest {
  fullName: string;
  email: string;
  role: TenantRole;
}

export interface AuditLogItem {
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

export interface HealthReadyResponse {
  status: string;
  database?: string;
  timestampUtc?: string;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  traceId?: string;
}

export interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}
