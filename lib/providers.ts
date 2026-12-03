import type {
  Candle,
  IdxBoardItem,
  IdxMarketOverviewPayload,
  MarketAnalysisPayload,
  ProviderQuote,
  SearchTickerResult,
  WatchlistQuote,
} from './market-types';
import {
  IDX_INDICES,
  IDX_STOCKS_CATALOG,
  isIdxSymbol,
  resolveIdxAlias,
} from './idx-directory';

const SYMBOL_REGEX = /^[A-Za-z0-9.^=\-]{1,15}$/;
const ALLOWED_INTERVALS = new Set(['5m', '15m', '1h', '1d', '1wk']);
const ALLOWED_RANGES = new Set(['5d', '1mo', '3mo', '6mo', '1y', '2y', '5y']);

export function validateSymbol(raw: string): string {
  const resolved = resolveIdxAlias(raw);
  if (!SYMBOL_REGEX.test(resolved)) {
    throw new Error('Format simbol ticker tidak valid.');
  }
  return resolved;
}

export function sanitizeIntervalAndRange(interval?: string, range?: string): {
  interval: string;
  range: string;
} {
  const safeInterval = interval && ALLOWED_INTERVALS.has(interval) ? interval : '1d';
  let safeRange = range && ALLOWED_RANGES.has(range) ? range : '6mo';

  // Yahoo intraday constraints: 5m/15m max 1mo-60d, 1h max 2y
  if ((safeInterval === '5m' || safeInterval === '15m') && !['5d', '1mo'].includes(safeRange)) {
    safeRange = '1mo';
  }
  if (safeInterval === '1h' && ['2y', '5y'].includes(safeRange)) {
    safeRange = '6mo';
  }
  return { interval: safeInterval, range: safeRange };
}

interface YahooChartResult {
  meta: {
    symbol: string;
    shortName?: string;
    longName?: string;
    exchangeName?: string;
    currency?: string;
    regularMarketPrice?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketVolume?: number;
    regularMarketTime?: number;
  };
  timestamp?: number[];
  indicators?: {
    quote?: Array<{
      open?: Array<number | null>;
      high?: Array<number | null>;
      low?: Array<number | null>;
      close?: Array<number | null>;
      volume?: Array<number | null>;
    }>;
  };
}

