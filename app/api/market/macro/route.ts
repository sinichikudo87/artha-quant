import { NextResponse } from 'next/server';
import type { MacroTickerItem } from '@/lib/market-types';

const MACRO_UNIVERSE: Array<{
  symbol: string;
  label: string;
  unit: string;
}> = [
  { symbol: 'IDR=X', label: 'USD/IDR', unit: 'IDR' },
  { symbol: 'GC=F', label: 'Emas', unit: 'USD' },
  { symbol: 'CL=F', label: 'Minyak WTI', unit: 'USD' },
  { symbol: '^GSPC', label: 'S&P 500', unit: 'PTS' },
  { symbol: 'BTC-USD', label: 'Bitcoin', unit: 'USD' },
];

let macroCache: { items: MacroTickerItem[]; fetchedAt: number; expiresAt: number } | null = null;

async function fetchMacroTicker(entry: {
  symbol: string;
  label: string;
  unit: string;
}): Promise<MacroTickerItem | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      entry.symbol
    )}?interval=1d&range=5d&includePrePost=false`;

    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) return null;

    const price = Number(meta.regularMarketPrice);
    const prev = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
    if (!Number.isFinite(price) || price <= 0) return null;

    const changePercent =
      prev > 0 ? ((price - prev) / prev) * 100 : 0;

    return {
      symbol: entry.symbol,
      label: entry.label,
      unit: entry.unit,
      price: Number(price.toFixed(entry.unit === 'IDR' ? 0 : 2)),
      changePercent: Number(changePercent.toFixed(2)),
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const now = Date.now();
  if (macroCache && now < macroCache.expiresAt) {
    return NextResponse.json({
      items: macroCache.items,
      fetchedAt: macroCache.fetchedAt,
    });
  }

  const settled = await Promise.allSettled(MACRO_UNIVERSE.map(fetchMacroTicker));
  const items = settled
    .filter(
      (r): r is PromiseFulfilledResult<MacroTickerItem | null> =>
        r.status === 'fulfilled' && r.value !== null
    )
    .map((r) => r.value as MacroTickerItem);

  const fetchedAt = Date.now();
  if (items.length > 0) {
    macroCache = {
      items,
      fetchedAt,
      expiresAt: fetchedAt + 20_000,
    };
  }

  return NextResponse.json({ items, fetchedAt });
}
