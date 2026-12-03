'use client';

import React, { useState } from 'react';
import {
  BookmarkPlus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ChartDisplayType,
  IndicatorConfig,
  IndicatorPreset,
} from '@/lib/market-types';

interface IndicatorControlPanelProps {
  indicators: IndicatorConfig;
  chartType: ChartDisplayType;
  presets: IndicatorPreset[];
  onChange: React.Dispatch<React.SetStateAction<IndicatorConfig>>;
  onApplyPreset: (preset: IndicatorPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onReset: () => void;
}

export function IndicatorControlPanel({
  indicators,
  chartType,
  presets,
  onChange,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onReset,
}: IndicatorControlPanelProps) {
  const [showParams, setShowParams] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  const toggleClass = (active: boolean) =>
    `h-7 px-2 sm:px-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium rounded-md sm:rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'border-sky-500/60 bg-sky-500/10 text-slate-900 dark:text-white'
        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
    }`;

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = presetName.trim();
    if (!cleaned) return;
    onSavePreset(cleaned);
    setPresetName('');
    setSavingPreset(false);
  };

  return (
    <div className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#0D1321]">
      {/* Strategy Presets Quick Strip */}
      <div className="px-3 sm:px-4 lg:px-5 pt-2 pb-1 flex items-center justify-between gap-2 border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5 whitespace-nowrap shrink-0">
            Preset:
          </span>
          {presets.map((p) => {
            const isMatching =
              p.chartType === chartType &&
              JSON.stringify(p.indicators) === JSON.stringify(indicators);
            return (
              <div key={p.id} className="inline-flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onApplyPreset(p)}
                  className={`h-6 px-2 text-[10px] sm:text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    !p.isBuiltIn ? 'rounded-l border-r-0' : 'rounded'
                  } ${
                    isMatching
                      ? 'border-sky-500 bg-sky-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] text-slate-600 dark:text-slate-300 hover:border-sky-500/50'
                  }`}
                >
                  {p.name}
                </button>
                {!p.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(p.id)}
                    aria-label={`Hapus preset ${p.name}`}
                    className="h-6 px-1 rounded-r border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {savingPreset ? (
          <form onSubmit={handleSavePresetSubmit} className="flex items-center gap-1 shrink-0">
            <input
              type="text"
              autoFocus
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Nama preset..."
              maxLength={24}
              className="h-6 w-24 sm:w-32 px-2 text-[11px] bg-white dark:bg-slate-900 border border-sky-500 rounded text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              className="h-6 px-2 rounded bg-sky-600 text-white text-[10px] font-semibold cursor-pointer"
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setSavingPreset(false)}
              className="h-6 px-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setSavingPreset(true)}
            className="h-6 px-2 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] text-[10px] sm:text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-sky-500 hover:text-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3 h-3" />
            <span>Simpan Preset</span>
          </button>
        )}
      </div>

      {/* Always-visible Quick Indicator Toggle Control Strip */}
      <div className="px-3 sm:px-4 lg:px-5 py-2 flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
          <span className="hidden sm:inline text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap">
            Indikator:
          </span>

          {/* Moving Averages (SMA & EMA) */}
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                sma: { ...prev.sma, enabled: !prev.sma.enabled },
              }))
            }
            aria-pressed={indicators.sma.enabled}
            className={toggleClass(indicators.sma.enabled)}
          >
            <span className="w-2 h-0.5 bg-pink-500 inline-block" aria-hidden="true" />
            <span className="font-mono">SMA({indicators.sma.period})</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                emaFast: { ...prev.emaFast, enabled: !prev.emaFast.enabled },
              }))
            }
            aria-pressed={indicators.emaFast.enabled}
            className={toggleClass(indicators.emaFast.enabled)}
          >
            <span className="w-2 h-0.5 bg-sky-400 inline-block" aria-hidden="true" />
            <span className="font-mono">EMA({indicators.emaFast.period})</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                emaMid: { ...prev.emaMid, enabled: !prev.emaMid.enabled },
              }))
            }
            aria-pressed={indicators.emaMid.enabled}
            className={toggleClass(indicators.emaMid.enabled)}
          >
            <span className="w-2 h-0.5 bg-amber-500 inline-block" aria-hidden="true" />
            <span className="font-mono">EMA({indicators.emaMid.period})</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                emaSlow: { ...prev.emaSlow, enabled: !prev.emaSlow.enabled },
              }))
            }
            aria-pressed={indicators.emaSlow.enabled}
            className={toggleClass(indicators.emaSlow.enabled)}
          >
            <span className="w-2 h-0.5 bg-purple-500 inline-block" aria-hidden="true" />
            <span className="font-mono">EMA({indicators.emaSlow.period})</span>
          </button>

          <span
            className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:inline-block"
            aria-hidden="true"
          />

          {/* Bollinger Bands & Volume */}
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                bollinger: { ...prev.bollinger, enabled: !prev.bollinger.enabled },
              }))
            }
            aria-pressed={indicators.bollinger.enabled}
            className={toggleClass(indicators.bollinger.enabled)}
          >
            <span className="w-2 h-0.5 bg-slate-400 inline-block" aria-hidden="true" />
            <span className="font-mono">BB({indicators.bollinger.period})</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({ ...prev, volume: !prev.volume }))
            }
            aria-pressed={indicators.volume}
            className={toggleClass(indicators.volume)}
          >
            <span
              className="w-2 h-2 rounded-xs bg-emerald-500/70 inline-block"
              aria-hidden="true"
            />
            <span>Volume</span>
          </button>

          <span
            className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:inline-block"
            aria-hidden="true"
          />

          {/* RSI Toggle + Direct Main-Chart Overlay Mode Switch */}
          <div className="inline-flex items-center">
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  rsi: { ...prev.rsi, enabled: !prev.rsi.enabled },
                }))
              }
              aria-pressed={indicators.rsi.enabled}
              className={`${toggleClass(indicators.rsi.enabled)} ${
                indicators.rsi.enabled ? 'rounded-r-none border-r-0' : ''
              }`}
            >
              <span className="w-2 h-0.5 bg-violet-400 inline-block" aria-hidden="true" />
              <span className="font-mono">RSI({indicators.rsi.period})</span>
            </button>
            {indicators.rsi.enabled && (
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    rsi: {
                      ...prev.rsi,
                      overlayOnMainChart: !prev.rsi.overlayOnMainChart,
                    },
                  }))
                }
                title="Ubah posisi RSI antara overlay langsung di grafik utama atau panel terpisah"
                className="h-7 px-2 text-[10px] font-medium rounded-r border border-sky-500/60 bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {indicators.rsi.overlayOnMainChart ? 'Overlay' : 'Sub-Panel'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                macd: { ...prev.macd, enabled: !prev.macd.enabled },
              }))
            }
            aria-pressed={indicators.macd.enabled}
            className={toggleClass(indicators.macd.enabled)}
          >
            <span className="w-2 h-0.5 bg-cyan-500 inline-block" aria-hidden="true" />
            <span className="font-mono">
              MACD({indicators.macd.fast},{indicators.macd.slow})
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                supportResistance: !prev.supportResistance,
              }))
            }
            aria-pressed={indicators.supportResistance}
            className={toggleClass(indicators.supportResistance)}
          >
            <span>S/R</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({ ...prev, aiForecast: !prev.aiForecast }))
            }
            aria-pressed={indicators.aiForecast}
            className={toggleClass(indicators.aiForecast)}
          >
            <span>Proyeksi AI</span>
          </button>
        </div>

        {/* Parameter Tuning Drawer Trigger */}
        <button
          type="button"
          onClick={() => setShowParams((v) => !v)}
          className={`h-7 px-2 sm:px-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium rounded-md sm:rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showParams
              ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span className="sm:hidden">Atur</span>
          <span className="hidden sm:inline">Atur Parameter</span>
        </button>
      </div>

      {/* Expandable Parameter Fine-Tuning Controls */}
      {showParams && (
        <div className="px-3 sm:px-4 lg:px-5 py-2.5 sm:py-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#101727] space-y-2.5 sm:space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 sm:gap-2.5">
            {/* SMA Period */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.sma.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      sma: { ...prev.sma, enabled: e.target.checked },
                    }))
                  }
                  className="accent-pink-500"
                />
                <span className="font-medium text-pink-600 dark:text-pink-400">
                  SMA
                </span>
              </label>
              <input
                type="number"
                min={2}
                max={300}
                aria-label="Periode SMA"
                value={indicators.sma.period}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    sma: {
                      ...prev.sma,
                      period: Math.max(2, Math.min(300, Number(e.target.value) || 20)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* EMA Fast Period */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.emaFast.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      emaFast: { ...prev.emaFast, enabled: e.target.checked },
                    }))
                  }
                  className="accent-sky-500"
                />
                <span className="font-medium text-sky-600 dark:text-sky-400">
                  EMA 1
                </span>
              </label>
              <input
                type="number"
                min={2}
                max={300}
                aria-label="Periode EMA Cepat"
                value={indicators.emaFast.period}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    emaFast: {
                      ...prev.emaFast,
                      period: Math.max(2, Math.min(300, Number(e.target.value) || 20)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* EMA Mid Period */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.emaMid.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      emaMid: { ...prev.emaMid, enabled: e.target.checked },
                    }))
                  }
                  className="accent-amber-500"
                />
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  EMA 2
                </span>
              </label>
              <input
                type="number"
                min={2}
                max={300}
                aria-label="Periode EMA Menengah"
                value={indicators.emaMid.period}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    emaMid: {
                      ...prev.emaMid,
                      period: Math.max(2, Math.min(300, Number(e.target.value) || 50)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* EMA Slow Period */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.emaSlow.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      emaSlow: { ...prev.emaSlow, enabled: e.target.checked },
                    }))
                  }
                  className="accent-purple-500"
                />
                <span className="font-medium text-purple-600 dark:text-purple-400">
                  EMA 3
                </span>
              </label>
              <input
                type="number"
                min={2}
                max={400}
                aria-label="Periode EMA Lambat"
                value={indicators.emaSlow.period}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    emaSlow: {
                      ...prev.emaSlow,
                      period: Math.max(2, Math.min(400, Number(e.target.value) || 200)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* Bollinger Bands Period */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.bollinger.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      bollinger: { ...prev.bollinger, enabled: e.target.checked },
                    }))
                  }
                  className="accent-slate-500"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  BB
                </span>
              </label>
              <input
                type="number"
                min={5}
                max={100}
                aria-label="Periode Bollinger Bands"
                value={indicators.bollinger.period}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    bollinger: {
                      ...prev.bollinger,
                      period: Math.max(5, Math.min(100, Number(e.target.value) || 20)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* Bollinger StdDev */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                BB Dev
              </span>
              <input
                type="number"
                min={1}
                max={4}
                step={0.5}
                aria-label="Standar Deviasi Bollinger Bands"
                value={indicators.bollinger.stdDev}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    bollinger: {
                      ...prev.bollinger,
                      stdDev: Math.max(1, Math.min(4, Number(e.target.value) || 2)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* RSI Period */}
            <div className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.rsi.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      rsi: { ...prev.rsi, enabled: e.target.checked },
                    }))
                  }
                  className="accent-violet-500"
                />
                <span className="font-medium text-violet-600 dark:text-violet-400">
                  RSI
                </span>
              </label>
              <input
                type="number"
                min={5}
                max={50}
                aria-label="Periode RSI"
                value={indicators.rsi.period}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    rsi: {
                      ...prev.rsi,
                      period: Math.max(5, Math.min(50, Number(e.target.value) || 14)),
                    },
                  }))
                }
                className="w-12 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
              />
            </div>

            {/* MACD Fast/Slow */}
            <div className="flex items-center justify-between gap-1.5 p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B]">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={indicators.macd.enabled}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      macd: { ...prev.macd, enabled: e.target.checked },
                    }))
                  }
                  className="accent-cyan-500"
                />
                <span className="font-medium text-cyan-600 dark:text-cyan-400">
                  MACD
                </span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={3}
                  max={50}
                  aria-label="MACD Fast"
                  value={indicators.macd.fast}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      macd: {
                        ...prev.macd,
                        fast: Math.max(3, Math.min(50, Number(e.target.value) || 12)),
                      },
                    }))
                  }
                  className="w-10 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                />
                <input
                  type="number"
                  min={5}
                  max={100}
                  aria-label="MACD Slow"
                  value={indicators.macd.slow}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      macd: {
                        ...prev.macd,
                        slow: Math.max(5, Math.min(100, Number(e.target.value) || 26)),
                      },
                    }))
                  }
                  className="w-10 h-7 px-1 text-right font-mono bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Mode RSI:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {indicators.rsi.overlayOnMainChart
                  ? 'Overlay di Grafik Utama (Skala Kiri 0–100)'
                  : 'Panel Osilator Terpisah'}
              </strong>
            </span>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-sky-500 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
