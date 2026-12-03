import type {
  AlertRule,
  ChartDisplayType,
  IndicatorConfig,
  IndicatorPreset,
  PaperPortfolioState,
} from './market-types';

export const DEFAULT_INDICATORS: IndicatorConfig = {
  emaFast: { enabled: true, period: 20 },
  emaMid: { enabled: true, period: 50 },
  emaSlow: { enabled: false, period: 200 },
  sma: { enabled: false, period: 20 },
  bollinger: { enabled: true, period: 20, stdDev: 2 },
  volume: true,
  rsi: { enabled: true, period: 14, overlayOnMainChart: true },
  macd: { enabled: false, fast: 12, slow: 26, signal: 9 },
  aiForecast: true,
  supportResistance: true,
};

export const BUILT_IN_PRESETS: IndicatorPreset[] = [
  {
    id: 'preset-swing-idx',
    name: 'Swing IDX',
    isBuiltIn: true,
    chartType: 'candlestick',
    indicators: {
      emaFast: { enabled: true, period: 20 },
      emaMid: { enabled: true, period: 50 },
      emaSlow: { enabled: false, period: 200 },
      sma: { enabled: false, period: 20 },
      bollinger: { enabled: false, period: 20, stdDev: 2 },
      volume: true,
      rsi: { enabled: true, period: 14, overlayOnMainChart: false },
      macd: { enabled: false, fast: 12, slow: 26, signal: 9 },
      aiForecast: true,
      supportResistance: true,
    },
  },
  {
    id: 'preset-scalping',
    name: 'Scalping',
    isBuiltIn: true,
    chartType: 'heikin_ashi',
    indicators: {
      emaFast: { enabled: true, period: 9 },
      emaMid: { enabled: true, period: 21 },
      emaSlow: { enabled: false, period: 55 },
      sma: { enabled: false, period: 20 },
      bollinger: { enabled: true, period: 20, stdDev: 2 },
      volume: true,
      rsi: { enabled: true, period: 14, overlayOnMainChart: true },
      macd: { enabled: true, fast: 12, slow: 26, signal: 9 },
      aiForecast: false,
      supportResistance: true,
    },
  },
  {
    id: 'preset-trend',
    name: 'Trend Pro',
    isBuiltIn: true,
    chartType: 'candlestick',
    indicators: {
      emaFast: { enabled: true, period: 20 },
      emaMid: { enabled: true, period: 50 },
      emaSlow: { enabled: true, period: 200 },
      sma: { enabled: true, period: 100 },
      bollinger: { enabled: false, period: 20, stdDev: 2 },
      volume: true,
      rsi: { enabled: false, period: 14, overlayOnMainChart: true },
      macd: { enabled: true, fast: 12, slow: 26, signal: 9 },
      aiForecast: true,
      supportResistance: true,
    },
  },
  {
    id: 'preset-bb-macd',
    name: 'BB + MACD',
    isBuiltIn: true,
    chartType: 'candlestick',
    indicators: {
      emaFast: { enabled: false, period: 20 },
      emaMid: { enabled: false, period: 50 },
      emaSlow: { enabled: false, period: 200 },
      sma: { enabled: false, period: 20 },
      bollinger: { enabled: true, period: 20, stdDev: 2 },
      volume: true,
      rsi: { enabled: true, period: 14, overlayOnMainChart: false },
      macd: { enabled: true, fast: 12, slow: 26, signal: 9 },
      aiForecast: true,
      supportResistance: false,
    },
  },
];

export const DEFAULT_PAPER_PORTFOLIO: PaperPortfolioState = {
  cashIDR: 100_000_000,
  cashUSD: 10_000,
  initialCashIDR: 100_000_000,
  initialCashUSD: 10_000,
  positions: [],
  history: [],
  equitySnapshots: [],
};

export const DEFAULT_AUTO_REFRESH_SEC = 15;

export const STORAGE_KEYS = {
  watchlist: 'wita_horee_watchlist_v1',
  alertRules: 'wita_horee_alert_rules_v1',
  chartSettings: 'wita_horee_chart_settings_v1',
  customPresets: 'wita_horee_custom_presets_v1',
  paperPortfolio: 'wita_horee_paper_portfolio_v1',
  chartDrawings: 'wita_horee_chart_drawings_v1',
  theme: 'wita_horee_theme_v1',
  autoRefreshSec: 'wita_horee_autorefresh_v1',
} as const;

export function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorageJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode issues
  }
}

export interface PersistedChartSettings {
  chartType: ChartDisplayType;
  indicators: IndicatorConfig;
}

export type PersistedAlertRuleList = AlertRule[];
