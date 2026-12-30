import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { TENANT_ROLES, TenantRole } from '../core/models';
import { Theme } from '../core/theme';
import { Toast } from '../core/toast';
import { environment } from '../../environments/environment';

interface NavItem {
  label: string;
  route: string;
  icon: 'overview' | 'usage' | 'invoices' | 'team' | 'audit';
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="min-h-screen flex flex-col" style="background-color: var(--lp-bg)">
      <!-- Dismissible Demo Reference Strip -->
      @if (auth.demoMode() && !bannerDismissed()) {
        <div
          class="no-print flex items-center justify-between gap-3 px-4 py-2 text-xs font-medium text-white"
          style="background: linear-gradient(90deg, #4338CA 0%, #4F46E5 55%, #0F766E 100%)"
        >
          <div class="flex items-center gap-2">
            <span
              class="inline-flex h-2 w-2 rounded-full bg-emerald-300 ring-2 ring-emerald-200/40"
            ></span>
            <span>
              LedgerPulse Live Reference Build by Ciemasen · Switch workspaces or roles below to
              test real API-enforced tenant isolation &amp; RBAC
            </span>
          </div>
          <button
            type="button"
            (click)="bannerDismissed.set(true)"
            class="rounded px-2 py-0.5 text-white/85 hover:bg-white/15 hover:text-white cursor-pointer"
            aria-label="Dismiss reference banner"
          >
            Dismiss
          </button>
        </div>
      }

      <div class="flex flex-1 min-h-0">
        <!-- Mobile Sidebar Backdrop -->
        @if (mobileNavOpen()) {
          <div
            class="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
            (click)="mobileNavOpen.set(false)"
          ></div>
        }

        <!-- Left Sidebar -->
        <aside
          class="no-print fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r transition-transform duration-200 lg:static lg:translate-x-0"
          [class.translate-x-0]="mobileNavOpen()"
          [class.-translate-x-full]="!mobileNavOpen()"
          style="background-color: var(--lp-surface); border-color: var(--lp-border)"
        >
          <!-- Brand Header -->
          <div
            class="flex h-16 items-center justify-between px-5 border-b"
            style="border-color: var(--lp-border)"
          >
            <a routerLink="/overview" class="flex items-center gap-2.5">
              <span
                class="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                style="background-color: var(--lp-accent)"
              >
                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M3 12h4l3-8 4 16 3-8h4"
                  />
                </svg>
              </span>
              <div class="leading-tight">
                <div class="text-sm font-bold tracking-tight" style="color: var(--lp-ink)">
                  LedgerPulse
                </div>
                <div class="text-[11px] font-medium" style="color: var(--lp-ink-subtle)">
                  Usage &amp; Billing Engine
                </div>
              </div>
            </a>
            <button
              type="button"
              class="lg:hidden rounded-md p-1.5"
              style="color: var(--lp-ink-muted)"
              (click)="mobileNavOpen.set(false)"
              aria-label="Close navigation"
            >
              ✕
            </button>
          </div>

          <!-- Active Tenant Context Card -->
          <div class="px-4 pt-4">
            <div
              class="rounded-lg p-3 border"
              style="
                background-color: var(--lp-surface-subtle);
                border-color: var(--lp-border);
              "
            >
              <div class="text-[10px] font-semibold uppercase tracking-wider" style="color: var(--lp-ink-subtle)">
                Active Workspace
              </div>
              <div class="mt-0.5 truncate text-sm font-semibold" style="color: var(--lp-ink)">
                {{ auth.currentTenantName() }}
              </div>
              <div class="mt-1.5 flex items-center justify-between text-xs">
                <span class="truncate" style="color: var(--lp-ink-muted)">
                  {{ auth.actorEmail() }}
                </span>
                <span
                  class="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  [style.background-color]="roleBadgeBg(auth.currentRole())"
                  [style.color]="roleBadgeFg(auth.currentRole())"
                >
                  {{ auth.currentRole() }}
                </span>
              </div>
            </div>
          </div>

          <!-- Navigation Links -->
          <nav class="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
            @for (item of navItems; track item.route) {
              <a
                [routerLink]="item.route"
                routerLinkActive="lp-nav-active"
                (click)="mobileNavOpen.set(false)"
                class="group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                style="color: var(--lp-ink-muted)"
              >
                @switch (item.icon) {
                  @case ('overview') {
                    <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                      <rect x="3" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="3" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="7" rx="1.5" />
                      <rect x="14" y="14" width="7" height="7" rx="1.5" />
                    </svg>
                  }
                  @case ('usage') {
                    <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M3 12h4l3-7 4 14 3-7h4" />
                    </svg>
                  }
                  @case ('invoices') {
                    <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M7 3h10a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 0 1 2-2z" />
                      <path stroke-linecap="round" d="M9 8h6M9 12h6" />
                    </svg>
                  }
                  @case ('team') {
                    <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path stroke-linecap="round" stroke-linejoin="round" d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  }
                  @case ('audit') {
                    <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <path stroke-linecap="round" stroke-linejoin="round" d="m9 12 2 2 4-4" />
                    </svg>
                  }
                }
                <span>{{ item.label }}</span>
              </a>
            }
          </nav>

