import crypto from 'crypto';
import type { IndodaxMarketPair, IndodaxOpenOrder } from './market-types';

export const ALLOWED_INDODAX_PAIRS: ReadonlyArray<{
  pair: string;
  label: string;
  unit: string;
  chartSymbol: string;
}> = [
  { pair: 'btc_idr', label: 'Bitcoin', unit: 'BTC', chartSymbol: 'BTC-USD' },
  { pair: 'eth_idr', label: 'Ethereum', unit: 'ETH', chartSymbol: 'ETH-USD' },
  { pair: 'usdt_idr', label: 'Tether USD', unit: 'USDT', chartSymbol: 'USDT-USD' },
  { pair: 'sol_idr', label: 'Solana', unit: 'SOL', chartSymbol: 'SOL-USD' },
  { pair: 'bnb_idr', label: 'BNB', unit: 'BNB', chartSymbol: 'BNB-USD' },
  { pair: 'xrp_idr', label: 'Ripple', unit: 'XRP', chartSymbol: 'XRP-USD' },
  { pair: 'doge_idr', label: 'Dogecoin', unit: 'DOGE', chartSymbol: 'DOGE-USD' },
  { pair: 'ada_idr', label: 'Cardano', unit: 'ADA', chartSymbol: 'ADA-USD' },
];

export const ALLOWED_PAIR_SET = new Set(ALLOWED_INDODAX_PAIRS.map((p) => p.pair));

const INDODAX_PUBLIC_SUMMARIES_URL = 'https://indodax.com/api/summaries';
const INDODAX_TAPI_URL = 'https://indodax.com/tapi';

export function isIndodaxConfigured(): boolean {
  return Boolean(
    process.env.INDODAX_API_KEY?.trim() && process.env.INDODAX_SECRET_KEY?.trim()
  );
}

export async function fetchIndodaxPublicMarkets(): Promise<IndodaxMarketPair[]> {
  try {
    const res = await fetch(INDODAX_PUBLIC_SUMMARIES_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'WitaTradeTerminal/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      tickers?: Record<
        string,
        {
          last?: string;
          buy?: string;
          sell?: string;
          high?: string;
          low?: string;
          vol_idr?: string;
        }
      >;
    };
    const tickers = json?.tickers;
    if (!tickers || typeof tickers !== 'object') return [];

    const items: IndodaxMarketPair[] = [];
    for (const meta of ALLOWED_INDODAX_PAIRS) {
      const t = tickers[meta.pair];
      if (!t) continue;
      const lastPrice = Number(t.last);
      const buyPrice = Number(t.buy);
      const sellPrice = Number(t.sell);
      if (!Number.isFinite(lastPrice) || lastPrice <= 0) continue;
      items.push({
        pair: meta.pair,
        label: meta.label,
        unit: meta.unit,
        lastPrice,
        buyPrice: Number.isFinite(buyPrice) ? buyPrice : lastPrice,
        sellPrice: Number.isFinite(sellPrice) ? sellPrice : lastPrice,
        high: Number(t.high) || lastPrice,
        low: Number(t.low) || lastPrice,
        volIdr: Number(t.vol_idr) || 0,
        chartSymbol: meta.chartSymbol,
      });
    }
    return items;
  } catch {
    return [];
  }
}

interface IndodaxTapiResponse<T = Record<string, unknown>> {
  success: 0 | 1;
  return?: T;
  error?: string;
  error_code?: string;
}

export async function callIndodaxPrivate<T = Record<string, unknown>>(
  method: 'getInfo' | 'openOrders' | 'trade' | 'cancelOrder',
  params: Record<string, string> = {}
): Promise<T> {
  const apiKey = process.env.INDODAX_API_KEY?.trim();
  const secretKey = process.env.INDODAX_SECRET_KEY?.trim();

  if (!apiKey || !secretKey) {
    throw new Error(
      'INDODAX_API_KEY dan INDODAX_SECRET_KEY belum dikonfigurasi di server.'
    );
  }

  const bodyParams = new URLSearchParams({
    method,
    timestamp: String(Date.now()),
    recvWindow: '5000',
    ...params,
  });

  const bodyString = bodyParams.toString();
  const sign = crypto
    .createHmac('sha512', secretKey)
    .update(bodyString)
    .digest('hex');

  const res = await fetch(INDODAX_TAPI_URL, {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Key: apiKey,
      Sign: sign,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyString,
  });

  if (!res.ok) {
    throw new Error(`Indodax API mengembalikan status HTTP ${res.status}.`);
  }

  const data = (await res.json()) as IndodaxTapiResponse<T>;
  if (data.success !== 1 || !data.return) {
    throw new Error(data.error || 'Permintaan ke Indodax TAPI ditolak.');
  }
  return data.return;
}

export async function fetchIndodaxAccountSnapshot(): Promise<{
  balances: Record<string, number>;
  openOrders: IndodaxOpenOrder[];
}> {
  const info = await callIndodaxPrivate<{
    balance?: Record<string, string | number>;
  }>('getInfo');

  const balances: Record<string, number> = {};
  if (info?.balance && typeof info.balance === 'object') {
    for (const [asset, rawVal] of Object.entries(info.balance)) {
      const val = Number(rawVal);
      if (Number.isFinite(val) && val > 0) {
        balances[asset.toLowerCase()] = val;
      }
    }
  }

  const openOrdersRes = await callIndodaxPrivate<{
    orders?: Record<
      string,
      Array<{
        order_id?: string | number;
        type?: string;
        price?: string | number;
        submit_time?: string | number;
        [key: string]: unknown;
      }>
    >;
  }>('openOrders');

  const openOrders: IndodaxOpenOrder[] = [];
  const ordersByPair = openOrdersRes?.orders ?? {};
  for (const [pair, list] of Object.entries(ordersByPair)) {
    if (!Array.isArray(list)) continue;
    const baseUnit = pair.split('_')[0];
    for (const o of list) {
      const orderId = String(o.order_id ?? '');
      const side = o.type === 'sell' ? 'sell' : 'buy';
      const orderKey = `order_${side === 'buy' ? 'idr' : baseUnit}`;
      const remainKey = `remain_${side === 'buy' ? 'idr' : baseUnit}`;
      openOrders.push({
        orderId,
        pair,
        type: side,
        price: Number(o.price) || 0,
        orderAmount: Number(o[orderKey]) || 0,
        remainAmount: Number(o[remainKey]) || 0,
        submitTime: Number(o.submit_time) || 0,
      });
    }
  }

  openOrders.sort((a, b) => b.submitTime - a.submitTime);

  return { balances, openOrders };
}
