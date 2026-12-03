import type { Candle } from './market-types';

export interface LinePoint {
  time: number;
  value: number;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export interface MACDPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export function toHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const result: Candle[] = [];

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const prev = result[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);

    result.push({
      time: c.time,
      open: Number(haOpen.toFixed(4)),
      high: Number(haHigh.toFixed(4)),
      low: Number(haLow.toFixed(4)),
      close: Number(haClose.toFixed(4)),
      volume: c.volume,
    });
  }
  return result;
}

export function calcSMA(candles: Candle[], period: number): LinePoint[] {
  if (period <= 0 || candles.length < period) return [];
  const out: LinePoint[] = [];
  let sum = 0;

  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      out.push({
        time: candles[i].time,
        value: Number((sum / period).toFixed(4)),
      });
    }
  }
  return out;
}

export function calcEMA(candles: Candle[], period: number): LinePoint[] {
  if (period <= 0 || candles.length < period) return [];
  const k = 2 / (period + 1);
  const out: LinePoint[] = [];

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  out.push({ time: candles[period - 1].time, value: Number(ema.toFixed(4)) });

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    out.push({
      time: candles[i].time,
      value: Number(ema.toFixed(4)),
    });
  }
  return out;
}

export function calcBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMultiplier = 2
): BollingerPoint[] {
  if (period <= 1 || candles.length < period) return [];
  const out: BollingerPoint[] = [];

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const mean = sum / period;

    let sqDiff = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sqDiff += diff * diff;
    }
    const std = Math.sqrt(sqDiff / period);

    out.push({
      time: candles[i].time,
      upper: Number((mean + stdDevMultiplier * std).toFixed(4)),
      middle: Number(mean.toFixed(4)),
      lower: Number((mean - stdDevMultiplier * std).toFixed(4)),
    });
  }
  return out;
}

export function calcRSI(candles: Candle[], period = 14): LinePoint[] {
  if (period <= 0 || candles.length <= period) return [];
  const out: LinePoint[] = [];

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    if (delta >= 0) gains += delta;
    else losses -= delta;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  const firstRS = avgLoss === 0 ? 100 : avgGain / avgLoss;
  out.push({
    time: candles[period].time,
    value: Number((avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRS)).toFixed(2)),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);

    out.push({
      time: candles[i].time,
      value: Number(rsi.toFixed(2)),
    });
  }

  return out;
}

export function calcMACD(
  candles: Candle[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MACDPoint[] {
  const fastEMA = calcEMA(candles, fastPeriod);
  const slowEMA = calcEMA(candles, slowPeriod);

  if (fastEMA.length === 0 || slowEMA.length === 0) return [];

  const fastMap = new Map<number, number>(fastEMA.map((p) => [p.time, p.value]));
  const macdLine: LinePoint[] = [];

  for (const s of slowEMA) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({
        time: s.time,
        value: Number((f - s.value).toFixed(4)),
      });
    }
  }

  if (macdLine.length < signalPeriod) return [];

  const k = 2 / (signalPeriod + 1);
  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) {
    sum += macdLine[i].value;
  }
  let signal = sum / signalPeriod;

  const out: MACDPoint[] = [
    {
      time: macdLine[signalPeriod - 1].time,
      macd: macdLine[signalPeriod - 1].value,
      signal: Number(signal.toFixed(4)),
      histogram: Number((macdLine[signalPeriod - 1].value - signal).toFixed(4)),
    },
  ];

  for (let i = signalPeriod; i < macdLine.length; i++) {
    signal = macdLine[i].value * k + signal * (1 - k);
    out.push({
      time: macdLine[i].time,
      macd: macdLine[i].value,
      signal: Number(signal.toFixed(4)),
      histogram: Number((macdLine[i].value - signal).toFixed(4)),
    });
  }

  return out;
}

export function calcATR(candles: Candle[], period = 14): number {
  if (candles.length <= period) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

export function detectPivotLevels(candles: Candle[]): {
  supports: number[];
  resistances: number[];
} {
  if (candles.length < 15) return { supports: [], resistances: [] };
  const lastPrice = candles[candles.length - 1].close;
  const windowSize = 5;
  const highs: number[] = [];
  const lows: number[] = [];

  for (let i = windowSize; i < candles.length - windowSize; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - windowSize; j <= i + windowSize; j++) {
      if (candles[j].high > candles[i].high) isHigh = false;
      if (candles[j].low < candles[i].low) isLow = false;
    }
    if (isHigh) highs.push(candles[i].high);
    if (isLow) lows.push(candles[i].low);
  }

  const cluster = (levels: number[]) => {
    const sorted = [...levels].sort((a, b) => a - b);
    const merged: number[] = [];
    for (const lvl of sorted) {
      const existing = merged.find((m) => Math.abs(m - lvl) / lvl < 0.015);
      if (!existing) merged.push(Number(lvl.toFixed(2)));
    }
    return merged;
  };

  const supports = cluster(lows.filter((l) => l < lastPrice)).slice(-3);
  const resistances = cluster(highs.filter((h) => h > lastPrice)).slice(0, 3);

  return { supports, resistances };
}
