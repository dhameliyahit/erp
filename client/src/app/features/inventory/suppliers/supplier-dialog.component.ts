import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Supplier } from '../../../core/models/inventory.models';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';

export interface SupplierDialogData {
  supplier?: Supplier;
}

@Component({
  selector: 'app-supplier-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  templateUrl: './supplier-dialog.component.html',
  styleUrl: './supplier-dialog.component.css',
})
export class SupplierDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly inventory = inject(InventoryService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<SupplierDialogComponent>);
  private readonly data = inject<SupplierDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};

  readonly is_edit = Boolean(this.data.supplier);
  readonly saving = signal(false);
  readonly error_message = signal('');

  readonly form = this.fb.nonNullable.group({
    name: [this.data.supplier?.name ?? '', [Validators.required]],
    phone: [this.data.supplier?.phone ?? ''],
    city: [this.data.supplier?.city ?? ''],
    notes: [this.data.supplier?.notes ?? ''],
  });

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const request =
      this.is_edit && this.data.supplier
        ? this.inventory.update_supplier(this.data.supplier.id, raw)
        : this.inventory.create_supplier(raw);

    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialog_ref.close(res.supplier);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || 'Failed to save supplier';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
