import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Auth } from './auth';
import { authInterceptor } from './auth-interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: Auth;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('attaches Authorization Bearer header to protected /api/ requests', () => {
    auth.setSessionForTest({
      accessToken: 'test-jwt-123',
      expiresAtUtc: '2026-12-31T00:00:00Z',
      tenantId: '11111111-1111-1111-1111-111111111111',
      tenantName: 'Northstar Logistics',
      role: 'Owner',
      actorEmail: 'owner@northstar.demo',
    });

    http.get('/api/dashboard').subscribe();

    const req = httpMock.expectOne('/api/dashboard');
    expect(req.request.headers.get('Authorization')).toBe('Bearer test-jwt-123');
    req.flush({});
  });

  it('does not attach Authorization header to public demo-session endpoints', () => {
    auth.setSessionForTest({
      accessToken: 'test-jwt-123',
      expiresAtUtc: '2026-12-31T00:00:00Z',
      tenantId: '11111111-1111-1111-1111-111111111111',
      tenantName: 'Northstar Logistics',
      role: 'Owner',
      actorEmail: 'owner@northstar.demo',
    });

    http.post('/api/auth/demo-session', { tenantId: '1', role: 'Owner' }).subscribe();

    const req = httpMock.expectOne('/api/auth/demo-session');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('does not attach Authorization header to non-API health probes', () => {
    auth.setSessionForTest({
      accessToken: 'test-jwt-123',
      expiresAtUtc: '2026-12-31T00:00:00Z',
      tenantId: '11111111-1111-1111-1111-111111111111',
      tenantName: 'Northstar Logistics',
      role: 'Owner',
      actorEmail: 'owner@northstar.demo',
    });

    http.get('/health/ready').subscribe();

    const req = httpMock.expectOne('/health/ready');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ status: 'Healthy' });
  });
});
