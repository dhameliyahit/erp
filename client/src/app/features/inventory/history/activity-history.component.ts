import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { ActivityLog } from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';

@Component({
  selector: 'app-activity-history',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatChipsModule,
    MatTableModule,
    MatProgressBarModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './activity-history.component.html',
  styleUrl: './activity-history.component.css',
})
export class ActivityHistoryComponent implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly displayed_columns = ['when', 'entity', 'action', 'changes', 'by', 'restore'];
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly logs = signal<ActivityLog[]>([]);
  readonly loading = signal(true);
  readonly error_message = signal('');

  entity_type = '';
  action_filter = '';
  search = '';

  ngOnInit(): void {
    this.load_logs();
  }

  load_logs(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.inventory
      .get_activity_logs({
        entity_type: this.entity_type,
        action: this.action_filter,
        search: this.search,
        limit: 150,
      })
      .subscribe({
        next: (res) => {
          this.logs.set(res.logs);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          const msg = err?.error?.message || 'Failed to load activity history';
          this.error_message.set(msg);
          this.toast.error(msg);
        },
      });
  }

  on_action_chip(val: string | undefined): void {
    this.action_filter = val ?? '';
    this.load_logs();
  }

  change_entries(log: ActivityLog): Array<{ key: string; old_val: unknown; new_val: unknown }> {
    if (!log.changes_json) return [];
    return Object.entries(log.changes_json).map(([key, val]) => ({
      key,
      old_val: val?.old ?? '—',
      new_val: val?.new ?? '—',
    }));
  }

  badge_class(action: string): string {
    switch (action) {
      case 'soft_delete':
        return 'erp-badge erp-badge--inactive';
      case 'restore':
      case 'create':
        return 'erp-badge erp-badge--active';
      case 'status_change':
        return 'erp-badge erp-badge--testing';
      default:
        return 'erp-badge erp-badge--employee';
    }
  }

  restore(log: ActivityLog): void {
    if (!this.is_owner()) return;

    const obs: Observable<unknown> | null =
      log.entity_type === 'laptop'
        ? this.inventory.restore_laptop(log.entity_id)
        : log.entity_type === 'box'
        ? this.inventory.restore_box(log.entity_id)
        : log.entity_type === 'supplier'
        ? this.inventory.restore_supplier(log.entity_id)
        : null;

    if (!obs) return;

    obs.subscribe({
      next: () => {
        this.toast.success(`Restored ${log.entity_type} (${log.entity_label || log.entity_id})`);
        this.load_logs();
      },
      error: (err: { error?: { message?: string } }) => {
        const msg = err?.error?.message || 'Restore failed (may already be restored)';
        this.toast.error(msg);
      },
    });
  }
}
