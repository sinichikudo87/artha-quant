import { NextRequest, NextResponse } from 'next/server';
import { aggregateMarketData } from '@/lib/providers';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const symbol = searchParams.get('symbol') || 'BBCA.JK';
    const interval = searchParams.get('interval') || '1d';
    const range = searchParams.get('range') || '6mo';

    const payload = await aggregateMarketData(symbol, interval, range);
    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal mengambil data pasar multi-provider.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
