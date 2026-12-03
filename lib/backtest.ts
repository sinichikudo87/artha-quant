import type {
  BacktestPoint,
  BacktestResult,
  BacktestStrategyId,
  BacktestTrade,
  Candle,
} from './market-types';
import {
  calcBollingerBands,
  calcEMA,
  calcMACD,
  calcRSI,
} from './indicators';

const STRATEGY_NAMES: Record<BacktestStrategyId, string> = {
  ema_cross: 'EMA 20 / 50 Golden Cross',
  rsi_reversion: 'RSI(14) Oversold Bounce',
  bollinger_reversion: 'Bollinger Band Reversal',
  macd_cross: 'MACD Signal Crossover',
};

export function runTechnicalBacktest(
  candles: Candle[],
  strategyId: BacktestStrategyId,
  initialCapital = 100_000_000,
  feePct = 0.15
): BacktestResult | null {
  if (candles.length < 30 || initialCapital <= 0) return null;

  const ema20Map = new Map(calcEMA(candles, 20).map((p) => [p.time, p.value]));
  const ema50Map = new Map(calcEMA(candles, 50).map((p) => [p.time, p.value]));
  const rsiMap = new Map(calcRSI(candles, 14).map((p) => [p.time, p.value]));
  const bbMap = new Map(calcBollingerBands(candles, 20, 2).map((b) => [b.time, b]));
  const macdMap = new Map(calcMACD(candles, 12, 26, 9).map((m) => [m.time, m]));

  const feeRate = Math.max(0, feePct) / 100;
  let cash = initialCapital;
  let shares = 0;
  let openEntryPrice = 0;
  let openEntryTime = 0;
  let openCostBasis = 0;

  const firstClose = candles[0].close;
  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestPoint[] = [];

  let peakEquity = initialCapital;
  let maxDrawdownPct = 0;

  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1];
    const curr = candles[i];

    let buySignal = false;
    let sellSignal = false;
    let exitLabel = 'Signal Exit';

    if (strategyId === 'ema_cross') {
      const p20 = ema20Map.get(prev.time);
      const p50 = ema50Map.get(prev.time);
      const c20 = ema20Map.get(curr.time);
      const c50 = ema50Map.get(curr.time);
      if (p20 !== undefined && p50 !== undefined && c20 !== undefined && c50 !== undefined) {
        if (p20 <= p50 && c20 > c50) buySignal = true;
        if (p20 >= p50 && c20 < c50) {
          sellSignal = true;
          exitLabel = 'Death Cross';
        }
      }
    } else if (strategyId === 'rsi_reversion') {
      const rPrev = rsiMap.get(prev.time);
      const rCurr = rsiMap.get(curr.time);
      if (rPrev !== undefined && rCurr !== undefined) {
        if (rPrev <= 35 && rCurr > 35) buySignal = true;
        if (rCurr >= 68) {
          sellSignal = true;
          exitLabel = 'RSI >= 68';
        }
      }
    } else if (strategyId === 'bollinger_reversion') {
      const bb = bbMap.get(curr.time);
      if (bb) {
        if (curr.close <= bb.lower) buySignal = true;
        if (curr.close >= bb.upper) {
          sellSignal = true;
          exitLabel = 'Upper Band';
        }
      }
    } else if (strategyId === 'macd_cross') {
      const mPrev = macdMap.get(prev.time);
      const mCurr = macdMap.get(curr.time);
      if (mPrev && mCurr) {
        if (mPrev.macd <= mPrev.signal && mCurr.macd > mCurr.signal) buySignal = true;
        if (mPrev.macd >= mPrev.signal && mCurr.macd < mCurr.signal) {
          sellSignal = true;
          exitLabel = 'MACD Cross Down';
        }
      }
    }

    if (shares === 0 && buySignal && curr.close > 0) {
      const investable = cash / (1 + feeRate);
      shares = investable / curr.close;
      openCostBasis = cash;
      openEntryPrice = curr.close;
      openEntryTime = curr.time;
      cash = 0;
    } else if (shares > 0 && sellSignal) {
      const proceeds = shares * curr.close * (1 - feeRate);
      const pnlValue = proceeds - openCostBasis;
      const returnPct = openCostBasis > 0 ? (pnlValue / openCostBasis) * 100 : 0;
      trades.push({
        entryTime: openEntryTime,
        exitTime: curr.time,
        entryPrice: openEntryPrice,
        exitPrice: curr.close,
        returnPct: Number(returnPct.toFixed(2)),
        pnlValue: Number(pnlValue.toFixed(2)),
        exitSignal: exitLabel,
      });
      cash = proceeds;
      shares = 0;
      openCostBasis = 0;
    }

    const currentEquity = shares > 0 ? shares * curr.close : cash;
    if (currentEquity > peakEquity) peakEquity = currentEquity;
    const ddPct = peakEquity > 0 ? ((peakEquity - currentEquity) / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;

    const buyHoldEquity = firstClose > 0 ? initialCapital * (curr.close / firstClose) : initialCapital;
    equityCurve.push({
      time: curr.time,
      strategyEquity: Number(currentEquity.toFixed(2)),
      buyHoldEquity: Number(buyHoldEquity.toFixed(2)),
    });
  }

  // Close open mark-to-market position at final bar for clear summary reporting
  const lastCandle = candles[candles.length - 1];
  if (shares > 0) {
    const proceeds = shares * lastCandle.close * (1 - feeRate);
    const pnlValue = proceeds - openCostBasis;
    const returnPct = openCostBasis > 0 ? (pnlValue / openCostBasis) * 100 : 0;
    trades.push({
      entryTime: openEntryTime,
      exitTime: lastCandle.time,
      entryPrice: openEntryPrice,
      exitPrice: lastCandle.close,
      returnPct: Number(returnPct.toFixed(2)),
      pnlValue: Number(pnlValue.toFixed(2)),
      exitSignal: 'Mark-to-Market',
    });
    cash = proceeds;
  }

  const finalCapital = cash;
  const totalReturnPct = ((finalCapital - initialCapital) / initialCapital) * 100;
  const buyHoldReturnPct =
    firstClose > 0 ? ((lastCandle.close - firstClose) / firstClose) * 100 : 0;

  const winning = trades.filter((t) => t.pnlValue > 0);
  const losing = trades.filter((t) => t.pnlValue < 0);
  const grossProfit = winning.reduce((sum, t) => sum + t.pnlValue, 0);
  const grossLoss = Math.abs(losing.reduce((sum, t) => sum + t.pnlValue, 0));

  const winRatePct = trades.length > 0 ? (winning.length / trades.length) * 100 : 0;
  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;

  return {
    strategyId,
    strategyName: STRATEGY_NAMES[strategyId],
    initialCapital,
    finalCapital: Number(finalCapital.toFixed(2)),
    totalReturnPct: Number(totalReturnPct.toFixed(2)),
    buyHoldReturnPct: Number(buyHoldReturnPct.toFixed(2)),
    winRatePct: Number(winRatePct.toFixed(1)),
    profitFactor: Number(profitFactor.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    totalTrades: trades.length,
    equityCurve,
    trades: [...trades].reverse(),
  };
}