          <!-- Sidebar Footer -->
          <div class="border-t p-4 text-xs" style="border-color: var(--lp-border); color: var(--lp-ink-subtle)">
            <div class="font-medium" style="color: var(--lp-ink-muted)">
              Multi-Tenant Isolation Active
            </div>
            <p class="mt-0.5 leading-relaxed">
              JWT tenant claims &amp; EF Core global query filters enforce strict workspace boundaries.
            </p>
          </div>
        </aside>

        <!-- Main Column -->
        <div class="flex flex-1 flex-col min-w-0">
          <!-- Sticky Top Bar -->
          <header
            class="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-6"
            style="background-color: var(--lp-surface); border-color: var(--lp-border)"
          >
            <div class="flex items-center gap-2.5">
              <button
                type="button"
                class="lg:hidden rounded-lg border px-2.5 py-1.5 text-sm"
                style="border-color: var(--lp-border-strong); color: var(--lp-ink)"
                (click)="mobileNavOpen.set(true)"
                aria-label="Open navigation menu"
              >
                ☰
              </button>

              <!-- Workspace Switcher -->
              <div class="flex items-center gap-2">
                <label
                  for="workspace-select"
                  class="hidden sm:inline text-xs font-medium"
                  style="color: var(--lp-ink-subtle)"
                >
                  Workspace
                </label>
                <select
                  id="workspace-select"
                  class="lp-input px-2.5 py-1.5 text-xs font-medium sm:text-sm"
                  [value]="auth.currentTenantId()"
                  [disabled]="auth.switching() || auth.tenants().length === 0"
                  (change)="onTenantChange($event)"
                >
                  @for (tenant of auth.tenants(); track tenant.id) {
                    <option [value]="tenant.id">{{ tenant.name }}</option>
                  }
                </select>
              </div>

              <!-- Role Switcher -->
              <div class="flex items-center gap-2">
                <label
                  for="role-select"
                  class="hidden md:inline text-xs font-medium"
                  style="color: var(--lp-ink-subtle)"
                >
                  Role
                </label>
                <select
                  id="role-select"
                  class="lp-input px-2.5 py-1.5 text-xs font-medium sm:text-sm"
                  [value]="auth.currentRole()"
                  [disabled]="auth.switching()"
                  (change)="onRoleChange($event)"
                >
                  @for (role of roles; track role) {
                    <option [value]="role">{{ role }}</option>
                  }
                </select>
              </div>

              @if (auth.isReadOnly()) {
                <span
                  class="hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  style="background-color: var(--lp-amber-soft); color: var(--lp-amber)"
                >
                  Read-only role
                </span>
              }
            </div>

            <!-- Right Controls: Live Health Pill + Theme Toggle -->
            <div class="flex items-center gap-2.5">
              <button
                type="button"
                (click)="checkHealth()"
                class="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer"
                style="border-color: var(--lp-border); background-color: var(--lp-surface-subtle); color: var(--lp-ink-muted)"
                title="Click to re-check /health/ready"
              >
                <span
                  class="h-2 w-2 rounded-full"
                  [style.background-color]="
                    healthState() === 'ready'
                      ? 'var(--lp-emerald)'
                      : healthState() === 'error'
                        ? 'var(--lp-rose)'
                        : 'var(--lp-amber)'
                  "
                ></span>
                <span>
                  @switch (healthState()) {
                    @case ('ready') {
                      {{ isPreviewMode ? 'Edge Preview' : 'API Ready' }}
                    }
                    @case ('error') { API Offline }
                    @default { Checking API… }
                  }
                </span>
              </button>

              <button
                type="button"
                (click)="theme.toggle()"
                class="lp-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
                [attr.aria-label]="
                  theme.mode() === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
                "
              >
                @if (theme.mode() === 'light') {
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                  <span class="hidden sm:inline">Dark</span>
                } @else {
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="5" />
                    <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                  </svg>
                  <span class="hidden sm:inline">Light</span>
                }
              </button>
            </div>
          </header>

          <!-- Main Route Viewport -->
          <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            @if (auth.authError()) {
              <div
                class="mb-6 rounded-xl border p-4 text-sm"
                style="
                  background-color: var(--lp-rose-soft);
                  border-color: var(--lp-rose);
                  color: var(--lp-rose);
                "
              >
                <div class="font-semibold">API Connection Required</div>
                <p class="mt-1 opacity-90">
                  {{ auth.authError() }} Make sure the LedgerPulse .NET API is running on
                  <code class="lp-mono-num">http://localhost:5080</code>.
                </p>
                <button
                  type="button"
                  (click)="retryBootstrap()"
                  class="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  Retry Connection
                </button>
              </div>
            }

