import { NextRequest, NextResponse } from 'next/server';
import { isIdxSymbol } from '@/lib/idx-directory';
import { validateSymbol } from '@/lib/providers';
import type { FundamentalsPayload } from '@/lib/market-types';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let yahooAuthCache: { cookie: string; crumb: string; expiresAt: number } | null = null;
const fundamentalsCache = new Map<
  string,
  { data: FundamentalsPayload; expiresAt: number }
>();

async function getYahooAuth(forceRefresh = false): Promise<{
  cookie: string;
  crumb: string;
} | null> {
  if (!forceRefresh && yahooAuthCache && Date.now() < yahooAuthCache.expiresAt) {
    return { cookie: yahooAuthCache.cookie, crumb: yahooAuthCache.crumb };
  }

  try {
    const fcRes = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': UA },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    const setCookieHeader = fcRes.headers.get('set-cookie');
    if (!setCookieHeader) return null;

    const cookiePair = setCookieHeader.split(';')[0];
    if (!cookiePair) return null;

    const crumbRes = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: {
        'User-Agent': UA,
        Cookie: cookiePair,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (!crumbRes.ok) return null;
    const crumb = (await crumbRes.text()).trim();
    if (!crumb || crumb.startsWith('<')) return null;

    yahooAuthCache = {
      cookie: cookiePair,
      crumb,
      expiresAt: Date.now() + 20 * 60_000,
    };

    return { cookie: cookiePair, crumb };
  } catch {
    return null;
  }
}

function readRawNumber(field: unknown): number | null {
  if (typeof field === 'number' && Number.isFinite(field)) return field;
  if (field && typeof field === 'object' && 'raw' in field) {
    const raw = (field as { raw?: unknown }).raw;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  }
  return null;
}

function readRawTimestampMs(field: unknown): number | null {
  const num = readRawNumber(field);
  if (num === null || num <= 0) return null;
  return num > 1e12 ? num : num * 1000;
}

export async function GET(req: NextRequest) {
  try {
    const rawSymbol = req.nextUrl.searchParams.get('symbol') || 'BBCA.JK';
    const symbol = validateSymbol(rawSymbol);

    const cached = fundamentalsCache.get(symbol);
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json(cached.data);
    }

    const isIndex = symbol.startsWith('^');
    const currencyDefault = isIdxSymbol(symbol) ? 'IDR' : 'USD';

    // Always grab 1Y chart meta as resilient baseline for 52W High/Low & price
    let chartHigh52: number | null = null;
    let chartLow52: number | null = null;
    let chartPrice: number | null = null;
    let chartName: string = symbol;
    let chartCurrency: string = currencyDefault;

    try {
      const chartRes = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
          symbol
        )}?interval=1wk&range=1y&includePrePost=false`,
        {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(6000),
        }
      );
      if (chartRes.ok) {
        const cj = await chartRes.json();
        const result = cj?.chart?.result?.[0];
        if (result?.meta) {
          chartName = result.meta.longName || result.meta.shortName || symbol;
          chartCurrency = result.meta.currency || currencyDefault;
          chartPrice = result.meta.regularMarketPrice ?? null;
          chartHigh52 = result.meta.fiftyTwoWeekHigh ?? null;
          chartLow52 = result.meta.fiftyTwoWeekLow ?? null;
        }
        const quote = result?.indicators?.quote?.[0];
        const highs: number[] = (quote?.high ?? []).filter(
          (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
        );
        const lows: number[] = (quote?.low ?? []).filter(
          (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
        );
        if (chartHigh52 === null && highs.length > 0) {
          chartHigh52 = Math.max(...highs);
        }
        if (chartLow52 === null && lows.length > 0) {
          chartLow52 = Math.min(...lows);
        }
      }
    } catch {
      // Non-blocking fallback
    }

    let summaryData: Record<string, Record<string, unknown>> | null = null;

    if (!isIndex) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const auth = await getYahooAuth(attempt === 1);
        if (!auth) break;

        try {
          const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
            symbol
          )}?modules=summaryDetail,defaultKeyStatistics,financialData,calendarEvents,assetProfile&crumb=${encodeURIComponent(
            auth.crumb
          )}`;

          const res = await fetch(url, {
            headers: {
              'User-Agent': UA,
              Cookie: auth.cookie,
              Accept: 'application/json',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(6500),
          });

          if (res.status === 401 && attempt === 0) {
            continue;
          }
          if (res.ok) {
            const json = await res.json();
            summaryData = json?.quoteSummary?.result?.[0] ?? null;
            break;
          }
        } catch {
          break;
        }
      }
    }

    const profile = summaryData?.assetProfile ?? {};
    const detail = summaryData?.summaryDetail ?? {};
    const stats = summaryData?.defaultKeyStatistics ?? {};
    const fin = summaryData?.financialData ?? {};
    const cal = summaryData?.calendarEvents ?? {};

    const earningsObj = (cal.earnings ?? {}) as Record<string, unknown>;
    const earningsDates = Array.isArray(earningsObj.earningsDate)
      ? earningsObj.earningsDate
      : [];

    const divYieldRaw = readRawNumber(detail.dividendYield);
    const roeRaw = readRawNumber(fin.returnOnEquity);
    const marginRaw = readRawNumber(fin.profitMargins);

    const payload: FundamentalsPayload = {
      symbol,
      name: chartName,
      currency:
        typeof detail.currency === 'string' ? detail.currency : chartCurrency,
      isIndex,
      sector: typeof profile.sector === 'string' ? profile.sector : null,
      industry: typeof profile.industry === 'string' ? profile.industry : null,
      website: typeof profile.website === 'string' ? profile.website : null,
      summary:
        typeof profile.longBusinessSummary === 'string'
          ? profile.longBusinessSummary
          : null,
      currentPrice: readRawNumber(fin.currentPrice) ?? chartPrice,
      marketCap: readRawNumber(detail.marketCap),
      trailingPE: readRawNumber(detail.trailingPE),
      forwardPE: readRawNumber(detail.forwardPE) ?? readRawNumber(stats.forwardPE),
      priceToBook: readRawNumber(stats.priceToBook),
      epsTrailing: readRawNumber(stats.trailingEps),
      dividendYieldPct:
        divYieldRaw !== null
          ? Number((divYieldRaw > 1 ? divYieldRaw : divYieldRaw * 100).toFixed(2))
          : null,
      dividendRate: readRawNumber(detail.dividendRate),
      exDividendDate: readRawTimestampMs(detail.exDividendDate),
      earningsDate:
        earningsDates.length > 0 ? readRawTimestampMs(earningsDates[0]) : null,
      roePct: roeRaw !== null ? Number((roeRaw * 100).toFixed(2)) : null,
      profitMarginPct:
        marginRaw !== null ? Number((marginRaw * 100).toFixed(2)) : null,
      debtToEquity: readRawNumber(fin.debtToEquity),
      fiftyTwoWeekHigh: readRawNumber(detail.fiftyTwoWeekHigh) ?? chartHigh52,
      fiftyTwoWeekLow: readRawNumber(detail.fiftyTwoWeekLow) ?? chartLow52,
      analystTargetPrice: readRawNumber(fin.targetMeanPrice),
      recommendationKey:
        typeof fin.recommendationKey === 'string' ? fin.recommendationKey : null,
      fetchedAt: Date.now(),
    };

    fundamentalsCache.set(symbol, {
      data: payload,
      expiresAt: Date.now() + 5 * 60_000,
    });

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memuat data fundamental emiten.',
      },
      { status: 400 }
    );
  }
}