async function fetchYahooNode(
  host: 'query1.finance.yahoo.com' | 'query2.finance.yahoo.com',
  symbol: string,
  interval: string,
  range: string
): Promise<{
  quote: ProviderQuote;
  candles: Candle[];
  meta?: YahooChartResult['meta'];
}> {
  const started = Date.now();
  const providerId = host.startsWith('query1') ? 'yahoo_primary' : 'yahoo_secondary';
  const providerName = host.startsWith('query1')
    ? 'Yahoo Finance Primary (Node US-East)'
    : 'Yahoo Finance Secondary (Node Edge)';

  try {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}&includePrePost=false`;

    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(7000),
    });

    const latencyMs = Date.now() - started;
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    const result: YahooChartResult | undefined = json?.chart?.result?.[0];
    if (!result || !result.meta) {
      throw new Error('Data ticker tidak ditemukan');
    }

    const meta = result.meta;
    const timestamps = result.timestamp ?? [];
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

    const lastCandle = candles[candles.length - 1];
    const price = meta.regularMarketPrice ?? lastCandle?.close ?? null;
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? null;
    const changePct =
      price != null && prevClose != null && prevClose > 0
        ? ((price - prevClose) / prevClose) * 100
        : null;

    return {
      meta,
      candles,
      quote: {
        providerId,
        providerName,
        tier: 'Gratis · OHLCV + Real-Time Quote',
        status: price != null ? 'active' : 'degraded',
        price,
        previousClose: prevClose,
        changePercent: changePct != null ? Number(changePct.toFixed(2)) : null,
        volume: meta.regularMarketVolume ?? lastCandle?.volume ?? null,
        latencyMs,
        timestamp: (meta.regularMarketTime ?? Math.floor(Date.now() / 1000)) * 1000,
        weight: host.startsWith('query1') ? 0.38 : 0.28,
      },
    };
  } catch (err) {
    return {
      candles: [],
      quote: {
        providerId,
        providerName,
        tier: 'Gratis · OHLCV + Real-Time Quote',
        status: 'degraded',
        price: null,
        previousClose: null,
        changePercent: null,
        volume: null,
        latencyMs: Date.now() - started,
        timestamp: Date.now(),
        weight: 0,
        note: err instanceof Error ? err.message : 'Gagal terhubung',
      },
    };
  }
}

async function fetchYahooSparkQuote(symbol: string): Promise<ProviderQuote> {
  const started = Date.now();
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/spark?symbols=${encodeURIComponent(
      symbol
    )}&range=1d&interval=5m`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    const item = json?.[symbol] ?? Object.values(json ?? {})[0];
    const closes: Array<number | null> = Array.isArray(item?.close) ? item.close : [];
    const lastClose = closes.filter((v): v is number => typeof v === 'number').at(-1) ?? null;
    const price =
      typeof item?.fulldayPrice === 'number' && Number.isFinite(item.fulldayPrice)
        ? item.fulldayPrice
        : lastClose;
    const prevClose =
      typeof item?.chartPreviousClose === 'number'
        ? item.chartPreviousClose
        : typeof item?.previousClose === 'number'
          ? item.previousClose
          : null;
    const changePct =
      typeof item?.fulldayChangePercent === 'number'
        ? item.fulldayChangePercent
        : price != null && prevClose != null && prevClose > 0
          ? ((price - prevClose) / prevClose) * 100
          : null;

    if (price == null || !Number.isFinite(price) || price <= 0) {
      throw new Error('Harga Spark tidak tersedia');
    }

    return {
      providerId: 'yahoo_spark',
      providerName: 'Yahoo Finance Spark (Fast Quote)',
      tier: 'Gratis · Tanpa API Key',
      status: 'active',
      price: Number(price.toFixed(4)),
      previousClose: prevClose,
      changePercent: changePct != null ? Number(changePct.toFixed(2)) : null,
      volume: null,
      latencyMs,
      timestamp: Date.now(),
      weight: 0.14,
    };
  } catch (err) {
    return {
      providerId: 'yahoo_spark',
      providerName: 'Yahoo Finance Spark (Fast Quote)',
      tier: 'Gratis · Tanpa API Key',
      status: 'degraded',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: Date.now() - started,
      timestamp: Date.now(),
      weight: 0,
      note: err instanceof Error ? err.message : 'Gagal terhubung',
    };
  }
}

