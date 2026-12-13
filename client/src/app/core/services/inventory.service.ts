import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  ActivityLog,
  BoxStatus,
  ConditionGrade,
  InwardBox,
  InwardBoxExpectedItem,
  LaptopStatus,
  LaptopStatusLog,
  LaptopSummaryResponse,
  LaptopUnit,
  StorageType,
  Supplier,
} from '../models/inventory.models';

export interface SaveSupplierPayload {
  name?: string;
  phone?: string;
  city?: string;
  notes?: string;
  is_active?: boolean;
}

export interface CreateBoxPayload {
  supplier_id?: number | null;
  box_date?: string;
  notes?: string;
  expected_items?: Array<{
    brand: string;
    model: string;
    specs_summary?: string;
    expected_qty: number;
  }>;
}

export interface BoxCheckinPayload {
  serial_numbers: string[];
  brand: string;
  model: string;
  processor?: string;
  ram_gb?: string;
  storage_type?: StorageType;
  storage_gb?: string;
  screen_size?: string;
  condition_grade?: ConditionGrade;
  status?: LaptopStatus;
  issue_notes?: string;
  purchase_cost?: number | null;
}

export interface SaveLaptopPayload {
  serial_number?: string;
  brand?: string;
  model?: string;
  processor?: string;
  ram_gb?: string;
  storage_type?: StorageType;
  storage_gb?: string;
  screen_size?: string;
  condition_grade?: ConditionGrade;
  status?: LaptopStatus;
  issue_notes?: string;
  repair_notes?: string;
  box_id?: number | null;
  supplier_id?: number | null;
  purchase_cost?: number | null;
}

