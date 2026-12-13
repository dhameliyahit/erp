export type UserRole = 'super_admin' | 'owner' | 'employee';
export type OrgStatus = 'active' | 'suspended';

export interface Organization {
  id: number;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  currency_code: string;
  currency_symbol: string;
  max_employees: number;
  status: OrgStatus;
  total_users?: number;
  owner_count?: number;
  employee_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ErpUser {
  id: number;
  organization_id: number | null;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active?: number | boolean;
  organization?: Pick<
    Organization,
    'id' | 'name' | 'slug' | 'currency_code' | 'currency_symbol' | 'status'
  > | null;
  created_at?: string;
  updated_at?: string;
}

export interface LoginResponse {
  token: string;
  user: ErpUser;
}

export interface AdminOverview {
  total_organizations: number;
  active_organizations: number;
  suspended_organizations: number;
  total_owners: number;
  total_employees: number;
  active_org_users: number;
}