async function fetchTradingViewQuote(symbol: string): Promise<ProviderQuote> {
  const started = Date.now();
  const upper = symbol.toUpperCase();

  try {
    let endpoint = 'https://scanner.tradingview.com/america/scan';
    let payload: Record<string, unknown>;
    let providerName = 'TradingView Public Scanner (US)';

    if (upper === '^JKSE' || upper === '^JKLQ45' || upper.endsWith('.JK')) {
      endpoint = 'https://scanner.tradingview.com/indonesia/scan';
      providerName = 'TradingView Public Scanner (IDX)';
      const tvTicker =
        upper === '^JKSE'
          ? 'IDX:COMPOSITE'
          : upper === '^JKLQ45'
            ? 'IDX:LQ45'
            : `IDX:${upper.replace('.JK', '')}`;
      payload = {
        symbols: { tickers: [tvTicker] },
        columns: ['name', 'close', 'change', 'volume'],
      };
    } else if (upper.endsWith('-USD')) {
      endpoint = 'https://scanner.tradingview.com/crypto/scan';
      providerName = 'TradingView Public Scanner (Crypto)';
      const base = upper.replace('-USD', '');
      payload = {
        symbols: { tickers: [`COINBASE:${base}USD`, `BINANCE:${base}USDT`] },
        columns: ['name', 'close', 'change', 'volume'],
      };
    } else {
      payload = {
        filter: [{ left: 'name', operation: 'equal', right: upper }],
        columns: ['name', 'close', 'change', 'volume'],
        range: [0, 3],
      };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    const latencyMs = Date.now() - started;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : [];
    const firstValid = rows.find(
      (r: { d?: unknown[] }) =>
        Array.isArray(r?.d) && typeof r.d[1] === 'number' && Number.isFinite(r.d[1])
    );

    if (!firstValid) {
      throw new Error('Simbol tidak ditemukan di TradingView');
    }

    const close = Number(firstValid.d[1]);
    const changePct =
      typeof firstValid.d[2] === 'number' && Number.isFinite(firstValid.d[2])
        ? Number(firstValid.d[2])
        : null;
    const volume =
      typeof firstValid.d[3] === 'number' && Number.isFinite(firstValid.d[3])
        ? Math.round(firstValid.d[3])
        : null;

    const previousClose =
      changePct !== null && 1 + changePct / 100 !== 0
        ? Number((close / (1 + changePct / 100)).toFixed(4))
        : null;

    return {
      providerId: 'tradingview_public',
      providerName,
      tier: 'Gratis · Tanpa API Key',
      status: 'active',
      price: Number(close.toFixed(4)),
      previousClose,
      changePercent: changePct != null ? Number(changePct.toFixed(2)) : null,
      volume,
      latencyMs,
      timestamp: Date.now(),
      weight: 0.22,
    };
  } catch (err) {
    return {
      providerId: 'tradingview_public',
      providerName: 'TradingView Public Scanner',
      tier: 'Gratis · Tanpa API Key',
      status: 'degraded',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: Date.now() - started,
      timestamp: Date.now(),
      weight: 0,
      note: err instanceof Error ? err.message : 'Gagal terhubung',
    };
  }
}

function mapSymbolToStooq(symbol: string): string | null {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('.JK') || upper.includes('-USD') || upper.startsWith('^')) {
    return null;
  }
  if (!upper.includes('.')) {
    return `${upper.toLowerCase()}.us`;
  }
  return upper.toLowerCase();
}

async function fetchStooqQuote(symbol: string): Promise<ProviderQuote> {
  const started = Date.now();
  const stooqSym = mapSymbolToStooq(symbol);
  if (!stooqSym) {
    return {
      providerId: 'stooq',
      providerName: 'Stooq Global Market Feed',
      tier: 'Gratis · Tanpa API Key',
      status: 'standby',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: 0,
      timestamp: Date.now(),
      weight: 0,
      note: 'Khusus ekuitas global non-IDX',
    };
  }

  try {
    const url = `https://stooq.com/q/l/?s=${encodeURIComponent(stooqSym)}&f=sd2t2ohlcv&h&e=csv`;
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const text = await res.text();
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) throw new Error('Data CSV kosong');

    const cols = lines[1].split(',');
    const open = parseFloat(cols[3]);
    const close = parseFloat(cols[6]);
    const volume = parseInt(cols[7], 10);

    if (!Number.isFinite(close) || close <= 0) {
      throw new Error('Ticker tidak tersedia di Stooq');
    }

    const changePct = Number.isFinite(open) && open > 0 ? ((close - open) / open) * 100 : null;

    return {
      providerId: 'stooq',
      providerName: 'Stooq Global Market Feed',
      tier: 'Gratis · Tanpa API Key',
      status: 'active',
      price: close,
      previousClose: Number.isFinite(open) ? open : null,
      changePercent: changePct != null ? Number(changePct.toFixed(2)) : null,
      volume: Number.isFinite(volume) ? volume : null,
      latencyMs,
      timestamp: Date.now(),
      weight: 0.14,
    };
  } catch (err) {
    return {
      providerId: 'stooq',
      providerName: 'Stooq Global Market Feed',
      tier: 'Gratis · Tanpa API Key',
      status: 'degraded',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: Date.now() - started,
      timestamp: Date.now(),
      weight: 0,
      note: err instanceof Error ? err.message : 'Timeout',
    };
  }
}

