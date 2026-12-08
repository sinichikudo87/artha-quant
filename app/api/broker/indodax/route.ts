import { NextRequest, NextResponse } from 'next/server';
import {
  ALLOWED_PAIR_SET,
  callIndodaxPrivate,
  fetchIndodaxAccountSnapshot,
  fetchIndodaxPublicMarkets,
  isIndodaxConfigured,
} from '@/lib/indodax';
import type { IndodaxAccountSnapshot } from '@/lib/market-types';

export const dynamic = 'force-dynamic';

function isSameOriginRequest(req: NextRequest): boolean {
  const host =
    req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  const origin = req.headers.get('origin');
  const referer = req.headers.get('referer');

  if (!host) return false;
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function GET() {
  const markets = await fetchIndodaxPublicMarkets();
  const configured = isIndodaxConfigured();

  if (!configured) {
    const payload: IndodaxAccountSnapshot = {
      configured: false,
      balances: {},
      openOrders: [],
      markets,
      fetchedAt: Date.now(),
    };
    return NextResponse.json(payload);
  }

  try {
    const account = await fetchIndodaxAccountSnapshot();
    const payload: IndodaxAccountSnapshot = {
      configured: true,
      balances: account.balances,
      openOrders: account.openOrders,
      markets,
      fetchedAt: Date.now(),
    };
    return NextResponse.json(payload);
  } catch (err) {
    const payload: IndodaxAccountSnapshot = {
      configured: true,
      balances: {},
      openOrders: [],
      markets,
      accountError:
        err instanceof Error
          ? err.message
          : 'Gagal mengambil saldo/order akun Indodax.',
      fetchedAt: Date.now(),
    };
    return NextResponse.json(payload);
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json(
      { error: 'Permintaan lintas origin tidak diizinkan untuk transaksi riil.' },
      { status: 403 }
    );
  }

  if (!isIndodaxConfigured()) {
    return NextResponse.json(
      {
        error:
          'API key Indodax belum aktif. Tambahkan INDODAX_API_KEY dan INDODAX_SECRET_KEY di Settings > Secrets.',
      },
      { status: 503 }
    );
  }

  let body: {
    action?: unknown;
    pair?: unknown;
    type?: unknown;
    price?: unknown;
    amount?: unknown;
    orderId?: unknown;
    confirmLiveOrder?: unknown;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Payload JSON tidak valid.' },
      { status: 400 }
    );
  }

  const action = body.action;
  const pair = typeof body.pair === 'string' ? body.pair.trim().toLowerCase() : '';

  if (!ALLOWED_PAIR_SET.has(pair)) {
    return NextResponse.json(
      { error: 'Pasangan aset Indodax tidak valid atau belum didukung.' },
      { status: 400 }
    );
  }

  if (action === 'trade') {
    if (body.confirmLiveOrder !== true) {
      return NextResponse.json(
        { error: 'Konfirmasi eksplisit diperlukan sebelum mengirim order riil.' },
        { status: 400 }
      );
    }

    const side = body.type;
    if (side !== 'buy' && side !== 'sell') {
      return NextResponse.json(
        { error: 'Tipe order harus buy atau sell.' },
        { status: 400 }
      );
    }

    const price = Number(body.price);
    const amount = Number(body.amount);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: 'Harga dan jumlah order harus berupa angka positif.' },
        { status: 400 }
      );
    }

    if (side === 'buy' && amount < 10_000) {
      return NextResponse.json(
        { error: 'Minimal pembelian riil di Indodax adalah Rp 10.000.' },
        { status: 400 }
      );
    }

    const baseUnit = pair.split('_')[0];
    const tradeParams: Record<string, string> = {
      pair,
      type: side,
      price: String(Math.round(price)),
    };

    if (side === 'buy') {
      tradeParams.idr = String(Math.round(amount));
    } else {
      tradeParams[baseUnit] = amount.toFixed(8).replace(/\.?0+$/, '');
    }

    try {
      const result = await callIndodaxPrivate<{
        order_id?: string | number;
        receive_btc?: string | number;
        spend_rp?: string | number;
      }>('trade', tradeParams);

      return NextResponse.json({
        success: true,
        orderId: String(result.order_id ?? ''),
        message: `Order ${side === 'buy' ? 'BELI' : 'JUAL'} ${pair.toUpperCase()} berhasil dikirim ke Indodax.`,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Gagal mengeksekusi order di Indodax.',
        },
        { status: 400 }
      );
    }
  }

  if (action === 'cancel') {
    const side = body.type;
    const orderId =
      typeof body.orderId === 'string' || typeof body.orderId === 'number'
        ? String(body.orderId).trim()
        : '';

    if ((side !== 'buy' && side !== 'sell') || !/^\d{1,24}$/.test(orderId)) {
      return NextResponse.json(
        { error: 'ID order atau tipe order tidak valid untuk pembatalan.' },
        { status: 400 }
      );
    }

    try {
      await callIndodaxPrivate('cancelOrder', {
        pair,
        order_id: orderId,
        type: side,
      });
      return NextResponse.json({
        success: true,
        message: `Order #${orderId} berhasil dibatalkan.`,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Gagal membatalkan order di Indodax.',
        },
        { status: 400 }
      );
    }
  }

  return NextResponse.json(
    { error: 'Aksi tidak dikenal.' },
    { status: 400 }
  );
}
