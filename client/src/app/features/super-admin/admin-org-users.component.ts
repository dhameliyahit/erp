import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ErpUser, Organization } from '../../core/models/erp.models';
import { AdminService } from '../../core/services/admin.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../shared/pipes/display_label.pipe';
import { OrgUserDialogComponent } from './org-user-dialog.component';

@Component({
  selector: 'app-admin-org-users',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatProgressBarModule,
    MatTooltipModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './admin-org-users.component.html',
  styleUrl: './admin-org-users.component.css',
})
export class AdminOrgUsersComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly admin_service = inject(AdminService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly displayed_columns = ['full_name', 'phone', 'role', 'status', 'actions'];
  readonly organization = signal<Pick<Organization, 'id' | 'name' | 'slug' | 'max_employees' | 'status'> | null>(
    null
  );
  readonly users = signal<ErpUser[]>([]);
  readonly loading = signal(true);
  readonly error_message = signal('');

  private org_id = 0;

  ngOnInit(): void {
    this.org_id = Number(this.route.snapshot.paramMap.get('id'));
    this.load_users();
  }

  load_users(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.admin_service.get_org_users(this.org_id).subscribe({
      next: (res) => {
        this.organization.set(res.organization);
        this.users.set(res.users);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load organization users';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  open_user_dialog(user?: ErpUser): void {
    const ref = this.dialog.open(OrgUserDialogComponent, {
      width: '94vw',
      maxWidth: '500px',
      data: { org_id: this.org_id, user },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success(user ? 'User updated' : 'User created');
        this.load_users();
      }
    });
  }

  toggle_active(user: ErpUser): void {
    const next_active = !Boolean(user.is_active);
    this.error_message.set('');
    this.admin_service.update_org_user(this.org_id, user.id, { is_active: next_active }).subscribe({
      next: () => {
        this.toast.success(next_active ? 'User enabled' : 'User disabled');
        this.load_users();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
