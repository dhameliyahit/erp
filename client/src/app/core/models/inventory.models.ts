export type BoxStatus = 'expected' | 'checking' | 'completed' | 'discrepancy';

export type LaptopStatus =
  | 'received'
  | 'testing'
  | 'in_repair'
  | 'return_pending'
  | 'returned'
  | 'ready'
  | 'reserved'
  | 'packed'
  | 'dispatched'
  | 'sold';

export type StorageType = 'nvme' | 'm2_sata' | 'sata_ssd' | 'hdd' | 'other';
export type ConditionGrade = 'a' | 'b' | 'c';

export interface Supplier {
  id: number;
  organization_id: number;
  name: string;
  phone: string | null;
  city: string | null;
  notes: string | null;
  is_active: number | boolean;
  total_boxes?: number;
  total_laptops?: number;
  created_at?: string;
}

export interface InwardBoxExpectedItem {
  id?: number;
  box_id?: number;
  brand: string;
  model: string;
  specs_summary?: string | null;
  expected_qty: number;
  received_qty?: number;
}

export interface InwardBox {
  id: number;
  organization_id: number;
  supplier_id: number | null;
  supplier_name?: string | null;
  box_code: string;
  box_date: string;
  expected_total_qty: number;
  received_total_qty: number;
  status: BoxStatus;
  notes: string | null;
  created_by_name?: string | null;
  checked_by_name?: string | null;
  logged_units_count?: number;
  ready_units_count?: number;
  in_process_count?: number;
  return_count?: number;
  received_at?: string | null;
  created_at?: string;
}

export interface LaptopUnit {
  id: number;
  organization_id: number;
  box_id: number | null;
  box_code?: string | null;
  box_date?: string | null;
  supplier_id: number | null;
  supplier_name?: string | null;
  serial_number: string;
  brand: string;
  model: string;
  processor: string | null;
  ram_gb: string | null;
  storage_type: StorageType;
  storage_gb: string | null;
  screen_size: string | null;
  condition_grade: ConditionGrade;
  status: LaptopStatus;
  issue_notes: string | null;
  repair_notes: string | null;
  purchase_cost?: number | string | null;
  tested_by_name?: string | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface LaptopStatusLog {
  id: number;
  laptop_unit_id: number;
  from_status: string | null;
  to_status: string;
  note: string | null;
  changed_by_name?: string | null;
  created_at: string;
}

export interface LaptopModelSummary {
  brand: string;
  model: string;
  ready_count: number;
  received_count: number;
  testing_count: number;
  in_repair_count: number;
  return_pending_count: number;
  returned_count: number;
  total_count: number;
}

export interface LaptopSummaryResponse {
  totals: {
    ready_count: number;
    received_count: number;
    testing_count: number;
    in_repair_count: number;
    return_pending_count: number;
    returned_count: number;
    total_count: number;
  };
  models: LaptopModelSummary[];
}

export type ActivityAction = 'create' | 'update' | 'status_change' | 'soft_delete' | 'restore';
export type ActivityEntityType = 'laptop' | 'box' | 'supplier' | 'user' | 'organization';

export interface ActivityLog {
  id: number;
  organization_id: number | null;
  entity_type: ActivityEntityType | string;
  entity_id: number;
  entity_label: string | null;
  action: ActivityAction | string;
  changes_json: Record<string, { old: unknown; new: unknown }> | null;
  note: string | null;
  performed_by_user_id: number | null;
  performed_by_name?: string | null;
  performed_by_role?: string | null;
  created_at: string;
}
