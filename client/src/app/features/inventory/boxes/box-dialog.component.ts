import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  BRAND_OPTIONS,
  SelectOption,
  compose_model,
  get_series_options,
} from '../../../core/constants/laptop_catalog';
import { BoxStatus, InwardBox, Supplier } from '../../../core/models/inventory.models';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';

export interface BoxDialogData {
  box?: InwardBox;
}

function today_iso_date(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Component({
  selector: 'app-box-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    DisplayLabelPipe,
  ],
  templateUrl: './box-dialog.component.html',
  styleUrl: './box-dialog.component.css',
})
export class BoxDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly inventory = inject(InventoryService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<BoxDialogComponent>);
  private readonly data = inject<BoxDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};

  readonly is_edit = Boolean(this.data.box);
  readonly brand_options = BRAND_OPTIONS.filter((b) => b.value !== 'other');
  readonly suppliers = signal<Supplier[]>([]);
  readonly saving = signal(false);
  readonly error_message = signal('');

  readonly form = this.fb.nonNullable.group({
    box_date: [this.data.box?.box_date ?? today_iso_date(), [Validators.required]],
    supplier_id: [this.data.box?.supplier_id ?? (null as number | null)],
    status: [(this.data.box?.status ?? 'expected') as BoxStatus],
    notes: [this.data.box?.notes ?? ''],
    expected_items: this.fb.array([this.create_expected_row()]),
  });

  get expected_items(): FormArray {
    return this.form.controls.expected_items;
  }

  box_code_preview(): string {
    if (this.is_edit && this.data.box) {
      return this.data.box.box_code;
    }
    const raw = (this.form.controls.box_date.value || today_iso_date()).replace(/-/g, '');
    return `box_${raw}_01`;
  }

  series_for(brand: string): SelectOption[] {
    return get_series_options(brand);
  }

  on_row_brand_change(index: number, brand: string): void {
    const row = this.expected_items.at(index);
    const list = get_series_options(brand);
    row.get('series')?.setValue(list[0]?.value ?? 'other');
  }

  ngOnInit(): void {
    this.inventory.get_suppliers('', true).subscribe({
      next: (res) => this.suppliers.set(res.suppliers),
    });
  }

  create_expected_row() {
    return this.fb.nonNullable.group({
      brand: ['dell'],
      series: ['latitude'],
      model_no: [''],
      expected_qty: [1, [Validators.min(1)]],
    });
  }

  add_expected_row(): void {
    this.expected_items.push(this.create_expected_row());
  }

  remove_expected_row(index: number): void {
    if (this.expected_items.length > 1) {
      this.expected_items.removeAt(index);
    }
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const request =
      this.is_edit && this.data.box
        ? this.inventory.update_box(this.data.box.id, {
            box_date: raw.box_date,
            supplier_id: raw.supplier_id,
            status: raw.status,
            notes: raw.notes,
          })
        : this.inventory.create_box({
            box_date: raw.box_date,
            supplier_id: raw.supplier_id,
            notes: raw.notes || undefined,
            expected_items: raw.expected_items
              .filter((item) => item.brand.trim() && item.model_no.trim())
              .map((item) => ({
                brand: item.brand,
                model: compose_model(item.series, item.model_no),
                expected_qty: Number(item.expected_qty || 1),
              })),
          });

    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialog_ref.close(res.box);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || 'Failed to save inward box';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
