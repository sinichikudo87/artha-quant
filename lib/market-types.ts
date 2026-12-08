export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type ProviderStatus = 'active' | 'degraded' | 'standby';

export interface ProviderQuote {
  providerId: string;
  providerName: string;
  tier: string;
  status: ProviderStatus;
  price: number | null;
  previousClose: number | null;
  changePercent: number | null;
  volume: number | null;
  latencyMs: number;
  timestamp: number;
  weight: number;
  note?: string;
}

export interface MarketAnalysisPayload {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  interval: string;
  range: string;
  consensusPrice: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  avgVolume: number;
  spreadPercent: number;
  providers: ProviderQuote[];
  candles: Candle[];
  fetchedAt: number;
}

export interface WatchlistQuote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  volume: number;
  avgVolume: number;
  updatedAt: number;
}

export interface SearchTickerResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface IdxBoardItem extends WatchlistQuote {
  code: string;
  sector: string;
  isIndex?: boolean;
}

export interface IdxMarketOverviewPayload {
  indices: IdxBoardItem[];
  stocks: IdxBoardItem[];
  fetchedAt: number;
}

export interface SentimentFactor {
  name: string;
  score: number; // -100 to 100
  bias: string;
}

export interface ForecastPoint {
  offsetDays: number;
  base: number;
  upper: number;
  lower: number;
}

