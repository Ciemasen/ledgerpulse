import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import { formatShortDate } from '../../core/format';
import { ProblemDetails, TENANT_ROLES, TeamMember, TenantRole } from '../../core/models';
import { Toast } from '../../core/toast';

@Component({
  selector: 'app-team',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight" style="color: var(--lp-ink)">
            Team &amp; Role-Based Access Control
          </h1>
          <p class="mt-1 text-sm" style="color: var(--lp-ink-muted)">
            Manage workspace seats and verify live RBAC authorization for
            <strong style="color: var(--lp-ink)">{{ auth.currentTenantName() }}</strong>.
          </p>
        </div>

        <button
          type="button"
          (click)="inviteModalOpen.set(true)"
          class="px-4 py-2 text-sm font-semibold rounded-lg cursor-pointer"
          [class.lp-btn-primary]="auth.canManageTeam()"
          [style.background-color]="!auth.canManageTeam() ? 'var(--lp-amber-soft)' : null"
          [style.color]="!auth.canManageTeam() ? 'var(--lp-amber)' : null"
          [style.border]="!auth.canManageTeam() ? '1px solid var(--lp-amber)' : null"
        >
          {{ auth.canManageTeam() ? '+ Invite Member' : 'Test RBAC Invite (Expect 403)' }}
        </button>
      </div>

      @if (!auth.canManageTeam()) {
        <div
          class="rounded-xl border p-4 text-sm"
          style="
            background-color: var(--lp-amber-soft);
            border-color: var(--lp-amber);
            color: var(--lp-amber);
          "
        >
          <div class="font-semibold">
            Viewing as {{ auth.currentRole() }} — Team management requires Owner or Admin
          </div>
          <p class="mt-1 text-xs opacity-90">
            Role dropdowns are disabled in the UI for read-safety. You can still click
            <strong>Test RBAC Invite</strong> above to verify that
            <code class="lp-mono-num">POST /api/members</code> enforces HTTP 403 on the server.
          </p>
        </div>
      }

      @if (rbacError()) {
        <div
          class="rounded-xl border p-4 text-sm"
          style="
            background-color: var(--lp-rose-soft);
            border-color: var(--lp-rose);
            color: var(--lp-rose);
          "
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold">API Enforced HTTP 403 Forbidden</span>
            <button
              type="button"
              (click)="rbacError.set(null)"
              class="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <p class="mt-1 text-xs">{{ rbacError() }}</p>
        </div>
      }

      <!-- Member Directory Table -->
      <section class="lp-card p-5">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-base font-semibold" style="color: var(--lp-ink)">
            Workspace Directory
          </h2>
          <span class="lp-mono-num text-xs" style="color: var(--lp-ink-subtle)">
            {{ members().length }} active seats
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm border-collapse">
            <thead>
              <tr
                class="border-b text-[11px] font-semibold uppercase tracking-wider"
                style="border-color: var(--lp-border); color: var(--lp-ink-subtle)"
              >
                <th class="py-2.5 pr-4">Member</th>
                <th class="py-2.5 pr-4">Email</th>
                <th class="py-2.5 pr-4">Status</th>
                <th class="py-2.5 pr-4">Joined</th>
                <th class="py-2.5 text-right">Role</th>
              </tr>
            </thead>
            <tbody class="divide-y" style="border-color: var(--lp-border)">
              @if (loading() && members().length === 0) {
                <tr>
                  <td colspan="5" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                    Loading team directory…
                  </td>
                </tr>
              } @else if (members().length === 0) {
                <tr>
                  <td colspan="5" class="py-8 text-center text-xs" style="color: var(--lp-ink-subtle)">
                    No team members found in this workspace.
                  </td>
                </tr>
              } @else {
                @for (member of members(); track member.id) {
                  <tr class="hover:bg-slate-500/5 transition-colors">
                    <td class="py-3.5 pr-4 font-medium" style="color: var(--lp-ink)">
                      {{ member.fullName }}
                    </td>
                    <td class="lp-mono-num py-3.5 pr-4 text-xs" style="color: var(--lp-ink-muted)">
                      {{ member.email }}
                    </td>
                    <td class="py-3.5 pr-4">
                      <span
                        class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style="background-color: var(--lp-emerald-soft); color: var(--lp-emerald)"
                      >
                        {{ member.status }}
                      </span>
                    </td>
                    <td class="lp-mono-num py-3.5 pr-4 text-xs" style="color: var(--lp-ink-subtle)">
                      {{ formatShortDate(member.joinedAtUtc) }}
                    </td>
                    <td class="py-3.5 text-right">
                      <select
                        [attr.aria-label]="'Role for ' + member.fullName"
                        class="lp-input px-2.5 py-1 text-xs font-medium"
                        [value]="member.role"
                        [disabled]="!auth.canManageTeam() || updatingId() === member.id"
                        (change)="changeRole(member, $event)"
                      >
                        @for (role of roles; track role) {
                          <option [value]="role">{{ role }}</option>
                        }
                      </select>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Invite Member Modal -->
      @if (inviteModalOpen()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          (click)="inviteModalOpen.set(false)"
        >
          <div
            class="lp-card w-full max-w-md p-6"
            (click)="$event.stopPropagation()"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-modal-title"
          >
            <div class="flex items-center justify-between">
              <h2 id="invite-modal-title" class="text-lg font-semibold" style="color: var(--lp-ink)">
                Invite Team Member
              </h2>
              <button
                type="button"
                (click)="inviteModalOpen.set(false)"
                class="text-sm cursor-pointer"
                style="color: var(--lp-ink-muted)"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>
            <p class="mt-1 text-xs" style="color: var(--lp-ink-muted)">
              Adds a new seat to {{ auth.currentTenantName() }} and logs an audit entry.
            </p>

            <form class="mt-4 space-y-4" (ngSubmit)="submitInvite()">
              <div>
                <label
                  for="invite-name"
                  class="block text-xs font-medium mb-1.5"
                  style="color: var(--lp-ink-muted)"
                >
                  Full Name
                </label>
                <input
                  id="invite-name"
                  type="text"
                  name="fullName"
                  required
                  placeholder="Elena Rostova"
                  class="lp-input w-full px-3 py-2 text-sm"
                  [ngModel]="inviteName()"
                  (ngModelChange)="inviteName.set($event)"
                />
              </div>

              <div>
                <label
                  for="invite-email"
                  class="block text-xs font-medium mb-1.5"
                  style="color: var(--lp-ink-muted)"
                >
                  Work Email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  name="email"
                  required
                  placeholder="elena@company.io"
                  class="lp-input w-full px-3 py-2 text-sm"
                  [ngModel]="inviteEmail()"
                  (ngModelChange)="inviteEmail.set($event)"
                />
              </div>

              <div>
                <label
                  for="invite-role"
                  class="block text-xs font-medium mb-1.5"
                  style="color: var(--lp-ink-muted)"
                >
                  Assigned Role
                </label>
                <select
                  id="invite-role"
                  name="role"
                  class="lp-input w-full px-3 py-2 text-sm"
                  [ngModel]="inviteRole()"
                  (ngModelChange)="inviteRole.set($event)"
                >
                  @for (role of roles; track role) {
                    <option [value]="role">{{ role }}</option>
                  }
                </select>
              </div>

              <div class="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="inviteModalOpen.set(false)"
                  class="lp-btn-secondary px-4 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="inviting() || !inviteName().trim() || !inviteEmail().trim()"
                  class="lp-btn-primary px-4 py-2 text-xs cursor-pointer"
                >
                  {{ inviting() ? 'Sending invite…' : 'Send Invite' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class Team {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  protected readonly roles = TENANT_ROLES;
  protected readonly formatShortDate = formatShortDate;

  readonly members = signal<TeamMember[]>([]);
  readonly loading = signal<boolean>(false);
  readonly updatingId = signal<string | null>(null);
  readonly inviteModalOpen = signal<boolean>(false);
  readonly inviting = signal<boolean>(false);
  readonly rbacError = signal<string | null>(null);

  readonly inviteName = signal<string>('');
  readonly inviteEmail = signal<string>('');
  readonly inviteRole = signal<TenantRole>('Member');

  constructor() {
    effect(() => {
      const version = this.auth.sessionVersion();
      if (version > 0 && this.auth.token()) {
        this.rbacError.set(null);
        void this.loadMembers();
      }
    });
  }

  async loadMembers(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await firstValueFrom(this.api.getMembers());
      this.members.set(list);
    } catch {
      this.toast.error('Failed to load team', 'Could not fetch /api/members.');
    } finally {
      this.loading.set(false);
    }
  }

  async changeRole(member: TeamMember, event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const nextRole = select.value as TenantRole;
    if (nextRole === member.role) {
      return;
    }

    this.updatingId.set(member.id);
    this.rbacError.set(null);
    try {
      const updated = await firstValueFrom(this.api.updateMemberRole(member.id, nextRole));
      this.members.update((list) =>
        list.map((item) => (item.id === updated.id ? updated : item))
      );
      this.toast.success('Role updated', `${updated.fullName} is now ${updated.role}.`);
    } catch (err) {
      select.value = member.role;
      if (err instanceof HttpErrorResponse && err.status === 403) {
        const detail =
          (err.error as ProblemDetails | null)?.detail ??
          'Only Owner or Admin can modify member roles.';
        this.rbacError.set(detail);
        this.toast.error('403 Forbidden (RBAC Enforced)', detail);
      } else {
        this.toast.error('Role update failed', 'Unable to update member role.');
      }
    } finally {
      this.updatingId.set(null);
    }
  }

  async submitInvite(): Promise<void> {
    const fullName = this.inviteName().trim();
    const email = this.inviteEmail().trim();
    if (!fullName || !email) {
      return;
    }

    this.inviting.set(true);
    this.rbacError.set(null);
    try {
      const created = await firstValueFrom(
        this.api.inviteMember({
          fullName,
          email,
          role: this.inviteRole(),
        })
      );
      this.members.update((list) => [created, ...list]);
      this.inviteName.set('');
      this.inviteEmail.set('');
      this.inviteRole.set('Member');
      this.inviteModalOpen.set(false);
      this.toast.success('Member invited', `${created.fullName} joined as ${created.role}.`);
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) {
        const detail =
          (err.error as ProblemDetails | null)?.detail ??
          'Your current role cannot invite new workspace members.';
        this.rbacError.set(detail);
        this.inviteModalOpen.set(false);
        this.toast.error('403 Forbidden (RBAC Enforced)', detail);
      } else {
        this.toast.error('Invite failed', 'Unable to invite member.');
      }
    } finally {
      this.inviting.set(false);
    }
  }
}
