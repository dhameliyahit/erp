import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ErpUser, Organization } from '../models/erp.models';

export interface UpdateOrgSettingsPayload {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  currency_code?: string;
  currency_symbol?: string;
}

export interface SaveEmployeePayload {
  full_name?: string;
  email?: string;
  phone?: string;
  password?: string;
  is_active?: boolean;
}

@Injectable({ providedIn: 'root' })
export class OrgService {
  private readonly http = inject(HttpClient);

  get_settings(): Observable<{ organization: Organization }> {
    return this.http.get<{ organization: Organization }>('/api/org/settings');
  }

  update_settings(payload: UpdateOrgSettingsPayload): Observable<{ organization: Organization }> {
    return this.http.patch<{ organization: Organization }>('/api/org/settings', payload);
  }

  get_users(): Observable<{ users: ErpUser[] }> {
    return this.http.get<{ users: ErpUser[] }>('/api/org/users');
  }

  get_user_detail(user_id: number): Observable<{
    user: ErpUser;
    stats: {
      checked_boxes_count: number;
      tested_laptops_count: number;
      status_updates_count: number;
    };
  }> {
    return this.http.get<{
      user: ErpUser;
      stats: {
        checked_boxes_count: number;
        tested_laptops_count: number;
        status_updates_count: number;
      };
    }>(`/api/org/users/${user_id}`);
  }

  create_employee(payload: SaveEmployeePayload): Observable<{ user: ErpUser }> {
    return this.http.post<{ user: ErpUser }>('/api/org/users', payload);
  }

  update_employee(user_id: number, payload: SaveEmployeePayload): Observable<{ user: ErpUser }> {
    return this.http.patch<{ user: ErpUser }>(`/api/org/users/${user_id}`, payload);
  }
}
