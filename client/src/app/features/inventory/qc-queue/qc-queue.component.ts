import { SelectionModel } from '@angular/cdk/collections';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { LaptopStatus, LaptopUnit } from '../../../core/models/inventory.models';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';
import { LaptopDetailDialogComponent } from '../laptops/laptop-detail-dialog.component';

@Component({
  selector: 'app-qc-queue',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatChipsModule,
    MatTableModule,
    MatProgressBarModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './qc-queue.component.html',
  styleUrl: './qc-queue.component.css',
})
export class QcQueueComponent implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly displayed_columns = ['select', 'serial_number', 'model', 'notes', 'status', 'quick_actions'];
  readonly selection = new SelectionModel<LaptopUnit>(true, []);
  readonly active_status = signal<LaptopStatus>('received');
  readonly laptops = signal<LaptopUnit[]>([]);
  readonly loading = signal(true);
  readonly bulk_updating = signal(false);
  readonly error_message = signal('');
  search = '';

  ngOnInit(): void {
    this.load_queue();
  }

  load_queue(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.selection.clear();
    this.inventory
      .get_laptops({
        status: this.active_status(),
        search: this.search,
      })
      .subscribe({
        next: (res) => {
          this.laptops.set(res.laptops);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          const msg = err?.error?.message || 'Failed to load QC queue';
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
        this.load_queue();
      },
      error: (err) => {
        this.bulk_updating.set(false);
        const msg = err?.error?.message || 'Bulk update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  on_status_change(status: LaptopStatus | undefined): void {
    this.active_status.set(status || 'received');
    this.load_queue();
  }

  quick_move(unit: LaptopUnit, next_status: LaptopStatus): void {
    this.inventory.update_laptop_status(unit.id, { status: next_status }).subscribe({
      next: () => {
        this.toast.success(`${unit.serial_number.toUpperCase()} moved to ${next_status.replace(/_/g, ' ')}`);
        this.load_queue();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Status update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  open_detail(unit: LaptopUnit): void {
    const ref = this.dialog.open(LaptopDetailDialogComponent, {
      width: '94vw',
      maxWidth: '580px',
      data: { laptop_id: unit.id },
    });

    ref.afterClosed().subscribe((changed) => {
      if (changed) {
        this.load_queue();
      }
    });
  }
}
