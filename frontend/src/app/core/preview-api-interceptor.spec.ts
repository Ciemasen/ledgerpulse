import { HttpClient, HttpErrorResponse, HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { previewApiInterceptor, resetPreviewStore } from './preview-api-interceptor';

const NORTHSTAR_ID = '11111111-1111-1111-1111-111111111111';
const HARBORVIEW_ID = '22222222-2222-2222-2222-222222222222';

describe('previewApiInterceptor (Cloudflare Pages Edge Preview)', () => {
  let http: HttpClient;

  beforeEach(() => {
    resetPreviewStore();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([previewApiInterceptor]))],
    });
    http = TestBed.inject(HttpClient);
  });

  async function issueToken(tenantId: string, role: string): Promise<string> {
    const res = await firstValueFrom(
      http.post<{ token: string }>('/api/auth/demo-session', { tenantId, role })
    );
    return res.token;
  }

  it('rejects cross-tenant X-Tenant-Id header with 403 ProblemDetails', async () => {
    const token = await issueToken(NORTHSTAR_ID, 'Owner');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'X-Tenant-Id': HARBORVIEW_ID,
    });

    await expect(
      firstValueFrom(http.get('/api/tenants/current', { headers }))
    ).rejects.toMatchObject({
      status: 403,
      error: { title: 'Cross-tenant access denied' },
    } satisfies Partial<HttpErrorResponse>);
  });

  it('enforces Viewer RBAC read-only restriction on POST /api/usage', async () => {
    const token = await issueToken(NORTHSTAR_ID, 'Viewer');
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    await expect(
      firstValueFrom(
        http.post('/api/usage', { eventType: 'api.inference', quantity: 500 }, { headers })
      )
    ).rejects.toMatchObject({ status: 403 });
  });

  it('records usage, updates projected invoice overage, and appends audit log', async () => {
    const token = await issueToken(NORTHSTAR_ID, 'Owner');
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    await firstValueFrom(
      http.post('/api/usage', { eventType: 'workflow.run', quantity: 2500 }, { headers })
    );

    const overview = await firstValueFrom(
      http.get<{ stats: { currentMonthEvents: number; projectedOverageCents: number } }>(
        '/api/tenants/current',
        { headers }
      )
    );
    expect(overview.stats.currentMonthEvents).toBe(11150);
    expect(overview.stats.projectedOverageCents).toBeGreaterThan(0);

    const logs = await firstValueFrom(
      http.get<{ action: string }[]>('/api/audit-logs', { headers })
    );
    expect(logs[0].action).toBe('usage.recorded');
  });

  it('deduplicates replayed billing webhooks by Idempotency-Key', async () => {
    const token = await issueToken(NORTHSTAR_ID, 'Owner');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Idempotency-Key': 'evt_preview_001',
    });

    const first = await firstValueFrom(
      http.post<{ deduplicated: boolean }>(
        '/api/webhooks/billing',
        { eventType: 'invoice.paid' },
        { headers, observe: 'response' }
      )
    );
    expect(first.status).toBe(201);
    expect(first.body?.deduplicated).toBe(false);

    const second = await firstValueFrom(
      http.post<{ deduplicated: boolean }>(
        '/api/webhooks/billing',
        { eventType: 'invoice.paid' },
        { headers, observe: 'response' }
      )
    );
    expect(second.status).toBe(200);
    expect(second.body?.deduplicated).toBe(true);
  });
});
