import { NextResponse } from 'next/server';
import { fetchIdxMarketOverview } from '@/lib/providers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const payload = await fetchIdxMarketOverview();
    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal mengambil data pasar IDX.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
