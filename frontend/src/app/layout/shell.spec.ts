import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Auth } from '../core/auth';
import { DEFAULT_DEMO_TENANT_ID } from '../core/models';
import { Theme } from '../core/theme';
import { Shell } from './shell';

describe('Shell layout component', () => {
  let httpMock: HttpTestingController;
  let auth: Auth;
  let theme: Theme;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Shell],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
    theme = TestBed.inject(Theme);
    theme.setMode('light');
    auth.setSessionForTest(
      {
        accessToken: 'jwt-shell',
        expiresAtUtc: '2026-12-31T00:00:00Z',
        tenantId: DEFAULT_DEMO_TENANT_ID,
        tenantName: 'Northstar Logistics',
        role: 'Owner',
        actorEmail: 'owner@northstar.demo',
        demoMode: true,
      },
      [
        {
          id: DEFAULT_DEMO_TENANT_ID,
          name: 'Northstar Logistics',
          slug: 'northstar',
          industry: 'Logistics',
          planName: 'Growth',
        },
      ]
    );
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('renders demo reference banner, 5 navigation links, and polls /health/ready', async () => {
    const fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();

    const healthReq = httpMock.expectOne('/health/ready');
    healthReq.flush({ status: 'Healthy' });
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('LedgerPulse Live Reference Build by Ciemasen');
    expect(text).toContain('Overview');
    expect(text).toContain('Usage Metering');
    expect(text).toContain('Invoices & Webhooks');
    expect(text).toContain('Team & RBAC');
    expect(text).toContain('Audit Log');
    expect(text).toContain('API Ready');
  });

  it('toggles cleanly between light and dark themes', async () => {
    const fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();
    httpMock.expectOne('/health/ready').flush({ status: 'Healthy' });
    await fixture.whenStable();

    expect(theme.mode()).toBe('light');
    theme.toggle();
    fixture.detectChanges();
    expect(theme.mode()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
