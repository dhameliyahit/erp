import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { ErpUser, Organization } from '../../core/models/erp.models';
import { LaptopSummaryResponse } from '../../core/models/inventory.models';
import { InventoryService } from '../../core/services/inventory.service';
import { OrgService } from '../../core/services/org.service';
import { ToastService } from '../../core/services/toast.service';
import { DisplayLabelPipe } from '../../shared/pipes/display_label.pipe';

@Component({
  selector: 'app-owner-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    DisplayLabelPipe,
  ],
  templateUrl: './owner-dashboard.component.html',
  styleUrl: './owner-dashboard.component.css',
})
export class OwnerDashboardComponent implements OnInit {
  private readonly org_service = inject(OrgService);
  private readonly inventory = inject(InventoryService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly error_message = signal('');
  readonly organization = signal<Organization | null>(null);
  readonly users = signal<ErpUser[]>([]);
  readonly summary = signal<LaptopSummaryResponse | null>(null);

  readonly employee_count = computed(
    () => this.users().filter((user) => user.role === 'employee').length
  );
  readonly active_employee_count = computed(
    () => this.users().filter((user) => user.role === 'employee' && Boolean(user.is_active)).length
  );

  ngOnInit(): void {
    this.org_service.get_settings().subscribe({
      next: (res) => {
        this.organization.set(res.organization);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load organization overview';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });

    this.org_service.get_users().subscribe({
      next: (res) => this.users.set(res.users),
      error: (err) => {
        const msg = err?.error?.message || 'Failed to load team summary';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });

    this.inventory.get_laptop_summary().subscribe({
      next: (res) => this.summary.set(res),
    });
  }
}