async function fetchNasdaqQuote(symbol: string): Promise<ProviderQuote> {
  const started = Date.now();
  const clean = symbol.toUpperCase().replace(/[^A-Z0-9.\-]/g, '');

  try {
    let json: Record<string, unknown> | null = null;
    for (const assetClass of ['stocks', 'etf']) {
      const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(
        clean
      )}/info?assetclass=${assetClass}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const candidate = await res.json();
      if (candidate?.data?.primaryData?.lastSalePrice) {
        json = candidate;
        break;
      }
    }

    const latencyMs = Date.now() - started;
    const primary = (json?.data as Record<string, unknown> | undefined)?.primaryData as
      | Record<string, unknown>
      | undefined;

    if (!primary?.lastSalePrice) {
      throw new Error('Ticker tidak terdaftar di feed Nasdaq');
    }

    const price = parseFloat(String(primary.lastSalePrice).replace(/[^0-9.\-]/g, ''));
    const netChange = parseFloat(String(primary.netChange ?? '').replace(/[^0-9.\-]/g, ''));
    const pct = parseFloat(String(primary.percentageChange ?? '').replace(/[^0-9.\-]/g, ''));
    const volume = parseFloat(String(primary.volume ?? '').replace(/[^0-9.]/g, ''));

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Harga Nasdaq tidak valid');
    }

    const prevClose = Number.isFinite(netChange) ? Number((price - netChange).toFixed(4)) : null;

    return {
      providerId: 'nasdaq_public',
      providerName: 'Nasdaq Real-Time Public Feed',
      tier: 'Gratis · Tanpa API Key',
      status: 'active',
      price: Number(price.toFixed(4)),
      previousClose: prevClose,
      changePercent: Number.isFinite(pct) ? Number(pct.toFixed(2)) : null,
      volume: Number.isFinite(volume) && volume > 0 ? Math.round(volume) : null,
      latencyMs,
      timestamp: Date.now(),
      weight: 0.2,
    };
  } catch (err) {
    return {
      providerId: 'nasdaq_public',
      providerName: 'Nasdaq Real-Time Public Feed',
      tier: 'Gratis · Tanpa API Key',
      status: 'degraded',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: Date.now() - started,
      timestamp: Date.now(),
      weight: 0,
      note: err instanceof Error ? err.message : 'Gagal terhubung',
    };
  }
}

async function fetchBinanceQuote(symbol: string): Promise<ProviderQuote> {
  const started = Date.now();
  const base = symbol.toUpperCase().replace('-USD', '');
  const pair = `${base}USDT`;

  try {
    const url = `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(
      pair
    )}`;
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    const price = parseFloat(json?.lastPrice);
    const prevClose = parseFloat(json?.prevClosePrice);
    const pct = parseFloat(json?.priceChangePercent);
    const volume = parseFloat(json?.volume);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Pair tidak ditemukan di Binance');
    }

    return {
      providerId: 'binance_public',
      providerName: 'Binance Spot Public API',
      tier: 'Gratis · Tanpa API Key',
      status: 'active',
      price: Number(price.toFixed(4)),
      previousClose: Number.isFinite(prevClose) ? Number(prevClose.toFixed(4)) : null,
      changePercent: Number.isFinite(pct) ? Number(pct.toFixed(2)) : null,
      volume: Number.isFinite(volume) ? Math.round(volume) : null,
      latencyMs,
      timestamp: Date.now(),
      weight: 0.2,
    };
  } catch (err) {
    return {
      providerId: 'binance_public',
      providerName: 'Binance Spot Public API',
      tier: 'Gratis · Tanpa API Key',
      status: 'degraded',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: Date.now() - started,
      timestamp: Date.now(),
      weight: 0,
      note: err instanceof Error ? err.message : 'Gagal terhubung',
    };
  }
}

