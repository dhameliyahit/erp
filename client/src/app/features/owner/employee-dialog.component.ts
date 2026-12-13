import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ErpUser } from '../../core/models/erp.models';
import { OrgService } from '../../core/services/org.service';
import { ToastService } from '../../core/services/toast.service';

export interface EmployeeDialogData {
  user?: ErpUser;
}

@Component({
  selector: 'app-employee-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  templateUrl: './employee-dialog.component.html',
  styleUrl: './employee-dialog.component.css',
})
export class EmployeeDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly org_service = inject(OrgService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<EmployeeDialogComponent>);
  private readonly data = inject<EmployeeDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};

  readonly is_edit = Boolean(this.data.user);
  readonly saving = signal(false);
  readonly error_message = signal('');

  readonly form = this.fb.nonNullable.group({
    full_name: [this.data.user?.full_name ?? '', [Validators.required]],
    email: [
      this.data.user?.email ?? '',
      this.is_edit ? [] : [Validators.required, Validators.email],
    ],
    phone: [this.data.user?.phone ?? ''],
    password: ['', this.is_edit ? [] : [Validators.required, Validators.minLength(6)]],
  });

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const request =
      this.is_edit && this.data.user
        ? this.org_service.update_employee(this.data.user.id, {
            full_name: raw.full_name,
            phone: raw.phone,
            ...(raw.password ? { password: raw.password } : {}),
          })
        : this.org_service.create_employee({
            full_name: raw.full_name,
            email: raw.email,
            phone: raw.phone,
            password: raw.password,
          });

    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialog_ref.close(res.user);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || 'Failed to save employee';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
