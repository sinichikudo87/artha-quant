import { NextRequest, NextResponse } from 'next/server';
import { searchMarketTickers } from '@/lib/providers';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get('q') || '';
    const results = await searchMarketTickers(q);
    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mencari simbol ticker.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
