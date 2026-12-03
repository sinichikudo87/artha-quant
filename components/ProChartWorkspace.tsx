'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type LogicalRange,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  Activity,
  GitCompare,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { IndicatorControlPanel } from './IndicatorControlPanel';
import type {
  AIAnalysisResult,
  Candle,
  ChartDisplayType,
  ChartDrawingLine,
  IndicatorConfig,
  IndicatorPreset,
  MarketAnalysisPayload,
  TradePlanOverlay,
} from '@/lib/market-types';
import {
  calcBollingerBands,
  calcEMA,
  calcMACD,
  calcRSI,
  calcSMA,
  detectPivotLevels,
  toHeikinAshi,
} from '@/lib/indicators';
import {
  formatCompactVolume,
  formatPrice,
  formatRawNumber,
  formatTimeShort,
} from '@/lib/formatters';

interface ProChartWorkspaceProps {
  data: MarketAnalysisPayload | null;
  loading: boolean;
  error: string | null;
  interval: string;
  range: string;
  onIntervalChange: (interval: string) => void;
  onRangeChange: (range: string) => void;
  aiAnalysis: AIAnalysisResult | null;
  isDark: boolean;
  chartType: ChartDisplayType;
  onChartTypeChange: (next: ChartDisplayType) => void;
  indicators: IndicatorConfig;
  onIndicatorsChange: React.Dispatch<React.SetStateAction<IndicatorConfig>>;
  presets: IndicatorPreset[];
  onApplyPreset: (preset: IndicatorPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onResetIndicators: () => void;
  tradePlan?: TradePlanOverlay;
  autoRefreshSec: number;
  onAutoRefreshChange: (sec: number) => void;
  onManualRefresh: () => void;
  refreshing?: boolean;
  drawings?: ChartDrawingLine[];
  onAddDrawing?: (symbol: string, line: Omit<ChartDrawingLine, 'id' | 'createdAt'>) => void;
  onDeleteDrawing?: (symbol: string, lineId: string) => void;
  onClearDrawings?: (symbol: string) => void;
}

interface CrosshairReadout {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sma?: number;
  emaFast?: number;
  emaMid?: number;
  rsi?: number;
}

const COMPARE_COLORS = ['#8B5CF6', '#F97316'];

export function ProChartWorkspace({
  data,
  loading,
  error,
  interval,
  range,
  onIntervalChange,
  onRangeChange,
  aiAnalysis,
  isDark,
  chartType,
  onChartTypeChange,
  indicators,
  onIndicatorsChange,
  presets,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onResetIndicators,
  tradePlan,
  autoRefreshSec,
  onAutoRefreshChange,
  onManualRefresh,
  refreshing = false,
  drawings = [],
  onAddDrawing,
  onDeleteDrawing,
  onClearDrawings,
}: ProChartWorkspaceProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const savedLogicalRangeRef = useRef<LogicalRange | null>(null);
  const lastViewKeyRef = useRef<string>('');

  const isMobile = useIsMobile();
  const [scaleMode, setScaleMode] = useState<'normal' | 'log' | 'percent'>('normal');
  const [magnetCrosshair, setMagnetCrosshair] = useState(true);
  const [hoverReadout, setHoverReadout] = useState<CrosshairReadout | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [manualLinePrice, setManualLinePrice] = useState('');
  const [manualLineLabel, setManualLineLabel] = useState('');

  const drawModeRef = useRef(drawMode);
  const onAddDrawingRef = useRef(onAddDrawing);
  const activeSymbolRef = useRef(data?.symbol ?? '');
  const activeCurrencyRef = useRef(data?.currency ?? 'USD');

  useEffect(() => {
    drawModeRef.current = drawMode;
    onAddDrawingRef.current = onAddDrawing;
    activeSymbolRef.current = data?.symbol ?? '';
    activeCurrencyRef.current = data?.currency ?? 'USD';
  }, [drawMode, onAddDrawing, data?.symbol, data?.currency]);

  const [compareSymbols, setCompareSymbols] = useState<string[]>([]);
  const [compareSeriesMap, setCompareSeriesMap] = useState<Record<string, Candle[]>>({});
  const [showCompareInput, setShowCompareInput] = useState(false);
  const [compareQuery, setCompareQuery] = useState('');

  const rawCandles = data?.candles;

  // Fetch & auto-refresh comparison candles whenever compareSymbols, interval, or range changes
  useEffect(() => {
    if (compareSymbols.length === 0) return;
    let cancelled = false;

    const loadAll = async () => {
      const results = await Promise.allSettled(
        compareSymbols.map(async (sym) => {
          const res = await fetch(
            `/api/market/aggregate?symbol=${encodeURIComponent(
              sym
            )}&interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}`
          );
          if (!res.ok) return { sym, candles: [] as Candle[] };
          const json = await res.json();
          return {
            sym,
            candles: Array.isArray(json.candles) ? (json.candles as Candle[]) : [],
          };
        })
      );

      if (cancelled) return;
      const nextMap: Record<string, Candle[]> = {};
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.candles.length > 0) {
          nextMap[r.value.sym] = r.value.candles;
        }
      }
      if (Object.keys(nextMap).length > 0) {
        setCompareSeriesMap((prev) => ({ ...prev, ...nextMap }));
      }
    };

    void loadAll();

    let timer: ReturnType<typeof setInterval> | null = null;
    const handleVisible = () => {
      if (
        autoRefreshSec > 0 &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadAll();
      }
    };

    if (autoRefreshSec > 0) {
      timer = setInterval(() => {
        if (
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible' &&
          navigator.onLine !== false
        ) {
          void loadAll();
        }
      }, autoRefreshSec * 1000);
      document.addEventListener('visibilitychange', handleVisible);
    }

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (autoRefreshSec > 0) {
        document.removeEventListener('visibilitychange', handleVisible);
      }
    };
  }, [compareSymbols, interval, range, autoRefreshSec]);

  const handleToggleCompare = (rawSym: string) => {
    const clean = rawSym.trim().toUpperCase();
    if (!clean || clean === data?.symbol) return;

    setCompareSymbols((prev) => {
      if (prev.includes(clean)) {
        return prev.filter((s) => s !== clean);
      }
      return [...prev, clean].slice(-2);
    });
  };

  const displayCandles = useMemo<Candle[]>(() => {
    if (!rawCandles?.length) return [];
    return chartType === 'heikin_ashi' ? toHeikinAshi(rawCandles) : rawCandles;
  }, [rawCandles, chartType]);

  const computedIndicators = useMemo(() => {
    const raw = rawCandles ?? [];
    if (raw.length === 0) {
      return {
        emaFast: [],
        emaMid: [],
        emaSlow: [],
        sma: [],
        bollinger: [],
        rsi: [],
        macd: [],
        pivots: { supports: [], resistances: [] },
      };
    }

    return {
      emaFast: indicators.emaFast.enabled ? calcEMA(raw, indicators.emaFast.period) : [],
      emaMid: indicators.emaMid.enabled ? calcEMA(raw, indicators.emaMid.period) : [],
      emaSlow: indicators.emaSlow.enabled ? calcEMA(raw, indicators.emaSlow.period) : [],
      sma: indicators.sma.enabled ? calcSMA(raw, indicators.sma.period) : [],
      bollinger: indicators.bollinger.enabled
        ? calcBollingerBands(raw, indicators.bollinger.period, indicators.bollinger.stdDev)
        : [],
      rsi: indicators.rsi.enabled ? calcRSI(raw, indicators.rsi.period) : [],
      macd: indicators.macd.enabled
        ? calcMACD(raw, indicators.macd.fast, indicators.macd.slow, indicators.macd.signal)
        : [],
      pivots: detectPivotLevels(raw),
    };
  }, [rawCandles, indicators]);

  // Build lookup maps for hover readout
  const indicatorMaps = useMemo(() => {
    return {
      candlesByTime: new Map(displayCandles.map((c) => [c.time, c])),
      smaByTime: new Map(computedIndicators.sma.map((p) => [p.time, p.value])),
      emaFastByTime: new Map(computedIndicators.emaFast.map((p) => [p.time, p.value])),
      emaMidByTime: new Map(computedIndicators.emaMid.map((p) => [p.time, p.value])),
      rsiByTime: new Map(computedIndicators.rsi.map((p) => [p.time, p.value])),
    };
  }, [displayCandles, computedIndicators]);

  const effectiveScaleMode =
    compareSymbols.length > 0 ? 'percent' : scaleMode;

  // Determine chart height dynamically based on viewport & active oscillator sub-panes
  const chartHeight = useMemo(() => {
    let h = isMobile ? 270 : 460;
    if (indicators.rsi.enabled && !indicators.rsi.overlayOnMainChart) {
      h += isMobile ? 80 : 110;
    }
    if (indicators.macd.enabled) {
      h += isMobile ? 90 : 120;
    }
    return h;
  }, [
    isMobile,
    indicators.rsi.enabled,
    indicators.rsi.overlayOnMainChart,
    indicators.macd.enabled,
  ]);

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container || displayCandles.length === 0) return;

    const viewKey = `${data?.symbol ?? ''}|${interval}|${range}`;
    const bgColor = isDark ? '#0B101B' : '#FFFFFF';
    const textColor = isDark ? '#94A3B8' : '#475569';
    const gridColor = isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.8)';
    const borderColor = isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(203, 213, 225, 0.9)';

    const chart = createChart(container, {
      width: container.clientWidth,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontFamily: 'var(--font-jetbrains-mono), monospace',
        fontSize: isMobile ? 10 : 11,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: {
        mode: magnetCrosshair ? CrosshairMode.Magnet : CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(148, 163, 184, 0.4)' : 'rgba(71, 85, 105, 0.4)',
          width: 1,
          style: LineStyle.Dashed,
        },
        horzLine: {
          color: isDark ? 'rgba(148, 163, 184, 0.4)' : 'rgba(71, 85, 105, 0.4)',
          width: 1,
          style: LineStyle.Dashed,
        },
      },
      rightPriceScale: {
        borderColor,
        mode:
          effectiveScaleMode === 'log'
            ? PriceScaleMode.Logarithmic
            : effectiveScaleMode === 'percent'
              ? PriceScaleMode.Percentage
              : PriceScaleMode.Normal,
        scaleMargins: {
          top: 0.06,
          bottom:
            indicators.rsi.enabled && indicators.rsi.overlayOnMainChart
              ? 0.34
              : indicators.volume
                ? 0.22
                : 0.08,
        },
      },
      leftPriceScale: {
        visible: indicators.rsi.enabled && indicators.rsi.overlayOnMainChart,
        borderColor,
        scaleMargins: {
          top: 0.66,
          bottom: indicators.volume ? 0.16 : 0.04,
        },
      },
      timeScale: {
        borderColor,
        timeVisible: ['5m', '15m', '1h'].includes(interval),
        secondsVisible: false,
        rightOffset: indicators.aiForecast && aiAnalysis?.forecastPoints?.length ? 10 : 3,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    chartApiRef.current = chart;

    // 1. Primary Price Series (Pane 0)
    let mainSeries: ISeriesApi<SeriesType>;
    if (chartType === 'area' || compareSymbols.length > 0) {
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: '#0EA5E9',
        topColor: 'rgba(14, 165, 233, 0.24)',
        bottomColor: 'rgba(14, 165, 233, 0.02)',
        lineWidth: 2,
      });
      areaSeries.setData(
        displayCandles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }))
      );
      mainSeries = areaSeries;
    } else if (chartType === 'ohlc_bar') {
      const barSeries = chart.addSeries(BarSeries, {
        upColor: '#10B981',
        downColor: '#EF4444',
      });
      barSeries.setData(
        displayCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      mainSeries = barSeries;
    } else {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#10B981',
        downColor: '#EF4444',
        borderUpColor: '#10B981',
        borderDownColor: '#EF4444',
        wickUpColor: '#10B981',
        wickDownColor: '#EF4444',
      });
      candleSeries.setData(
        displayCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      mainSeries = candleSeries;
    }

    // Compare Ticker Overlays (Percentage Normalized via PriceScaleMode.Percentage)
    if (compareSymbols.length > 0) {
      compareSymbols.forEach((sym, idx) => {
        const compCandles = compareSeriesMap[sym];
        if (!compCandles || compCandles.length === 0) return;

        const compSeries = chart.addSeries(LineSeries, {
          color: COMPARE_COLORS[idx % COMPARE_COLORS.length],
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          title: sym,
        });
        compSeries.setData(
          compCandles.map((c) => ({
            time: c.time as UTCTimestamp,
            value: c.close,
          }))
        );
      });
    }

    // 2. Volume Histogram Overlay
    if (indicators.volume && compareSymbols.length === 0) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume_overlay',
      });
      chart.priceScale('volume_overlay').applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        displayCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgba(16, 185, 129, 0.35)'
              : 'rgba(239, 68, 68, 0.35)',
        }))
      );
    }

    // 3. Moving Averages & Bollinger Overlays (disabled in Compare % mode so lines don't clash)
    if (compareSymbols.length === 0) {
      if (computedIndicators.emaFast.length > 0) {
        const s = chart.addSeries(LineSeries, {
          color: '#38BDF8',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          computedIndicators.emaFast.map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
      }

      if (computedIndicators.emaMid.length > 0) {
        const s = chart.addSeries(LineSeries, {
          color: '#F59E0B',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          computedIndicators.emaMid.map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
      }

      if (computedIndicators.emaSlow.length > 0) {
        const s = chart.addSeries(LineSeries, {
          color: '#A855F7',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          computedIndicators.emaSlow.map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
      }

      if (computedIndicators.sma.length > 0) {
        const s = chart.addSeries(LineSeries, {
          color: '#EC4899',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(
          computedIndicators.sma.map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.value,
          }))
        );
      }

      if (computedIndicators.bollinger.length > 0) {
        const bbUpper = chart.addSeries(LineSeries, {
          color: 'rgba(148, 163, 184, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        const bbMid = chart.addSeries(LineSeries, {
          color: 'rgba(148, 163, 184, 0.35)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        const bbLower = chart.addSeries(LineSeries, {
          color: 'rgba(148, 163, 184, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        bbUpper.setData(
          computedIndicators.bollinger.map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.upper,
          }))
        );
        bbMid.setData(
          computedIndicators.bollinger.map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.middle,
          }))
        );
        bbLower.setData(
          computedIndicators.bollinger.map((b) => ({
            time: b.time as UTCTimestamp,
            value: b.lower,
          }))
        );
      }

      // 4. Support & Resistance Price Lines
      if (indicators.supportResistance) {
        const supports =
          aiAnalysis?.symbol === data?.symbol && aiAnalysis?.supportLevels?.length
            ? aiAnalysis.supportLevels
            : computedIndicators.pivots.supports;
        const resistances =
          aiAnalysis?.symbol === data?.symbol && aiAnalysis?.resistanceLevels?.length
            ? aiAnalysis.resistanceLevels
            : computedIndicators.pivots.resistances;

        supports.slice(0, 2).forEach((lvl, idx) => {
          mainSeries.createPriceLine({
            price: lvl,
            color: '#10B981',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: `S${idx + 1}`,
          });
        });

        resistances.slice(0, 2).forEach((lvl, idx) => {
          mainSeries.createPriceLine({
            price: lvl,
            color: '#F43F5E',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: `R${idx + 1}`,
          });
        });
      }

      // 4b. Risk Calculator Entry / Stop Loss / Take Profit Price Lines
      if (tradePlan?.enabled && tradePlan.symbol === data?.symbol) {
        if (tradePlan.entry > 0) {
          mainSeries.createPriceLine({
            price: tradePlan.entry,
            color: '#0EA5E9',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: 'ENTRY',
          });
        }
        if (tradePlan.stopLoss > 0) {
          mainSeries.createPriceLine({
            price: tradePlan.stopLoss,
            color: '#EF4444',
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'SL',
          });
        }
        if (tradePlan.takeProfit > 0) {
          mainSeries.createPriceLine({
            price: tradePlan.takeProfit,
            color: '#10B981',
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'TP',
          });
        }
      }

      // 4c. User Manual Horizontal Price Drawings (persisted per symbol)
      for (const line of drawings) {
        if (Number.isFinite(line.price) && line.price > 0) {
          mainSeries.createPriceLine({
            price: line.price,
            color: line.color || '#F59E0B',
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: line.label || 'GARIS',
          });
        }
      }

      // 5. AI Forecast Trajectory Cone Overlay
      if (
        indicators.aiForecast &&
        aiAnalysis &&
        aiAnalysis.symbol === data?.symbol &&
        aiAnalysis.forecastPoints.length > 0
      ) {
        const lastCandle = displayCandles[displayCandles.length - 1];
        const stepSeconds =
          displayCandles.length >= 2
            ? Math.max(300, lastCandle.time - displayCandles[displayCandles.length - 2].time)
            : 86400;

        const baseLine = chart.addSeries(LineSeries, {
          color: '#0EA5E9',
          lineWidth: 2,
          lineStyle: LineStyle.LargeDashed,
          priceLineVisible: false,
          lastValueVisible: true,
          title: 'AI Target',
        });
        const upperLine = chart.addSeries(LineSeries, {
          color: 'rgba(14, 165, 233, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        const lowerLine = chart.addSeries(LineSeries, {
          color: 'rgba(14, 165, 233, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        });

        const sortedForecast = [...aiAnalysis.forecastPoints].sort(
          (a, b) => a.offsetDays - b.offsetDays
        );

        baseLine.setData([
          { time: lastCandle.time as UTCTimestamp, value: lastCandle.close },
          ...sortedForecast.map((pt, i) => ({
            time: (lastCandle.time + stepSeconds * (i + 1)) as UTCTimestamp,
            value: pt.base,
          })),
        ]);
        upperLine.setData([
          { time: lastCandle.time as UTCTimestamp, value: lastCandle.close },
          ...sortedForecast.map((pt, i) => ({
            time: (lastCandle.time + stepSeconds * (i + 1)) as UTCTimestamp,
            value: pt.upper,
          })),
        ]);
        lowerLine.setData([
          { time: lastCandle.time as UTCTimestamp, value: lastCandle.close },
          ...sortedForecast.map((pt, i) => ({
            time: (lastCandle.time + stepSeconds * (i + 1)) as UTCTimestamp,
            value: pt.lower,
          })),
        ]);
      }
    }

    // 6. RSI & MACD Oscillator Sub-Panes
    let nextPaneIndex = 1;

    if (indicators.rsi.enabled && computedIndicators.rsi.length > 0) {
      const isOverlay = indicators.rsi.overlayOnMainChart;
      const rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: '#A78BFA',
          lineWidth: 2,
          priceScaleId: isOverlay ? 'left' : undefined,
          priceLineVisible: false,
          lastValueVisible: true,
          title: `RSI(${indicators.rsi.period})`,
          autoscaleInfoProvider: () => ({
            priceRange: { minValue: 0, maxValue: 100 },
          }),
        },
        isOverlay ? 0 : nextPaneIndex++
      );
      rsiSeries.setData(
        computedIndicators.rsi.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        }))
      );
      rsiSeries.createPriceLine({
        price: 70,
        color: 'rgba(244, 63, 94, 0.45)',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: 'OB 70',
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: 'rgba(16, 185, 129, 0.45)',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: 'OS 30',
      });
    }

    if (indicators.macd.enabled && computedIndicators.macd.length > 0) {
      const macdPane = nextPaneIndex++;
      const histSeries = chart.addSeries(
        HistogramSeries,
        {
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPane
      );
      histSeries.setData(
        computedIndicators.macd.map((m) => ({
          time: m.time as UTCTimestamp,
          value: m.histogram,
          color:
            m.histogram >= 0
              ? 'rgba(16, 185, 129, 0.55)'
              : 'rgba(239, 68, 68, 0.55)',
        }))
      );

      const macdLine = chart.addSeries(
        LineSeries,
        {
          color: '#38BDF8',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          title: 'MACD',
        },
        macdPane
      );
      macdLine.setData(
        computedIndicators.macd.map((m) => ({
          time: m.time as UTCTimestamp,
          value: m.macd,
        }))
      );

      const signalLine = chart.addSeries(
        LineSeries,
        {
          color: '#F59E0B',
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPane
      );
      signalLine.setData(
        computedIndicators.macd.map((m) => ({
          time: m.time as UTCTimestamp,
          value: m.signal,
        }))
      );
    }

    if (lastViewKeyRef.current === viewKey && savedLogicalRangeRef.current) {
      chart.timeScale().setVisibleLogicalRange(savedLogicalRangeRef.current);
    } else {
      chart.timeScale().fitContent();
      lastViewKeyRef.current = viewKey;
      savedLogicalRangeRef.current = null;
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHoverReadout(null);
        return;
      }
      const candle = indicatorMaps.candlesByTime.get(param.time);
      if (!candle) {
        setHoverReadout(null);
        return;
      }
      setHoverReadout({
        time: candle.time,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
        sma: indicatorMaps.smaByTime.get(candle.time),
        emaFast: indicatorMaps.emaFastByTime.get(candle.time),
        emaMid: indicatorMaps.emaMidByTime.get(candle.time),
        rsi: indicatorMaps.rsiByTime.get(candle.time),
      });
    });

    chart.subscribeClick((param) => {
      if (!drawModeRef.current || !param.point || !onAddDrawingRef.current) return;
      const sym = activeSymbolRef.current;
      if (!sym) return;
      const clickedPrice = mainSeries.coordinateToPrice(param.point.y);
      if (clickedPrice === null || !Number.isFinite(clickedPrice) || clickedPrice <= 0) {
        return;
      }
      const isIDR = activeCurrencyRef.current.toUpperCase() === 'IDR' || sym.endsWith('.JK');
      const roundedPrice = isIDR
        ? Math.round(Number(clickedPrice))
        : Number(Number(clickedPrice).toFixed(2));

      onAddDrawingRef.current(sym, {
        price: roundedPrice,
        label: 'GARIS',
        color: '#F59E0B',
      });
      setDrawMode(false);
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      try {
        if (lastViewKeyRef.current === viewKey) {
          savedLogicalRangeRef.current = chart.timeScale().getVisibleLogicalRange();
        }
      } catch {
        // Ignore if chart instance already disposed
      }
      resizeObserver.disconnect();
      chart.remove();
      chartApiRef.current = null;
    };
  }, [
    displayCandles,
    computedIndicators,
    indicatorMaps,
    chartType,
    indicators,
    effectiveScaleMode,
    magnetCrosshair,
    interval,
    range,
    chartHeight,
    isMobile,
    isDark,
    aiAnalysis,
    data?.symbol,
    compareSymbols,
    compareSeriesMap,
    tradePlan,
    drawings,
  ]);

  const activeReadout = useMemo<CrosshairReadout | null>(() => {
    if (hoverReadout) return hoverReadout;
    if (displayCandles.length === 0) return null;
    const last = displayCandles[displayCandles.length - 1];
    return {
      time: last.time,
      open: last.open,
      high: last.high,
      low: last.low,
      close: last.close,
      volume: last.volume,
      sma: indicatorMaps.smaByTime.get(last.time),
      emaFast: indicatorMaps.emaFastByTime.get(last.time),
      emaMid: indicatorMaps.emaMidByTime.get(last.time),
      rsi: indicatorMaps.rsiByTime.get(last.time),
    };
  }, [hoverReadout, displayCandles, indicatorMaps]);

  const intervalOptions = [
    { id: '5m', label: '5m' },
    { id: '15m', label: '15m' },
    { id: '1h', label: '1H' },
    { id: '1d', label: '1D' },
    { id: '1wk', label: '1W' },
  ];

  const rangeOptions = [
    { id: '5d', label: '5H' },
    { id: '1mo', label: '1B' },
    { id: '3mo', label: '3B' },
    { id: '6mo', label: '6B' },
    { id: '1y', label: '1T' },
    { id: '5y', label: '5T' },
  ];

  const chartTypeOptions: { id: ChartDisplayType; label: string }[] = [
    { id: 'candlestick', label: 'Candlestick' },
    { id: 'heikin_ashi', label: 'Heikin Ashi' },
    { id: 'ohlc_bar', label: 'Bar OHLC' },
    { id: 'area', label: 'Area' },
  ];

  const activeProviderCount =
    data?.providers.filter((p) => p.status === 'active').length ?? 0;
  const isUp = (data?.changePercent ?? 0) >= 0;

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Ticker Header Strip */}
      <div className="px-3 py-2.5 sm:px-4 lg:px-5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        {data ? (
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-base sm:text-lg lg:text-xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
                {data.symbol}
              </h2>
              <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 truncate max-w-[180px] sm:max-w-xs">
                {data.name}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {data.exchange} · {data.currency} · {activeProviderCount} Provider ·{' '}
                {formatTimeShort(data.fetchedAt)}
              </span>
            </div>

            <div className="mt-1 sm:mt-1.5 flex flex-wrap items-baseline sm:items-center gap-x-3 sm:gap-x-5 gap-y-1">
              <span className="text-lg sm:text-xl lg:text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {formatPrice(data.consensusPrice, data.currency)}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-xs sm:text-sm font-mono font-semibold tabular-nums ${
                  isUp
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isUp ? (
                  <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
                <span>
                  {isUp ? '+' : ''}
                  {formatRawNumber(data.change, data.currency)} ({isUp ? '+' : ''}
                  {data.changePercent.toFixed(2)}%)
                </span>
              </span>

              <div className="w-full sm:w-auto flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span>
                  H <strong className="text-slate-800 dark:text-slate-200">{formatRawNumber(data.dayHigh, data.currency)}</strong>
                </span>
                <span>
                  L <strong className="text-slate-800 dark:text-slate-200">{formatRawNumber(data.dayLow, data.currency)}</strong>
                </span>
                <span>
                  Vol <strong className="text-slate-800 dark:text-slate-200">{formatCompactVolume(data.volume)}</strong>
                </span>
                <span className="hidden sm:inline">
                  Spread <strong className="text-slate-800 dark:text-slate-200">{data.spreadPercent.toFixed(3)}%</strong>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 py-1">
            <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-6 w-56 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        )}

        {/* Auto-Refresh, Scale & Fit Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto no-scrollbar max-w-full">
          <select
            aria-label="Interval auto refresh"
            value={autoRefreshSec}
            onChange={(e) => onAutoRefreshChange(Number(e.target.value))}
            title="Frekuensi auto-refresh otomatis seluruh panel"
            className={`h-7 sm:h-8 px-2 text-[11px] font-mono font-medium rounded-lg sm:rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none ${
              autoRefreshSec > 0
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            <option value={10}>Auto 10d</option>
            <option value={15}>Auto 15d</option>
            <option value={30}>Auto 30d</option>
            <option value={60}>Auto 60d</option>
            <option value={0}>Auto Jeda</option>
          </select>

          <button
            type="button"
            onClick={onManualRefresh}
            disabled={loading || refreshing}
            title="Segarkan grafik & harga sekarang"
            aria-label="Segarkan grafik sekarang"
            className="h-7 sm:h-8 w-7 sm:w-8 inline-flex items-center justify-center rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin text-sky-500' : ''}`}
            />
          </button>

          <div className="inline-flex items-center p-0.5 rounded-lg sm:rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['normal', 'log', 'percent'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setScaleMode(mode)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveScaleMode === mode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {mode === 'normal' ? 'Lin' : mode === 'log' ? 'Log' : '%'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMagnetCrosshair((v) => !v)}
            className={`h-7 sm:h-8 px-2 sm:px-2.5 text-[11px] font-medium rounded-lg sm:rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              magnetCrosshair
                ? 'border-sky-500/60 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            Magnet
          </button>

          {onAddDrawing && (
            <button
              type="button"
              onClick={() => setDrawMode((v) => !v)}
              title="Klik pada area grafik untuk menandai garis harga horizontal"
              className={`h-7 sm:h-8 px-2 sm:px-2.5 inline-flex items-center gap-1 text-[11px] font-medium rounded-lg sm:rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drawMode
                  ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Pencil className="w-3 h-3" />
              <span>{drawMode ? 'Klik Grafik...' : 'Garis'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              savedLogicalRangeRef.current = null;
              chartApiRef.current?.timeScale().fitContent();
            }}
            title="Reset zoom grafik"
            className="h-7 sm:h-8 px-2 sm:px-2.5 inline-flex items-center gap-1 text-[11px] font-medium rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Interactive Chart Customization & Compare Toolbar */}
      <div className="px-3 sm:px-4 lg:px-5 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0D1321] flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap">
        {/* Chart Type */}
        <div className="inline-flex items-center p-0.5 rounded-lg sm:rounded-md bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
          {chartTypeOptions.map((ct) => (
            <button
              key={ct.id}
              type="button"
              onClick={() => onChartTypeChange(ct.id)}
              className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartType === ct.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {ct.label}
            </button>
          ))}
        </div>

        {/* Interval */}
        <div className="inline-flex items-center p-0.5 rounded-lg sm:rounded-md bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
          {intervalOptions.map((iv) => (
            <button
              key={iv.id}
              type="button"
              onClick={() => onIntervalChange(iv.id)}
              className={`px-2 py-1 text-[11px] sm:text-xs font-mono font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                interval === iv.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {iv.label}
            </button>
          ))}
        </div>

        {/* Range */}
        <div className="inline-flex items-center p-0.5 rounded-lg sm:rounded-md bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
          {rangeOptions.map((rg) => (
            <button
              key={rg.id}
              type="button"
              onClick={() => onRangeChange(rg.id)}
              className={`px-2 py-1 text-[11px] sm:text-xs font-mono font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                range === rg.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {rg.label}
            </button>
          ))}
        </div>

        {/* Compare Emiten Overlay Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <GitCompare className="w-3 h-3" />
            <span className="hidden sm:inline">Bandingkan:</span>
          </span>

          {['^JKSE', 'BBRI.JK', 'NVDA']
            .filter((s) => s !== data?.symbol)
            .slice(0, 2)
            .map((quickSym) => {
              const active = compareSymbols.includes(quickSym);
              return (
                <button
                  key={quickSym}
                  type="button"
                  onClick={() => handleToggleCompare(quickSym)}
                  className={`h-7 px-2 text-[10px] sm:text-[11px] font-mono rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-violet-500 bg-violet-500/15 text-violet-600 dark:text-violet-300 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] text-slate-600 dark:text-slate-400 hover:border-sky-500/50'
                  }`}
                >
                  {active ? `✓ ${quickSym}` : `+ ${quickSym}`}
                </button>
              );
            })}

          {compareSymbols.map((sym, idx) => (
            <button
              key={sym}
              type="button"
              onClick={() => handleToggleCompare(sym)}
              className="h-7 px-2 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-mono font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
              />
              <span>{sym}</span>
              <X className="w-3 h-3 text-slate-400" />
            </button>
          ))}

          {showCompareInput ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (compareQuery.trim()) {
                  handleToggleCompare(compareQuery);
                  setCompareQuery('');
                }
                setShowCompareInput(false);
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                value={compareQuery}
                onChange={(e) => setCompareQuery(e.target.value.toUpperCase())}
                placeholder="Ticker..."
                className="h-7 w-20 px-2 text-[11px] font-mono uppercase bg-white dark:bg-slate-900 border border-sky-500 rounded text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCompareInput(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowCompareInput(true)}
              aria-label="Tambah emiten pembanding"
              className="h-7 px-2 inline-flex items-center gap-1 text-[10px] sm:text-[11px] rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-sky-500 hover:border-sky-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Lainnya</span>
            </button>
          )}
        </div>
      </div>

      {/* Technical Indicator Control Panel & Presets */}
      <IndicatorControlPanel
        indicators={indicators}
        chartType={chartType}
        presets={presets}
        onChange={onIndicatorsChange}
        onApplyPreset={onApplyPreset}
        onSavePreset={onSavePreset}
        onDeletePreset={onDeletePreset}
        onReset={onResetIndicators}
      />

      {/* Crosshair OHLCV Readout Strip */}
      <div className="px-3 sm:px-4 lg:px-5 py-1.5 border-b border-slate-100 dark:border-slate-800/60 flex flex-wrap items-center gap-x-3 sm:gap-x-5 gap-y-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
        {activeReadout ? (
          <>
            <span>
              {new Intl.DateTimeFormat('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                ...(interval !== '1d' && interval !== '1wk'
                  ? { hour: '2-digit', minute: '2-digit' }
                  : {}),
              }).format(new Date(activeReadout.time * 1000))}
            </span>
            <span>
              O{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatRawNumber(activeReadout.open, data?.currency)}
              </strong>
            </span>
            <span>
              H{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {formatRawNumber(activeReadout.high, data?.currency)}
              </strong>
            </span>
            <span>
              L{' '}
              <strong className="text-rose-600 dark:text-rose-400">
                {formatRawNumber(activeReadout.low, data?.currency)}
              </strong>
            </span>
            <span>
              C{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatRawNumber(activeReadout.close, data?.currency)}
              </strong>
            </span>
            <span>
              Vol{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatCompactVolume(activeReadout.volume)}
              </strong>
            </span>
            {activeReadout.sma !== undefined && (
              <span className="text-pink-600 dark:text-pink-400">
                SMA({indicators.sma.period}){' '}
                {formatRawNumber(activeReadout.sma, data?.currency)}
              </span>
            )}
            {activeReadout.emaFast !== undefined && (
              <span className="text-sky-600 dark:text-sky-400">
                EMA({indicators.emaFast.period}){' '}
                {formatRawNumber(activeReadout.emaFast, data?.currency)}
              </span>
            )}
            {activeReadout.emaMid !== undefined && (
              <span className="text-amber-600 dark:text-amber-400">
                EMA({indicators.emaMid.period}){' '}
                {formatRawNumber(activeReadout.emaMid, data?.currency)}
              </span>
            )}
            {activeReadout.rsi !== undefined && (
              <span className="text-violet-600 dark:text-violet-400">
                RSI({indicators.rsi.period}) {activeReadout.rsi.toFixed(1)}
              </span>
            )}
            {compareSymbols.length > 0 && (
              <span className="text-sky-600 dark:text-sky-400 font-sans">
                Mode Perbandingan (%)
              </span>
            )}
          </>
        ) : (
          <span>Arahkan kursor pada grafik untuk membaca detail OHLCV.</span>
        )}
      </div>

      {/* Horizontal Price Drawing Manager Strip */}
      {(drawMode || drawings.length > 0) && data?.symbol && (
        <div className="px-3 sm:px-4 lg:px-5 py-2 border-b border-slate-200 dark:border-slate-800/70 bg-amber-50/40 dark:bg-amber-950/10 flex flex-wrap items-center gap-2 text-[11px]">
          {drawMode && (
            <span className="text-amber-700 dark:text-amber-300 font-medium whitespace-nowrap">
              Klik area grafik untuk menempatkan garis horizontal
            </span>
          )}

          {onAddDrawing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseFloat(manualLinePrice);
                if (!Number.isFinite(parsed) || parsed <= 0) return;
                const cleanPrice =
                  data.currency.toUpperCase() === 'IDR' || data.symbol.endsWith('.JK')
                    ? Math.round(parsed)
                    : Number(parsed.toFixed(2));
                onAddDrawing(data.symbol, {
                  price: cleanPrice,
                  label: manualLineLabel.trim() || 'Level',
                  color: '#F59E0B',
                });
                setManualLinePrice('');
                setManualLineLabel('');
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="number"
                step="any"
                min="0"
                value={manualLinePrice}
                onChange={(e) => setManualLinePrice(e.target.value)}
                placeholder="Harga..."
                className="h-7 w-24 px-2 text-[11px] font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                maxLength={20}
                value={manualLineLabel}
                onChange={(e) => setManualLineLabel(e.target.value)}
                placeholder="Label (opsional)"
                className="h-7 w-28 px-2 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
                <span>Tambah</span>
              </button>
            </form>
          )}

          {drawings.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {drawings.map((line) => (
                <div
                  key={line.id}
                  className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-mono tabular-nums whitespace-nowrap shrink-0"
                >
                  <span
                    className="w-2 h-0.5 shrink-0"
                    style={{ backgroundColor: line.color || '#F59E0B' }}
                  />
                  <span className="font-sans text-[10px] text-slate-500 dark:text-slate-400">
                    {line.label}:
                  </span>
                  <span className="font-semibold">
                    {formatPrice(line.price, data.currency)}
                  </span>
                  {onDeleteDrawing && (
                    <button
                      type="button"
                      onClick={() => onDeleteDrawing(data.symbol, line.id)}
                      aria-label={`Hapus garis ${line.label}`}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}

              {onClearDrawings && (
                <button
                  type="button"
                  onClick={() => onClearDrawings(data.symbol)}
                  className="h-7 px-2 inline-flex items-center gap-1 rounded-md border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Hapus Semua</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Chart Viewport */}
      <div className="relative w-full" style={{ minHeight: chartHeight }}>
        {error && displayCandles.length === 0 ? (
          <div className="h-[270px] md:h-[440px] flex flex-col items-center justify-center p-5 text-center">
            <Activity className="w-7 h-7 text-rose-500 mb-2.5" />
            <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
              Gagal Memuat Grafik Pasar
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 max-w-md">
              {error}
            </p>
          </div>
        ) : loading && displayCandles.length === 0 ? (
          <div className="h-[270px] md:h-[440px] flex flex-col items-center justify-center p-5">
            <div className="w-7 h-7 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mb-2.5" />
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Mengambil konsensus OHLCV dari multi-provider...
            </p>
          </div>
        ) : (
          <div
            ref={chartContainerRef}
            className={`w-full ${drawMode ? 'cursor-crosshair' : ''}`}
          />
        )}
      </div>
    </section>
  );
}
