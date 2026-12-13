import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminOverview, ErpUser, OrgStatus, Organization } from '../models/erp.models';

export interface CreateOrganizationPayload {
  name: string;
  slug?: string;
  phone?: string;
  email?: string;
  address?: string;
  currency_code?: string;
  currency_symbol?: string;
  max_employees?: number;
  owner_full_name?: string;
  owner_email?: string;
  owner_phone?: string;
  owner_password?: string;
}

export interface UpdateOrganizationPayload {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  currency_code?: string;
  currency_symbol?: string;
  max_employees?: number;
  status?: OrgStatus;
}

export interface SaveOrgUserPayload {
  full_name?: string;
  email?: string;
  phone?: string;
  role?: 'owner' | 'employee';
  password?: string;
  is_active?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  get_overview(): Observable<AdminOverview> {
    return this.http.get<AdminOverview>('/api/admin/overview');
  }

  get_organizations(search = '', status = ''): Observable<{ organizations: Organization[] }> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    if (status.trim()) params = params.set('status', status.trim());
    return this.http.get<{ organizations: Organization[] }>('/api/admin/organizations', { params });
  }

  create_organization(payload: CreateOrganizationPayload): Observable<{ organization: Organization }> {
    return this.http.post<{ organization: Organization }>('/api/admin/organizations', payload);
  }

  update_organization(id: number, payload: UpdateOrganizationPayload): Observable<{ organization: Organization }> {
    return this.http.patch<{ organization: Organization }>(`/api/admin/organizations/${id}`, payload);
  }

  get_org_users(
    org_id: number
  ): Observable<{ organization: Pick<Organization, 'id' | 'name' | 'slug' | 'max_employees' | 'status'>; users: ErpUser[] }> {
    return this.http.get<{
      organization: Pick<Organization, 'id' | 'name' | 'slug' | 'max_employees' | 'status'>;
      users: ErpUser[];
    }>(`/api/admin/organizations/${org_id}/users`);
  }

  create_org_user(org_id: number, payload: SaveOrgUserPayload): Observable<{ user: ErpUser }> {
    return this.http.post<{ user: ErpUser }>(`/api/admin/organizations/${org_id}/users`, payload);
  }

  update_org_user(org_id: number, user_id: number, payload: SaveOrgUserPayload): Observable<{ user: ErpUser }> {
    return this.http.patch<{ user: ErpUser }>(`/api/admin/organizations/${org_id}/users/${user_id}`, payload);
  }
}
