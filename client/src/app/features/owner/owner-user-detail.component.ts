import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ErpUser } from '../../core/models/erp.models';
import { OrgService } from '../../core/services/org.service';
import { ToastService } from '../../core/services/toast.service';
import { DisplayLabelPipe } from '../../shared/pipes/display_label.pipe';
import { EmployeeDialogComponent } from './employee-dialog.component';

@Component({
  selector: 'app-owner-user-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatProgressBarModule,
    DisplayLabelPipe,
  ],
  templateUrl: './owner-user-detail.component.html',
  styleUrl: './owner-user-detail.component.css',
})
export class OwnerUserDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly org_service = inject(OrgService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly error_message = signal('');
  readonly user = signal<ErpUser | null>(null);
  readonly stats = signal({
    checked_boxes_count: 0,
    tested_laptops_count: 0,
    status_updates_count: 0,
  });

  private user_id = 0;

  ngOnInit(): void {
    this.user_id = Number(this.route.snapshot.paramMap.get('id'));
    this.load_detail();
  }

  load_detail(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.org_service.get_user_detail(this.user_id).subscribe({
      next: (res) => {
        this.user.set(res.user);
        this.stats.set(res.stats);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load profile';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  edit_profile(): void {
    const current = this.user();
    if (!current || current.role !== 'employee') return;

    const ref = this.dialog.open(EmployeeDialogComponent, {
      width: '94vw',
      maxWidth: '480px',
      data: { user: current },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success('Profile updated');
        this.load_detail();
      }
    });
  }

  toggle_active(): void {
    const current = this.user();
    if (!current || current.role !== 'employee') return;

    const next_active = !Boolean(current.is_active);
    this.org_service.update_employee(current.id, { is_active: next_active }).subscribe({
      next: () => {
        this.toast.success(next_active ? 'Account enabled' : 'Account disabled');
        this.load_detail();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
