import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly hide_password = signal(true);
  readonly loading = signal(false);
  readonly error_message = signal('');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(4)]],
  });

  clear_error(): void {
    if (this.error_message()) {
      this.error_message.set('');
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.loading()) return;

    this.loading.set(true);
    this.error_message.set('');

    const raw = this.form.getRawValue();
    const email = raw.email.trim().toLowerCase();

    this.auth.login(email, raw.password).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.toast.success('Signed in successfully');
        this.router.navigateByUrl(this.auth.default_home_route(res.user.role));
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Unable to sign in. Please check your credentials.';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }
}
