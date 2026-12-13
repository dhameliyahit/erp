import { pool } from '../config/db.js';
import { normalize_code, normalize_text } from './sanitize.js';

function normalize_compare(val) {
  if (val === undefined || val === null || val === '') return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).trim().toLowerCase();
}

export function diff_changes(before_obj, after_obj, fields) {
  const changes = {};
  for (const field of fields) {
    if (after_obj[field] === undefined) continue;
    const old_val = normalize_compare(before_obj[field]);
    const new_val = normalize_compare(after_obj[field]);
    if (old_val !== new_val) {
      changes[field] = {
        old: before_obj[field] ?? null,
        new: after_obj[field] ?? null,
      };
    }
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

export async function log_activity(
  executor,
  {
    organization_id = null,
    entity_type,
    entity_id,
    entity_label = null,
    action,
    changes = null,
    note = null,
    performed_by_user_id = null,
  }
) {
  const db = executor || pool;
  await db.execute(
    `INSERT INTO t_activity_logs
       (organization_id, entity_type, entity_id, entity_label, action, changes_json, note, performed_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      organization_id,
      normalize_code(entity_type),
      Number(entity_id),
      normalize_text(entity_label),
      normalize_code(action),
      changes ? JSON.stringify(changes) : null,
      normalize_text(note),
      performed_by_user_id,
    ]
  );
}

export function sanitize_activity_row(row, role) {
  if (!row) return row;
  let parsed_changes = row.changes_json;
  if (typeof parsed_changes === 'string') {
    try {
      parsed_changes = JSON.parse(parsed_changes);
    } catch {
      parsed_changes = null;
    }
  }

  if (role === 'employee' && parsed_changes && typeof parsed_changes === 'object') {
    const { purchase_cost: _ignored, ...rest } = parsed_changes;
    parsed_changes = Object.keys(rest).length > 0 ? rest : null;
  }

  return {
    ...row,
    changes_json: parsed_changes,
  };
}
