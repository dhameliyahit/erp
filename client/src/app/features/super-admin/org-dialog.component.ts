import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { CURRENCY_OPTIONS, find_currency_symbol } from '../../core/constants/currencies';
import { OrgStatus, Organization } from '../../core/models/erp.models';
import { AdminService } from '../../core/services/admin.service';
import { ToastService } from '../../core/services/toast.service';

export interface OrgDialogData {
  organization?: Organization;
}

function to_snake_slug(value: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

@Component({
  selector: 'app-org-dialog',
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
  templateUrl: './org-dialog.component.html',
  styleUrl: './org-dialog.component.css',
})
export class OrgDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly admin_service = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<OrgDialogComponent>);
  private readonly data = inject<OrgDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};

  readonly currencies = CURRENCY_OPTIONS;
  readonly is_edit = Boolean(this.data.organization);
  readonly saving = signal(false);
  readonly error_message = signal('');
  private slug_edited_manually = false;

  readonly form = this.fb.nonNullable.group({
    name: [this.data.organization?.name ?? '', [Validators.required]],
    slug: [this.data.organization?.slug ?? ''],
    phone: [this.data.organization?.phone ?? ''],
    email: [this.data.organization?.email ?? ''],
    currency_code: [this.data.organization?.currency_code ?? 'inr', [Validators.required]],
    max_employees: [this.data.organization?.max_employees ?? 10, [Validators.min(1)]],
    status: [(this.data.organization?.status ?? 'active') as OrgStatus],
    address: [this.data.organization?.address ?? ''],
    owner_full_name: [''],
    owner_email: [''],
    owner_phone: [''],
    owner_password: [''],
  });

  on_name_input(): void {
    if (this.is_edit || this.slug_edited_manually) return;
    this.form.controls.slug.setValue(to_snake_slug(this.form.controls.name.value), { emitEvent: false });
  }

  on_slug_input(): void {
    this.slug_edited_manually = true;
    const cleaned = to_snake_slug(this.form.controls.slug.value);
    if (cleaned !== this.form.controls.slug.value) {
      this.form.controls.slug.setValue(cleaned, { emitEvent: false });
    }
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const currency_symbol = find_currency_symbol(raw.currency_code);

    const request =
      this.is_edit && this.data.organization
        ? this.admin_service.update_organization(this.data.organization.id, {
            name: raw.name,
            phone: raw.phone,
            email: raw.email,
            currency_code: raw.currency_code,
            currency_symbol,
            max_employees: Number(raw.max_employees),
            status: raw.status,
            address: raw.address,
          })
        : this.admin_service.create_organization({
            name: raw.name,
            slug: raw.slug || to_snake_slug(raw.name) || undefined,
            phone: raw.phone || undefined,
            email: raw.email || undefined,
            currency_code: raw.currency_code,
            currency_symbol,
            max_employees: Number(raw.max_employees),
            address: raw.address || undefined,
            owner_full_name: raw.owner_full_name || undefined,
            owner_email: raw.owner_email || undefined,
            owner_phone: raw.owner_phone || undefined,
            owner_password: raw.owner_password || undefined,
          });

    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialog_ref.close(res.organization);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || 'Failed to save organization';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
