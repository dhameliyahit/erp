import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { InwardBox } from '../../../core/models/inventory.models';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';
import { BoxDialogComponent } from './box-dialog.component';

function today_iso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Component({
  selector: 'app-boxes-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatChipsModule,
    MatTableModule,
    MatProgressBarModule,
    MatTooltipModule,
    DisplayLabelPipe,
    EmptyStateComponent,
  ],
  templateUrl: './boxes-list.component.html',
  styleUrl: './boxes-list.component.css',
})
export class BoxesListComponent implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly displayed_columns = ['box_code', 'box_date', 'supplier', 'counts', 'status', 'actions'];
  readonly is_owner = computed(() => this.auth.role() === 'owner');
  readonly boxes = signal<InwardBox[]>([]);
  readonly loading = signal(true);
  readonly error_message = signal('');
  readonly status_filter = signal('');

  search = '';
  date_filter = '';

  ngOnInit(): void {
    this.load_boxes();
  }

  load_boxes(): void {
    this.loading.set(true);
    this.error_message.set('');
    this.inventory.get_boxes(this.search, this.status_filter(), this.date_filter).subscribe({
      next: (res) => {
        this.boxes.set(res.boxes);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        const msg = err?.error?.message || 'Failed to load inward boxes';
        this.error_message.set(msg);
        this.toast.error(msg);
      },
    });
  }

  set_today_filter(): void {
    this.date_filter = today_iso();
    this.load_boxes();
  }

  clear_date_filter(): void {
    this.date_filter = '';
    this.load_boxes();
  }

  on_status_change(value: string | undefined): void {
    this.status_filter.set(value ?? '');
    this.load_boxes();
  }

  open_box(box: InwardBox): void {
    this.router.navigate(['/inventory/boxes', box.id]);
  }

  open_create_dialog(box?: InwardBox): void {
    const ref = this.dialog.open(BoxDialogComponent, {
      width: '94vw',
      maxWidth: '640px',
      data: { box },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.toast.success(
          box ? `Box ${saved.box_code.toUpperCase()} updated` : `Box ${saved.box_code.toUpperCase()} created`
        );
        this.load_boxes();
        if (!box) {
          this.router.navigate(['/inventory/boxes', saved.id]);
        }
      }
    });
  }

  soft_delete(box: InwardBox): void {
    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '92vw',
      maxWidth: '420px',
      data: {
        title: 'Soft Delete Box',
        message: `Move box ${box.box_code.toUpperCase()} to deleted archive? You can restore it later from Activity & History.`,
        confirm_label: 'Delete Box',
        with_note: true,
      },
    });

    ref.afterClosed().subscribe((result) => {
      if (result?.confirmed) {
        this.inventory.delete_box(box.id, result.note).subscribe({
          next: () => {
            this.toast.success('Box soft deleted and logged');
            this.load_boxes();
          },
          error: (err) => {
            const msg = err?.error?.message || 'Failed to delete box';
            this.error_message.set(msg);
            this.toast.error(msg);
          },
        });
      }
    });
  }
}
