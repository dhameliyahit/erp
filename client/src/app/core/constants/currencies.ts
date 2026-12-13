export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'inr', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  { code: 'usd', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'aed', symbol: 'د.إ', label: 'AED (د.إ) — UAE Dirham' },
  { code: 'eur', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'gbp', symbol: '£', label: 'GBP (£) — British Pound' },
  { code: 'sar', symbol: '﷼', label: 'SAR (﷼) — Saudi Riyal' },
  { code: 'sgd', symbol: 'S$', label: 'SGD (S$) — Singapore Dollar' },
  { code: 'aud', symbol: 'A$', label: 'AUD (A$) — Australian Dollar' },
  { code: 'cad', symbol: 'C$', label: 'CAD (C$) — Canadian Dollar' },
];

export function find_currency_symbol(code: string): string {
  const clean = (code || '').trim().toLowerCase();
  return CURRENCY_OPTIONS.find((item) => item.code === clean)?.symbol ?? '₹';
}
