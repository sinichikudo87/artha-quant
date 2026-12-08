'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  BellRing,
  BrainCircuit,
  Briefcase,
  Building2,
  Calculator,
  Coins,
  Database,
  Filter,
  FlaskConical,
  X,
} from 'lucide-react';
import type {
  AIAnalysisResult,
  AlertRule,
  ChartDisplayType,
  ChartDrawingLine,
  IndicatorConfig,
  IndicatorPreset,
  MarketAnalysisPayload,
  PaperPortfolioState,
  TradeCloseReason,
  TradePlanOverlay,
  TriggeredNotification,
  WatchlistQuote,
} from '@/lib/market-types';
import { formatPrice } from '@/lib/formatters';
import { resolveIdxAlias } from '@/lib/idx-directory';
import {
  BUILT_IN_PRESETS,
  DEFAULT_AUTO_REFRESH_SEC,
  DEFAULT_INDICATORS,
  DEFAULT_PAPER_PORTFOLIO,
  STORAGE_KEYS,
  readStorageJson,
  writeStorageJson,
  type PersistedChartSettings,
} from '@/lib/storage';
import {
  showAIErrorSwal,
  showAILoadingSwal,
  showAIResultSwal,
  showAIUnavailableSwal,
} from '@/lib/ai-swal';
import { TopHeader, type ActiveWorkspaceTab } from './TopHeader';
import { WatchlistSidebar } from './WatchlistSidebar';
import { ProChartWorkspace } from './ProChartWorkspace';
import { IdxMarketPanel } from './IdxMarketPanel';
import { SentimentAIPanel } from './SentimentAIPanel';
import { MultiProviderPanel } from './MultiProviderPanel';
import { AlertsNotificationPanel } from './AlertsNotificationPanel';
import { FundamentalsPanel } from './FundamentalsPanel';
import { RiskCalculatorPanel } from './RiskCalculatorPanel';
import { PaperTradingPanel } from './PaperTradingPanel';
import { IndonesiaLiveBrokerPanel } from './IndonesiaLiveBrokerPanel';
import { BacktestPanel } from './BacktestPanel';
import { MacroTickerStrip } from './MacroTickerStrip';
import { OfflineIndicator } from './PWAInstallButton';

const INITIAL_WATCHLIST = [
  '^JKSE',
  'BBCA.JK',
  'BBRI.JK',
  'BMRI.JK',
  'TLKM.JK',
  'ASII.JK',
  'GOTO.JK',
  'NVDA',
  'AAPL',
  'TSLA',
];

const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'rule-default-1',
    symbol: 'BBCA.JK',
    condition: 'pct_change_spike',
    threshold: 2.0,
    enabled: true,
    createdAt: 1730000000000,
  },
  {
    id: 'rule-default-2',
    symbol: 'NVDA',
    condition: 'pct_change_spike',
    threshold: 2.5,
    enabled: true,
    createdAt: 1730000000000,
  },
  {
    id: 'rule-default-3',
    symbol: 'TSLA',
    condition: 'volume_spike',
    threshold: 1.8,
    enabled: true,
    createdAt: 1730000000000,
  },
];

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.34);
  } catch {
    // Ignore audio context restriction if user hasn't interacted yet
  }
}

type ChartDockTab = 'risk' | 'backtest' | 'fundamentals' | 'providers';
type PortfolioSubTab = 'paper' | 'live_id';

