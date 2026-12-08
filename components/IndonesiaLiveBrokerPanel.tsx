'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Coins,
  KeyRound,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type {
  IndodaxAccountSnapshot,
  TradePlanOverlay,
} from '@/lib/market-types';
import { formatPrice } from '@/lib/formatters';

interface IndonesiaLiveBrokerPanelProps {
  activeSymbol: string;
  activePrice: number;
  activeCurrency: string;
  tradePlan: TradePlanOverlay;
  autoRefreshSec: number;
  onSelectChartSymbol: (symbol: string) => void;
}

export function IndonesiaLiveBrokerPanel({
  activeSymbol,
  activePrice,
  activeCurrency,
  tradePlan,
  autoRefreshSec,
  onSelectChartSymbol,
}: IndonesiaLiveBrokerPanelProps) {
  const [snapshot, setSnapshot] = useState<IndodaxAccountSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Indodax live order state
  const [selectedPair, setSelectedPair] = useState('btc_idr');
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy');
  const [orderPrice, setOrderPrice] = useState('');
  const [orderAmount, setOrderAmount] = useState('100000');
  const [confirmPending, setConfirmPending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // IDX Quick-Copy Ticket state
  const idxCode = activeSymbol.endsWith('.JK')
    ? activeSymbol.replace('.JK', '')
    : 'BBCA';
  const defaultIdxPrice =
    activeSymbol.endsWith('.JK') && activePrice > 0
      ? Math.round(activePrice)
      : tradePlan.entry > 0 && activeCurrency.toUpperCase() === 'IDR'
        ? Math.round(tradePlan.entry)
        : 9000;

  const [idxSide, setIdxSide] = useState<'BELI' | 'JUAL'>('BELI');
  const [idxLots, setIdxLots] = useState('10');
  const [idxPriceOverride, setIdxPriceOverride] = useState<{
    symbol: string;
    value: string;
  } | null>(null);
  const [idxCopied, setIdxCopied] = useState(false);

  const idxPriceInput =
    idxPriceOverride && idxPriceOverride.symbol === activeSymbol
      ? idxPriceOverride.value
      : String(defaultIdxPrice);

  const inFlightRef = useRef(false);

  const loadSnapshot = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (silent) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch('/api/broker/indodax');
      if (!res.ok) return;
      const json = (await res.json()) as IndodaxAccountSnapshot;
      setSnapshot(json);
    } catch {
      // Retry on next auto-refresh
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (!cancelled) await loadSnapshot(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadSnapshot]);

  useEffect(() => {
    if (autoRefreshSec <= 0) return;
    const intervalMs = Math.max(15, autoRefreshSec) * 1000;
    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadSnapshot(true);
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [autoRefreshSec, loadSnapshot]);

  const activeMarket = useMemo(
    () => snapshot?.markets.find((m) => m.pair === selectedPair) ?? snapshot?.markets[0],
    [snapshot, selectedPair]
  );

  const effectivePrice = useMemo(() => {
    const typed = Number(orderPrice);
    if (Number.isFinite(typed) && typed > 0) return typed;
    if (!activeMarket) return 0;
    return orderSide === 'buy' ? activeMarket.sellPrice : activeMarket.buyPrice;
  }, [orderPrice, activeMarket, orderSide]);

  const baseUnit = (activeMarket?.unit ?? selectedPair.split('_')[0]).toUpperCase();
  const parsedAmount = Math.max(0, Number(orderAmount) || 0);
  const estimatedReceive =
    orderSide === 'buy' && effectivePrice > 0
      ? parsedAmount / effectivePrice
      : parsedAmount * effectivePrice;

  const nonZeroBalances = useMemo(() => {
    if (!snapshot?.balances) return [];
    return Object.entries(snapshot.balances)
      .filter(([, v]) => v > 0)
      .sort(([a], [b]) => (a === 'idr' ? -1 : b === 'idr' ? 1 : a.localeCompare(b)));
  }, [snapshot]);

  const handleSubmitOrder = async () => {
    if (!snapshot?.configured || !activeMarket) return;
    if (effectivePrice <= 0 || parsedAmount <= 0) {
      setFeedback({ type: 'error', text: 'Harga dan jumlah order harus lebih dari 0.' });
      return;
    }
    if (orderSide === 'buy' && parsedAmount < 10_000) {
      setFeedback({ type: 'error', text: 'Minimal pembelian di Indodax adalah Rp 10.000.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/broker/indodax', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'trade',
          pair: activeMarket.pair,
          type: orderSide,
          price: effectivePrice,
          amount: parsedAmount,
          confirmLiveOrder: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Order gagal diproses.');
      }
      setFeedback({
        type: 'success',
        text: `${json.message}${json.orderId ? ` (ID #${json.orderId})` : ''}`,
      });
      setConfirmPending(false);
      await loadSnapshot(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim order ke Indodax.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (pair: string, type: 'buy' | 'sell', orderId: string) => {
    setFeedback(null);
    try {
      const res = await fetch('/api/broker/indodax', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel',
          pair,
          type,
          orderId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Gagal membatalkan order.');
      setFeedback({ type: 'success', text: json.message });
      await loadSnapshot(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membatalkan order.',
      });
    }
  };

  // IDX ticket calculation
  const lotsNum = Math.max(1, Math.floor(Number(idxLots) || 1));
  const sharesNum = lotsNum * 100;
  const idxPriceNum = Math.max(0, Math.round(Number(idxPriceInput) || defaultIdxPrice));
  const idxGross = sharesNum * idxPriceNum;
  const idxFeePct = idxSide === 'BELI' ? 0.0015 : 0.0025;
  const idxFee = Math.round(idxGross * idxFeePct);
  const idxNet = idxSide === 'BELI' ? idxGross + idxFee : Math.max(0, idxGross - idxFee);

  const handleCopyIdxTicket = async () => {
    const slText =
      tradePlan.symbol === `${idxCode}.JK` && tradePlan.stopLoss > 0
        ? `\nStop Loss: ${formatPrice(tradePlan.stopLoss, 'IDR')}`
        : '';
    const tpText =
      tradePlan.symbol === `${idxCode}.JK` && tradePlan.takeProfit > 0
        ? `\nTake Profit: ${formatPrice(tradePlan.takeProfit, 'IDR')}`
        : '';

    const summary = [
      `TIKET ORDER IDX — ${idxSide} ${idxCode}`,
      `Harga: ${formatPrice(idxPriceNum, 'IDR')}`,
      `Jumlah: ${lotsNum} Lot (${sharesNum.toLocaleString('id-ID')} lembar)`,
      `Estimasi Nilai + Fee: ${formatPrice(idxNet, 'IDR')}${slText}${tpText}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setIdxCopied(true);
      setTimeout(() => setIdxCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Indodax Live Rupiah Spot Connection */}
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
        <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-500" />
              <span>Eksekusi Riil Indonesia — Indodax Spot (IDR)</span>
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Terhubung langsung ke REST API resmi Indodax untuk harga IDR real-time, saldo akun, dan order beli/jual riil.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${
                snapshot?.configured
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              }`}
            >
              {snapshot?.configured ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              <span>
                {snapshot?.configured
                  ? 'Akun API Terhubung'
                  : 'Mode Harga Live (Belum Terhubung Akun)'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => {
                void loadSnapshot(true);
              }}
              disabled={loading || refreshing}
              aria-label="Segarkan data Indodax"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin text-sky-500' : ''}`}
              />
            </button>
          </div>
        </div>

        {/* Live IDR Markets Strip */}
        <div className="px-3.5 sm:px-4 lg:px-5 py-3 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#0D1321]">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {(snapshot?.markets ?? []).map((m) => {
              const selected = m.pair === (activeMarket?.pair ?? selectedPair);
              return (
                <button
                  key={m.pair}
                  type="button"
                  onClick={() => {
                    setSelectedPair(m.pair);
                    setOrderPrice('');
                    setConfirmPending(false);
                  }}
                  className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono font-bold text-slate-900 dark:text-white">
                    <span>{m.unit}/IDR</span>
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectChartSymbol(m.chartSymbol);
                      }}
                      title={`Buka grafik ${m.chartSymbol}`}
                      className="text-[10px] font-sans font-medium text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Grafik
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 tabular-nums truncate">
                    {formatPrice(m.lastPrice, 'IDR')}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Setup Notice OR Live Balances + Order Form */}
        {!snapshot?.configured ? (
          <div className="p-4 sm:p-5 space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200">
              <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5 leading-relaxed">
                <p className="font-semibold">
                  Aktifkan Eksekusi Order Riil Indodax via Secrets Server
                </p>
                <p>
                  Demi keamanan, kunci API akun Indodax tidak pernah dimasukkan di browser. Untuk menghubungkan saldo dan order beli/jual riil Anda:
                </p>
                <ol className="list-decimal list-inside space-y-0.5 text-[11px]">
                  <li>
                    Buka menu <strong>API Trade</strong> di akun Indodax Anda dan buat API Key dengan izin <strong>View</strong> dan <strong>Trade</strong> saja (matikan izin Withdraw).
                  </li>
                  <li>
                    Buka panel <strong>Settings &gt; Secrets</strong> di platform ini lalu tambahkan variabel{' '}
                    <code className="font-mono font-semibold">INDODAX_API_KEY</code> dan{' '}
                    <code className="font-mono font-semibold">INDODAX_SECRET_KEY</code>.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800/80">
            {/* Left: Live Order Form */}
            <div className="lg:col-span-5 p-3.5 sm:p-4 lg:p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Order Limit Riil ({baseUnit}/IDR)
                </span>
                <div className="inline-flex p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {(['buy', 'sell'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => {
                        setOrderSide(side);
                        setOrderPrice('');
                        setOrderAmount(side === 'buy' ? '100000' : '0.001');
                        setConfirmPending(false);
                      }}
                      className={`px-3 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                        orderSide === side
                          ? side === 'buy'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {side === 'buy' ? 'BELI' : 'JUAL'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Harga Limit (IDR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={orderPrice || (effectivePrice > 0 ? String(Math.round(effectivePrice)) : '')}
                    onChange={(e) => {
                      setOrderPrice(e.target.value);
                      setConfirmPending(false);
                    }}
                    className="w-full h-8 px-2 font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {orderSide === 'buy' ? 'Nominal Beli (IDR)' : `Jumlah Jual (${baseUnit})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={orderAmount}
                    onChange={(e) => {
                      setOrderAmount(e.target.value);
                      setConfirmPending(false);
                    }}
                    className="w-full h-8 px-2 font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="font-sans text-slate-500 dark:text-slate-400">
                  {orderSide === 'buy' ? `Estimasi Terima ${baseUnit}` : 'Estimasi Terima IDR'}
                </span>
                <strong className="text-slate-900 dark:text-white">
                  {orderSide === 'buy'
                    ? `${estimatedReceive.toFixed(6)} ${baseUnit}`
                    : formatPrice(estimatedReceive, 'IDR')}
                </strong>
              </div>

              {feedback && (
                <div
                  className={`p-2.5 rounded border text-[11px] flex items-start gap-2 ${
                    feedback.type === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {confirmPending ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      void handleSubmitOrder();
                    }}
                    className={`flex-1 h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-md text-white text-xs font-semibold cursor-pointer ${
                      orderSide === 'buy'
                        ? 'bg-emerald-600 hover:bg-emerald-500'
                        : 'bg-rose-600 hover:bg-rose-500'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {submitting ? 'Mengirim...' : 'Konfirmasi Kirim Order Riil'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPending(false)}
                    className="h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmPending(true)}
                  className={`w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-md text-white text-xs font-semibold cursor-pointer ${
                    orderSide === 'buy'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {orderSide === 'buy'
                      ? `Beli Riil ${baseUnit}/IDR`
                      : `Jual Riil ${baseUnit}/IDR`}
                  </span>
                </button>
              )}
            </div>

            {/* Right: Balances & Active Open Orders */}
            <div className="lg:col-span-7 p-3.5 sm:p-4 lg:p-5 space-y-4 text-xs">
              {snapshot.accountError && (
                <div className="p-2.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px]">
                  {snapshot.accountError}
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                  Saldo Akun Indodax
                </h3>
                {nonZeroBalances.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tidak ada saldo terdeteksi atau saldo nol.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {nonZeroBalances.slice(0, 8).map(([asset, amount]) => (
                      <div
                        key={asset}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 font-mono tabular-nums"
                      >
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase mr-1.5">
                          {asset}:
                        </span>
                        <strong className="text-slate-900 dark:text-white">
                          {asset === 'idr'
                            ? formatPrice(amount, 'IDR')
                            : amount.toFixed(6)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                  Order Terbuka ({snapshot.openOrders.length})
                </h3>
                {snapshot.openOrders.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tidak ada antrean order aktif di Indodax.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {snapshot.openOrders.slice(0, 8).map((o) => (
                      <div
                        key={o.orderId}
                        className="p-2 rounded-md border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              o.type === 'buy'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {o.type.toUpperCase()}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white uppercase">
                            {o.pair.replace('_', '/')}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 truncate">
                            @ {formatPrice(o.price, 'IDR')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void handleCancelOrder(o.pair, o.type, o.orderId);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-sans cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>Batalkan</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: IDX Stock Quick-Copy Order Ticket (Stockbit / Ajaib / IPOT / Mirae) */}
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
        <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-500" />
              <span>Tiket Order Cepat Saham IDX — {idxCode}</span>
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Sekuritas ritel BEI belum menyediakan API order pihak ketiga. Siapkan tiket lot + biaya broker di sini lalu salin ke Stockbit, Ajaib, IPOT, atau Mirae.
            </p>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end text-xs">
          <div className="lg:col-span-7 grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Arah Order
              </label>
              <div className="grid grid-cols-2 p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                {(['BELI', 'JUAL'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setIdxSide(s)}
                    className={`py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      idxSide === s
                        ? s === 'BELI'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Jumlah Lot (100 lbr)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={idxLots}
                onChange={(e) => setIdxLots(e.target.value)}
                className="w-full h-8 px-2 font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Harga Order (IDR)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={idxPriceInput}
                onChange={(e) =>
                  setIdxPriceOverride({
                    symbol: activeSymbol,
                    value: e.target.value,
                  })
                }
                className="w-full h-8 px-2 font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
            <div className="font-mono tabular-nums">
              <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                {sharesNum.toLocaleString('id-ID')} lbr · Est. Fee {(idxFeePct * 100).toFixed(2)}% ({formatPrice(idxFee, 'IDR')})
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {formatPrice(idxNet, 'IDR')}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void handleCopyIdxTicket();
              }}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {idxCopied ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <ClipboardCopy className="w-3.5 h-3.5" />
              )}
              <span>{idxCopied ? 'Tiket Disalin' : 'Salin Tiket Order'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
