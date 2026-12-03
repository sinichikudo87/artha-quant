export function formatPrice(value: number | null | undefined, currency = 'USD'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const isIDR = currency.toUpperCase() === 'IDR';

  if (isIDR) {
    const absFormatted = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.abs(value));
    return value < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase() === 'USD' ? 'USD' : currency,
    minimumFractionDigits: value < 10 ? 4 : 2,
    maximumFractionDigits: value < 10 ? 4 : 2,
  }).format(value);
}

export function formatRawNumber(value: number | null | undefined, currency = 'USD'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const isIDR = currency.toUpperCase() === 'IDR';
  return new Intl.NumberFormat(isIDR ? 'id-ID' : 'en-US', {
    minimumFractionDigits: isIDR ? 0 : value < 10 ? 4 : 2,
    maximumFractionDigits: isIDR ? 0 : value < 10 ? 4 : 2,
  }).format(value);
}

export function formatCompactVolume(vol: number | null | undefined): string {
  if (vol === null || vol === undefined || !Number.isFinite(vol)) return '—';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return String(Math.round(vol));
}

export function formatTimeShort(ts: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ts));
}
