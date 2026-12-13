import { SelectionModel } from '@angular/cdk/collections';
import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  LaptopModelSummary,
  LaptopStatus,
  LaptopSummaryResponse,
  LaptopUnit,
} from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';
import { LaptopDetailDialogComponent } from '../laptops/laptop-detail-dialog.component';
import { LaptopDialogComponent } from '../laptops/laptop-dialog.component';

@Component({
  selector: 'app-stock-finder',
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
    MatTooltipModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './stock-finder.component.html',
  styleUrl: './stock-finder.component.css',
})
export class StockFinderComponent implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly model_columns = ['model', 'ready', 'received', 'testing', 'in_repair', 'return_pending', 'total'];
  readonly piece_columns = ['select', 'serial_number', 'model', 'specs', 'box', 'status', 'actions'];

  readonly selection = new SelectionModel<LaptopUnit>(true, []);
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly view_mode = signal<'models' | 'pieces'>('models');
  readonly status_filter = signal('');
  readonly selected_model = signal<{ brand: string; model: string } | null>(null);

  readonly summary = signal<LaptopSummaryResponse | null>(null);
  readonly laptops = signal<LaptopUnit[]>([]);
  readonly loading = signal(true);
  readonly bulk_updating = signal(false);
  readonly error_message = signal('');

  search = '';

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.selection.clear();

    if (this.view_mode() === 'models' && !this.status_filter() && !this.selected_model()) {
      this.inventory.get_laptop_summary(this.search).subscribe({
        next: (res) => {
          this.summary.set(res);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          const msg = err?.error?.message || 'Failed to load stock summary';
          this.error_message.set(msg);
          this.toast.error(msg);
        },
      });
      return;
    }

    const chosen = this.selected_model();
    this.inventory
      .get_laptops({
        search: chosen ? '' : this.search,
        status: this.status_filter(),
        brand: chosen?.brand,
        model: chosen?.model,
      })
      .subscribe({
        next: (res) => {
          this.laptops.set(res.laptops);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          const msg = err?.error?.message || 'Failed to load laptops';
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
        this.refresh();
      },
      error: (err) => {
        this.bulk_updating.set(false);
        const msg = err?.error?.message || 'Bulk update failed';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  switch_view(mode: 'models' | 'pieces'): void {
    this.view_mode.set(mode);
    if (mode === 'models') {
      this.selected_model.set(null);
      this.status_filter.set('');
    }
    this.refresh();
  }

  on_status_change(status: string | undefined): void {
    const next = status ?? '';
    this.status_filter.set(next);
    if (next) {
      this.view_mode.set('pieces');
    }
    this.refresh();
  }

  select_model(item: LaptopModelSummary): void {
    this.selected_model.set({ brand: item.brand, model: item.model });
    this.view_mode.set('pieces');
    this.refresh();
  }

  clear_model_filter(): void {
    this.selected_model.set(null);
    this.view_mode.set('models');
    this.refresh();
  }

  open_add_laptop(laptop?: LaptopUnit): void {
    const ref = this.dialog.open(LaptopDialogComponent, {
      width: '94vw',
      maxWidth: '660px',
      data: { laptop },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success(laptop ? 'Laptop updated' : 'Laptop added to stock');
        this.refresh();
      }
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
        this.refresh();
      }
    });
  }

  soft_delete(unit: LaptopUnit): void {
    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '92vw',
      maxWidth: '420px',
      data: {
        title: 'Soft Delete Laptop',
        message: `Move ${unit.serial_number.toUpperCase()} to deleted archive? It stays logged in Activity & History.`,
        confirm_label: 'Delete Laptop',
        with_note: true,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result?.confirmed) {
        this.inventory.delete_laptop(unit.id, result.note).subscribe({
          next: () => {
            this.toast.success('Laptop soft deleted and logged');
            this.refresh();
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
}
