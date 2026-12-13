import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { Supplier } from '../../../core/models/inventory.models';
import { DisplayLabelPipe } from '../../../shared/pipes/display_label.pipe';

export interface SupplierDetailDialogData {
  supplier: Supplier;
  can_edit: boolean;
}

@Component({
  selector: 'app-supplier-detail-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatIconModule, MatDividerModule, DisplayLabelPipe],
  templateUrl: './supplier-detail-dialog.component.html',
  styleUrl: './supplier-detail-dialog.component.css',
})
export class SupplierDetailDialogComponent {
  private readonly dialog_ref = inject(MatDialogRef<SupplierDetailDialogComponent>);
  readonly data = inject<SupplierDetailDialogData>(MAT_DIALOG_DATA);

  edit(): void {
    this.dialog_ref.close('edit');
  }
}
