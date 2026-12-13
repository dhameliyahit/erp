import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { ErpUser } from '../../core/models/erp.models';
import { OrgService } from '../../core/services/org.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../shared/pipes/display_label.pipe';
import { EmployeeDialogComponent } from './employee-dialog.component';

@Component({
  selector: 'app-owner-team',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatProgressBarModule,
    MatTooltipModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './owner-team.component.html',
  styleUrl: './owner-team.component.css',
})
export class OwnerTeamComponent implements OnInit {
  private readonly org_service = inject(OrgService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly displayed_columns = ['full_name', 'phone', 'role', 'status', 'actions'];
  readonly users = signal<ErpUser[]>([]);
  readonly loading = signal(true);
  readonly error_message = signal('');

  ngOnInit(): void {
    this.load_users();
  }

  load_users(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.org_service.get_users().subscribe({
      next: (res) => {
        this.users.set(res.users);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load team';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  open_profile(user: ErpUser): void {
    this.router.navigate(['/owner/team', user.id]);
  }

  open_employee_dialog(user?: ErpUser): void {
    const ref = this.dialog.open(EmployeeDialogComponent, {
      width: '94vw',
      maxWidth: '480px',
      data: { user },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success(user ? 'Employee updated' : 'Employee added');
        this.load_users();
      }
    });
  }

  toggle_active(user: ErpUser): void {
    const next_active = !Boolean(user.is_active);
    this.error_message.set('');
    this.org_service.update_employee(user.id, { is_active: next_active }).subscribe({
      next: () => {
        this.toast.success(next_active ? 'Employee enabled' : 'Employee disabled');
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
