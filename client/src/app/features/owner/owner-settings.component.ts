import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { CURRENCY_OPTIONS, find_currency_symbol } from '../../core/constants/currencies';
import { AuthService } from '../../core/services/auth.service';
import { OrgService } from '../../core/services/org.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-owner-settings',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
  ],
  templateUrl: './owner-settings.component.html',
  styleUrl: './owner-settings.component.css',
})
export class OwnerSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly org_service = inject(OrgService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly currencies = CURRENCY_OPTIONS;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error_message = signal('');

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    phone: [''],
    email: [''],
    currency_code: ['inr', [Validators.required]],
    address: [''],
  });

  ngOnInit(): void {
    this.org_service.get_settings().subscribe({
      next: ({ organization }) => {
        this.form.patchValue({
          name: organization.name,
          phone: organization.phone ?? '',
          email: organization.email ?? '',
          currency_code: organization.currency_code || 'inr',
          address: organization.address ?? '',
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load settings';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const currency_symbol = find_currency_symbol(raw.currency_code);

    this.org_service
      .update_settings({
        name: raw.name,
        phone: raw.phone,
        email: raw.email,
        currency_code: raw.currency_code,
        currency_symbol,
        address: raw.address,
      })
      .subscribe({
        next: ({ organization }) => {
          this.saving.set(false);
          this.auth.update_stored_organization({
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
            currency_code: organization.currency_code,
            currency_symbol: organization.currency_symbol,
            status: organization.status,
          });
          this.toast.success('Organization settings saved');
        },
        error: (err) => {
          this.saving.set(false);
          const msg = err?.error?.message || 'Failed to save settings';
          this.error_message.set(msg);
          this.toast.error(msg);
        },
      });
  }
}
