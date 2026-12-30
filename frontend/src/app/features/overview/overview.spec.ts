import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Auth } from '../../core/auth';
import { DEFAULT_DEMO_TENANT_ID } from '../../core/models';
import { Overview } from './overview';

const MOCK_TENANT_OVERVIEW = {
  id: DEFAULT_DEMO_TENANT_ID,
  name: 'Northstar Logistics',
  slug: 'northstar-logistics',
  industry: 'Supply Chain & Freight',
  plan: {
    name: 'Growth',
    basePriceCents: 49900,
    includedEvents: 10000,
    overagePerThousandCents: 3000,
    seatLimit: 15,
  },
  stats: {
    activeSeats: 6,
    currentMonthEvents: 12000,
    quotaUtilizationPercent: 120,
    projectedTotalCents: 55900,
    projectedOverageCents: 6000,
    openInvoicesCount: 1,
  },
};

const MOCK_USAGE_RESPONSE = {
  totalEvents: 12000,
  includedEvents: 10000,
  overageEvents: 2000,
  estimatedOverageCents: 6000,
  dailySeries: [
    { date: '2026-12-29', eventCount: 420 },
    { date: '2026-12-30', eventCount: 580 },
  ],
  recentEvents: [],
};

describe('Overview dashboard component', () => {
  let httpMock: HttpTestingController;
  let auth: Auth;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Overview],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
    auth.setSessionForTest(
      {
        accessToken: 'jwt-token',
        expiresAtUtc: '2026-12-31T00:00:00Z',
        tenantId: DEFAULT_DEMO_TENANT_ID,
        tenantName: 'Northstar Logistics',
        role: 'Owner',
        actorEmail: 'owner@northstar.demo',
      },
      [
        {
          id: DEFAULT_DEMO_TENANT_ID,
          name: 'Northstar Logistics',
          slug: 'northstar-logistics',
          industry: 'Supply Chain & Freight',
          planName: 'Growth',
        },
        {
          id: '22222222-2222-2222-2222-222222222222',
          name: 'Harborview Health',
          slug: 'harborview-health',
          industry: 'Clinical Operations',
          planName: 'Enterprise',
        },
      ]
    );
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('renders KPI cards and overage status from /api/tenants/current + /api/usage', async () => {
    const fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();

    httpMock.expectOne('/api/tenants/current').flush(MOCK_TENANT_OVERVIEW);
    httpMock.expectOne('/api/usage?days=14').flush(MOCK_USAGE_RESPONSE);
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Workspace Overview');
    expect(text).toContain('$559.00');
    expect(text).toContain('12,000');
    expect(text).toContain('Overage Active');
    expect(fixture.componentInstance.quotaHealth()).toBe('overage');
  });

  it('runs live Cross-Tenant Guard proof and renders 403 ProblemDetails', async () => {
    const fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();

    httpMock.expectOne('/api/tenants/current').flush(MOCK_TENANT_OVERVIEW);
    httpMock.expectOne('/api/usage?days=14').flush(MOCK_USAGE_RESPONSE);
    await fixture.whenStable();
    fixture.detectChanges();

    const proofPromise = fixture.componentInstance.runCrossTenantProof();
    const tenantReq = httpMock.expectOne('/api/tenants/current');
    expect(tenantReq.request.headers.get('X-Tenant-Id')).toBe(
      '22222222-2222-2222-2222-222222222222'
    );
    tenantReq.flush(
      {
        title: 'Cross-tenant access denied',
        status: 403,
        detail: 'Requested tenant header does not match authenticated workspace claim.',
      },
      { status: 403, statusText: 'Forbidden' }
    );

    await proofPromise;
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Blocked · HTTP 403 Forbidden');
    expect(text).toContain('Cross-tenant access denied');
  });
});
