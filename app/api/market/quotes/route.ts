import { NextRequest, NextResponse } from 'next/server';
import { fetchBatchWatchlistQuotes } from '@/lib/providers';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const raw = req.nextUrl.searchParams.get('symbols') || 'BBCA.JK,BBRI.JK,TLKM.JK,NVDA,AAPL,TSLA';
    const symbols = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const quotes = await fetchBatchWatchlistQuotes(symbols);
    return NextResponse.json({ quotes, timestamp: Date.now() });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal mengambil ringkasan harga watchlist.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
