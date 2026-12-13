import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { LoginComponent } from './features/auth/login.component';
import { ErpShellComponent } from './shared/layout/erp-shell.component';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [guestGuard],
  },
  {
    path: '',
    component: ErpShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'admin/dashboard',
        loadComponent: () =>
          import('./features/super-admin/admin-dashboard.component').then(
            (m) => m.AdminDashboardComponent
          ),
        canActivate: [roleGuard('super_admin')],
      },
      {
        path: 'admin/organizations',
        loadComponent: () =>
          import('./features/super-admin/admin-organizations.component').then(
            (m) => m.AdminOrganizationsComponent
          ),
        canActivate: [roleGuard('super_admin')],
      },
      {
        path: 'admin/organizations/:id/users',
        loadComponent: () =>
          import('./features/super-admin/admin-org-users.component').then(
            (m) => m.AdminOrgUsersComponent
          ),
        canActivate: [roleGuard('super_admin')],
      },
      {
        path: 'owner/dashboard',
        loadComponent: () =>
          import('./features/owner/owner-dashboard.component').then((m) => m.OwnerDashboardComponent),
        canActivate: [roleGuard('owner')],
      },
      {
        path: 'owner/team',
        loadComponent: () =>
          import('./features/owner/owner-team.component').then((m) => m.OwnerTeamComponent),
        canActivate: [roleGuard('owner')],
      },
      {
        path: 'owner/team/:id',
        loadComponent: () =>
          import('./features/owner/owner-user-detail.component').then(
            (m) => m.OwnerUserDetailComponent
          ),
        canActivate: [roleGuard('owner')],
      },
      {
        path: 'owner/settings',
        loadComponent: () =>
          import('./features/owner/owner-settings.component').then((m) => m.OwnerSettingsComponent),
        canActivate: [roleGuard('owner')],
      },
      {
        path: 'employee/workspace',
        loadComponent: () =>
          import('./features/employee/employee-workspace.component').then(
            (m) => m.EmployeeWorkspaceComponent
          ),
        canActivate: [roleGuard('employee')],
      },
      {
        path: 'inventory/stock',
        loadComponent: () =>
          import('./features/inventory/stock-finder/stock-finder.component').then(
            (m) => m.StockFinderComponent
          ),
        canActivate: [roleGuard('owner', 'employee')],
      },
      {
        path: 'inventory/boxes',
        loadComponent: () =>
          import('./features/inventory/boxes/boxes-list.component').then(
            (m) => m.BoxesListComponent
          ),
        canActivate: [roleGuard('owner', 'employee')],
      },
      {
        path: 'inventory/boxes/:id',
        loadComponent: () =>
          import('./features/inventory/boxes/box-detail.component').then(
            (m) => m.BoxDetailComponent
          ),
        canActivate: [roleGuard('owner', 'employee')],
      },
      {
        path: 'inventory/qc',
        loadComponent: () =>
          import('./features/inventory/qc-queue/qc-queue.component').then(
            (m) => m.QcQueueComponent
          ),
        canActivate: [roleGuard('owner', 'employee')],
      },
      {
        path: 'inventory/suppliers',
        loadComponent: () =>
          import('./features/inventory/suppliers/suppliers-list.component').then(
            (m) => m.SuppliersListComponent
          ),
        canActivate: [roleGuard('owner', 'employee')],
      },
      {
        path: 'inventory/history',
        loadComponent: () =>
          import('./features/inventory/history/activity-history.component').then(
            (m) => m.ActivityHistoryComponent
          ),
        canActivate: [roleGuard('owner', 'employee')],
      },
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'login',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
