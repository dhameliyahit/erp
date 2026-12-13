import { normalize_text } from '../../utils/sanitize.js';

export const LAPTOP_STATUSES = [
  'received',
  'testing',
  'in_repair',
  'return_pending',
  'returned',
  'ready',
  'reserved',
  'packed',
  'dispatched',
  'sold',
];

export const STORAGE_TYPES = ['nvme', 'm2_sata', 'sata_ssd', 'hdd', 'other'];
export const CONDITION_GRADES = ['a', 'b', 'c'];
export const BOX_STATUSES = ['expected', 'checking', 'completed', 'discrepancy'];

export function sanitize_laptop_for_role(row, role) {
  if (!row) return row;
  if (role === 'employee') {
    const { purchase_cost: _ignored, ...rest } = row;
    return rest;
  }
  return row;
}

export function build_search_tokens(search_raw) {
  const clean = normalize_text(search_raw);
  if (!clean) return [];
  return clean.split(' ').filter(Boolean).slice(0, 6);
}