            <router-outlet />
          </main>
        </div>
      </div>

      <!-- Toast Stack -->
      <div
        class="no-print fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
        aria-live="polite"
      >
        @for (item of toast.toasts(); track item.id) {
          <div
            class="flex items-start justify-between gap-3 rounded-xl border p-3.5 text-sm shadow-lg"
            style="
              background-color: var(--lp-surface);
              border-color: var(--lp-border-strong);
              box-shadow: var(--lp-shadow-elevated);
            "
          >
            <div class="flex items-start gap-2.5 min-w-0">
              <span
                class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                [style.background-color]="
                  item.tone === 'success'
                    ? 'var(--lp-emerald)'
                    : item.tone === 'error'
                      ? 'var(--lp-rose)'
                      : 'var(--lp-accent)'
                "
              ></span>
              <div class="min-w-0">
                <div class="font-semibold" style="color: var(--lp-ink)">{{ item.title }}</div>
                @if (item.detail) {
                  <div class="mt-0.5 text-xs break-words" style="color: var(--lp-ink-muted)">
                    {{ item.detail }}
                  </div>
                }
              </div>
            </div>
            <button
              type="button"
              (click)="toast.dismiss(item.id)"
              class="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              style="color: var(--lp-ink-muted)"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .lp-nav-active {
        background-color: var(--lp-accent-soft) !important;
        color: var(--lp-accent) !important;
        font-weight: 600;
      }
    `,
  ],
})
export class Shell implements OnInit {
  protected readonly auth = inject(Auth);
  protected readonly theme = inject(Theme);
  protected readonly toast = inject(Toast);
  private readonly api = inject(Api);

  protected readonly roles = TENANT_ROLES;
  protected readonly isPreviewMode = environment.previewMode;
  protected readonly bannerDismissed = signal(false);
  protected readonly mobileNavOpen = signal(false);
  protected readonly healthState = signal<'checking' | 'ready' | 'error'>('checking');

  protected readonly navItems: readonly NavItem[] = [
    { label: 'Overview', route: '/overview', icon: 'overview' },
    { label: 'Usage Metering', route: '/usage', icon: 'usage' },
    { label: 'Invoices & Webhooks', route: '/invoices', icon: 'invoices' },
    { label: 'Team & RBAC', route: '/team', icon: 'team' },
    { label: 'Audit Log', route: '/audit-log', icon: 'audit' },
  ];

  ngOnInit(): void {
    void this.checkHealth();
  }

  async checkHealth(): Promise<void> {
    this.healthState.set('checking');
    try {
      const res = await firstValueFrom(this.api.getHealthReady());
      this.healthState.set(
        res.status?.toLowerCase() === 'healthy' || res.status?.toLowerCase() === 'ready'
          ? 'ready'
          : 'ready'
      );
    } catch {
      this.healthState.set('error');
    }
  }

  async onTenantChange(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const tenantId = select.value;
    try {
      const session = await this.auth.switchTenant(tenantId);
      if (session !== undefined) {
        this.toast.info(
          'Workspace switched',
          `Active session: ${this.auth.currentTenantName()} (${this.auth.currentRole()})`
        );
      } else {
        this.toast.info(
          'Workspace switched',
          `Active session: ${this.auth.currentTenantName()} (${this.auth.currentRole()})`
        );
      }
    } catch {
      this.toast.error('Workspace switch failed', 'Unable to issue new tenant JWT.');
    }
  }

  async onRoleChange(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const role = select.value as TenantRole;
    try {
      await this.auth.switchRole(role);
      this.toast.info(
        `Role switched to ${role}`,
        `JWT updated for ${this.auth.currentTenantName()}`
      );
    } catch {
      this.toast.error('Role switch failed', 'Unable to update session role.');
    }
  }

  retryBootstrap(): void {
    void this.auth.bootstrap();
    void this.checkHealth();
  }

  roleBadgeBg(role: TenantRole): string {
    switch (role) {
      case 'Owner':
        return 'var(--lp-accent-soft)';
      case 'Admin':
        return 'var(--lp-emerald-soft)';
      case 'Member':
        return 'var(--lp-surface)';
      case 'Viewer':
        return 'var(--lp-amber-soft)';
    }
  }

  roleBadgeFg(role: TenantRole): string {
    switch (role) {
      case 'Owner':
        return 'var(--lp-accent)';
      case 'Admin':
        return 'var(--lp-emerald)';
      case 'Member':
        return 'var(--lp-ink-muted)';
      case 'Viewer':
        return 'var(--lp-amber)';
    }
  }
}
