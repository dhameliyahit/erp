import { StorageType } from '../models/inventory.models';

export interface SelectOption<T = string> {
  value: T;
  label: string;
}

export const BRAND_OPTIONS: SelectOption[] = [
  { value: 'dell', label: 'Dell' },
  { value: 'hp', label: 'HP' },
  { value: 'lenovo', label: 'Lenovo' },
  { value: 'other', label: 'Other' },
];

export const SERIES_BY_BRAND: Record<string, SelectOption[]> = {
  dell: [
    { value: 'latitude', label: 'Latitude' },
    { value: 'inspiron', label: 'Inspiron' },
    { value: 'vostro', label: 'Vostro' },
    { value: 'precision', label: 'Precision' },
    { value: 'xps', label: 'XPS' },
    { value: 'other', label: 'Other' },
  ],
  hp: [
    { value: 'elitebook', label: 'EliteBook' },
    { value: 'probook', label: 'ProBook' },
    { value: 'zbook', label: 'ZBook' },
    { value: 'pavilion', label: 'Pavilion' },
    { value: 'other', label: 'Other' },
  ],
  lenovo: [
    { value: 'thinkpad', label: 'ThinkPad' },
    { value: 'ideapad', label: 'IdeaPad' },
    { value: 'thinkbook', label: 'ThinkBook' },
    { value: 'other', label: 'Other' },
  ],
  other: [{ value: 'other', label: 'Other' }],
};

export const STORAGE_TYPE_OPTIONS: SelectOption<StorageType>[] = [
  { value: 'nvme', label: 'M.2 NVMe' },
  { value: 'm2_sata', label: 'M.2 SATA (M.2)' },
  { value: 'sata_ssd', label: 'SATA SSD (2.5")' },
  { value: 'hdd', label: 'HDD' },
  { value: 'other', label: 'Other' },
];

export function get_series_options(brand: string): SelectOption[] {
  const key = (brand || '').trim().toLowerCase();
  return SERIES_BY_BRAND[key] ?? SERIES_BY_BRAND['other'];
}

export function compose_model(series: string, model_no: string): string {
  const clean_series = (series || '').trim().toLowerCase();
  const clean_model = (model_no || '').trim().toLowerCase();
  if (!clean_series || clean_series === 'other') {
    return clean_model;
  }
  return clean_model ? `${clean_series} ${clean_model}` : clean_series;
}

export function split_brand_and_model(
  brand: string,
  full_model: string
): { brand_choice: string; custom_brand: string; series: string; model_no: string } {
  const clean_brand = (brand || '').trim().toLowerCase();
  const is_known_brand = ['dell', 'hp', 'lenovo'].includes(clean_brand);
  const brand_choice = is_known_brand ? clean_brand : clean_brand ? 'other' : 'dell';
  const custom_brand = is_known_brand ? '' : clean_brand;

  const clean_model = (full_model || '').trim().toLowerCase();
  const series_list = get_series_options(brand_choice).filter((s) => s.value !== 'other');
  const matched = series_list.find(
    (s) => clean_model === s.value || clean_model.startsWith(`${s.value} `)
  );

  if (matched) {
    return {
      brand_choice,
      custom_brand,
      series: matched.value,
      model_no: clean_model.slice(matched.value.length).trim(),
    };
  }

  return {
    brand_choice,
    custom_brand,
    series: clean_model ? 'other' : series_list[0]?.value ?? 'other',
    model_no: clean_model,
  };
}

function ordinal_suffix(gen_num: number): string {
  if (gen_num % 100 >= 11 && gen_num % 100 <= 13) return `${gen_num}th`;
  switch (gen_num % 10) {
    case 1:
      return `${gen_num}st`;
    case 2:
      return `${gen_num}nd`;
    case 3:
      return `${gen_num}rd`;
    default:
      return `${gen_num}th`;
  }
}

export function compose_processor(cpu_i: string | number, cpu_gen: string | number): string {
  const i_clean = String(cpu_i ?? '').replace(/[^0-9]/g, '');
  const gen_clean = String(cpu_gen ?? '').replace(/[^0-9]/g, '');
  if (!i_clean && !gen_clean) return '';
  const parts: string[] = [];
  if (i_clean) parts.push(`i${i_clean}`);
  if (gen_clean) parts.push(`${ordinal_suffix(Number(gen_clean))} gen`);
  return parts.join(' ');
}

export function parse_processor(raw: string | null | undefined): { cpu_i: string; cpu_gen: string } {
  const clean = (raw || '').trim().toLowerCase();
  const i_match = clean.match(/i\s*([0-9]+)/);
  const gen_match = clean.match(/([0-9]+)(?:st|nd|rd|th)?\s*gen/);
  return {
    cpu_i: i_match ? i_match[1] : '',
    cpu_gen: gen_match ? gen_match[1] : '',
  };
}

export function compose_size(num_val: string | number, unit: 'gb' | 'tb' = 'gb'): string {
  const clean = String(num_val ?? '').replace(/[^0-9.]/g, '');
  if (!clean) return '';
  return `${clean}${unit}`;
}

export function parse_size(raw: string | null | undefined): { value: string; unit: 'gb' | 'tb' } {
  const clean = (raw || '').trim().toLowerCase();
  const unit: 'gb' | 'tb' = clean.includes('tb') ? 'tb' : 'gb';
  const match = clean.match(/([0-9]+(?:\.[0-9]+)?)/);
  return {
    value: match ? match[1] : '',
    unit,
  };
}
