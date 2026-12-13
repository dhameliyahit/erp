import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Supplier } from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';
import { SupplierDetailDialogComponent } from './supplier-detail-dialog.component';
import { SupplierDialogComponent } from './supplier-dialog.component';

@Component({
  selector: 'app-suppliers-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    MatProgressBarModule,
    MatTooltipModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './suppliers-list.component.html',
  styleUrl: './suppliers-list.component.css',
})
export class SuppliersListComponent implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);

  readonly displayed_columns = ['name', 'phone', 'city', 'stats', 'status', 'actions'];
  readonly suppliers = signal<Supplier[]>([]);
  readonly loading = signal(true);
  readonly error_message = signal('');
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  search = '';

  ngOnInit(): void {
    this.load_suppliers();
  }

  load_suppliers(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.inventory.get_suppliers(this.search).subscribe({
      next: (res) => {
        this.suppliers.set(res.suppliers);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load suppliers';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  open_detail(supplier: Supplier): void {
    const ref = this.dialog.open(SupplierDetailDialogComponent, {
      width: '94vw',
      maxWidth: '480px',
      data: { supplier, can_edit: this.is_owner() },
    });

    ref.afterClosed().subscribe((action) => {
      if (action === 'edit') {
        this.open_dialog(supplier);
      }
    });
  }

  open_dialog(supplier?: Supplier): void {
    const ref = this.dialog.open(SupplierDialogComponent, {
      width: '94vw',
      maxWidth: '520px',
      data: { supplier },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success(supplier ? 'Supplier updated' : 'Supplier added');
        this.load_suppliers();
      }
    });
  }

  toggle_active(supplier: Supplier): void {
    const next_active = !Boolean(supplier.is_active);
    this.inventory.update_supplier(supplier.id, { is_active: next_active }).subscribe({
      next: () => {
        this.toast.success(next_active ? 'Supplier activated' : 'Supplier disabled');
        this.load_suppliers();
      },
      error: (err) => {
        const msg = err?.error?.message || 'Failed to update supplier';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  soft_delete(supplier: Supplier): void {
    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '92vw',
      maxWidth: '420px',
      data: {
        title: 'Soft Delete Supplier',
        message: `Move supplier "${supplier.name}" to deleted archive? It can be restored from Activity & History.`,
        confirm_label: 'Delete Supplier',
        with_note: true,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result?.confirmed) {
        this.inventory.delete_supplier(supplier.id, result.note).subscribe({
          next: () => {
            this.toast.success('Supplier soft deleted and logged');
            this.load_suppliers();
          },
          error: (err) => {
            const msg = err?.error?.message || 'Failed to delete supplier';
            this.error_message.set(msg);
            this.toast.error(msg);
          },
        });
      }
    });
  }
}