export function TradingTerminal() {
  const [isDark, setIsDark] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('chart');
  const [chartDockTab, setChartDockTab] = useState<ChartDockTab>('risk');
  const [portfolioTab, setPortfolioTab] = useState<PortfolioSubTab>('paper');
  const [storageReady, setStorageReady] = useState(false);

  const [watchlistSymbols, setWatchlistSymbols] = useState<string[]>(INITIAL_WATCHLIST);
  const [watchlistQuotes, setWatchlistQuotes] = useState<WatchlistQuote[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState(true);

  const [activeSymbol, setActiveSymbol] = useState('BBCA.JK');
  const [interval, setIntervalState] = useState('1d');
  const [range, setRange] = useState('6mo');

  const [chartType, setChartType] = useState<ChartDisplayType>('candlestick');
  const [indicators, setIndicators] = useState<IndicatorConfig>(DEFAULT_INDICATORS);
  const [customPresets, setCustomPresets] = useState<IndicatorPreset[]>([]);

  const [marketData, setMarketData] = useState<MarketAnalysisPayload | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketRefreshing, setMarketRefreshing] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(
    DEFAULT_AUTO_REFRESH_SEC
  );
  const [isTabVisible, setIsTabVisible] = useState(true);

  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [rules, setRules] = useState<AlertRule[]>(DEFAULT_RULES);
  const [notifications, setNotifications] = useState<TriggeredNotification[]>([]);
  const [activeToast, setActiveToast] = useState<TriggeredNotification | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [desktopNotifyEnabled, setDesktopNotifyEnabled] = useState(false);
  const [desktopNotifyStatus, setDesktopNotifyStatus] = useState<string | null>(null);

  const [paperPortfolio, setPaperPortfolio] = useState<PaperPortfolioState>(
    DEFAULT_PAPER_PORTFOLIO
  );
  const [chartDrawings, setChartDrawings] = useState<Record<string, ChartDrawingLine[]>>({});

  const [tradePlan, setTradePlan] = useState<TradePlanOverlay>({
    enabled: false,
    symbol: 'BBCA.JK',
    side: 'BUY',
    entry: 0,
    stopLoss: 0,
    takeProfit: 0,
    capital: 100_000_000,
    riskPct: 1,
  });

  const prevPricesRef = useRef<Map<string, number>>(new Map());
  const ruleCooldownRef = useRef<Map<string, number>>(new Map());
  const autoClosedIdsRef = useRef<Set<string>>(new Set());
  const marketReqIdRef = useRef(0);
  const marketSilentInFlightRef = useRef(false);
  const lastMarketFetchAtRef = useRef(0);

  // Hydrate persisted user preferences & portfolio on mount
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      await Promise.resolve();
      if (cancelled) return;

      const savedWatchlist = readStorageJson<string[] | null>(
        STORAGE_KEYS.watchlist,
        null
      );
      if (Array.isArray(savedWatchlist) && savedWatchlist.length > 0) {
        setWatchlistSymbols(savedWatchlist);
      }

      const savedRules = readStorageJson<AlertRule[] | null>(
        STORAGE_KEYS.alertRules,
        null
      );
      if (Array.isArray(savedRules)) {
        setRules(savedRules);
      }

      const savedChart = readStorageJson<PersistedChartSettings | null>(
        STORAGE_KEYS.chartSettings,
        null
      );
      if (savedChart?.chartType && savedChart?.indicators) {
        setChartType(savedChart.chartType);
        setIndicators({ ...DEFAULT_INDICATORS, ...savedChart.indicators });
      }

      const savedPresets = readStorageJson<IndicatorPreset[] | null>(
        STORAGE_KEYS.customPresets,
        null
      );
      if (Array.isArray(savedPresets)) {
        setCustomPresets(savedPresets);
      }

      const savedPortfolio = readStorageJson<PaperPortfolioState | null>(
        STORAGE_KEYS.paperPortfolio,
        null
      );
      if (savedPortfolio && typeof savedPortfolio.cashIDR === 'number') {
        setPaperPortfolio({
          ...DEFAULT_PAPER_PORTFOLIO,
          ...savedPortfolio,
          equitySnapshots: Array.isArray(savedPortfolio.equitySnapshots)
            ? savedPortfolio.equitySnapshots
            : [],
        });
      }

      const savedDrawings = readStorageJson<Record<string, ChartDrawingLine[]> | null>(
        STORAGE_KEYS.chartDrawings,
        null
      );
      if (savedDrawings && typeof savedDrawings === 'object') {
        setChartDrawings(savedDrawings);
      }

      const savedTheme = readStorageJson<boolean | null>(STORAGE_KEYS.theme, null);
      if (typeof savedTheme === 'boolean') {
        setIsDark(savedTheme);
      }

      const savedAutoRefresh = readStorageJson<number | null>(
        STORAGE_KEYS.autoRefreshSec,
        null
      );
      if (
        typeof savedAutoRefresh === 'number' &&
        [0, 10, 15, 30, 60].includes(savedAutoRefresh)
      ) {
        setAutoRefreshSec(savedAutoRefresh);
      }

      setStorageReady(true);
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const syncVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  // Persist changes to localStorage after hydration
  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson(STORAGE_KEYS.watchlist, watchlistSymbols);
  }, [storageReady, watchlistSymbols]);

  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson(STORAGE_KEYS.alertRules, rules);
  }, [storageReady, rules]);

  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson<PersistedChartSettings>(STORAGE_KEYS.chartSettings, {
      chartType,
      indicators,
    });
  }, [storageReady, chartType, indicators]);

  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson(STORAGE_KEYS.customPresets, customPresets);
  }, [storageReady, customPresets]);

  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson(STORAGE_KEYS.paperPortfolio, paperPortfolio);
  }, [storageReady, paperPortfolio]);

  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson(STORAGE_KEYS.chartDrawings, chartDrawings);
  }, [storageReady, chartDrawings]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    if (storageReady) {
      writeStorageJson(STORAGE_KEYS.theme, isDark);
    }
  }, [isDark, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    writeStorageJson(STORAGE_KEYS.autoRefreshSec, autoRefreshSec);
  }, [storageReady, autoRefreshSec]);

  const streamSymbols = useMemo(() => {
    const combined = [
      ...watchlistSymbols,
      ...paperPortfolio.positions.map((p) => p.symbol),
    ];
    return Array.from(new Set(combined)).slice(0, 20);
  }, [watchlistSymbols, paperPortfolio.positions]);

  const sidebarQuotes = useMemo(
    () => watchlistQuotes.filter((q) => watchlistSymbols.includes(q.symbol)),
    [watchlistQuotes, watchlistSymbols]
  );

  // Fetch multi-provider market data for active ticker
  const loadMarketData = useCallback(
    async (sym: string, iv: string, rg: string, silent = false) => {
      if (silent && marketSilentInFlightRef.current) return;
      const reqId = ++marketReqIdRef.current;

      if (silent) {
        marketSilentInFlightRef.current = true;
        setMarketRefreshing(true);
      } else {
        setMarketLoading(true);
        setMarketError(null);
      }

      try {
        const res = await fetch(
          `/api/market/aggregate?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(
            iv
          )}&range=${encodeURIComponent(rg)}`
        );
        const json = await res.json();
        if (reqId !== marketReqIdRef.current) return;

        if (!res.ok) {
          throw new Error(json?.error || 'Gagal memuat data pasar.');
        }
        const payload = json as MarketAnalysisPayload;
        setMarketData(payload);
        setMarketError(null);
        lastMarketFetchAtRef.current = Date.now();

        // Initialize default trade plan levels when switching symbols
        setTradePlan((prev) => {
          if (prev.symbol === payload.symbol && prev.entry > 0) return prev;
          const isIDR =
            payload.currency.toUpperCase() === 'IDR' ||
            payload.symbol.endsWith('.JK');
          const p = payload.consensusPrice;
          const roundVal = (n: number) =>
            isIDR ? Math.round(n) : Number(n.toFixed(2));
          return {
            enabled: false,
            symbol: payload.symbol,
            side: 'BUY',
            entry: roundVal(p),
            stopLoss: roundVal(p * 0.96),
            takeProfit: roundVal(p * 1.08),
            capital: isIDR ? 100_000_000 : 10_000,
            riskPct: prev.riskPct || 1,
          };
        });
      } catch (err) {
        if (reqId === marketReqIdRef.current && !silent) {
          setMarketError(
            err instanceof Error ? err.message : 'Gagal menghubungi server pasar.'
          );
        }
      } finally {
        if (silent) {
          marketSilentInFlightRef.current = false;
        }
        if (reqId === marketReqIdRef.current) {
          setMarketLoading(false);
          setMarketRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await loadMarketData(activeSymbol, interval, range, false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [activeSymbol, interval, range, loadMarketData]);

  // Visibility-aware background auto-refresh for active ticker & multi-provider consensus
  useEffect(() => {
    if (autoRefreshSec <= 0) return;

    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadMarketData(activeSymbol, interval, range, true);
      }
    }, autoRefreshSec * 1000);

    const handleResume = () => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine !== false &&
        Date.now() - lastMarketFetchAtRef.current >= 5000
      ) {
        void loadMarketData(activeSymbol, interval, range, true);
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [activeSymbol, interval, range, autoRefreshSec, loadMarketData]);

  // Fetch batch watchlist & paper-position quotes manually
  const refreshWatchlist = useCallback(async (symbols: string[], silent = false) => {
    if (!silent) {
      setWatchlistLoading(true);
    }
    try {
      const res = await fetch(
        `/api/market/quotes?symbols=${encodeURIComponent(symbols.join(','))}`
      );
      const json = await res.json();
      if (Array.isArray(json.quotes)) {
        setWatchlistQuotes(json.quotes);
      }
    } catch {
      // Silent retry on next SSE poll
    } finally {
      setWatchlistLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await refreshWatchlist(streamSymbols, false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [streamSymbols, refreshWatchlist]);

  // Push notification helper
  const emitNotification = useCallback(
    (notif: TriggeredNotification) => {
      setNotifications((prev) => [notif, ...prev].slice(0, 40));
      setActiveToast(notif);

      if (soundEnabled) {
        playAlertChime();
      }

      if (
        desktopNotifyEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        new Notification(`${notif.symbol}: ${notif.title}`, {
          body: notif.message,
        });
      }
    },
    [soundEnabled, desktopNotifyEnabled]
  );

  useEffect(() => {
    if (!activeToast) return;
    const t = setTimeout(() => setActiveToast(null), 6000);
    return () => clearTimeout(t);
  }, [activeToast]);

  const evaluateQuotesForAlerts = useCallback(
    (quotes: WatchlistQuote[]) => {
      const now = Date.now();

      for (const q of quotes) {
        const prevPrice = prevPricesRef.current.get(q.symbol);
        prevPricesRef.current.set(q.symbol, q.price);

        if (prevPrice && prevPrice > 0) {
          const tickDeltaPct = ((q.price - prevPrice) / prevPrice) * 100;
          if (Math.abs(tickDeltaPct) >= 0.75) {
            const cooldownKey = `tick-${q.symbol}`;
            const lastSent = ruleCooldownRef.current.get(cooldownKey) ?? 0;
            if (now - lastSent > 120_000) {
              ruleCooldownRef.current.set(cooldownKey, now);
              emitNotification({
                id: `${cooldownKey}-${now}`,
                symbol: q.symbol,
                title:
                  tickDeltaPct > 0 ? 'Lonjakan Harga Cepat' : 'Penurunan Harga Tajam',
                message: `Pergerakan intraday ${
                  tickDeltaPct > 0 ? '+' : ''
                }${tickDeltaPct.toFixed(2)}% terdeteksi pada pembaruan real-time.`,
                severity: 'high',
                price: q.price,
                changePercent: q.changePercent,
                timestamp: now,
                read: false,
                source: 'stream_anomaly',
              });
            }
          }
        }

        for (const rule of rules) {
          if (!rule.enabled || rule.symbol !== q.symbol) continue;

          const cooldownKey = `rule-${rule.id}`;
          const lastSent = ruleCooldownRef.current.get(cooldownKey) ?? 0;
          if (now - lastSent < 180_000) continue;

          let triggered = false;
          let title = '';
          let msg = '';

          if (rule.condition === 'price_above' && q.price >= rule.threshold) {
            triggered = true;
            title = 'Target Harga Atas Tercapai';
            msg = `Harga menembus ambang atas ${formatPrice(
              rule.threshold,
              q.currency
            )}.`;
          } else if (rule.condition === 'price_below' && q.price <= rule.threshold) {
            triggered = true;
            title = 'Harga Turun di Bawah Target';
            msg = `Harga menyentuh ambang bawah ${formatPrice(
              rule.threshold,
              q.currency
            )}.`;
          } else if (
            rule.condition === 'pct_change_spike' &&
            Math.abs(q.changePercent) >= rule.threshold
          ) {
            triggered = true;
            title = 'Perubahan Harian Signifikan';
            msg = `Perubahan harian mencapai ${
              q.changePercent >= 0 ? '+' : ''
            }${q.changePercent.toFixed(2)}% (ambang ±${rule.threshold}%).`;
          } else if (
            rule.condition === 'volume_spike' &&
            q.avgVolume > 0 &&
            q.volume / q.avgVolume >= rule.threshold
          ) {
            triggered = true;
            const ratio = (q.volume / q.avgVolume).toFixed(2);
            title = 'Lonjakan Volume Transaksi';
            msg = `Volume transaksi mencapai ${ratio}x rata-rata 20 hari.`;
          }

          if (triggered) {
            ruleCooldownRef.current.set(cooldownKey, now);
            emitNotification({
              id: `${cooldownKey}-${now}`,
              symbol: q.symbol,
              title,
              message: msg,
              severity: Math.abs(q.changePercent) >= 3 ? 'high' : 'medium',
              price: q.price,
              changePercent: q.changePercent,
              timestamp: now,
              read: false,
              source: 'rule',
            });
          }
        }
      }
    },
    [rules, emitNotification]
  );

  // SSE Real-time market stream subscription (visibility & pause aware)
  useEffect(() => {
    if (!isTabVisible || autoRefreshSec === 0) {
      return;
    }

    const url = `/api/market/stream?symbols=${encodeURIComponent(
      streamSymbols.join(',')
    )}`;
    const es = new EventSource(url);

    es.onopen = () => {
      setStreamConnected(true);
    };

    es.addEventListener('quotes', (event) => {
      setStreamConnected(true);
      try {
        const payload = JSON.parse(event.data);
        if (Array.isArray(payload.quotes)) {
          setWatchlistQuotes(payload.quotes);
          setWatchlistLoading(false);
          evaluateQuotesForAlerts(payload.quotes);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    });

    es.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      setStreamConnected(false);
      es.close();
    };
  }, [streamSymbols, isTabVisible, autoRefreshSec, evaluateQuotesForAlerts]);

  const runAIRef = useRef<() => void>(() => {});

  const handleRunAI = useCallback(async () => {
    if (!marketData || marketData.candles.length < 15) {
      void showAIUnavailableSwal(
        'Data candlestick untuk emiten ini sedang dimuat atau belum mencukupi (minimal 15 bar). Silakan tunggu sebentar lalu coba lagi.',
        isDark
      );
      return;
    }

    const controller = new AbortController();
    let userCancelled = false;

    setAiLoading(true);
    setAiError(null);
    showAILoadingSwal(marketData.symbol, isDark, () => {
      userCancelled = true;
      controller.abort();
    });

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          symbol: marketData.symbol,
          name: marketData.name,
          currency: marketData.currency,
          consensusPrice: marketData.consensusPrice,
          changePercent: marketData.changePercent,
          volume: marketData.volume,
          avgVolume: marketData.avgVolume,
          candles: marketData.candles,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal menjalankan analisis AI.');
      }

      const result = json as AIAnalysisResult;
      setAiAnalysis(result);

      if (!userCancelled) {
        const swalRes = await showAIResultSwal(
          result,
          marketData.currency,
          marketData.consensusPrice,
          isDark
        );
        if (swalRes.isConfirmed) {
          setActiveTab('ai');
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      }
    } catch (err) {
      if (userCancelled || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.';
      setAiError(message);
      void showAIErrorSwal(message, isDark, () => runAIRef.current());
    } finally {
      setAiLoading(false);
    }
  }, [marketData, isDark]);

  useEffect(() => {
    runAIRef.current = () => {
      void handleRunAI();
    };
  }, [handleRunAI]);

  const handleSelectSymbol = (symbol: string) => {
    const resolved = resolveIdxAlias(symbol);
    if (!resolved) return;
    setActiveSymbol(resolved);
    setAiError(null);
    if (!watchlistSymbols.includes(resolved)) {
      setWatchlistSymbols((prev) => [resolved, ...prev].slice(0, 16));
    }
  };

  const handleRemoveSymbol = (symbol: string) => {
    setWatchlistSymbols((prev) => {
      const next = prev.filter((s) => s !== symbol);
      if (symbol === activeSymbol && next.length > 0) {
        setActiveSymbol(next[0]);
      }
      return next;
    });
  };

  const handleRequestDesktopNotify = async () => {
    setDesktopNotifyStatus(null);
    if (typeof Notification === 'undefined') {
      setDesktopNotifyStatus(
        'Browser tidak mendukung Notification API; notifikasi dalam aplikasi tetap aktif.'
      );
      return;
    }
    if (Notification.permission === 'granted') {
      setDesktopNotifyEnabled((v) => !v);
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setDesktopNotifyEnabled(true);
      } else {
        setDesktopNotifyEnabled(false);
        setDesktopNotifyStatus(
          'Izin notifikasi desktop ditolak/dibatasi iframe; notifikasi dalam aplikasi & suara tetap aktif.'
        );
      }
    } catch {
      setDesktopNotifyEnabled(false);
      setDesktopNotifyStatus(
        'Push browser dibatasi dalam pratinjau; notifikasi dalam aplikasi tetap aktif.'
      );
    }
  };

  const handleTriggerTestAlert = () => {
    const currentPrice = marketData?.consensusPrice ?? 100;
    const pct = marketData?.changePercent ?? 2.35;
    emitNotification({
      id: `test-${Date.now()}`,
      symbol: activeSymbol,
      title: 'Uji Notifikasi Harga Signifikan',
      message: `Simulasi pemicu alert aktif untuk ${activeSymbol} pada perubahan ${
        pct >= 0 ? '+' : ''
      }${pct.toFixed(2)}%.`,
      severity: 'high',
      price: currentPrice,
      changePercent: pct,
      timestamp: Date.now(),
      read: false,
      source: 'simulation',
    });
  };

  const handleTabChange = (tab: ActiveWorkspaceTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const allPresets = useMemo(
    () => [...BUILT_IN_PRESETS, ...customPresets],
    [customPresets]
  );

  const handleApplyPreset = (preset: IndicatorPreset) => {
    setChartType(preset.chartType);
    setIndicators(preset.indicators);
  };

  const handleSavePreset = (name: string) => {
    const newPreset: IndicatorPreset = {
      id: `custom-${Date.now()}`,
      name,
      isBuiltIn: false,
      chartType,
      indicators,
    };
    setCustomPresets((prev) => [...prev, newPreset].slice(-6));
  };

  const handleDeletePreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const handleApplyAIPlanToChart = (analysis: AIAnalysisResult) => {
    const current = marketData?.consensusPrice ?? 0;
    const entryMatch = analysis.tradingPlan.entryZone.match(/[\d.,]+/);
    const parsedEntry = entryMatch
      ? parseFloat(entryMatch[0].replace(/,/g, ''))
      : current;
    const entry =
      Number.isFinite(parsedEntry) && parsedEntry > 0 ? parsedEntry : current;

    setTradePlan((prev) => ({
      ...prev,
      enabled: true,
      symbol: analysis.symbol,
      side: analysis.tradingPlan.bias === 'SELL' ? 'SELL' : 'BUY',
      entry,
      stopLoss:
        analysis.tradingPlan.stopLoss > 0
          ? analysis.tradingPlan.stopLoss
          : prev.stopLoss,
      takeProfit:
        analysis.tradingPlan.takeProfit1 > 0
          ? analysis.tradingPlan.takeProfit1
          : prev.takeProfit,
    }));
    setChartDockTab('risk');
    handleTabChange('chart');
  };

  const handleAddDrawing = useCallback(
    (symbol: string, line: Omit<ChartDrawingLine, 'id' | 'createdAt'>) => {
      const newLine: ChartDrawingLine = {
        ...line,
        id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setChartDrawings((prev) => ({
        ...prev,
        [symbol]: [newLine, ...(prev[symbol] ?? [])].slice(0, 12),
      }));
    },
    []
  );

  const handleDeleteDrawing = useCallback((symbol: string, lineId: string) => {
    setChartDrawings((prev) => ({
      ...prev,
      [symbol]: (prev[symbol] ?? []).filter((d) => d.id !== lineId),
    }));
  }, []);

  const handleClearDrawings = useCallback((symbol: string) => {
    setChartDrawings((prev) => {
      const next = { ...prev };
      delete next[symbol];
      return next;
    });
  }, []);

  const livePriceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of watchlistQuotes) {
      if (q.price > 0) map.set(q.symbol, q.price);
    }
    if (marketData?.symbol && marketData.consensusPrice > 0) {
      map.set(marketData.symbol, marketData.consensusPrice);
    }
    return map;
  }, [watchlistQuotes, marketData]);

  const computeEquities = useCallback(
    (
      cashIDR: number,
      cashUSD: number,
      positions: PaperPortfolioState['positions'],
      overridePrices?: Map<string, number>
    ) => {
      let holdingsIDR = 0;
      let holdingsUSD = 0;
      for (const p of positions) {
        const px =
          overridePrices?.get(p.symbol) ?? livePriceMap.get(p.symbol) ?? p.avgEntry;
        if (p.currency === 'IDR') holdingsIDR += px * p.quantity;
        else holdingsUSD += px * p.quantity;
      }
      return {
        equityIDR: cashIDR + holdingsIDR,
        equityUSD: cashUSD + holdingsUSD,
      };
    },
    [livePriceMap]
  );

  const handleBuyPaperOrder = (order: {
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
  }) => {
    const totalCost = order.quantity * order.price;
    if (totalCost <= 0) return;

    const orderTime = Date.now();
    const overrideMap = new Map(livePriceMap);
    overrideMap.set(order.symbol, order.price);

    setPaperPortfolio((prev) => {
      const cash = order.currency === 'IDR' ? prev.cashIDR : prev.cashUSD;
      if (totalCost > cash) return prev;

      const existingIdx = prev.positions.findIndex(
        (p) => p.symbol === order.symbol
      );
      const nextPositions = [...prev.positions];

      if (existingIdx >= 0) {
        const ex = nextPositions[existingIdx];
        const totalQty = ex.quantity + order.quantity;
        const newAvg =
          (ex.avgEntry * ex.quantity + order.price * order.quantity) / totalQty;
        nextPositions[existingIdx] = {
          ...ex,
          quantity: totalQty,
          avgEntry: newAvg,
          stopLoss: order.stopLoss ?? ex.stopLoss,
          takeProfit: order.takeProfit ?? ex.takeProfit,
          trailingStopPct: order.trailingStopPct ?? ex.trailingStopPct,
          highestPrice: Math.max(ex.highestPrice ?? ex.avgEntry, order.price),
          setupTag: order.setupTag ?? ex.setupTag,
          notes: order.notes ?? ex.notes,
        };
      } else {
        nextPositions.unshift({
          id: `pos-${orderTime}`,
          symbol: order.symbol,
          name: order.name,
          currency: order.currency,
          quantity: order.quantity,
          avgEntry: order.price,
          stopLoss: order.stopLoss,
          takeProfit: order.takeProfit,
          trailingStopPct: order.trailingStopPct,
          highestPrice: order.price,
          setupTag: order.setupTag,
          notes: order.notes,
          openedAt: orderTime,
        });
      }

      const nextCashIDR =
        order.currency === 'IDR' ? prev.cashIDR - totalCost : prev.cashIDR;
      const nextCashUSD =
        order.currency === 'USD' ? prev.cashUSD - totalCost : prev.cashUSD;
      const eq = computeEquities(nextCashIDR, nextCashUSD, nextPositions, overrideMap);

      return {
        ...prev,
        cashIDR: nextCashIDR,
        cashUSD: nextCashUSD,
        positions: nextPositions,
        history: [
          {
            id: `tr-${orderTime}`,
            symbol: order.symbol,
            currency: order.currency,
            action: 'BUY' as const,
            quantity: order.quantity,
            price: order.price,
            totalValue: totalCost,
            timestamp: orderTime,
            setupTag: order.setupTag,
            note: order.notes,
          },
          ...prev.history,
        ].slice(0, 60),
        equitySnapshots: [
          ...(prev.equitySnapshots ?? []),
          { timestamp: orderTime, equityIDR: eq.equityIDR, equityUSD: eq.equityUSD },
        ].slice(-80),
      };
    });

    emitNotification({
      id: `paper-buy-${orderTime}`,
      symbol: order.symbol,
      title: 'Order Beli Virtual Dieksekusi',
      message: `Berhasil membeli ${order.quantity.toLocaleString('id-ID')} lbr @ ${formatPrice(
        order.price,
        order.currency
      )} di Paper Trading.`,
      severity: 'medium',
      price: order.price,
      changePercent: marketData?.changePercent ?? 0,
      timestamp: orderTime,
      read: true,
      source: 'simulation',
    });
  };

  const handleSellPaperPosition = (
    positionId: string,
    sellPrice: number,
    reason: TradeCloseReason = 'MANUAL'
  ) => {
    const closeTime = Date.now();
    setPaperPortfolio((prev) => {
      const pos = prev.positions.find((p) => p.id === positionId);
      if (!pos) return prev;

      const proceeds = pos.quantity * sellPrice;
      const realizedPnl = (sellPrice - pos.avgEntry) * pos.quantity;
      const nextCashIDR =
        pos.currency === 'IDR' ? prev.cashIDR + proceeds : prev.cashIDR;
      const nextCashUSD =
        pos.currency === 'USD' ? prev.cashUSD + proceeds : prev.cashUSD;
      const nextPositions = prev.positions.filter((p) => p.id !== positionId);
      const overrideMap = new Map(livePriceMap);
      overrideMap.set(pos.symbol, sellPrice);
      const eq = computeEquities(nextCashIDR, nextCashUSD, nextPositions, overrideMap);

      return {
        ...prev,
        cashIDR: nextCashIDR,
        cashUSD: nextCashUSD,
        positions: nextPositions,
        history: [
          {
            id: `tr-${closeTime}`,
            symbol: pos.symbol,
            currency: pos.currency,
            action: 'SELL' as const,
            quantity: pos.quantity,
            price: sellPrice,
            totalValue: proceeds,
            realizedPnl,
            timestamp: closeTime,
            closeReason: reason,
            setupTag: pos.setupTag,
            note: pos.notes,
          },
          ...prev.history,
        ].slice(0, 60),
        equitySnapshots: [
          ...(prev.equitySnapshots ?? []),
          { timestamp: closeTime, equityIDR: eq.equityIDR, equityUSD: eq.equityUSD },
        ].slice(-80),
      };
    });
  };

  const handleResetPaperPortfolio = () => {
    autoClosedIdsRef.current.clear();
    setPaperPortfolio(DEFAULT_PAPER_PORTFOLIO);
  };

  // Automatic SL / TP / Trailing Stop execution & peak price tracking on live ticks
  useEffect(() => {
    if (!storageReady || paperPortfolio.positions.length === 0) return;

    const timer = setTimeout(() => {
      const activeIds = new Set(paperPortfolio.positions.map((p) => p.id));
      for (const id of autoClosedIdsRef.current) {
        if (!activeIds.has(id)) autoClosedIdsRef.current.delete(id);
      }

      const toClose: Array<{
        pos: PaperPortfolioState['positions'][number];
        sellPrice: number;
        reason: TradeCloseReason;
      }> = [];
      const peakUpdates = new Map<string, number>();

      for (const pos of paperPortfolio.positions) {
        const live = livePriceMap.get(pos.symbol);
        if (!live || live <= 0) continue;

        const prevPeak = pos.highestPrice ?? pos.avgEntry;
        const effectivePeak = Math.max(prevPeak, live);

        if (!autoClosedIdsRef.current.has(pos.id)) {
          let triggerReason: TradeCloseReason | null = null;
          if (typeof pos.takeProfit === 'number' && pos.takeProfit > 0 && live >= pos.takeProfit) {
            triggerReason = 'TAKE_PROFIT';
          } else if (typeof pos.stopLoss === 'number' && pos.stopLoss > 0 && live <= pos.stopLoss) {
            triggerReason = 'STOP_LOSS';
          } else if (typeof pos.trailingStopPct === 'number' && pos.trailingStopPct > 0) {
            const trailThreshold = effectivePeak * (1 - pos.trailingStopPct / 100);
            if (live <= trailThreshold) {
              triggerReason = 'TRAILING_STOP';
            }
          }

          if (triggerReason) {
            toClose.push({ pos, sellPrice: live, reason: triggerReason });
            continue;
          }
        }

        if (effectivePeak > prevPeak) {
          peakUpdates.set(pos.id, effectivePeak);
        }
      }

      if (toClose.length === 0 && peakUpdates.size === 0) return;

      for (const item of toClose) {
        autoClosedIdsRef.current.add(item.pos.id);
      }

      const now = Date.now();
      const closedIds = new Set(toClose.map((t) => t.pos.id));

      setPaperPortfolio((prev) => {
        let cashIDR = prev.cashIDR;
        let cashUSD = prev.cashUSD;
        const newHistoryEntries: PaperPortfolioState['history'] = [];

        const remainingPositions = prev.positions
          .filter((p) => {
            const match = toClose.find((t) => t.pos.id === p.id);
            if (!match) return true;
            const proceeds = p.quantity * match.sellPrice;
            const realizedPnl = (match.sellPrice - p.avgEntry) * p.quantity;
            if (p.currency === 'IDR') cashIDR += proceeds;
            else cashUSD += proceeds;

            newHistoryEntries.push({
              id: `tr-auto-${now}-${p.id.slice(-4)}`,
              symbol: p.symbol,
              currency: p.currency,
              action: 'SELL',
              quantity: p.quantity,
              price: match.sellPrice,
              totalValue: proceeds,
              realizedPnl,
              timestamp: now,
              closeReason: match.reason,
              setupTag: p.setupTag,
              note: p.notes,
            });
            return false;
          })
          .map((p) => {
            const updatedPeak = peakUpdates.get(p.id);
            return updatedPeak ? { ...p, highestPrice: updatedPeak } : p;
          });

        let nextSnapshots = prev.equitySnapshots ?? [];
        if (closedIds.size > 0) {
          const eq = computeEquities(cashIDR, cashUSD, remainingPositions);
          nextSnapshots = [
            ...nextSnapshots,
            { timestamp: now, equityIDR: eq.equityIDR, equityUSD: eq.equityUSD },
          ].slice(-80);
        }

        return {
          ...prev,
          cashIDR,
          cashUSD,
          positions: remainingPositions,
          history: [...newHistoryEntries, ...prev.history].slice(0, 60),
          equitySnapshots: nextSnapshots,
        };
      });

      for (const item of toClose) {
        const pnl = (item.sellPrice - item.pos.avgEntry) * item.pos.quantity;
        const title =
          item.reason === 'TAKE_PROFIT'
            ? 'Auto Take Profit Tercapai'
            : item.reason === 'TRAILING_STOP'
              ? 'Trailing Stop Terpicu'
              : 'Auto Stop Loss Terpicu';

        emitNotification({
          id: `auto-close-${item.pos.id}-${now}`,
          symbol: item.pos.symbol,
          title,
          message: `Posisi ${item.pos.quantity.toLocaleString('id-ID')} lbr ditutup otomatis @ ${formatPrice(
            item.sellPrice,
            item.pos.currency
          )} (${pnl >= 0 ? '+' : ''}${formatPrice(pnl, item.pos.currency)}).`,
          severity: 'high',
          price: item.sellPrice,
          changePercent:
            item.pos.avgEntry > 0
              ? ((item.sellPrice - item.pos.avgEntry) / item.pos.avgEntry) * 100
              : 0,
          timestamp: now,
          read: false,
          source: 'simulation',
        });
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [storageReady, paperPortfolio.positions, livePriceMap, computeEquities, emitNotification]);

  const unreadAlertsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090D14] text-slate-900 dark:text-slate-100">
      <TopHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onSelectSymbol={handleSelectSymbol}
        onRunAI={() => {
          void handleRunAI();
        }}
        aiLoading={aiLoading}
        notifications={notifications}
        unreadAlertsCount={unreadAlertsCount}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onMarkRead={handleMarkNotificationRead}
        onTriggerTestAlert={handleTriggerTestAlert}
        isDark={isDark}
        onToggleTheme={() => setIsDark((v) => !v)}
      />

      {/* Real-time Floating Alert Toast */}
      <AnimatePresence>
        {activeToast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              handleMarkNotificationRead(activeToast.id);
              setActiveSymbol(activeToast.symbol);
              handleTabChange('alerts');
              setActiveToast(null);
            }}
            className="fixed top-14 sm:top-16 right-3 sm:right-4 z-50 w-80 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#111827] border border-sky-500/50 rounded-xl sm:rounded-lg shadow-xl p-3 sm:p-3.5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <BellRing className="w-4 h-4 text-sky-500 shrink-0" />
                <span>
                  {activeToast.symbol} · {activeToast.title}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveToast(null);
                }}
                aria-label="Tutup notifikasi"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {activeToast.message}
            </p>
            <div className="mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>
                {formatPrice(
                  activeToast.price,
                  activeToast.symbol.endsWith('.JK') || activeToast.symbol.startsWith('^JK')
                    ? 'IDR'
                    : 'USD'
                )}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleMarkNotificationRead(activeToast.id);
                  setActiveSymbol(activeToast.symbol);
                  handleTabChange('alerts');
                  setActiveToast(null);
                }}
                className="font-sans font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                Lihat Detail
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace Layout: Watchlist Sidebar + Primary Analytical Viewport */}
      <div className="flex-1 flex flex-col lg:flex-row">
        <WatchlistSidebar
          quotes={sidebarQuotes}
          activeSymbol={activeSymbol}
          loading={watchlistLoading}
          onSelectSymbol={handleSelectSymbol}
          onAddSymbol={handleSelectSymbol}
          onRemoveSymbol={handleRemoveSymbol}
          onRefresh={() => {
            void refreshWatchlist(streamSymbols, Boolean(watchlistQuotes.length));
          }}
        />

        <main className="flex-1 min-w-0 p-2.5 sm:p-4 lg:p-5 pb-20 lg:pb-5 space-y-3.5 sm:space-y-5">
          <MacroTickerStrip
            autoRefreshSec={autoRefreshSec}
            onSelectSymbol={(sym) => {
              handleSelectSymbol(sym);
              handleTabChange('chart');
            }}
          />

          {activeTab === 'chart' && (
            <motion.div
              key="tab-chart"
              initial={storageReady ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="space-y-3.5 sm:space-y-5"
            >
              <ProChartWorkspace
                data={marketData}
                loading={marketLoading}
                error={marketError}
                interval={interval}
                range={range}
                onIntervalChange={setIntervalState}
                onRangeChange={setRange}
                aiAnalysis={aiAnalysis}
                isDark={isDark}
                chartType={chartType}
                onChartTypeChange={setChartType}
                indicators={indicators}
                onIndicatorsChange={setIndicators}
                presets={allPresets}
                onApplyPreset={handleApplyPreset}
                onSavePreset={handleSavePreset}
                onDeletePreset={handleDeletePreset}
                onResetIndicators={() => setIndicators(DEFAULT_INDICATORS)}
                tradePlan={tradePlan}
                autoRefreshSec={autoRefreshSec}
                onAutoRefreshChange={setAutoRefreshSec}
                refreshing={marketRefreshing}
                onManualRefresh={() => {
                  void loadMarketData(
                    activeSymbol,
                    interval,
                    range,
                    Boolean(marketData)
                  );
                }}
                drawings={chartDrawings[activeSymbol] ?? []}
                onAddDrawing={handleAddDrawing}
                onDeleteDrawing={handleDeleteDrawing}
                onClearDrawings={handleClearDrawings}
              />

              {/* Compact Analytical Tool Switcher under Chart */}
              <div className="space-y-2.5 sm:space-y-3">
                <div className="inline-flex items-center p-1 rounded-xl lg:rounded-lg bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar max-w-full">
                  <button
                    type="button"
                    onClick={() => setChartDockTab('risk')}
                    className={`px-2.5 sm:px-3 py-1.5 inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartDockTab === 'risk'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Kalkulator Lot &amp; Risiko</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartDockTab('backtest')}
                    className={`px-2.5 sm:px-3 py-1.5 inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartDockTab === 'backtest'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    <span>Backtest Strategi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartDockTab('fundamentals')}
                    className={`px-2.5 sm:px-3 py-1.5 inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartDockTab === 'fundamentals'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Fundamental &amp; Dividen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartDockTab('providers')}
                    className={`px-2.5 sm:px-3 py-1.5 inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartDockTab === 'providers'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Multi-Provider</span>
                  </button>
                </div>

                {chartDockTab === 'risk' && (
                  <RiskCalculatorPanel
                    symbol={activeSymbol}
                    name={marketData?.name ?? activeSymbol}
                    currency={marketData?.currency ?? 'IDR'}
                    currentPrice={marketData?.consensusPrice ?? 0}
                    candles={marketData?.candles ?? []}
                    aiAnalysis={aiAnalysis}
                    tradePlan={tradePlan}
                    onChangeTradePlan={setTradePlan}
                    onExecutePaperOrder={handleBuyPaperOrder}
                  />
                )}

                {chartDockTab === 'backtest' && (
                  <BacktestPanel
                    symbol={activeSymbol}
                    currency={marketData?.currency ?? 'IDR'}
                    candles={marketData?.candles ?? []}
                  />
                )}

                {chartDockTab === 'fundamentals' && (
                  <FundamentalsPanel
                    symbol={activeSymbol}
                    autoRefreshSec={autoRefreshSec}
                  />
                )}

                {chartDockTab === 'providers' && (
                  <MultiProviderPanel
                    data={marketData}
                    loading={marketLoading || marketRefreshing}
                    autoRefreshSec={autoRefreshSec}
                    onRefresh={() => {
                      void loadMarketData(
                        activeSymbol,
                        interval,
                        range,
                        Boolean(marketData)
                      );
                    }}
                  />
                )}
              </div>

              <SentimentAIPanel
                symbol={activeSymbol}
                currency={marketData?.currency ?? 'USD'}
                currentPrice={marketData?.consensusPrice ?? 0}
                analysis={aiAnalysis}
                loading={aiLoading}
                error={aiError}
                onRunAnalysis={() => {
                  void handleRunAI();
                }}
                onApplyPlanToChart={handleApplyAIPlanToChart}
              />
            </motion.div>
          )}

          {activeTab === 'idx' && (
            <motion.div
              key="tab-idx"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="space-y-3.5 sm:space-y-5"
            >
              <IdxMarketPanel
                autoRefreshSec={autoRefreshSec}
                onSelectSymbol={(sym) => {
                  handleSelectSymbol(sym);
                  handleTabChange('chart');
                }}
              />
            </motion.div>
          )}

          {activeTab === 'ai' && (
            <motion.div
              key="tab-ai"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="space-y-3.5 sm:space-y-5"
            >
              <SentimentAIPanel
                symbol={activeSymbol}
                currency={marketData?.currency ?? 'USD'}
                currentPrice={marketData?.consensusPrice ?? 0}
                analysis={aiAnalysis}
                loading={aiLoading}
                error={aiError}
                onRunAnalysis={() => {
                  void handleRunAI();
                }}
                onApplyPlanToChart={handleApplyAIPlanToChart}
              />
              <FundamentalsPanel
                symbol={activeSymbol}
                autoRefreshSec={autoRefreshSec}
              />
              <ProChartWorkspace
                data={marketData}
                loading={marketLoading}
                error={marketError}
                interval={interval}
                range={range}
                onIntervalChange={setIntervalState}
                onRangeChange={setRange}
                aiAnalysis={aiAnalysis}
                isDark={isDark}
                chartType={chartType}
                onChartTypeChange={setChartType}
                indicators={indicators}
                onIndicatorsChange={setIndicators}
                presets={allPresets}
                onApplyPreset={handleApplyPreset}
                onSavePreset={handleSavePreset}
                onDeletePreset={handleDeletePreset}
                onResetIndicators={() => setIndicators(DEFAULT_INDICATORS)}
                tradePlan={tradePlan}
                autoRefreshSec={autoRefreshSec}
                onAutoRefreshChange={setAutoRefreshSec}
                refreshing={marketRefreshing}
                onManualRefresh={() => {
                  void loadMarketData(
                    activeSymbol,
                    interval,
                    range,
                    Boolean(marketData)
                  );
                }}
                drawings={chartDrawings[activeSymbol] ?? []}
                onAddDrawing={handleAddDrawing}
                onDeleteDrawing={handleDeleteDrawing}
                onClearDrawings={handleClearDrawings}
              />
            </motion.div>
          )}

          {activeTab === 'portfolio' && (
            <motion.div
              key="tab-portfolio"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="space-y-3.5 sm:space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg px-3 py-2">
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPortfolioTab('paper')}
                    className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      portfolioTab === 'paper'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Simulasi Paper Trading</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortfolioTab('live_id')}
                    className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      portfolioTab === 'live_id'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Eksekusi Riil (Indodax & IDX)</span>
                  </button>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {portfolioTab === 'paper'
                    ? 'Akun virtual IDR lokal di browser Anda'
                    : 'Koneksi API Spot Indodax + Tiket Order Cepat BEI'}
                </span>
              </div>

              {portfolioTab === 'paper' ? (
                <>
                  <PaperTradingPanel
                    portfolio={paperPortfolio}
                    activeSymbol={activeSymbol}
                    activeName={marketData?.name ?? activeSymbol}
                    activeCurrency={marketData?.currency ?? 'IDR'}
                    activePrice={marketData?.consensusPrice ?? 0}
                    quotes={watchlistQuotes}
                    onBuy={handleBuyPaperOrder}
                    onSellPosition={handleSellPaperPosition}
                    onResetPortfolio={handleResetPaperPortfolio}
                    onSelectSymbol={(sym) => {
                      handleSelectSymbol(sym);
                      handleTabChange('chart');
                    }}
                  />
                  <RiskCalculatorPanel
                    symbol={activeSymbol}
                    name={marketData?.name ?? activeSymbol}
                    currency={marketData?.currency ?? 'IDR'}
                    currentPrice={marketData?.consensusPrice ?? 0}
                    candles={marketData?.candles ?? []}
                    aiAnalysis={aiAnalysis}
                    tradePlan={tradePlan}
                    onChangeTradePlan={setTradePlan}
                    onExecutePaperOrder={handleBuyPaperOrder}
                  />
                </>
              ) : (
                <IndonesiaLiveBrokerPanel
                  activeSymbol={activeSymbol}
                  activePrice={marketData?.consensusPrice ?? 0}
                  activeCurrency={marketData?.currency ?? 'IDR'}
                  tradePlan={tradePlan}
                  autoRefreshSec={autoRefreshSec}
                  onSelectChartSymbol={(sym) => {
                    handleSelectSymbol(sym);
                    handleTabChange('chart');
                  }}
                />
              )}
            </motion.div>
          )}

          {activeTab === 'alerts' && (
            <motion.div
              key="tab-alerts"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="space-y-3.5 sm:space-y-5"
            >
              <AlertsNotificationPanel
                activeSymbol={activeSymbol}
                activeCurrency={marketData?.currency ?? 'USD'}
                activePrice={marketData?.consensusPrice ?? 0}
                rules={rules}
                notifications={notifications}
                streamConnected={streamConnected}
                soundEnabled={soundEnabled}
                desktopNotifyEnabled={desktopNotifyEnabled}
                desktopNotifyStatus={desktopNotifyStatus}
                onToggleSound={() => setSoundEnabled((v) => !v)}
                onRequestDesktopNotify={() => {
                  void handleRequestDesktopNotify();
                }}
                onAddRule={(newRule) => {
                  setRules((prev) => [
                    {
                      ...newRule,
                      id: `rule-${Date.now()}`,
                      createdAt: Date.now(),
                    },
                    ...prev,
                  ]);
                }}
                onToggleRule={(id) => {
                  setRules((prev) =>
                    prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
                  );
                }}
                onDeleteRule={(id) => {
                  setRules((prev) => prev.filter((r) => r.id !== id));
                }}
                onMarkAllRead={handleMarkAllNotificationsRead}
                onMarkRead={handleMarkNotificationRead}
                onClearNotifications={() => setNotifications([])}
                onSelectSymbol={(sym) => {
                  handleSelectSymbol(sym);
                  handleTabChange('chart');
                }}
                onTriggerTestAlert={handleTriggerTestAlert}
              />
              <MultiProviderPanel
                data={marketData}
                loading={marketLoading || marketRefreshing}
                autoRefreshSec={autoRefreshSec}
                onRefresh={() => {
                  void loadMarketData(
                    activeSymbol,
                    interval,
                    range,
                    Boolean(marketData)
                  );
                }}
              />
            </motion.div>
          )}
        </main>
      </div>

      {/* Modern Fixed Mobile/Tablet Bottom Navigation Bar (1 notification icon only) */}
      <nav
        aria-label="Navigasi Mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {(
            [
              { id: 'chart', label: 'Grafik', Icon: BarChart3 },
              { id: 'idx', label: 'Screener', Icon: Filter },
              { id: 'ai', label: 'AI', Icon: BrainCircuit },
              { id: 'portfolio', label: 'Porto', Icon: Briefcase },
              { id: 'alerts', label: 'Notif', Icon: Bell },
            ] as const
          ).map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabChange(id)}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.2 : 1.8} />
                  {id === 'alerts' && unreadAlertsCount > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                      {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium tracking-tight leading-none">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
