import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini-server';
import {
  calcATR,
  calcBollingerBands,
  calcEMA,
  calcMACD,
  calcRSI,
  detectPivotLevels,
} from '@/lib/indicators';
import type { AIAnalysisResult, Candle, GroundingSource } from '@/lib/market-types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface AnalyzeRequestBody {
  symbol: string;
  name: string;
  currency: string;
  consensusPrice: number;
  changePercent: number;
  volume: number;
  avgVolume: number;
  candles: Candle[];
}

function getErrorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return 'Terjadi kesalahan tidak terduga pada layanan AI.';
  }
}

function isTransientOrTimeoutError(err: unknown): boolean {
  const text = getErrorText(err).toUpperCase();
  return (
    text.includes('503') ||
    text.includes('UNAVAILABLE') ||
    text.includes('HIGH DEMAND') ||
    text.includes('OVERLOADED') ||
    text.includes('TIMEOUT') ||
    text.includes('ABORT') ||
    text.includes('500') ||
    text.includes('INTERNAL')
  );
}

function parseFriendlyAIError(err: unknown): { status: number; message: string } {
  const raw = getErrorText(err);
  let extracted = raw;

  try {
    const parsed = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      extracted = parsed.error.message;
    }
  } catch {
    // Keep raw message if not JSON
  }

  const upper = raw.toUpperCase();

  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: extracted };
  }

  if (
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      status: 403,
      message:
        'API key Gemini tidak valid atau ditolak. Periksa pengaturan kunci di panel Settings > Secrets.',
    };
  }

  if (upper.includes('429') || upper.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Batas permintaan AI sementara tercapai (429). Silakan tunggu beberapa saat lalu coba lagi.',
    };
  }

  if (
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return {
      status: 503,
      message:
        'Model AI sedang mengalami trafik sangat tinggi (503). Silakan klik Coba Lagi beberapa saat lagi.',
    };
  }

  if (upper.includes('TIMEOUT') || upper.includes('ABORT')) {
    return {
      status: 504,
      message:
        'Permintaan ke server AI melebihi batas waktu. Silakan klik Coba Lagi.',
    };
  }

  return { status: 500, message: extracted || 'Gagal menjalankan analisis AI.' };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AnalyzeRequestBody;
    if (!body?.symbol || !Array.isArray(body?.candles) || body.candles.length < 15) {
      return NextResponse.json(
        { error: 'Data historis minimal 15 candle diperlukan untuk analisis AI.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const candles = body.candles.slice(-120);
    const lastClose = body.consensusPrice || candles[candles.length - 1].close;

    // Quantitative feature extraction on server
    const ema20 = calcEMA(candles, 20);
    const ema50 = calcEMA(candles, 50);
    const rsi14 = calcRSI(candles, 14);
    const macd = calcMACD(candles, 12, 26, 9);
    const bb = calcBollingerBands(candles, 20, 2);
    const atr = calcATR(candles, 14);
    const pivots = detectPivotLevels(candles);

    const latestEma20 = ema20[ema20.length - 1]?.value ?? lastClose;
    const latestEma50 = ema50[ema50.length - 1]?.value ?? lastClose;
    const latestRsi = rsi14[rsi14.length - 1]?.value ?? 50;
    const latestMacd = macd[macd.length - 1];
    const latestBB = bb[bb.length - 1];

    const ret7 =
      candles.length >= 8
        ? ((lastClose - candles[candles.length - 8].close) /
            candles[candles.length - 8].close) *
          100
        : 0;
    const ret30 =
      candles.length >= 31
        ? ((lastClose - candles[candles.length - 31].close) /
            candles[candles.length - 31].close) *
          100
        : 0;

    // Stage 1: Real-time web & news sentiment grounding using Google Search
    let groundedBrief = '';
    const groundingSources: GroundingSource[] = [];

    const searchPrompt = `Cari berita pasar terbaru, laporan keuangan, katalis korporasi, opini analis, dan sentimen pasar terkini untuk saham ${body.symbol} (${body.name}). Ringkas secara faktual dalam bahasa Indonesia (maksimal 220 kata) termasuk sentimen positif maupun risiko negatifnya.`;

    const runSearchGrounding = async (model: string, useThinkingLow: boolean) => {
      return ai.models.generateContent({
        model,
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          abortSignal: AbortSignal.timeout(14_000),
          ...(useThinkingLow
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
    };

    try {
      let searchRes;
      try {
        searchRes = await runSearchGrounding('gemini-4-hydrogen', true);
      } catch (firstErr) {
        if (isTransientOrTimeoutError(firstErr)) {
          searchRes = await runSearchGrounding('gemini-3.1-flash-lite', false);
        } else {
          throw firstErr;
        }
      }

      groundedBrief = searchRes.text ?? '';
      const chunks =
        searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      for (const chunk of chunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (uri && title && !seenUris.has(uri)) {
          seenUris.add(uri);
          groundingSources.push({ title, uri });
        }
      }
    } catch {
      groundedBrief =
        'Data berita web tidak tersedia pada permintaan ini; fokus pada struktur teknikal dan dinamika pasar.';
    }

    // Stage 2: Structured Quantitative + Sentiment Synthesis
    const technicalSummary = {
      symbol: body.symbol,
      name: body.name,
      currency: body.currency,
      currentPrice: lastClose,
      dailyChangePct: body.changePercent,
      return7PeriodsPct: Number(ret7.toFixed(2)),
      return30PeriodsPct: Number(ret30.toFixed(2)),
      volumeRatioVsAvg:
        body.avgVolume > 0 ? Number((body.volume / body.avgVolume).toFixed(2)) : 1,
      ema20: latestEma20,
      ema50: latestEma50,
      rsi14: latestRsi,
      macdLine: latestMacd?.macd ?? 0,
      macdSignal: latestMacd?.signal ?? 0,
      macdHistogram: latestMacd?.histogram ?? 0,
      bollingerUpper: latestBB?.upper ?? lastClose * 1.03,
      bollingerLower: latestBB?.lower ?? lastClose * 0.97,
      atr14: Number(atr.toFixed(4)),
      detectedSupports: pivots.supports,
      detectedResistances: pivots.resistances,
      recentCandlesClose: candles.slice(-15).map((c) => c.close),
    };

    const prompt = `Anda adalah analis kuantitatif dan ahli strategi ekuitas institusional.
Analisa saham ${body.symbol} (${body.name}) berdasarkan data teknikal multi-provider dan ringkasan sentimen berita terkini berikut.

DATA TEKNIKAL TERHITUNG:
${JSON.stringify(technicalSummary, null, 2)}

RINGKASAN BERITA & SENTIMEN TERKINI (GOOGLE SEARCH):
${groundedBrief}

INSTRUKSI:
1. Hitung skor sentimen pasar (-100 sampai +100) beserta 4 sub-faktornya (Sentimen Berita, Momentum Teknikal, Aliran Volume/Institusi, Risiko Makro).
2. Prediksi tren jangka pendek-menengah (7 periode ke depan) dengan arah UPTREND / DOWNTREND / SIDEWAYS, tingkat keyakinan (0-100), target harga realistis berbasis ATR dan support/resistance, serta 7 titik proyeksi (offsetDays: 1..7) berisi base, upper, lower yang konsisten secara matematis terhadap harga saat ini (${lastClose}) dan volatilitas ATR (${technicalSummary.atr14}).
3. Berikan rencana trading profesional (bias BUY/SELL/WAIT, entryZone, stopLoss, takeProfit1, takeProfit2, riskReward) dan level support/resistance utama.
4. Seluruh narasi dan label wajib menggunakan bahasa Indonesia yang lugas, profesional, dan berbasis data.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        sentiment: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER },
            label: {
              type: Type.STRING,
              enum: [
                'Sangat Bullish',
                'Bullish',
                'Netral',
                'Bearish',
                'Sangat Bearish',
              ],
            },
            summary: { type: Type.STRING },
            factors: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  score: { type: Type.NUMBER },
                  bias: { type: Type.STRING },
                },
                required: ['name', 'score', 'bias'],
              },
            },
          },
          required: ['score', 'label', 'summary', 'factors'],
        },
        trendPrediction: {
          type: Type.OBJECT,
          properties: {
            direction: {
              type: Type.STRING,
              enum: ['UPTREND', 'DOWNTREND', 'SIDEWAYS'],
            },
            confidence: { type: Type.NUMBER },
            horizonLabel: { type: Type.STRING },
            targetPrice: { type: Type.NUMBER },
            expectedReturnPct: { type: Type.NUMBER },
            rationale: { type: Type.STRING },
            keyDrivers: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            riskFactors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'direction',
            'confidence',
            'horizonLabel',
            'targetPrice',
            'expectedReturnPct',
            'rationale',
            'keyDrivers',
            'riskFactors',
          ],
        },
        tradingPlan: {
          type: Type.OBJECT,
          properties: {
            bias: { type: Type.STRING, enum: ['BUY', 'SELL', 'WAIT'] },
            entryZone: { type: Type.STRING },
            stopLoss: { type: Type.NUMBER },
            takeProfit1: { type: Type.NUMBER },
            takeProfit2: { type: Type.NUMBER },
            riskReward: { type: Type.STRING },
          },
          required: [
            'bias',
            'entryZone',
            'stopLoss',
            'takeProfit1',
            'takeProfit2',
            'riskReward',
          ],
        },
        supportLevels: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
        },
        resistanceLevels: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
        },
        forecastPoints: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              offsetDays: { type: Type.INTEGER },
              base: { type: Type.NUMBER },
              upper: { type: Type.NUMBER },
              lower: { type: Type.NUMBER },
            },
            required: ['offsetDays', 'base', 'upper', 'lower'],
          },
        },
        newsCatalysts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              impact: {
                type: Type.STRING,
                enum: ['Positif', 'Negatif', 'Netral'],
              },
              source: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: ['title', 'impact', 'source', 'summary'],
          },
        },
      },
      required: [
        'sentiment',
        'trendPrediction',
        'tradingPlan',
        'supportLevels',
        'resistanceLevels',
        'forecastPoints',
        'newsCatalysts',
      ],
    };

    const runSynthesis = async (model: string, thinkingLevel?: ThinkingLevel) => {
      return ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          abortSignal: AbortSignal.timeout(24_000),
          ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
    };

    const attempts: Array<{ model: string; thinking?: ThinkingLevel; delayMs: number }> = [
      { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.MEDIUM, delayMs: 0 },
      { model: 'gemini-3.1-flash-lite', thinking: undefined, delayMs: 400 },
      { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 900 },
    ];

    let analysisRes = null;
    let lastErr: unknown = null;

    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await sleep(attempt.delayMs);
      }
      try {
        analysisRes = await runSynthesis(attempt.model, attempt.thinking);
        break;
      } catch (err) {
        lastErr = err;
        if (!isTransientOrTimeoutError(err)) {
          throw err;
        }
      }
    }

    if (!analysisRes) {
      throw lastErr ?? new Error('Model AI tidak merespons.');
    }

    const jsonText = analysisRes.text;
    if (!jsonText) {
      throw new Error('Model AI tidak mengembalikan output analisis.');
    }

    const parsed = JSON.parse(jsonText);

    const payload: AIAnalysisResult = {
      symbol: body.symbol,
      generatedAt: Date.now(),
      sentiment: parsed.sentiment,
      trendPrediction: parsed.trendPrediction,
      tradingPlan: parsed.tradingPlan,
      supportLevels:
        Array.isArray(parsed.supportLevels) && parsed.supportLevels.length > 0
          ? parsed.supportLevels
          : pivots.supports,
      resistanceLevels:
        Array.isArray(parsed.resistanceLevels) && parsed.resistanceLevels.length > 0
          ? parsed.resistanceLevels
          : pivots.resistances,
      forecastPoints: Array.isArray(parsed.forecastPoints)
        ? parsed.forecastPoints
        : [],
      newsCatalysts: Array.isArray(parsed.newsCatalysts)
        ? parsed.newsCatalysts
        : [],
      groundingSources: groundingSources.slice(0, 6),
    };

    return NextResponse.json(payload);
  } catch (err) {
    const { status, message } = parseFriendlyAIError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
