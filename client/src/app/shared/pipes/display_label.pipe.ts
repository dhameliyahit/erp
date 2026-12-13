import { Pipe, PipeTransform } from '@angular/core';

const SPECIAL_LABELS: Record<string, string> = {
  m2_sata: 'M.2 SATA',
  sata_ssd: 'SATA SSD',
  nvme: 'M.2 NVMe',
  hdd: 'HDD',
  hp: 'HP',
  xps: 'XPS',
};

@Pipe({
  name: 'displayLabel',
  standalone: true,
})
export class DisplayLabelPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '—';
    const key = value.trim().toLowerCase();
    if (SPECIAL_LABELS[key]) {
      return SPECIAL_LABELS[key];
    }
    return value
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }
}