export interface NewsCatalyst {
  title: string;
  impact: 'Positif' | 'Negatif' | 'Netral';
  source: string;
  summary: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AIAnalysisResult {
  symbol: string;
  generatedAt: number;
  sentiment: {
    score: number; // -100 to 100
    label: 'Sangat Bullish' | 'Bullish' | 'Netral' | 'Bearish' | 'Sangat Bearish';
    summary: string;
    factors: SentimentFactor[];
  };
  trendPrediction: {
    direction: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS';
    confidence: number; // 0 to 100
    horizonLabel: string;
    targetPrice: number;
    expectedReturnPct: number;
    rationale: string;
    keyDrivers: string[];
    riskFactors: string[];
  };
  tradingPlan: {
    bias: 'BUY' | 'SELL' | 'WAIT';
    entryZone: string;
    stopLoss: number;
    takeProfit1: number;
    takeProfit2: number;
    riskReward: string;
  };
  supportLevels: number[];
  resistanceLevels: number[];
  forecastPoints: ForecastPoint[];
  newsCatalysts: NewsCatalyst[];
  groundingSources: GroundingSource[];
}

export type ChartDisplayType = 'candlestick' | 'heikin_ashi' | 'ohlc_bar' | 'area';

export interface IndicatorConfig {
  emaFast: { enabled: boolean; period: number };
  emaMid: { enabled: boolean; period: number };
  emaSlow: { enabled: boolean; period: number };
  sma: { enabled: boolean; period: number };
  bollinger: { enabled: boolean; period: number; stdDev: number };
  volume: boolean;
  rsi: { enabled: boolean; period: number; overlayOnMainChart: boolean };
  macd: { enabled: boolean; fast: number; slow: number; signal: number };
  aiForecast: boolean;
  supportResistance: boolean;
}

export type AlertConditionType =
  | 'price_above'
  | 'price_below'
  | 'pct_change_spike'
  | 'volume_spike';

export interface AlertRule {
  id: string;
  symbol: string;
  condition: AlertConditionType;
  threshold: number;
  enabled: boolean;
  createdAt: number;
  lastTriggeredAt?: number;
}

export interface TriggeredNotification {
  id: string;
  symbol: string;
  title: string;
  message: string;
  severity: 'high' | 'medium';
  price: number;
  changePercent: number;
  timestamp: number;
  read: boolean;
  source: 'rule' | 'stream_anomaly' | 'simulation';
}

export interface ScreenerStockItem {
  symbol: string;
  code: string;
  name: string;
  exchange: string;
  currency: string;
  marketType: 'IDX' | 'GLOBAL';
  sector: string;
  price: number;
  changePercent: number;
  volume: number;
  avgVolume: number;
  volumeRatio: number;
  rsi14: number | null;
  ema20: number | null;
  ema50: number | null;
  goldenCross: boolean;
  aboveEma20: boolean;
  macdHistogram: number | null;
  bbPosition: 'UPPER' | 'MIDDLE' | 'LOWER' | null;
}

export interface ScreenerPayload {
  items: ScreenerStockItem[];
  fetchedAt: number;
}

export interface FundamentalsPayload {
  symbol: string;
  name: string;
  currency: string;
  isIndex: boolean;
  sector: string | null;
  industry: string | null;
  website: string | null;
  summary: string | null;
  currentPrice: number | null;
  marketCap: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  priceToBook: number | null;
  epsTrailing: number | null;
  dividendYieldPct: number | null;
  dividendRate: number | null;
  exDividendDate: number | null; // Unix ms
  earningsDate: number | null; // Unix ms
  roePct: number | null;
  profitMarginPct: number | null;
  debtToEquity: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  analystTargetPrice: number | null;
  recommendationKey: string | null;
  fetchedAt: number;
}

export interface TradePlanOverlay {
  enabled: boolean;
  symbol: string;
  side: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  takeProfit: number;
  capital: number;
  riskPct: number;
}

export interface IndicatorPreset {
  id: string;
  name: string;
  isBuiltIn?: boolean;
  chartType: ChartDisplayType;
  indicators: IndicatorConfig;
}

export interface PaperPosition {
  id: string;
  symbol: string;
  name: string;
  currency: 'IDR' | 'USD';
  quantity: number; // shares (for IDX, multiples of 100)
  avgEntry: number;
  stopLoss?: number;
  takeProfit?: number;
  trailingStopPct?: number;
  highestPrice?: number;
  setupTag?: string;
  notes?: string;
  openedAt: number;
}

export type TradeCloseReason = 'MANUAL' | 'STOP_LOSS' | 'TAKE_PROFIT' | 'TRAILING_STOP';

export interface PaperTradeRecord {
  id: string;
  symbol: string;
  currency: 'IDR' | 'USD';
  action: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  totalValue: number;
  realizedPnl?: number;
  timestamp: number;
  closeReason?: TradeCloseReason;
  setupTag?: string;
  note?: string;
}

export interface PaperEquitySnapshot {
  timestamp: number;
  equityIDR: number;
  equityUSD: number;
}

export interface PaperPortfolioState {
  cashIDR: number;
  cashUSD: number;
  initialCashIDR: number;
  initialCashUSD: number;
  positions: PaperPosition[];
  history: PaperTradeRecord[];
  equitySnapshots?: PaperEquitySnapshot[];
}

export interface ChartDrawingLine {
  id: string;
  price: number;
  label: string;
  color: string;
  createdAt: number;
}

export interface MacroTickerItem {
  symbol: string;
  label: string;
  unit: string;
  price: number;
  changePercent: number;
}

export type BacktestStrategyId =
  | 'ema_cross'
  | 'rsi_reversion'
  | 'bollinger_reversion'
  | 'macd_cross';

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  returnPct: number;
  pnlValue: number;
  exitSignal: string;
}

export interface BacktestPoint {
  time: number;
  strategyEquity: number;
  buyHoldEquity: number;
}

export interface BacktestResult {
  strategyId: BacktestStrategyId;
  strategyName: string;
  initialCapital: number;
  finalCapital: number;
  totalReturnPct: number;
  buyHoldReturnPct: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  totalTrades: number;
  equityCurve: BacktestPoint[];
  trades: BacktestTrade[];
}

export interface IndodaxMarketPair {
  pair: string;
  label: string;
  unit: string;
  lastPrice: number;
  buyPrice: number;
  sellPrice: number;
  high: number;
  low: number;
  volIdr: number;
  chartSymbol: string;
}

export interface IndodaxOpenOrder {
  orderId: string;
  pair: string;
  type: 'buy' | 'sell';
  price: number;
  orderAmount: number;
  remainAmount: number;
  submitTime: number;
}

export interface IndodaxAccountSnapshot {
  configured: boolean;
  balances: Record<string, number>;
  openOrders: IndodaxOpenOrder[];
  markets: IndodaxMarketPair[];
  accountError?: string;
  fetchedAt: number;
}
