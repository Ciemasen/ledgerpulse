import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Auth,
  hasTeamManagePermission,
  hasUsageWritePermission,
  hasWebhookTriggerPermission,
} from './auth';
import { DEFAULT_DEMO_TENANT_ID, DemoTenant } from './models';

const MOCK_TENANTS: DemoTenant[] = [
  {
    id: DEFAULT_DEMO_TENANT_ID,
    name: 'Northstar Logistics',
    slug: 'northstar',
    industry: 'Logistics',
    planName: 'Growth',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'Harborview Health',
    slug: 'harborview',
    industry: 'Healthcare',
    planName: 'Enterprise',
  },
];

describe('Auth service and RBAC permissions', () => {
  let auth: Auth;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(Auth);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('enforces pure RBAC permission rules across all 4 roles', () => {
    expect(hasUsageWritePermission('Owner')).toBe(true);
    expect(hasUsageWritePermission('Admin')).toBe(true);
    expect(hasUsageWritePermission('Member')).toBe(true);
    expect(hasUsageWritePermission('Viewer')).toBe(false);

    expect(hasTeamManagePermission('Owner')).toBe(true);
    expect(hasTeamManagePermission('Admin')).toBe(true);
    expect(hasTeamManagePermission('Member')).toBe(false);
    expect(hasTeamManagePermission('Viewer')).toBe(false);

    expect(hasWebhookTriggerPermission('Owner')).toBe(true);
    expect(hasWebhookTriggerPermission('Admin')).toBe(true);
    expect(hasWebhookTriggerPermission('Member')).toBe(false);
    expect(hasWebhookTriggerPermission('Viewer')).toBe(false);
  });

  it('bootstraps demo tenants and signs into Northstar Logistics as Owner', async () => {
    const bootPromise = auth.bootstrap();

    const tenantsReq = httpMock.expectOne('/api/auth/demo-tenants');
    expect(tenantsReq.request.method).toBe('GET');
    tenantsReq.flush(MOCK_TENANTS);

    await Promise.resolve();

    const sessionReq = httpMock.expectOne('/api/auth/demo-session');
    expect(sessionReq.request.method).toBe('POST');
    expect(sessionReq.request.body).toEqual({
      tenantId: DEFAULT_DEMO_TENANT_ID,
      role: 'Owner',
    });
    sessionReq.flush({
      accessToken: 'jwt-northstar-owner',
      expiresAtUtc: '2026-12-31T00:00:00Z',
      tenantId: DEFAULT_DEMO_TENANT_ID,
      tenantName: 'Northstar Logistics',
      role: 'Owner',
      actorEmail: 'owner@northstar.demo',
      demoMode: true,
    });

    await bootPromise;

    expect(auth.token()).toBe('jwt-northstar-owner');
    expect(auth.currentTenantName()).toBe('Northstar Logistics');
    expect(auth.currentRole()).toBe('Owner');
    expect(auth.canManageTeam()).toBe(true);
    expect(auth.otherTenant()?.name).toBe('Harborview Health');
    expect(auth.sessionVersion()).toBe(1);
  });

  it('updates computed permission signals when switching to Viewer role', async () => {
    auth.setSessionForTest(
      {
        accessToken: 'jwt-owner',
        expiresAtUtc: '2026-12-31T00:00:00Z',
        tenantId: DEFAULT_DEMO_TENANT_ID,
        tenantName: 'Northstar Logistics',
        role: 'Owner',
        actorEmail: 'owner@northstar.demo',
      },
      MOCK_TENANTS
    );

    const switchPromise = auth.switchRole('Viewer');
    const req = httpMock.expectOne('/api/auth/demo-session');
    expect(req.request.body).toEqual({
      tenantId: DEFAULT_DEMO_TENANT_ID,
      role: 'Viewer',
    });
    req.flush({
      accessToken: 'jwt-viewer',
      expiresAtUtc: '2026-12-31T00:00:00Z',
      tenantId: DEFAULT_DEMO_TENANT_ID,
      tenantName: 'Northstar Logistics',
      role: 'Viewer',
      actorEmail: 'viewer@northstar.demo',
    });

    await switchPromise;

    expect(auth.isReadOnly()).toBe(true);
    expect(auth.canRecordUsage()).toBe(false);
    expect(auth.canManageTeam()).toBe(false);
    expect(auth.canTriggerWebhooks()).toBe(false);
  });
});
