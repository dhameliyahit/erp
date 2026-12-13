import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import {
  ActivityLog,
  LaptopStatus,
  LaptopStatusLog,
  LaptopUnit,
} from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';
import { LaptopDialogComponent } from './laptop-dialog.component';

export interface LaptopDetailDialogData {
  laptop_id: number;
}

@Component({
  selector: 'app-laptop-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatDividerModule,
    MatProgressBarModule,
    DisplayLabelPipe,
  ],
  templateUrl: './laptop-detail-dialog.component.html',
  styleUrl: './laptop-detail-dialog.component.css',
})
export class LaptopDetailDialogComponent implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<LaptopDetailDialogComponent>);
  private readonly data = inject<LaptopDetailDialogData>(MAT_DIALOG_DATA);

  readonly loading = signal(true);
  readonly updating = signal(false);
  readonly laptop = signal<LaptopUnit | null>(null);
  readonly logs = signal<LaptopStatusLog[]>([]);
  readonly activity_logs = signal<ActivityLog[]>([]);
  readonly error_message = signal('');
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly currency_symbol = computed(() => this.auth.user()?.organization?.currency_symbol ?? '₹');

  note = '';
  issue_notes = '';
  repair_notes = '';
  private changed = false;

  ngOnInit(): void {
    this.load_detail();
  }

  load_detail(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.inventory.get_laptop_detail(this.data.laptop_id).subscribe({
      next: (res) => {
        this.laptop.set(res.laptop);
        this.logs.set(res.logs);
        this.activity_logs.set(res.activity_logs || []);
        this.issue_notes = res.laptop.issue_notes ?? '';
        this.repair_notes = res.laptop.repair_notes ?? '';
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load laptop details';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  change_status(next_status: LaptopStatus): void {
    if (this.updating()) return;
    this.updating.set(true);
    this.error_message.set('');

    this.inventory
      .update_laptop_status(this.data.laptop_id, {
        status: next_status,
        note: this.note,
        issue_notes: this.issue_notes,
        repair_notes: this.repair_notes,
      })
      .subscribe({
        next: () => {
          this.updating.set(false);
          this.changed = true;
          this.note = '';
          this.toast.success(`Status updated to ${next_status.replace(/_/g, ' ')}`);
          this.load_detail();
        },
        error: (err) => {
          this.updating.set(false);
          const msg = err?.error?.message || 'Failed to update status';
          this.error_message.set(msg);
          this.toast.error(msg);
        },
      });
  }

  edit_specs(): void {
    const unit = this.laptop();
    if (!unit) return;

    const ref = this.dialog.open(LaptopDialogComponent, {
      width: '94vw',
      maxWidth: '660px',
      data: { laptop: unit },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.changed = true;
        this.toast.success('Laptop specs updated');
        this.load_detail();
      }
    });
  }

  soft_delete(): void {
    const unit = this.laptop();
    if (!unit) return;

    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '92vw',
      maxWidth: '420px',
      data: {
        title: 'Soft Delete Laptop',
        message: `Move ${unit.serial_number.toUpperCase()} (${unit.brand} ${unit.model}) to deleted archive? It will stay logged in history and can be restored.`,
        confirm_label: 'Delete Laptop',
        with_note: true,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result?.confirmed) {
        this.inventory.delete_laptop(unit.id, result.note).subscribe({
          next: () => {
            this.toast.success('Laptop soft deleted and logged');
            this.dialog_ref.close(true);
          },
          error: (err) => {
            const msg = err?.error?.message || 'Failed to delete laptop';
            this.error_message.set(msg);
            this.toast.error(msg);
          },
        });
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

  close(): void {
    this.dialog_ref.close(this.changed);
  }
}