export interface UpdateLaptopStatusPayload {
  status: LaptopStatus;
  note?: string;
  issue_notes?: string;
  repair_notes?: string;
}

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(HttpClient);

  // Suppliers
  get_suppliers(search = '', active_only = false, deleted_only = false): Observable<{ suppliers: Supplier[] }> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    if (active_only) params = params.set('active_only', 'true');
    if (deleted_only) params = params.set('deleted_only', 'true');
    return this.http.get<{ suppliers: Supplier[] }>('/api/suppliers', { params });
  }

  create_supplier(payload: SaveSupplierPayload): Observable<{ supplier: Supplier }> {
    return this.http.post<{ supplier: Supplier }>('/api/suppliers', payload);
  }

  update_supplier(id: number, payload: SaveSupplierPayload): Observable<{ supplier: Supplier }> {
    return this.http.patch<{ supplier: Supplier }>(`/api/suppliers/${id}`, payload);
  }

  delete_supplier(id: number, note?: string): Observable<{ deleted: boolean; id: number }> {
    return this.http.delete<{ deleted: boolean; id: number }>(`/api/suppliers/${id}`, {
      body: { note },
    });
  }

  restore_supplier(id: number): Observable<{ supplier: Supplier }> {
    return this.http.post<{ supplier: Supplier }>(`/api/suppliers/${id}/restore`, {});
  }

  // Inward Boxes
  get_boxes(search = '', status = '', date = '', deleted_only = false): Observable<{ boxes: InwardBox[] }> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    if (status.trim()) params = params.set('status', status.trim());
    if (date.trim()) params = params.set('date', date.trim());
    if (deleted_only) params = params.set('deleted_only', 'true');
    return this.http.get<{ boxes: InwardBox[] }>('/api/boxes', { params });
  }

  create_box(payload: CreateBoxPayload): Observable<{ box: InwardBox }> {
    return this.http.post<{ box: InwardBox }>('/api/boxes', payload);
  }

  get_box_detail(id: number): Observable<{
    box: InwardBox;
    expected_items: InwardBoxExpectedItem[];
    laptops: LaptopUnit[];
    activity_logs: ActivityLog[];
  }> {
    return this.http.get<{
      box: InwardBox;
      expected_items: InwardBoxExpectedItem[];
      laptops: LaptopUnit[];
      activity_logs: ActivityLog[];
    }>(`/api/boxes/${id}`);
  }

  update_box(
    id: number,
    payload: {
      box_date?: string;
      supplier_id?: number | null;
      notes?: string;
      status?: BoxStatus;
    }
  ): Observable<{ box: InwardBox }> {
    return this.http.patch<{ box: InwardBox }>(`/api/boxes/${id}`, payload);
  }

  delete_box(id: number, note?: string): Observable<{ deleted: boolean; id: number }> {
    return this.http.delete<{ deleted: boolean; id: number }>(`/api/boxes/${id}`, {
      body: { note },
    });
  }

  restore_box(id: number): Observable<{ box: InwardBox }> {
    return this.http.post<{ box: InwardBox }>(`/api/boxes/${id}/restore`, {});
  }

  check_in_box(
    box_id: number,
    payload: BoxCheckinPayload
  ): Observable<{ added_count: number; received_total_qty: number; box_status: BoxStatus }> {
    return this.http.post<{ added_count: number; received_total_qty: number; box_status: BoxStatus }>(
      `/api/boxes/${box_id}/check_in`,
      payload
    );
  }

  // Laptops
  get_laptop_summary(search = ''): Observable<LaptopSummaryResponse> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<LaptopSummaryResponse>('/api/laptops/summary', { params });
  }

  get_laptops(filters: {
    search?: string;
    status?: string;
    brand?: string;
    model?: string;
    box_id?: number;
    deleted_only?: boolean;
  }): Observable<{ laptops: LaptopUnit[] }> {
    let params = new HttpParams();
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.status?.trim()) params = params.set('status', filters.status.trim());
    if (filters.brand?.trim()) params = params.set('brand', filters.brand.trim());
    if (filters.model?.trim()) params = params.set('model', filters.model.trim());
    if (filters.box_id) params = params.set('box_id', String(filters.box_id));
    if (filters.deleted_only) params = params.set('deleted_only', 'true');
    return this.http.get<{ laptops: LaptopUnit[] }>('/api/laptops', { params });
  }

  get_laptop_detail(id: number): Observable<{
    laptop: LaptopUnit;
    logs: LaptopStatusLog[];
    activity_logs: ActivityLog[];
  }> {
    return this.http.get<{
      laptop: LaptopUnit;
      logs: LaptopStatusLog[];
      activity_logs: ActivityLog[];
    }>(`/api/laptops/${id}`);
  }

  create_laptop(payload: SaveLaptopPayload): Observable<{ laptop: LaptopUnit }> {
    return this.http.post<{ laptop: LaptopUnit }>('/api/laptops', payload);
  }

  update_laptop(id: number, payload: SaveLaptopPayload): Observable<{ laptop: LaptopUnit }> {
    return this.http.patch<{ laptop: LaptopUnit }>(`/api/laptops/${id}`, payload);
  }

  update_laptop_status(
    id: number,
    payload: UpdateLaptopStatusPayload
  ): Observable<{ laptop: LaptopUnit }> {
    return this.http.patch<{ laptop: LaptopUnit }>(`/api/laptops/${id}/status`, payload);
  }

  bulk_update_laptop_status(
    ids: number[],
    status: LaptopStatus,
    note?: string
  ): Observable<{ updated_count: number; status: LaptopStatus }> {
    return this.http.patch<{ updated_count: number; status: LaptopStatus }>(
      '/api/laptops/bulk_status',
      { ids, status, note }
    );
  }

  delete_laptop(id: number, note?: string): Observable<{ deleted: boolean; id: number }> {
    return this.http.delete<{ deleted: boolean; id: number }>(`/api/laptops/${id}`, {
      body: { note },
    });
  }

  restore_laptop(id: number): Observable<{ laptop: LaptopUnit }> {
    return this.http.post<{ laptop: LaptopUnit }>(`/api/laptops/${id}/restore`, {});
  }

  // Activity & Audit Logs
  get_activity_logs(filters: {
    entity_type?: string;
    entity_id?: number;
    action?: string;
    search?: string;
    limit?: number;
  } = {}): Observable<{ logs: ActivityLog[] }> {
    let params = new HttpParams();
    if (filters.entity_type?.trim()) params = params.set('entity_type', filters.entity_type.trim());
    if (filters.entity_id) params = params.set('entity_id', String(filters.entity_id));
    if (filters.action?.trim()) params = params.set('action', filters.action.trim());
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.limit) params = params.set('limit', String(filters.limit));
    return this.http.get<{ logs: ActivityLog[] }>('/api/activity', { params });
  }
}
