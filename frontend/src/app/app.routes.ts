import { Routes } from '@angular/router';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'overview',
      },
      {
        path: 'overview',
        title: 'Overview — LedgerPulse',
        loadComponent: () =>
          import('./features/overview/overview').then((m) => m.Overview),
      },
      {
        path: 'usage',
        title: 'Usage Metering — LedgerPulse',
        loadComponent: () => import('./features/usage/usage').then((m) => m.Usage),
      },
      {
        path: 'invoices',
        title: 'Invoices & Webhooks — LedgerPulse',
        loadComponent: () =>
          import('./features/invoices/invoices').then((m) => m.Invoices),
      },
      {
        path: 'team',
        title: 'Team & RBAC — LedgerPulse',
        loadComponent: () => import('./features/team/team').then((m) => m.Team),
      },
      {
        path: 'audit-log',
        title: 'Audit Log — LedgerPulse',
        loadComponent: () =>
          import('./features/audit-log/audit-log').then((m) => m.AuditLog),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'overview',
  },
];