const COINGECKO_ID_MAP: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
  AVAX: 'avalanche-2',
  DOT: 'polkadot',
  LINK: 'chainlink',
  TON: 'the-open-network',
  SUI: 'sui',
};

async function fetchCoinGeckoQuote(symbol: string): Promise<ProviderQuote> {
  const started = Date.now();
  const base = symbol.toUpperCase().replace('-USD', '');
  const cgId = COINGECKO_ID_MAP[base];

  if (!cgId) {
    return {
      providerId: 'coingecko_public',
      providerName: 'CoinGecko Public API',
      tier: 'Gratis · Tanpa API Key',
      status: 'standby',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: 0,
      timestamp: Date.now(),
      weight: 0,
      note: `Kode ${base} belum dipetakan di CoinGecko quick-map`,
    };
  }

  try {
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
      cgId
    )}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`;
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    const item = json?.[cgId];
    const price = Number(item?.usd);
    const pct = Number(item?.usd_24h_change);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Data CoinGecko tidak tersedia');
    }

    const prevClose =
      Number.isFinite(pct) && 1 + pct / 100 !== 0
        ? Number((price / (1 + pct / 100)).toFixed(4))
        : null;

    return {
      providerId: 'coingecko_public',
      providerName: 'CoinGecko Public API',
      tier: 'Gratis · Tanpa API Key',
      status: 'active',
      price: Number(price.toFixed(4)),
      previousClose: prevClose,
      changePercent: Number.isFinite(pct) ? Number(pct.toFixed(2)) : null,
      volume: null,
      latencyMs,
      timestamp: Date.now(),
      weight: 0.14,
    };
  } catch (err) {
    return {
      providerId: 'coingecko_public',
      providerName: 'CoinGecko Public API',
      tier: 'Gratis · Tanpa API Key',
      status: 'degraded',
      price: null,
      previousClose: null,
      changePercent: null,
      volume: null,
      latencyMs: Date.now() - started,
      timestamp: Date.now(),
      weight: 0,
      note: err instanceof Error ? err.message : 'Gagal terhubung',
    };
  }
}

export async function aggregateMarketData(
  rawSymbol: string,
  rawInterval?: string,
  rawRange?: string
): Promise<MarketAnalysisPayload> {
  const symbol = validateSymbol(rawSymbol);
  const { interval, range } = sanitizeIntervalAndRange(rawInterval, rawRange);

  const isIdx = isIdxSymbol(symbol);
  const isCrypto = symbol.toUpperCase().endsWith('-USD');
  const isIndex = symbol.startsWith('^');

  const extraCalls: Array<Promise<ProviderQuote>> = [];
  if (isIdx) {
    extraCalls.push(fetchTradingViewQuote(symbol), fetchYahooSparkQuote(symbol));
  } else if (isCrypto) {
    extraCalls.push(
      fetchTradingViewQuote(symbol),
      fetchBinanceQuote(symbol),
      fetchCoinGeckoQuote(symbol)
    );
  } else if (isIndex) {
    extraCalls.push(fetchYahooSparkQuote(symbol));
  } else {
    extraCalls.push(
      fetchTradingViewQuote(symbol),
      fetchNasdaqQuote(symbol),
      fetchStooqQuote(symbol)
    );
  }

  const [y1, y2, ...extras] = await Promise.all([
    fetchYahooNode('query1.finance.yahoo.com', symbol, interval, range),
    fetchYahooNode('query2.finance.yahoo.com', symbol, interval, range),
    ...extraCalls,
  ]);

  const primaryCandles =
    y1.candles.length >= y2.candles.length ? y1.candles : y2.candles;
  const primaryMeta = y1.meta ?? y2.meta;

  if (!primaryMeta || primaryCandles.length === 0) {
    throw new Error(
      `Data pasar untuk ${symbol} tidak ditemukan pada provider gratis aktif. Periksa kode emiten (contoh: BBCA.JK, BBRI.JK, ^JKSE, NVDA, AAPL, BTC-USD).`
    );
  }

  const providers = [y1.quote, y2.quote, ...extras];
  const activeWithPrice = providers.filter(
    (p) => p.status === 'active' && p.price != null && p.price > 0
  );

  // Weighted consensus calculation across active free providers
  let weightedSum = 0;
  let totalWeight = 0;
  for (const p of activeWithPrice) {
    const w = p.weight > 0 ? p.weight : 0.2;
    weightedSum += (p.price as number) * w;
    totalWeight += w;
  }

  const lastCandle = primaryCandles[primaryCandles.length - 1];
  const consensusPrice =
    totalWeight > 0
      ? Number((weightedSum / totalWeight).toFixed(4))
      : lastCandle.close;

  const prices = activeWithPrice.map((p) => p.price as number);
  const minP = prices.length > 0 ? Math.min(...prices) : consensusPrice;
  const maxP = prices.length > 0 ? Math.max(...prices) : consensusPrice;
  const spreadPercent =
    consensusPrice > 0
      ? Number((((maxP - minP) / consensusPrice) * 100).toFixed(4))
      : 0;

  const previousClose =
    primaryMeta.chartPreviousClose ??
    primaryMeta.previousClose ??
    (primaryCandles.length > 1
      ? primaryCandles[primaryCandles.length - 2].close
      : lastCandle.open);

  const change = Number((consensusPrice - previousClose).toFixed(4));
  const changePercent =
    previousClose > 0
      ? Number(((change / previousClose) * 100).toFixed(2))
      : 0;

  const recentVolumes = primaryCandles.slice(-20).map((c) => c.volume);
  const avgVolume =
    recentVolumes.length > 0
      ? Math.round(recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length)
      : lastCandle.volume;

  return {
    symbol: primaryMeta.symbol || symbol,
    name: primaryMeta.longName || primaryMeta.shortName || symbol,
    exchange: primaryMeta.exchangeName || 'MARKET',
    currency: primaryMeta.currency || (symbol.endsWith('.JK') ? 'IDR' : 'USD'),
    interval,
    range,
    consensusPrice,
    previousClose,
    change,
    changePercent,
    dayHigh: primaryMeta.regularMarketDayHigh ?? lastCandle.high,
    dayLow: primaryMeta.regularMarketDayLow ?? lastCandle.low,
    volume: primaryMeta.regularMarketVolume ?? lastCandle.volume,
    avgVolume,
    spreadPercent,
    providers,
    candles: primaryCandles,
    fetchedAt: Date.now(),
  };
}

export async function fetchBatchWatchlistQuotes(
  symbols: string[]
): Promise<WatchlistQuote[]> {
  const safeSymbols = symbols
    .slice(0, 30)
    .map((s) => {
      try {
        return validateSymbol(s);
      } catch {
        return null;
      }
    })
    .filter((s): s is string => s !== null);

  const settled = await Promise.allSettled(
    safeSymbols.map(async (sym) => {
      const res = await fetchYahooNode('query1.finance.yahoo.com', sym, '1d', '1mo');
      if (!res.meta || res.candles.length === 0) return null;
      const last = res.candles[res.candles.length - 1];
      const prev =
        res.meta.chartPreviousClose ??
        res.meta.previousClose ??
        (res.candles.length > 1 ? res.candles[res.candles.length - 2].close : last.open);
      const price = res.meta.regularMarketPrice ?? last.close;
      const change = price - prev;
      const changePercent = prev > 0 ? (change / prev) * 100 : 0;
      const avgVol =
        res.candles.slice(-20).reduce((acc, c) => acc + c.volume, 0) /
        Math.max(1, Math.min(20, res.candles.length));

      return {
        symbol: res.meta.symbol || sym,
        name: res.meta.shortName || res.meta.longName || sym,
        exchange: res.meta.exchangeName || (isIdxSymbol(sym) ? 'IDX' : 'MKT'),
        currency:
          res.meta.currency || (isIdxSymbol(sym) ? 'IDR' : 'USD'),
        price: Number(price.toFixed(4)),
        previousClose: Number(prev.toFixed(4)),
        change: Number(change.toFixed(4)),
        changePercent: Number(changePercent.toFixed(2)),
        volume: res.meta.regularMarketVolume ?? last.volume,
        avgVolume: Math.round(avgVol),
        updatedAt: Date.now(),
      } satisfies WatchlistQuote;
    })
  );

  return settled
    .filter(
      (r): r is PromiseFulfilledResult<WatchlistQuote | null> =>
        r.status === 'fulfilled' && r.value !== null
    )
    .map((r) => r.value as WatchlistQuote);
}

export async function fetchIdxMarketOverview(): Promise<IdxMarketOverviewPayload> {
  const allEntries = [...IDX_INDICES, ...IDX_STOCKS_CATALOG];
  const quotes = await fetchBatchWatchlistQuotes(allEntries.map((e) => e.symbol));
  const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));

  const indices = IDX_INDICES.reduce<IdxBoardItem[]>((acc, entry) => {
    const q = quoteBySymbol.get(entry.symbol);
    if (!q) return acc;
    acc.push({
      ...q,
      code: entry.code,
      name: entry.name,
      exchange: 'IDX',
      currency: 'IDR',
      sector: entry.sector,
      isIndex: true,
    });
    return acc;
  }, []);

  const stocks = IDX_STOCKS_CATALOG.reduce<IdxBoardItem[]>((acc, entry) => {
    const q = quoteBySymbol.get(entry.symbol);
    if (!q) return acc;
    acc.push({
      ...q,
      code: entry.code,
      name: entry.name,
      exchange: 'IDX',
      currency: 'IDR',
      sector: entry.sector,
    });
    return acc;
  }, []);

  return {
    indices,
    stocks,
    fetchedAt: Date.now(),
  };
}

export async function searchMarketTickers(query: string): Promise<SearchTickerResult[]> {
  const cleaned = query.trim();
  if (cleaned.length < 1 || cleaned.length > 40) return [];

  const qLower = cleaned.toLowerCase();
  const idxMatches: SearchTickerResult[] = [...IDX_INDICES, ...IDX_STOCKS_CATALOG]
    .filter(
      (entry) =>
        entry.code.toLowerCase().includes(qLower) ||
        entry.symbol.toLowerCase().includes(qLower) ||
        entry.name.toLowerCase().includes(qLower)
    )
    .slice(0, 4)
    .map((entry) => ({
      symbol: entry.symbol,
      name: entry.name,
      exchange: 'IDX',
      type: entry.isIndex ? 'INDEX' : 'EQUITY',
    }));

  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    cleaned
  )}&quotesCount=8&newsCount=0`;

  let remoteMatches: SearchTickerResult[] = [];
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const json = await res.json();
      const quotes = Array.isArray(json?.quotes) ? json.quotes : [];
      remoteMatches = quotes
        .filter(
          (q: Record<string, unknown>) =>
            typeof q.symbol === 'string' &&
            (q.quoteType === 'EQUITY' ||
              q.quoteType === 'ETF' ||
              q.quoteType === 'CRYPTOCURRENCY' ||
              q.quoteType === 'INDEX')
        )
        .slice(0, 8)
        .map((q: Record<string, unknown>) => ({
          symbol: String(q.symbol),
          name: String(q.shortname || q.longname || q.symbol),
          exchange: String(q.exchDisp || q.exchange || 'MKT'),
          type: String(q.quoteType || 'EQUITY'),
        }));
    }
  } catch {
    // Return local IDX catalog matches even if remote search times out
  }

  const seen = new Set<string>();
  const combined: SearchTickerResult[] = [];
  for (const item of [...idxMatches, ...remoteMatches]) {
    if (!seen.has(item.symbol)) {
      seen.add(item.symbol);
      combined.push(item);
    }
  }
  return combined.slice(0, 8);
}
