import { NextResponse } from 'next/server';
import { IDX_STOCKS_CATALOG } from '@/lib/idx-directory';
import {
  calcBollingerBands,
  calcEMA,
  calcMACD,
  calcRSI,
} from '@/lib/indicators';
import type {
  Candle,
  ScreenerPayload,
  ScreenerStockItem,
} from '@/lib/market-types';

const GLOBAL_UNIVERSE: Array<{
  symbol: string;
  code: string;
  name: string;
  sector: string;
}> = [
  { symbol: 'NVDA', code: 'NVDA', name: 'NVIDIA Corporation', sector: 'Semikonduktor & AI' },
  { symbol: 'AAPL', code: 'AAPL', name: 'Apple Inc.', sector: 'Teknologi Konsumer' },
  { symbol: 'MSFT', code: 'MSFT', name: 'Microsoft Corporation', sector: 'Cloud & Software' },
  { symbol: 'TSLA', code: 'TSLA', name: 'Tesla, Inc.', sector: 'Otomotif & EV' },
  { symbol: 'AMZN', code: 'AMZN', name: 'Amazon.com, Inc.', sector: 'E-Commerce & Cloud' },
  { symbol: 'META', code: 'META', name: 'Meta Platforms, Inc.', sector: 'Media & AI' },
  { symbol: 'GOOGL', code: 'GOOGL', name: 'Alphabet Inc.', sector: 'Cloud & Search' },
  { symbol: 'AMD', code: 'AMD', name: 'Advanced Micro Devices', sector: 'Semikonduktor & AI' },
];

let screenerCache: { data: ScreenerPayload; expiresAt: number } | null = null;

async function scanSingleTicker(entry: {
  symbol: string;
  code: string;
  name: string;
  sector: string;
  marketType: 'IDX' | 'GLOBAL';
}): Promise<ScreenerStockItem | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      entry.symbol
    )}?interval=1d&range=3mo&includePrePost=false`;

    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(6500),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result?.meta) return null;

    const meta = result.meta;
    const timestamps: number[] = result.timestamp ?? [];
    const q = result.indicators?.quote?.[0];
    const candles: Candle[] = [];
    const seen = new Set<number>();

    if (q && timestamps.length > 0) {
      for (let i = 0; i < timestamps.length; i++) {
        const ts = timestamps[i];
        const open = q.open?.[i];
        const high = q.high?.[i];
        const low = q.low?.[i];
        const close = q.close?.[i];
        const volume = q.volume?.[i] ?? 0;

        if (
          ts != null &&
          open != null &&
          high != null &&
          low != null &&
          close != null &&
          Number.isFinite(close) &&
          !seen.has(ts)
        ) {
          seen.add(ts);
          candles.push({
            time: ts,
            open: Number(open.toFixed(4)),
            high: Number(high.toFixed(4)),
            low: Number(low.toFixed(4)),
            close: Number(close.toFixed(4)),
            volume: Math.max(0, Math.round(volume ?? 0)),
          });
        }
      }
    }

    candles.sort((a, b) => a.time - b.time);
    if (candles.length < 15) return null;

    const last = candles[candles.length - 1];
    const prev =
      meta.chartPreviousClose ??
      meta.previousClose ??
      (candles.length >= 2 ? candles[candles.length - 2].close : last.open);
    const price = meta.regularMarketPrice ?? last.close;
    const changePercent = prev > 0 ? ((price - prev) / prev) * 100 : 0;

    const recentVols = candles.slice(-20).map((c) => c.volume);
    const avgVolume =
      recentVols.length > 0
        ? Math.round(recentVols.reduce((a, b) => a + b, 0) / recentVols.length)
        : last.volume;
    const volume = meta.regularMarketVolume ?? last.volume;
    const volumeRatio = avgVolume > 0 ? volume / avgVolume : 1;

    const rsiPoints = calcRSI(candles, 14);
    const ema20Points = calcEMA(candles, 20);
    const ema50Points = calcEMA(candles, 50);
    const macdPoints = calcMACD(candles, 12, 26, 9);
    const bbPoints = calcBollingerBands(candles, 20, 2);

    const rsi14 = rsiPoints.length > 0 ? rsiPoints[rsiPoints.length - 1].value : null;
    const ema20 = ema20Points.length > 0 ? ema20Points[ema20Points.length - 1].value : null;
    const ema50 = ema50Points.length > 0 ? ema50Points[ema50Points.length - 1].value : null;
    const macdHistogram =
      macdPoints.length > 0 ? macdPoints[macdPoints.length - 1].histogram : null;

    const goldenCross = Boolean(ema20 !== null && ema50 !== null && ema20 > ema50);
    const aboveEma20 = Boolean(ema20 !== null && price >= ema20);

    let bbPosition: ScreenerStockItem['bbPosition'] = null;
    if (bbPoints.length > 0) {
      const latestBB = bbPoints[bbPoints.length - 1];
      if (price >= latestBB.upper) bbPosition = 'UPPER';
      else if (price <= latestBB.lower) bbPosition = 'LOWER';
      else bbPosition = 'MIDDLE';
    }

    return {
      symbol: entry.symbol,
      code: entry.code,
      name: entry.name,
      exchange: entry.marketType === 'IDX' ? 'IDX' : meta.exchangeName || 'US',
      currency: meta.currency || (entry.marketType === 'IDX' ? 'IDR' : 'USD'),
      marketType: entry.marketType,
      sector: entry.sector,
      price: Number(price.toFixed(4)),
      changePercent: Number(changePercent.toFixed(2)),
      volume,
      avgVolume,
      volumeRatio: Number(volumeRatio.toFixed(2)),
      rsi14,
      ema20,
      ema50,
      goldenCross,
      aboveEma20,
      macdHistogram,
      bbPosition,
    };
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const now = Date.now();
    if (screenerCache && now < screenerCache.expiresAt) {
      return NextResponse.json(screenerCache.data);
    }

    const universe = [
      ...IDX_STOCKS_CATALOG.map((item) => ({
        symbol: item.symbol,
        code: item.code,
        name: item.name,
        sector: item.sector,
        marketType: 'IDX' as const,
      })),
      ...GLOBAL_UNIVERSE.map((item) => ({
        ...item,
        marketType: 'GLOBAL' as const,
      })),
    ];

    const settled = await Promise.allSettled(universe.map(scanSingleTicker));
    const items = settled
      .filter(
        (r): r is PromiseFulfilledResult<ScreenerStockItem | null> =>
          r.status === 'fulfilled' && r.value !== null
      )
      .map((r) => r.value as ScreenerStockItem);

    const payload: ScreenerPayload = {
      items,
      fetchedAt: Date.now(),
    };

    if (items.length > 0) {
      screenerCache = {
        data: payload,
        expiresAt: Date.now() + 20_000,
      };
    }

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menjalankan screener pasar.',
      },
      { status: 500 }
    );
  }
}
