import { BreakpointObserver } from '@angular/cdk/layout';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { DisplayLabelPipe } from '../pipes/display_label.pipe';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  section: string;
}

const SIDEBAR_STORAGE_KEY = 'erp_sidebar_collapsed';

@Component({
  selector: 'app-erp-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatDividerModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatTooltipModule,
    MatRippleModule,
    DisplayLabelPipe,
  ],
  templateUrl: './erp-shell.component.html',
  styleUrl: './erp-shell.component.css',
})
export class ErpShellComponent {
  private readonly auth = inject(AuthService);
  private readonly breakpoint = inject(BreakpointObserver);

  readonly user = this.auth.user;
  readonly mobile_drawer_open = signal(false);
  readonly sidebar_collapsed = signal(localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1');

  readonly is_mobile = toSignal(
    this.breakpoint.observe(['(max-width: 767px)']).pipe(map((state) => state.matches)),
    { initialValue: false }
  );

  readonly is_rail = computed(() => !this.is_mobile() && this.sidebar_collapsed());

  readonly user_initials = computed(() => {
    const name = (this.user()?.full_name || 'U').trim();
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  readonly nav_items = computed<NavItem[]>(() => {
    const role = this.user()?.role;
    if (role === 'super_admin') {
      return [
        { label: 'Dashboard', icon: 'space_dashboard', route: '/admin/dashboard', section: 'Main' },
        { label: 'Organizations', icon: 'domain', route: '/admin/organizations', section: 'Management' },
      ];
    }
    if (role === 'owner') {
      return [
        { label: 'Dashboard', icon: 'space_dashboard', route: '/owner/dashboard', section: 'Main' },
        { label: 'Stock Finder', icon: 'laptop_chromebook', route: '/inventory/stock', section: 'Inventory' },
        { label: 'Inward Boxes', icon: 'inventory_2', route: '/inventory/boxes', section: 'Inventory' },
        { label: 'QC & Repair', icon: 'build_circle', route: '/inventory/qc', section: 'Inventory' },
        { label: 'Suppliers', icon: 'local_shipping', route: '/inventory/suppliers', section: 'Inventory' },
        { label: 'Activity Log', icon: 'history', route: '/inventory/history', section: 'Inventory' },
        { label: 'Team', icon: 'groups', route: '/owner/team', section: 'Management' },
        { label: 'Settings', icon: 'tune', route: '/owner/settings', section: 'System' },
      ];
    }
    return [
      { label: 'Workspace', icon: 'fact_check', route: '/employee/workspace', section: 'Operations' },
      { label: 'Stock Finder', icon: 'laptop_chromebook', route: '/inventory/stock', section: 'Inventory' },
      { label: 'Inward Boxes', icon: 'inventory_2', route: '/inventory/boxes', section: 'Inventory' },
      { label: 'QC & Repair', icon: 'build_circle', route: '/inventory/qc', section: 'Inventory' },
      { label: 'Activity Log', icon: 'history', route: '/inventory/history', section: 'Inventory' },
    ];
  });

  readonly mobile_bottom_items = computed<NavItem[]>(() => {
    const items = this.nav_items();
    if (this.user()?.role === 'owner') {
      return [
        items[0], // Dashboard
        items[1], // Stock Finder
        items[2], // Inward Boxes
        items[3], // QC & Repair
        items[6], // Team
      ];
    }
    return items.slice(0, 4);
  });

  toggle_sidebar(): void {
    if (this.is_mobile()) {
      this.mobile_drawer_open.update((open) => !open);
      return;
    }
    const next = !this.sidebar_collapsed();
    this.sidebar_collapsed.set(next);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
  }

  close_mobile_drawer(): void {
    if (this.is_mobile()) {
      this.mobile_drawer_open.set(false);
    }
  }

  logout(): void {
    this.auth.logout(true);
  }
}
