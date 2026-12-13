import { SelectionModel } from '@angular/cdk/collections';
import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ActivityLog,
  BoxStatus,
  InwardBox,
  InwardBoxExpectedItem,
  LaptopStatus,
  LaptopUnit,
} from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';
import { LaptopDetailDialogComponent } from '../laptops/laptop-detail-dialog.component';
import { BoxCheckinDialogComponent } from './box-checkin-dialog.component';
import { BoxDialogComponent } from './box-dialog.component';

@Component({
  selector: 'app-box-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatTableModule,
    MatProgressBarModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './box-detail.component.html',
  styleUrl: './box-detail.component.css',
})
export class BoxDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly displayed_columns = ['select', 'serial_number', 'model', 'specs', 'status', 'actions'];
  readonly selection = new SelectionModel<LaptopUnit>(true, []);
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly loading = signal(true);
  readonly bulk_updating = signal(false);
  readonly error_message = signal('');
  readonly box = signal<InwardBox | null>(null);
  readonly expected_items = signal<InwardBoxExpectedItem[]>([]);
  readonly laptops = signal<LaptopUnit[]>([]);
  readonly activity_logs = signal<ActivityLog[]>([]);

  private box_id = 0;

  ngOnInit(): void {
    this.box_id = Number(this.route.snapshot.paramMap.get('id'));
    this.load_detail();
  }

  load_detail(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.selection.clear();
    this.inventory.get_box_detail(this.box_id).subscribe({
      next: (res) => {
        this.box.set(res.box);
        this.expected_items.set(res.expected_items);
        this.laptops.set(res.laptops);
        this.activity_logs.set(res.activity_logs || []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load box details';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  is_all_selected(): boolean {
    const list = this.laptops();
    return list.length > 0 && this.selection.selected.length === list.length;
  }

  toggle_all_rows(): void {
    if (this.is_all_selected()) {
      this.selection.clear();
      return;
    }
    this.selection.select(...this.laptops());
  }

  bulk_move(status: LaptopStatus): void {
    const ids = this.selection.selected.map((item) => item.id);
    if (ids.length === 0 || this.bulk_updating()) return;

    this.bulk_updating.set(true);
    this.inventory.bulk_update_laptop_status(ids, status).subscribe({
      next: (res) => {
        this.bulk_updating.set(false);
        this.toast.success(`Updated ${res.updated_count} piece(s) to ${status.replace(/_/g, ' ')}`);
        this.load_detail();
      },
      error: (err) => {
        this.bulk_updating.set(false);
        const msg = err?.error?.message || 'Bulk update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  edit_box(): void {
    const current = this.box();
    if (!current) return;

    const ref = this.dialog.open(BoxDialogComponent, {
      width: '94vw',
      maxWidth: '580px',
      data: { box: current },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success('Box updated and logged');
        this.load_detail();
      }
    });
  }

  soft_delete_box(): void {
    const current = this.box();
    if (!current) return;

    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '92vw',
      maxWidth: '420px',
      data: {
        title: 'Soft Delete Box',
        message: `Move box ${current.box_code.toUpperCase()} to deleted archive? It can be restored from Activity & History.`,
        confirm_label: 'Delete Box',
        with_note: true,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result?.confirmed) {
        this.inventory.delete_box(current.id, result.note).subscribe({
          next: () => {
            this.toast.success('Box soft deleted and logged');
            this.router.navigate(['/inventory/boxes']);
          },
          error: (err) => {
            const msg = err?.error?.message || 'Failed to delete box';
            this.error_message.set(msg);
            this.toast.error(msg);
          },
        });
      }
    });
  }

  open_checkin(brand = '', model = ''): void {
    const current = this.box();
    if (!current) return;

    const ref = this.dialog.open(BoxCheckinDialogComponent, {
      width: '94vw',
      maxWidth: '660px',
      data: {
        box_id: current.id,
        box_code: current.box_code,
        brand,
        model,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.toast.success(`Checked in ${result.added_count} laptop(s)`);
        this.load_detail();
      }
    });
  }

  set_box_status(status: BoxStatus): void {
    this.inventory.update_box(this.box_id, { status }).subscribe({
      next: () => {
        this.toast.success(`Box marked ${status.replace(/_/g, ' ')}`);
        this.load_detail();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Failed to update box status';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  open_laptop(unit: LaptopUnit): void {
    const ref = this.dialog.open(LaptopDetailDialogComponent, {
      width: '94vw',
      maxWidth: '580px',
      data: { laptop_id: unit.id },
    });

    ref.afterClosed().subscribe((changed) => {
      if (changed) {
        this.load_detail();
      }
    });
  }

  change_entries(log: ActivityLog): Array<{ key: string; old_val: unknown; new_val: unknown }> {
    if (!log.changes_json) return [];
    return Object.entries(log.changes_json).map(([key, val]) => ({
      key,
      old_val: val?.old ?? '—',
      new_val: val?.new ?? '—',
    }));
  }
}
