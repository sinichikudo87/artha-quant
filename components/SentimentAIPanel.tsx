'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BrainCircuit,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Minus,
  Newspaper,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import type { AIAnalysisResult } from '@/lib/market-types';
import { formatPrice, formatTimeShort } from '@/lib/formatters';

interface SentimentAIPanelProps {
  symbol: string;
  currency: string;
  currentPrice: number;
  analysis: AIAnalysisResult | null;
  loading: boolean;
  error: string | null;
  onRunAnalysis: () => void;
  onApplyPlanToChart?: (analysis: AIAnalysisResult) => void;
}

function buildMarkdownReport(
  analysis: AIAnalysisResult,
  currency: string,
  currentPrice: number
): string {
  const { sentiment, trendPrediction, tradingPlan, newsCatalysts } = analysis;
  const lines = [
    `# Laporan Analisis AI — ${analysis.symbol}`,
    `Waktu: ${new Date(analysis.generatedAt).toLocaleString('id-ID')}`,
    `Harga Acuan: ${formatPrice(currentPrice, currency)}`,
    ``,
    `## 1. Proyeksi Tren`,
    `- Arah: ${trendPrediction.direction} (Keyakinan: ${trendPrediction.confidence}%)`,
    `- Horizon: ${trendPrediction.horizonLabel}`,
    `- Target Harga: ${formatPrice(trendPrediction.targetPrice, currency)} (${
      trendPrediction.expectedReturnPct >= 0 ? '+' : ''
    }${trendPrediction.expectedReturnPct.toFixed(2)}%)`,
    `- Ringkasan: ${trendPrediction.rationale}`,
    ``,
    `## 2. Sentimen Pasar`,
    `- Label: ${sentiment.label} (Skor: ${sentiment.score})`,
    `- Ringkasan: ${sentiment.summary}`,
    ``,
    `## 3. Rencana Eksekusi (${tradingPlan.bias})`,
    `- Area Entry: ${tradingPlan.entryZone}`,
    `- Stop Loss: ${formatPrice(tradingPlan.stopLoss, currency)}`,
    `- Take Profit 1: ${formatPrice(tradingPlan.takeProfit1, currency)}`,
    `- Take Profit 2: ${formatPrice(tradingPlan.takeProfit2, currency)}`,
    `- Risk : Reward: ${tradingPlan.riskReward}`,
    `- Support: ${analysis.supportLevels.map((s) => formatPrice(s, currency)).join(', ') || '—'}`,
    `- Resistance: ${analysis.resistanceLevels.map((r) => formatPrice(r, currency)).join(', ') || '—'}`,
    ``,
    `## 4. Katalis Berita`,
    ...newsCatalysts.map(
      (n) => `- [${n.impact}] ${n.title} (${n.source}): ${n.summary}`
    ),
  ];
  return lines.join('\n');
}

