import { Component, inject, signal } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { ToastContainerComponent } from './shared/components/toast/toast-container.component';

@Component({
  imports: [RouterOutlet, ToastContainerComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly icon_registry = inject(MatIconRegistry);
  protected readonly title = signal('erp_portal');

  constructor() {
    this.icon_registry.setDefaultFontSetClass('material-symbols-outlined');
  }
}
