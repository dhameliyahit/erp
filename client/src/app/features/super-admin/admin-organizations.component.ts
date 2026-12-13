import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { Organization } from '../../core/models/erp.models';
import { AdminService } from '../../core/services/admin.service';
import { ToastService } from '../../core/services/toast.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../shared/pipes/display_label.pipe';
import { OrgDialogComponent } from './org-dialog.component';

@Component({
  selector: 'app-admin-organizations',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatChipsModule,
    MatTableModule,
    MatProgressBarModule,
    MatTooltipModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './admin-organizations.component.html',
  styleUrl: './admin-organizations.component.css',
})
export class AdminOrganizationsComponent implements OnInit {
  private readonly admin_service = inject(AdminService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly displayed_columns = ['name', 'contact', 'users', 'currency', 'status', 'actions'];
  readonly organizations = signal<Organization[]>([]);
  readonly loading = signal(true);
  readonly error_message = signal('');
  readonly status_filter = signal('');
  search = '';

  ngOnInit(): void {
    this.load_organizations();
  }

  load_organizations(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.admin_service.get_organizations(this.search, this.status_filter()).subscribe({
      next: (res) => {
        this.organizations.set(res.organizations);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load organizations';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  on_status_change(value: string | undefined): void {
    this.status_filter.set(value ?? '');
    this.load_organizations();
  }

  open_users(org: Organization): void {
    this.router.navigate(['/admin/organizations', org.id, 'users']);
  }

  open_org_dialog(organization?: Organization): void {
    const ref = this.dialog.open(OrgDialogComponent, {
      width: '94vw',
      maxWidth: '640px',
      data: { organization },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success(organization ? 'Organization updated' : 'Organization created');
        this.load_organizations();
      }
    });
  }

  toggle_status(org: Organization): void {
    const next_status = org.status === 'active' ? 'suspended' : 'active';
    this.error_message.set('');
    this.admin_service.update_organization(org.id, { status: next_status }).subscribe({
      next: () => {
        this.toast.success(`Organization ${next_status}`);
        this.load_organizations();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Status update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
