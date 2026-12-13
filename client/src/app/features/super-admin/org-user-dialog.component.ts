import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ErpUser } from '../../core/models/erp.models';
import { AdminService } from '../../core/services/admin.service';
import { ToastService } from '../../core/services/toast.service';

export interface OrgUserDialogData {
  org_id: number;
  user?: ErpUser;
}

@Component({
  selector: 'app-org-user-dialog',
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
  templateUrl: './org-user-dialog.component.html',
  styleUrl: './org-user-dialog.component.css',
})
export class OrgUserDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly admin_service = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly dialog_ref = inject(MatDialogRef<OrgUserDialogComponent>);
  private readonly data = inject<OrgUserDialogData>(MAT_DIALOG_DATA);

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
    role: [(this.data.user?.role === 'owner' ? 'owner' : 'employee') as 'owner' | 'employee'],
    password: ['', this.is_edit ? [] : [Validators.required, Validators.minLength(6)]],
  });

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const request =
      this.is_edit && this.data.user
        ? this.admin_service.update_org_user(this.data.org_id, this.data.user.id, {
            full_name: raw.full_name,
            phone: raw.phone,
            role: raw.role,
            ...(raw.password ? { password: raw.password } : {}),
          })
        : this.admin_service.create_org_user(this.data.org_id, {
            full_name: raw.full_name,
            email: raw.email,
            phone: raw.phone,
            role: raw.role,
            password: raw.password,
          });

    request.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialog_ref.close(res.user);
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err?.error?.message || 'Failed to save user';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
