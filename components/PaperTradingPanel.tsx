'use client';

import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Download,
  History,
  RotateCcw,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  PaperPortfolioState,
  TradeCloseReason,
  WatchlistQuote,
} from '@/lib/market-types';
import { formatPrice, formatTimeShort } from '@/lib/formatters';

interface PaperTradingPanelProps {
  portfolio: PaperPortfolioState;
  activeSymbol: string;
  activeName: string;
  activeCurrency: string;
  activePrice: number;
  quotes: WatchlistQuote[];
  onBuy: (order: {
    symbol: string;
    name: string;
    currency: 'IDR' | 'USD';
    quantity: number;
    price: number;
    stopLoss?: number;
    takeProfit?: number;
    trailingStopPct?: number;
    setupTag?: string;
    notes?: string;
  }) => void;
  onSellPosition: (
    positionId: string,
    sellPrice: number,
    reason?: TradeCloseReason
  ) => void;
  onResetPortfolio: () => void;
  onSelectSymbol: (symbol: string) => void;
}

export function PaperTradingPanel({
  portfolio,
  activeSymbol,
  activeName,
  activeCurrency,
  activePrice,
  quotes,
  onBuy,
  onSellPosition,
  onResetPortfolio,
  onSelectSymbol,
}: PaperTradingPanelProps) {
  const isIDR =
    activeCurrency.toUpperCase() === 'IDR' || activeSymbol.endsWith('.JK');
  const [lotOrShares, setLotOrShares] = useState<string>('10');
  const [orderSl, setOrderSl] = useState<string>('');
  const [orderTp, setOrderTp] = useState<string>('');
  const [orderTrailPct, setOrderTrailPct] = useState<string>('');
  const [setupTag, setSetupTag] = useState<string>('Swing');
  const [orderNote, setOrderNote] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);

  const livePriceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of quotes) {
      map.set(q.symbol, q.price);
    }
    if (activePrice > 0) {
      map.set(activeSymbol, activePrice);
    }
    return map;
  }, [quotes, activeSymbol, activePrice]);

  const summary = useMemo(() => {
    let holdingsIDR = 0;
    let holdingsUSD = 0;
    let unrealizedIDR = 0;
    let unrealizedUSD = 0;

    for (const pos of portfolio.positions) {
      const current = livePriceMap.get(pos.symbol) ?? pos.avgEntry;
      const mktVal = current * pos.quantity;
      const pnl = (current - pos.avgEntry) * pos.quantity;
      if (pos.currency === 'IDR') {
        holdingsIDR += mktVal;
        unrealizedIDR += pnl;
      } else {
        holdingsUSD += mktVal;
        unrealizedUSD += pnl;
      }
    }

    const totalIDR = portfolio.cashIDR + holdingsIDR;
    const totalUSD = portfolio.cashUSD + holdingsUSD;
    const totalReturnIDRPct =
      portfolio.initialCashIDR > 0
        ? ((totalIDR - portfolio.initialCashIDR) / portfolio.initialCashIDR) * 100
        : 0;
    const totalReturnUSDPct =
      portfolio.initialCashUSD > 0
        ? ((totalUSD - portfolio.initialCashUSD) / portfolio.initialCashUSD) * 100
        : 0;

    const closedTrades = portfolio.history.filter(
      (h) => h.action === 'SELL' && typeof h.realizedPnl === 'number'
    );
    const winningTrades = closedTrades.filter((h) => (h.realizedPnl ?? 0) > 0);
    const winRate =
      closedTrades.length > 0
        ? (winningTrades.length / closedTrades.length) * 100
        : null;

    return {
      totalIDR,
      totalUSD,
      unrealizedIDR,
      unrealizedUSD,
      totalReturnIDRPct,
      totalReturnUSDPct,
      closedCount: closedTrades.length,
      winRate,
    };
  }, [portfolio, livePriceMap]);

  const orderCount = Math.max(1, Math.floor(Number(lotOrShares) || 0));
  const sharesToBuy = isIDR ? orderCount * 100 : orderCount;
  const orderTotal = sharesToBuy * activePrice;
  const availableCash = isIDR ? portfolio.cashIDR : portfolio.cashUSD;
  const isIndex = activeSymbol.startsWith('^');
  const canBuy =
    !isIndex && activePrice > 0 && sharesToBuy > 0 && orderTotal <= availableCash;

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canBuy) return;
    const slNum = parseFloat(orderSl);
    const tpNum = parseFloat(orderTp);
    const trailNum = parseFloat(orderTrailPct);

    onBuy({
      symbol: activeSymbol,
      name: activeName,
      currency: isIDR ? 'IDR' : 'USD',
      quantity: sharesToBuy,
      price: activePrice,
      stopLoss: Number.isFinite(slNum) && slNum > 0 ? slNum : undefined,
      takeProfit: Number.isFinite(tpNum) && tpNum > 0 ? tpNum : undefined,
      trailingStopPct:
        Number.isFinite(trailNum) && trailNum > 0 && trailNum <= 50
          ? trailNum
          : undefined,
      setupTag: setupTag || undefined,
      notes: orderNote.trim() || undefined,
    });
    setOrderSl('');
    setOrderTp('');
    setOrderTrailPct('');
    setOrderNote('');
  };

  const handleExportCsv = () => {
    if (portfolio.history.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Waktu',
      'Aksi',
      'Simbol',
      'Mata Uang',
      'Jumlah Lembar',
      'Harga',
      'Nilai Total',
      'Realized P&L',
      'Alasan',
      'Setup',
      'Catatan',
    ];
    const rows = portfolio.history.map((r) => [
      new Date(r.timestamp).toISOString(),
      r.action,
      r.symbol,
      r.currency,
      r.quantity,
      r.price,
      r.totalValue,
      r.realizedPnl ?? '',
      r.closeReason ?? '',
      r.setupTag ?? '',
      r.note ?? '',
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join(
      '\n'
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jurnal-trading-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const equitySvg = useMemo(() => {
    const baseSnaps = portfolio.equitySnapshots ?? [];
    const points = [
      {
        retPct: 0,
      },
      ...baseSnaps.map((s) => {
        const pctIdr =
          portfolio.initialCashIDR > 0
            ? ((s.equityIDR - portfolio.initialCashIDR) / portfolio.initialCashIDR) * 100
            : 0;
        const pctUsd =
          portfolio.initialCashUSD > 0
            ? ((s.equityUSD - portfolio.initialCashUSD) / portfolio.initialCashUSD) * 100
            : 0;
        return { retPct: (pctIdr + pctUsd) / 2 };
      }),
      {
        retPct: (summary.totalReturnIDRPct + summary.totalReturnUSDPct) / 2,
      },
    ];
    if (points.length < 2) return null;

    const w = 640;
    const h = 92;
    const padX = 6;
    const padY = 10;
    const vals = points.map((p) => p.retPct);
    const min = Math.min(...vals, -0.5);
    const max = Math.max(...vals, 0.5);
    const span = Math.max(0.5, max - min);

    const toX = (i: number) => padX + (i / (points.length - 1)) * (w - padX * 2);
    const toY = (v: number) => h - padY - ((v - min) / span) * (h - padY * 2);
    const path = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.retPct).toFixed(1)}`)
      .join(' ');
    const zeroY = toY(0);
    const latest = points[points.length - 1].retPct;

    return { w, h, path, zeroY, latest };
  }, [portfolio.equitySnapshots, portfolio.initialCashIDR, portfolio.initialCashUSD, summary.totalReturnIDRPct, summary.totalReturnUSDPct]);

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Portfolio Summary KPIs */}
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
        <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-sky-500" />
              <span>Simulasi Portofolio (Paper Trading)</span>
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Uji strategi &amp; eksekusi virtual real-time tersimpan otomatis di perangkat
            </p>
          </div>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetPortfolio();
                    setConfirmReset(false);
                  }}
                  className="h-7 px-2.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Ya, Reset Saldo
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Saldo</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 lg:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-xs">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Ekuitas IDR (IDX)
            </div>
            <div className="mt-0.5 text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatPrice(summary.totalIDR, 'IDR')}
            </div>
            <div
              className={`text-[11px] font-mono tabular-nums ${
                summary.totalReturnIDRPct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary.totalReturnIDRPct >= 0 ? '+' : ''}
              {summary.totalReturnIDRPct.toFixed(2)}% · Kas:{' '}
              {formatPrice(portfolio.cashIDR, 'IDR')}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Ekuitas USD (Global)
            </div>
            <div className="mt-0.5 text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatPrice(summary.totalUSD, 'USD')}
            </div>
            <div
              className={`text-[11px] font-mono tabular-nums ${
                summary.totalReturnUSDPct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary.totalReturnUSDPct >= 0 ? '+' : ''}
              {summary.totalReturnUSDPct.toFixed(2)}% · Kas:{' '}
              {formatPrice(portfolio.cashUSD, 'USD')}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Unrealized P&amp;L
            </div>
            <div
              className={`mt-0.5 text-sm sm:text-base font-mono font-bold tabular-nums ${
                summary.unrealizedIDR >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary.unrealizedIDR >= 0 ? '+' : ''}
              {formatPrice(summary.unrealizedIDR, 'IDR')}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              USD: {summary.unrealizedUSD >= 0 ? '+' : ''}
              {formatPrice(summary.unrealizedUSD, 'USD')}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Statistik Trade
            </div>
            <div className="mt-0.5 text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.winRate !== null ? `${summary.winRate.toFixed(0)}% Win` : '—'}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {portfolio.positions.length} Terbuka · {summary.closedCount} Selesai
            </div>
          </div>
        </div>

        {/* Portfolio Equity Growth Curve */}
        {equitySvg && (
          <div className="px-3.5 sm:px-4 lg:px-5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800/70 bg-slate-50/40 dark:bg-[#0D1321]/70">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                Kurva Pertumbuhan Ekuitas Portofolio
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  equitySvg.latest >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {equitySvg.latest >= 0 ? '+' : ''}
                {equitySvg.latest.toFixed(2)}% (Avg IDR/USD)
              </span>
            </div>
            <svg
              viewBox={`0 0 ${equitySvg.w} ${equitySvg.h}`}
              className="w-full h-20 overflow-visible"
              preserveAspectRatio="none"
            >
              <line
                x1={0}
                x2={equitySvg.w}
                y1={equitySvg.zeroY}
                y2={equitySvg.zeroY}
                stroke="rgba(148,163,184,0.35)"
                strokeDasharray="3 3"
              />
              <path
                d={equitySvg.path}
                fill="none"
                stroke={equitySvg.latest >= 0 ? '#10B981' : '#F43F5E'}
                strokeWidth="2"
              />
            </svg>
          </div>
        )}
      </section>

      {/* Order Form + Open Positions Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5">
        {/* Quick Buy Ticket */}
        <section className="lg:col-span-4 bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg p-3.5 sm:p-4 lg:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <ShoppingCart className="w-3.5 h-3.5 text-sky-500" />
              <span>Order Simulasi — {activeSymbol}</span>
            </h3>
            <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatPrice(activePrice, isIDR ? 'IDR' : 'USD')}
            </span>
          </div>

          <form onSubmit={handleSubmitOrder} className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {isIDR ? 'Jumlah Lot (1 Lot = 100 Lbr)' : 'Jumlah Lembar Saham'}
              </label>
              <input
                type="number"
                min={1}
                value={lotOrShares}
                onChange={(e) => setLotOrShares(e.target.value)}
                className="w-full h-8 px-2.5 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Stop Loss
                </label>
                <input
                  type="number"
                  step="any"
                  value={orderSl}
                  onChange={(e) => setOrderSl(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-8 px-2 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Take Profit
                </label>
                <input
                  type="number"
                  step="any"
                  value={orderTp}
                  onChange={(e) => setOrderTp(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-8 px-2 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Trailing %
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={orderTrailPct}
                  onChange={(e) => setOrderTrailPct(e.target.value)}
                  placeholder="3%"
                  className="w-full h-8 px-2 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Setup Jurnal
                </label>
                <select
                  aria-label="Tag setup trading"
                  value={setupTag}
                  onChange={(e) => setSetupTag(e.target.value)}
                  className="w-full h-8 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="Swing">Swing</option>
                  <option value="Breakout">Breakout</option>
                  <option value="Pullback">Pullback</option>
                  <option value="Scalping">Scalping</option>
                  <option value="Fundamental">Fundamental</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Catatan Alasan
                </label>
                <input
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Cth: Mantul EMA20"
                  className="w-full h-8 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>Nilai Order ({sharesToBuy.toLocaleString('id-ID')} lbr)</span>
              <strong className="text-slate-900 dark:text-white">
                {formatPrice(orderTotal, isIDR ? 'IDR' : 'USD')}
              </strong>
            </div>

            {orderTotal > availableCash && (
              <p className="text-[11px] text-rose-500">
                Saldo kas {isIDR ? 'IDR' : 'USD'} tidak mencukupi.
              </p>
            )}

            <button
              type="submit"
              disabled={!canBuy}
              className="w-full h-9 rounded-lg sm:rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {isIndex
                ? 'Indeks Tidak Dapat Dibeli'
                : `Beli Virtual ${activeSymbol}`}
            </button>
          </form>
        </section>

        {/* Open Positions List */}
        <section className="lg:col-span-8 bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
          <div className="px-3.5 sm:px-4 lg:px-5 py-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-display font-semibold text-slate-900 dark:text-white">
              Posisi Terbuka ({portfolio.positions.length})
            </h3>
          </div>

          {portfolio.positions.length === 0 ? (
            <div className="p-6 text-center space-y-1.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Belum ada posisi terbuka.
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Gunakan tiket order di samping atau kirim langsung dari Kalkulator Lot &amp; Risiko.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {portfolio.positions.map((pos) => {
                const live = livePriceMap.get(pos.symbol) ?? pos.avgEntry;
                const pnl = (live - pos.avgEntry) * pos.quantity;
                const pnlPct =
                  pos.avgEntry > 0 ? ((live - pos.avgEntry) / pos.avgEntry) * 100 : 0;
                const isUp = pnl >= 0;

                return (
                  <div
                    key={pos.id}
                    className="px-3.5 sm:px-4 lg:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSymbol(pos.symbol)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white hover:text-sky-500">
                          {pos.symbol}
                        </span>
                        {pos.setupTag && (
                          <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
                            {pos.setupTag}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {pos.currency === 'IDR'
                          ? `${Math.floor(pos.quantity / 100)} Lot`
                          : `${pos.quantity} Lbr`}{' '}
                        · Avg {formatPrice(pos.avgEntry, pos.currency)} → Live{' '}
                        {formatPrice(live, pos.currency)}
                      </div>
                      {(pos.stopLoss || pos.takeProfit || pos.trailingStopPct) && (
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {pos.stopLoss ? `Auto SL ${formatPrice(pos.stopLoss, pos.currency)} ` : ''}
                          {pos.takeProfit ? `· Auto TP ${formatPrice(pos.takeProfit, pos.currency)} ` : ''}
                          {pos.trailingStopPct
                            ? `· Trail ${pos.trailingStopPct}% (Peak ${formatPrice(
                                pos.highestPrice ?? live,
                                pos.currency
                              )})`
                            : ''}
                        </div>
                      )}
                    </button>

                    <div className="flex items-center gap-3 ml-auto">
                      <div className="text-right font-mono tabular-nums">
                        <div
                          className={`font-semibold inline-flex items-center gap-1 ${
                            isUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isUp ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isUp ? '+' : ''}
                            {formatPrice(pnl, pos.currency)}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] ${
                            isUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          ({isUp ? '+' : ''}
                          {pnlPct.toFixed(2)}%)
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSellPosition(pos.id, live, 'MANUAL')}
                        className="h-7 px-2.5 rounded border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Jual
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Trade Journal & History Log + CSV Export */}
      {portfolio.history.length > 0 && (
        <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
          <div className="px-3.5 sm:px-4 lg:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-3.5 h-3.5 text-sky-500" />
              <h3 className="text-xs font-display font-semibold text-slate-900 dark:text-white">
                Jurnal &amp; Riwayat Transaksi ({portfolio.history.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Ekspor CSV</span>
            </button>
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {portfolio.history.slice(0, 30).map((rec) => (
              <div
                key={rec.id}
                className="px-3.5 sm:px-4 lg:px-5 py-2 flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
              >
                <div className="min-w-0">
                  <div>
                    <span
                      className={`font-bold mr-2 ${
                        rec.action === 'BUY'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {rec.action}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {rec.symbol}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2">
                      {rec.quantity.toLocaleString('id-ID')} lbr @{' '}
                      {formatPrice(rec.price, rec.currency)}
                    </span>
                    {rec.closeReason && rec.closeReason !== 'MANUAL' && (
                      <span className="ml-2 font-sans text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        {rec.closeReason === 'TAKE_PROFIT'
                          ? 'Auto TP'
                          : rec.closeReason === 'STOP_LOSS'
                            ? 'Auto SL'
                            : 'Trailing Stop'}
                      </span>
                    )}
                  </div>
                  {(rec.setupTag || rec.note) && (
                    <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-md mt-0.5">
                      {rec.setupTag ? `[${rec.setupTag}] ` : ''}
                      {rec.note ?? ''}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  {typeof rec.realizedPnl === 'number' ? (
                    <span
                      className={`font-semibold ${
                        rec.realizedPnl >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      P&amp;L: {rec.realizedPnl >= 0 ? '+' : ''}
                      {formatPrice(rec.realizedPnl, rec.currency)}
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatPrice(rec.totalValue, rec.currency)}
                    </span>
                  )}
                  <span className="ml-2 text-[10px] text-slate-400">
                    {formatTimeShort(rec.timestamp)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
