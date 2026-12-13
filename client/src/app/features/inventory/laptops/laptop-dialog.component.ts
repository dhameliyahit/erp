import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
  parse_processor,
  parse_size,
  split_brand_and_model,
} from '../../../core/constants/laptop_catalog';
import {
  ConditionGrade,
  LaptopStatus,
  LaptopUnit,
  StorageType,
  Supplier,
} from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';

export interface LaptopDialogData {
  laptop?: LaptopUnit;
}

@Component({
  selector: 'app-laptop-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    DisplayLabelPipe,
  ],
  templateUrl: './laptop-dialog.component.html',
  styleUrl: './laptop-dialog.component.css',
})
export class LaptopDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<LaptopDialogComponent>);
  private readonly data = inject<LaptopDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};

  readonly brand_options = BRAND_OPTIONS;
  readonly storage_type_options = STORAGE_TYPE_OPTIONS;
  readonly is_edit = Boolean(this.data.laptop);
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly currency_symbol = computed(() => this.auth.user()?.organization?.currency_symbol ?? '₹');
  readonly suppliers = signal<Supplier[]>([]);
  readonly saving = signal(false);
  readonly error_message = signal('');

  private readonly initial_model = split_brand_and_model(
    this.data.laptop?.brand ?? 'dell',
    this.data.laptop?.model ?? ''
  );
  private readonly initial_cpu = parse_processor(this.data.laptop?.processor);
  private readonly initial_ram = parse_size(this.data.laptop?.ram_gb);
  private readonly initial_storage = parse_size(this.data.laptop?.storage_gb);

  readonly series_options = signal(get_series_options(this.initial_model.brand_choice));

  readonly form = this.fb.nonNullable.group({
    serial_number: [this.data.laptop?.serial_number ?? '', this.is_edit ? [] : [Validators.required]],
    brand_choice: [this.initial_model.brand_choice, [Validators.required]],
    custom_brand: [this.initial_model.custom_brand],
    series: [this.initial_model.series],
    model_no: [this.initial_model.model_no, [Validators.required]],
    cpu_i: [this.initial_cpu.cpu_i],
    cpu_gen: [this.initial_cpu.cpu_gen],
    ram_val: [this.initial_ram.value],
    storage_type: [(this.data.laptop?.storage_type ?? 'nvme') as StorageType],
    storage_val: [this.initial_storage.value],
    storage_unit: [this.initial_storage.unit as 'gb' | 'tb'],
    screen_size: [this.data.laptop?.screen_size ?? ''],
    condition_grade: [(this.data.laptop?.condition_grade ?? 'a') as ConditionGrade],
    status: [(this.data.laptop?.status ?? 'received') as LaptopStatus],
    supplier_id: [this.data.laptop?.supplier_id ?? (null as number | null)],
    purchase_cost: [
      this.data.laptop?.purchase_cost !== undefined && this.data.laptop?.purchase_cost !== null
        ? String(this.data.laptop.purchase_cost)
        : '',
    ],
    issue_notes: [this.data.laptop?.issue_notes ?? ''],
    repair_notes: [this.data.laptop?.repair_notes ?? ''],
  });

  ngOnInit(): void {
    this.inventory.get_suppliers('', true).subscribe({
      next: (res) => this.suppliers.set(res.suppliers),
    });
  }

  on_brand_change(brand: string): void {
    const next_series = get_series_options(brand);
    this.series_options.set(next_series);
    this.form.controls.series.setValue(next_series[0]?.value ?? 'other');
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    const raw = this.form.getRawValue();
    const final_brand = raw.brand_choice === 'other' ? raw.custom_brand.trim() : raw.brand_choice;
    const final_model = compose_model(raw.series, raw.model_no);

    if (!final_brand || !final_model) {
      this.error_message.set('Brand and model are required');
      return;
    }

    this.saving.set(true);
    this.error_message.set('');

    const payload = {
      ...(this.is_edit ? {} : { serial_number: raw.serial_number }),
      brand: final_brand,
      model: final_model,
      processor: compose_processor(raw.cpu_i, raw.cpu_gen) || undefined,
      ram_gb: compose_size(raw.ram_val, 'gb') || undefined,
      storage_type: raw.storage_type,
      storage_gb: compose_size(raw.storage_val, raw.storage_unit) || undefined,
      screen_size: raw.screen_size || undefined,
      condition_grade: raw.condition_grade,
      ...(this.is_edit ? {} : { status: raw.status }),
      supplier_id: raw.supplier_id,
      issue_notes: raw.issue_notes || undefined,
      repair_notes: raw.repair_notes || undefined,
      ...(this.is_owner()
        ? { purchase_cost: raw.purchase_cost === '' ? null : Number(raw.purchase_cost) }
        : {}),
    };

    const request =
      this.is_edit && this.data.laptop
        ? this.inventory.update_laptop(this.data.laptop.id, payload)
        : this.inventory.create_laptop(payload);

    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialog_ref.close(res.laptop);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || 'Failed to save laptop';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
