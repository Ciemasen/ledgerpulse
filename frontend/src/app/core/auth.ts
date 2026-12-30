import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  DEFAULT_DEMO_TENANT_ID,
  DemoSessionRequest,
  DemoSessionResponse,
  DemoTenant,
  TenantRole,
} from './models';

export function hasUsageWritePermission(role: TenantRole): boolean {
  return role === 'Owner' || role === 'Admin' || role === 'Member';
}

export function hasTeamManagePermission(role: TenantRole): boolean {
  return role === 'Owner' || role === 'Admin';
}

export function hasWebhookTriggerPermission(role: TenantRole): boolean {
  return role === 'Owner' || role === 'Admin';
}

interface RawDemoTenantsResponse {
  demoMode: boolean;
  tenants: DemoTenant[];
}

interface RawDemoSessionResponse {
  token?: string;
  accessToken?: string;
  expiresAtUtc: string;
  demoMode?: boolean;
  user?: { id: string; email: string; fullName: string; role: TenantRole };
  tenant?: { id: string; name: string; slug: string; planName: string; industry: string };
  tenantId?: string;
  tenantName?: string;
  role?: TenantRole;
  actorEmail?: string;
}

function normalizeSession(raw: RawDemoSessionResponse): DemoSessionResponse {
  return {
    accessToken: raw.token ?? raw.accessToken ?? '',
    expiresAtUtc: raw.expiresAtUtc,
    tenantId: raw.tenant?.id ?? raw.tenantId ?? DEFAULT_DEMO_TENANT_ID,
    tenantName: raw.tenant?.name ?? raw.tenantName ?? 'Northstar Logistics',
    role: raw.user?.role ?? raw.role ?? 'Owner',
    actorEmail: raw.user?.email ?? raw.actorEmail ?? 'owner@northstar.demo',
    demoMode: raw.demoMode ?? true,
  };
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);

  readonly tenants = signal<DemoTenant[]>([]);
  readonly session = signal<DemoSessionResponse | null>(null);
  readonly demoMode = signal<boolean>(true);
  readonly bootstrapping = signal<boolean>(false);
  readonly switching = signal<boolean>(false);
  readonly authError = signal<string | null>(null);
  readonly sessionVersion = signal<number>(0);

  readonly token = computed(() => this.session()?.accessToken ?? null);
  readonly currentTenantId = computed(
    () => this.session()?.tenantId ?? DEFAULT_DEMO_TENANT_ID
  );
  readonly currentTenantName = computed(
    () =>
      this.session()?.tenantName ??
      this.tenants().find((t) => t.id === this.currentTenantId())?.name ??
      'Northstar Logistics'
  );
  readonly currentRole = computed<TenantRole>(() => this.session()?.role ?? 'Owner');
  readonly actorEmail = computed(
    () => this.session()?.actorEmail ?? 'owner@northstar.demo'
  );

  readonly canRecordUsage = computed(() => hasUsageWritePermission(this.currentRole()));
  readonly canManageTeam = computed(() => hasTeamManagePermission(this.currentRole()));
  readonly canTriggerWebhooks = computed(() =>
    hasWebhookTriggerPermission(this.currentRole())
  );
  readonly isReadOnly = computed(() => this.currentRole() === 'Viewer');

  readonly otherTenant = computed<DemoTenant | null>(() => {
    const activeId = this.currentTenantId();
    return this.tenants().find((t) => t.id !== activeId) ?? null;
  });

  async bootstrap(): Promise<void> {
    if (this.session() || this.bootstrapping()) {
      return;
    }

    this.bootstrapping.set(true);
    this.authError.set(null);

    try {
      const rawTenants = await firstValueFrom(
        this.http.get<RawDemoTenantsResponse | DemoTenant[]>('/api/auth/demo-tenants')
      );
      const demoTenants = Array.isArray(rawTenants) ? rawTenants : rawTenants.tenants;
      if (!Array.isArray(rawTenants) && typeof rawTenants.demoMode === 'boolean') {
        this.demoMode.set(rawTenants.demoMode);
      }
      this.tenants.set(demoTenants);

      const defaultTenant =
        demoTenants.find((t) => t.id === DEFAULT_DEMO_TENANT_ID) ?? demoTenants[0];
      if (!defaultTenant) {
        throw new Error('No demo tenants returned by API.');
      }

      await this.createSession(defaultTenant.id, 'Owner');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach LedgerPulse API at /api/auth/demo-tenants.';
      this.authError.set(message);
    } finally {
      this.bootstrapping.set(false);
    }
  }

  async switchTenant(tenantId: string): Promise<void> {
    if (!tenantId || tenantId === this.currentTenantId()) {
      return;
    }
    await this.createSession(tenantId, this.currentRole());
  }

  async switchRole(role: TenantRole): Promise<void> {
    if (role === this.currentRole()) {
      return;
    }
    await this.createSession(this.currentTenantId(), role);
  }

  async createSession(tenantId: string, role: TenantRole): Promise<DemoSessionResponse> {
    this.switching.set(true);
    this.authError.set(null);

    try {
      const body: DemoSessionRequest = { tenantId, role };
      const raw = await firstValueFrom(
        this.http.post<RawDemoSessionResponse>('/api/auth/demo-session', body)
      );
      const response = normalizeSession(raw);
      this.session.set(response);
      if (typeof response.demoMode === 'boolean') {
        this.demoMode.set(response.demoMode);
      }
      this.sessionVersion.update((v) => v + 1);
      return response;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to create demo session.';
      this.authError.set(message);
      throw err;
    } finally {
      this.switching.set(false);
    }
  }

  setSessionForTest(session: DemoSessionResponse | null, tenants: DemoTenant[] = []): void {
    this.tenants.set(tenants);
    this.session.set(session);
    this.sessionVersion.update((v) => v + 1);
  }
}