export function SentimentAIPanel({
  symbol,
  currency,
  currentPrice,
  analysis,
  loading,
  error,
  onRunAnalysis,
  onApplyPlanToChart,
}: SentimentAIPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyReport = async () => {
    if (!analysis) return;
    try {
      const md = buildMarkdownReport(analysis, currency, currentPrice);
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const handleDownloadReport = () => {
    if (!analysis) return;
    const md = buildMarkdownReport(analysis, currency, currentPrice);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analisis-${analysis.symbol.replace(/[^A-Za-z0-9]/g, '_')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading && !analysis) {
    return (
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-sky-500 animate-spin shrink-0" />
          <div>
            <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 dark:text-white">
              Menjalankan Pemrosesan AI &amp; Grounding Sentimen ({symbol})
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Menggabungkan indikator teknikal multi-provider dengan berita pasar terkini...
            </p>
          </div>
        </div>
        <div className="mt-4 sm:mt-6 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-24 sm:h-32 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-2.5 sm:gap-3">
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 dark:text-white">
                Analisis AI Tidak Dapat Diselesaikan
              </h2>
              <p className="mt-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-400">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRunAnalysis}
            className="h-8 sm:h-9 px-3.5 sm:px-4 rounded-lg sm:rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      </section>
    );
  }

  if (!analysis || analysis.symbol !== symbol) {
    return (
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <BrainCircuit className="w-4 h-4 sm:w-5 sm:h-5 text-sky-500 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 dark:text-white">
              Prediksi Tren AI &amp; Sentimen Pasar — {symbol}
            </h2>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              Jalankan pemrosesan AI untuk memetakan proyeksi harga 7 periode ke depan, skor
              sentimen berita real-time, level Support/Resistance, serta rasio Risk/Reward.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={loading}
          className="w-full sm:w-auto h-9 px-4 inline-flex items-center justify-center gap-2 rounded-lg sm:rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Analisa {symbol} Sekarang</span>
        </button>
      </section>
    );
  }

  const { sentiment, trendPrediction, tradingPlan, newsCatalysts, groundingSources } =
    analysis;

  const sentimentPos = Math.max(0, Math.min(100, (sentiment.score + 100) / 2));
  const isBullishTrend = trendPrediction.direction === 'UPTREND';
  const isBearishTrend = trendPrediction.direction === 'DOWNTREND';

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Header Bar */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white">
            Analisis Sentimen &amp; Prediksi AI — {analysis.symbol}
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            {formatTimeShort(analysis.generatedAt)} · {trendPrediction.horizonLabel} ·{' '}
            <span className="font-mono tabular-nums">
              {formatPrice(currentPrice, currency)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onApplyPlanToChart && (
            <button
              type="button"
              onClick={() => onApplyPlanToChart(analysis)}
              className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg sm:rounded-md border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Target className="w-3.5 h-3.5" />
              <span>Pasang ke Grafik</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              void handleCopyReport();
            }}
            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadReport}
            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor</span>
          </button>

          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={loading}
            className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-sky-500" />
            )}
            <span>Perbarui</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800/80">
        {/* Column 1: AI Trend Prediction & Trading Setup */}
        <div className="p-3.5 sm:p-4 lg:p-5 space-y-3.5 sm:space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                Proyeksi Tren AI
              </div>
              <div className="mt-0.5 sm:mt-1 flex items-center gap-1.5 sm:gap-2">
                {isBullishTrend ? (
                  <ArrowUpRight className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500" />
                ) : isBearishTrend ? (
                  <ArrowDownRight className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
                ) : (
                  <Minus className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500" />
                )}
                <span
                  className={`text-base sm:text-lg font-display font-bold ${
                    isBullishTrend
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isBearishTrend
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {trendPrediction.direction}
                </span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                Keyakinan Model
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {trendPrediction.confidence}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-100 dark:border-slate-800/70">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Target Harga ({trendPrediction.horizonLabel})
              </div>
              <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {formatPrice(trendPrediction.targetPrice, currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Estimasi Imbal Hasil
              </div>
              <div
                className={`mt-0.5 text-sm font-mono font-semibold tabular-nums ${
                  trendPrediction.expectedReturnPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {trendPrediction.expectedReturnPct >= 0 ? '+' : ''}
                {trendPrediction.expectedReturnPct.toFixed(2)}%
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {trendPrediction.rationale}
          </p>

          {/* Trading Plan Matrix */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Target className="w-3.5 h-3.5 text-sky-500" />
                <span>Rencana Eksekusi</span>
              </span>
              <span
                className={`font-mono font-bold ${
                  tradingPlan.bias === 'BUY'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : tradingPlan.bias === 'SELL'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                Bias: {tradingPlan.bias} · R:R {tradingPlan.riskReward}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono tabular-nums pt-1">
              <div>
                <dt className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  Area Entry
                </dt>
                <dd className="text-slate-900 dark:text-slate-100 font-medium">
                  {tradingPlan.entryZone}
                </dd>
              </div>
              <div>
                <dt className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  Stop Loss
                </dt>
                <dd className="text-rose-600 dark:text-rose-400 font-medium">
                  {formatPrice(tradingPlan.stopLoss, currency)}
                </dd>
              </div>
              <div>
                <dt className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  Take Profit 1
                </dt>
                <dd className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {formatPrice(tradingPlan.takeProfit1, currency)}
                </dd>
              </div>
              <div>
                <dt className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  Take Profit 2
                </dt>
                <dd className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {formatPrice(tradingPlan.takeProfit2, currency)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Column 2: Market Sentiment & Sub-Factors */}
        <div className="p-3.5 sm:p-4 lg:p-5 space-y-3.5 sm:space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                Indeks Sentimen Pasar
              </div>
              <div className="mt-0.5 sm:mt-1 text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                {sentiment.label}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                Skor (-100 / +100)
              </div>
              <div
                className={`mt-0.5 text-base sm:text-lg font-mono font-bold tabular-nums ${
                  sentiment.score >= 15
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : sentiment.score <= -15
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {sentiment.score > 0 ? `+${sentiment.score}` : sentiment.score}
              </div>
            </div>
          </div>

          <div>
            <div className="relative h-2 w-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500">
              <div
                className="absolute -top-1 w-3 h-4 rounded-xs bg-white dark:bg-slate-950 border-2 border-slate-900 dark:border-white shadow-sm transition-transform duration-200"
                style={{ left: `calc(${sentimentPos}% - 6px)` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
              <span>-100 Bearish</span>
              <span>0 Netral</span>
              <span>+100 Bullish</span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {sentiment.summary}
          </p>

          <div className="space-y-2.5 pt-1">
            {sentiment.factors.map((f) => {
              const pct = Math.max(0, Math.min(100, (f.score + 100) / 2));
              return (
                <div key={f.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {f.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {f.bias} ({f.score > 0 ? `+${f.score}` : f.score})
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        f.score >= 10
                          ? 'bg-emerald-500'
                          : f.score <= -10
                            ? 'bg-rose-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 grid grid-cols-1 gap-2 text-xs">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Pendorong Utama
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                {trendPrediction.keyDrivers.slice(0, 3).map((d, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-emerald-500 font-mono">+</span>
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1 inline-flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                <span>Risiko Pasar</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                {trendPrediction.riskFactors.slice(0, 2).map((r, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-rose-500 font-mono">-</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Column 3: News Catalysts & Search Grounding Citations */}
        <div className="p-3.5 sm:p-4 lg:p-5 space-y-3.5 sm:space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Newspaper className="w-3.5 h-3.5 text-sky-500" />
              <span>Katalis Berita &amp; Sumber Terverifikasi</span>
            </h3>
          </div>

          <div className="space-y-3">
            {newsCatalysts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada katalis berita spesifik yang tercatat.
              </p>
            ) : (
              newsCatalysts.slice(0, 4).map((news, idx) => (
                <div
                  key={idx}
                  className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800/70"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {news.source}
                    </span>
                    <span
                      className={`font-medium shrink-0 ${
                        news.impact === 'Positif'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : news.impact === 'Negatif'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Dampak {news.impact}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                    {news.title}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {news.summary}
                  </p>
                </div>
              ))
            )}
          </div>

          {groundingSources.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                Referensi Web Langsung (Google Search)
              </div>
              <div className="space-y-1.5">
                {groundingSources.map((src, i) => (
                  <a
                    key={i}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
