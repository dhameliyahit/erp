import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LaptopSummaryResponse } from '../../core/models/inventory.models';
import { AuthService } from '../../core/services/auth.service';
import { InventoryService } from '../../core/services/inventory.service';
import { DisplayLabelPipe } from '../../shared/pipes/display_label.pipe';

@Component({
  selector: 'app-employee-workspace',
  standalone: true,
  imports: [CommonModule, RouterLink, MatButtonModule, MatIconModule, DisplayLabelPipe],
  templateUrl: './employee-workspace.component.html',
  styleUrl: './employee-workspace.component.css',
})
export class EmployeeWorkspaceComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly inventory = inject(InventoryService);

  readonly user = this.auth.user;
  readonly summary = signal<LaptopSummaryResponse | null>(null);

  ngOnInit(): void {
    this.inventory.get_laptop_summary().subscribe({
      next: (res) => this.summary.set(res),
    });
  }
}
