import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  BRAND_OPTIONS,
  STORAGE_TYPE_OPTIONS,
  compose_model,
  compose_processor,
  compose_size,
  get_series_options,
  split_brand_and_model,
} from '../../../core/constants/laptop_catalog';
import { ConditionGrade, LaptopStatus, StorageType } from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';

export interface BoxCheckinDialogData {
  box_id: number;
  box_code: string;
  brand?: string;
  model?: string;
}

@Component({
  selector: 'app-box-checkin-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  templateUrl: './box-checkin-dialog.component.html',
  styleUrl: './box-checkin-dialog.component.css',
})
export class BoxCheckinDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<BoxCheckinDialogComponent>);
  readonly data = inject<BoxCheckinDialogData>(MAT_DIALOG_DATA);

  readonly brand_options = BRAND_OPTIONS;
  readonly storage_type_options = STORAGE_TYPE_OPTIONS;
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly currency_symbol = computed(() => this.auth.user()?.organization?.currency_symbol ?? '₹');
  readonly saving = signal(false);
  readonly error_message = signal('');

  private readonly initial_model = split_brand_and_model(
    this.data.brand || 'dell',
    this.data.model || ''
  );
  readonly series_options = signal(get_series_options(this.initial_model.brand_choice));

  readonly form = this.fb.nonNullable.group({
    brand_choice: [this.initial_model.brand_choice, [Validators.required]],
    custom_brand: [this.initial_model.custom_brand],
    series: [this.initial_model.series],
    model_no: [this.initial_model.model_no, [Validators.required]],
    cpu_i: [''],
    cpu_gen: [''],
    ram_val: [''],
    storage_type: ['nvme' as StorageType],
    storage_val: [''],
    storage_unit: ['gb' as 'gb' | 'tb'],
    condition_grade: ['a' as ConditionGrade],
    status: ['received' as LaptopStatus],
    purchase_cost: [''],
    issue_notes: [''],
    serials_text: ['', [Validators.required]],
  });

  on_brand_change(brand: string): void {
    const next_series = get_series_options(brand);
    this.series_options.set(next_series);
    this.form.controls.series.setValue(next_series[0]?.value ?? 'other');
  }

  parsed_serial_count(): number {
    return this.extract_serials(this.form.controls.serials_text.value).length;
  }

  private extract_serials(raw_text: string): string[] {
    return (raw_text || '')
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;

    const raw = this.form.getRawValue();
    const final_brand = raw.brand_choice === 'other' ? raw.custom_brand.trim() : raw.brand_choice;
    const final_model = compose_model(raw.series, raw.model_no);
    const serial_numbers = this.extract_serials(raw.serials_text);

    if (!final_brand || !final_model) {
      this.error_message.set('Brand and model are required');
      return;
    }
    if (serial_numbers.length === 0) {
      this.error_message.set('Enter at least one serial number');
      return;
    }

    this.saving.set(true);
    this.error_message.set('');

    this.inventory
      .check_in_box(this.data.box_id, {
        serial_numbers,
        brand: final_brand,
        model: final_model,
        processor: compose_processor(raw.cpu_i, raw.cpu_gen) || undefined,
        ram_gb: compose_size(raw.ram_val, 'gb') || undefined,
        storage_type: raw.storage_type,
        storage_gb: compose_size(raw.storage_val, raw.storage_unit) || undefined,
        condition_grade: raw.condition_grade,
        status: raw.status,
        issue_notes: raw.issue_notes || undefined,
        ...(this.is_owner() && raw.purchase_cost !== ''
          ? { purchase_cost: Number(raw.purchase_cost) }
          : {}),
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.dialog_ref.close(res);
        },
        error: (err) => {
          this.saving.set(false);
          const msg = err?.error?.message || 'Check-in failed';
          this.error_message.set(msg);
          this.toast.error(msg);
        },
      });
  }
}
