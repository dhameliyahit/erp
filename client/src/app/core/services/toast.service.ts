import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private next_id = 1;
  private readonly _toasts = signal<ToastItem[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(message: string, type: ToastType = 'info', duration_ms = 4000): void {
    const clean = (message || '').trim();
    if (!clean) return;

    const id = this.next_id++;
    this._toasts.update((list) => [...list, { id, type, message: clean }]);

    if (duration_ms > 0) {
      setTimeout(() => this.dismiss(id), duration_ms);
    }
  }

  success(message: string, duration_ms = 3500): void {
    this.show(message, 'success', duration_ms);
  }

  error(message: string, duration_ms = 5000): void {
    this.show(message, 'error', duration_ms);
  }

  warning(message: string, duration_ms = 4500): void {
    this.show(message, 'warning', duration_ms);
  }

  info(message: string, duration_ms = 3500): void {
    this.show(message, 'info', duration_ms);
  }

  dismiss(id: number): void {
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }
}
