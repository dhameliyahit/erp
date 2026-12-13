/**
 * Shared input normalization helpers.
 * Enforces trim + lowercase (and space_to_underscore for slugs/codes).
 */

export function normalize_text(value) {
  if (value === undefined || value === null) return null;
  const cleaned = String(value).trim().replace(/\s+/g, ' ').toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

export function normalize_required_text(value) {
  return normalize_text(value) || '';
}

export function normalize_email(value) {
  if (value === undefined || value === null) return null;
  const cleaned = String(value).trim().toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

export function normalize_phone(value) {
  if (value === undefined || value === null) return null;
  const cleaned = String(value).trim().replace(/\s+/g, '').toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

export function normalize_slug(value) {
  if (value === undefined || value === null) return '';
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function normalize_code(value) {
  if (value === undefined || value === null) return null;
  const cleaned = String(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  return cleaned.length > 0 ? cleaned : null;
}
