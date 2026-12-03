'use client';

import Swal from 'sweetalert2';
import type { AIAnalysisResult } from './market-types';
import { formatPrice, formatTimeShort } from './formatters';

function escapeHtml(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSwalTheme(isDark: boolean) {
  return {
    background: isDark ? '#0B101B' : '#FFFFFF',
    color: isDark ? '#F1F5F9' : '#0F172A',
    confirmButtonColor: '#0284C7',
    cancelButtonColor: isDark ? '#334155' : '#475569',
  };
}

export function showAIUnavailableSwal(message: string, isDark: boolean) {
  const theme = getSwalTheme(isDark);
  return Swal.fire({
    icon: 'info',
    title: 'Data Pasar Belum Siap',
    text: message,
    confirmButtonText: 'Mengerti',
    ...theme,
  });
}

export function showAILoadingSwal(
  symbol: string,
  isDark: boolean,
  onCancel?: () => void
) {
  const theme = getSwalTheme(isDark);
  const subTextColor = isDark ? '#94A3B8' : '#475569';

  void Swal.fire({
    title: `Menganalisa ${symbol}`,
    html: `<p style="font-size:13px;line-height:1.5;color:${subTextColor};margin:0;">Menggabungkan indikator teknikal multi-provider dan sentimen berita pasar terkini dengan pemrosesan AI...</p>`,
    allowOutsideClick: false,
    allowEscapeKey: true,
    showConfirmButton: false,
    showCancelButton: true,
    cancelButtonText: 'Batalkan',
    ...theme,
    didOpen: () => {
      Swal.showLoading();
    },
  }).then((res) => {
    if (res.dismiss === Swal.DismissReason.cancel || res.dismiss === Swal.DismissReason.esc) {
      onCancel?.();
    }
  });
}

export async function showAIErrorSwal(
  message: string,
  isDark: boolean,
  onRetry?: () => void
) {
  const theme = getSwalTheme(isDark);
  const res = await Swal.fire({
    icon: 'error',
    title: 'Analisis AI Gagal',
    text: message,
    showCancelButton: Boolean(onRetry),
    confirmButtonText: onRetry ? 'Coba Lagi' : 'Tutup',
    cancelButtonText: 'Tutup',
    ...theme,
  });
  if (res.isConfirmed && onRetry) {
    onRetry();
  }
}

export function showAIResultSwal(
  analysis: AIAnalysisResult,
  currency: string,
  currentPrice: number,
  isDark: boolean
) {
  const theme = getSwalTheme(isDark);
  const { sentiment, trendPrediction, tradingPlan, newsCatalysts } = analysis;

  const borderColor = isDark ? 'rgba(30,41,59,0.9)' : '#E2E8F0';
  const surfaceBg = isDark ? '#0F172A' : '#F8FAFC';
  const mutedColor = isDark ? '#94A3B8' : '#64748B';
  const textColor = isDark ? '#F1F5F9' : '#0F172A';

  const trendColor =
    trendPrediction.direction === 'UPTREND'
      ? isDark
        ? '#34D399'
        : '#059669'
      : trendPrediction.direction === 'DOWNTREND'
        ? isDark
          ? '#FB7185'
          : '#E11D48'
        : isDark
          ? '#FBBF24'
          : '#D97706';

  const sentimentColor =
    sentiment.score >= 15
      ? isDark
        ? '#34D399'
        : '#059669'
      : sentiment.score <= -15
        ? isDark
          ? '#FB7185'
          : '#E11D48'
        : isDark
          ? '#FBBF24'
          : '#D97706';

  const biasColor =
    tradingPlan.bias === 'BUY'
      ? isDark
        ? '#34D399'
        : '#059669'
      : tradingPlan.bias === 'SELL'
        ? isDark
          ? '#FB7185'
          : '#E11D48'
        : isDark
          ? '#FBBF24'
          : '#D97706';

  const expectedReturnText = `${
    trendPrediction.expectedReturnPct >= 0 ? '+' : ''
  }${trendPrediction.expectedReturnPct.toFixed(2)}%`;

  const sentimentScoreText = `${
    sentiment.score > 0 ? '+' : ''
  }${sentiment.score}`;

  const driversHtml = trendPrediction.keyDrivers
    .slice(0, 3)
    .map(
      (d) =>
        `<li style="margin-bottom:4px;"><span style="color:#10B981;font-family:monospace;font-weight:700;">+</span> ${escapeHtml(
          d
        )}</li>`
    )
    .join('');

  const risksHtml = trendPrediction.riskFactors
    .slice(0, 2)
    .map(
      (r) =>
        `<li style="margin-bottom:4px;"><span style="color:#F43F5E;font-family:monospace;font-weight:700;">-</span> ${escapeHtml(
          r
        )}</li>`
    )
    .join('');

  const newsHtml = newsCatalysts
    .slice(0, 2)
    .map(
      (n) =>
        `<div style="padding-top:6px;margin-top:6px;border-top:1px solid ${borderColor};">
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;color:${mutedColor};">
            <span>${escapeHtml(n.source)}</span>
            <span>Dampak ${escapeHtml(n.impact)}</span>
          </div>
          <div style="font-size:12px;font-weight:600;color:${textColor};margin-top:2px;">${escapeHtml(
          n.title
        )}</div>
        </div>`
    )
    .join('');

  const supportText =
    analysis.supportLevels.length > 0
      ? analysis.supportLevels
          .slice(0, 2)
          .map((s) => formatPrice(s, currency))
          .join(' · ')
      : '—';

  const resistanceText =
    analysis.resistanceLevels.length > 0
      ? analysis.resistanceLevels
          .slice(0, 2)
          .map((r) => formatPrice(r, currency))
          .join(' · ')
      : '—';

  const html = `
    <div style="text-align:left;font-size:12px;color:${textColor};line-height:1.5;">
      <div style="font-size:11px;color:${mutedColor};margin-bottom:10px;">
        Diperbarui ${escapeHtml(formatTimeShort(analysis.generatedAt))} · ${escapeHtml(
    trendPrediction.horizonLabel
  )} · Acuan <strong style="font-family:monospace;font-variant-numeric:tabular-nums;color:${textColor};">${escapeHtml(
    formatPrice(currentPrice, currency)
  )}</strong>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-bottom:10px;">
        <div style="padding:9px 11px;border:1px solid ${borderColor};border-radius:10px;background:${surfaceBg};">
          <div style="font-size:11px;color:${mutedColor};">Proyeksi Tren &amp; Keyakinan</div>
          <div style="margin-top:3px;display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
            <strong style="font-size:15px;color:${trendColor};">${escapeHtml(
    trendPrediction.direction
  )}</strong>
            <span style="font-family:monospace;font-variant-numeric:tabular-nums;font-weight:700;">${escapeHtml(
    trendPrediction.confidence
  )}%</span>
          </div>
          <div style="margin-top:3px;font-size:11px;font-family:monospace;font-variant-numeric:tabular-nums;color:${mutedColor};">
            Target: <strong style="color:${textColor};">${escapeHtml(
    formatPrice(trendPrediction.targetPrice, currency)
  )}</strong> (${escapeHtml(expectedReturnText)})
          </div>
        </div>

        <div style="padding:9px 11px;border:1px solid ${borderColor};border-radius:10px;background:${surfaceBg};">
          <div style="font-size:11px;color:${mutedColor};">Indeks Sentimen Pasar</div>
          <div style="margin-top:3px;display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
            <strong style="font-size:14px;color:${textColor};">${escapeHtml(
    sentiment.label
  )}</strong>
            <span style="font-family:monospace;font-variant-numeric:tabular-nums;font-weight:700;color:${sentimentColor};">${escapeHtml(
    sentimentScoreText
  )}</span>
          </div>
          <div style="margin-top:3px;font-size:11px;font-family:monospace;font-variant-numeric:tabular-nums;color:${mutedColor};">
            Bias: <strong style="color:${biasColor};">${escapeHtml(
    tradingPlan.bias
  )}</strong> · R:R ${escapeHtml(tradingPlan.riskReward)}
          </div>
        </div>
      </div>

      <div style="padding:9px 11px;border:1px solid ${borderColor};border-radius:10px;background:${surfaceBg};margin-bottom:10px;">
        <div style="font-size:11px;font-weight:600;color:${mutedColor};margin-bottom:5px;">Rencana Eksekusi &amp; Level Kunci</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:6px;font-size:11.5px;font-family:monospace;font-variant-numeric:tabular-nums;">
          <div><span style="font-family:sans-serif;font-size:11px;color:${mutedColor};">Entry:</span> <strong>${escapeHtml(
    tradingPlan.entryZone
  )}</strong></div>
          <div><span style="font-family:sans-serif;font-size:11px;color:${mutedColor};">Stop Loss:</span> <strong style="color:#F43F5E;">${escapeHtml(
    formatPrice(tradingPlan.stopLoss, currency)
  )}</strong></div>
          <div><span style="font-family:sans-serif;font-size:11px;color:${mutedColor};">TP 1:</span> <strong style="color:#10B981;">${escapeHtml(
    formatPrice(tradingPlan.takeProfit1, currency)
  )}</strong></div>
          <div><span style="font-family:sans-serif;font-size:11px;color:${mutedColor};">TP 2:</span> <strong style="color:#10B981;">${escapeHtml(
    formatPrice(tradingPlan.takeProfit2, currency)
  )}</strong></div>
          <div><span style="font-family:sans-serif;font-size:11px;color:${mutedColor};">Support:</span> <span>${escapeHtml(
    supportText
  )}</span></div>
          <div><span style="font-family:sans-serif;font-size:11px;color:${mutedColor};">Resistance:</span> <span>${escapeHtml(
    resistanceText
  )}</span></div>
        </div>
      </div>

      <div style="margin-bottom:10px;">
        <div style="font-size:12px;font-weight:600;margin-bottom:3px;">Ringkasan Proyeksi AI</div>
        <p style="margin:0;font-size:12px;color:${mutedColor};">${escapeHtml(
    trendPrediction.rationale
  )}</p>
      </div>

      <div style="margin-bottom:10px;">
        <div style="font-size:12px;font-weight:600;margin-bottom:3px;">Ringkasan Sentimen</div>
        <p style="margin:0;font-size:12px;color:${mutedColor};">${escapeHtml(
    sentiment.summary
  )}</p>
      </div>

      ${
        driversHtml || risksHtml
          ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:8px;font-size:11.5px;color:${mutedColor};">
              <div>
                <div style="font-weight:600;color:${textColor};margin-bottom:4px;">Pendorong Utama</div>
                <ul style="list-style:none;padding:0;margin:0;">${driversHtml}</ul>
              </div>
              <div>
                <div style="font-weight:600;color:${textColor};margin-bottom:4px;">Risiko Pasar</div>
                <ul style="list-style:none;padding:0;margin:0;">${risksHtml}</ul>
              </div>
            </div>`
          : ''
      }

      ${
        newsHtml
          ? `<div style="margin-top:8px;">
              <div style="font-size:12px;font-weight:600;">Katalis Berita Terkini</div>
              ${newsHtml}
            </div>`
          : ''
      }
    </div>
  `;

  return Swal.fire({
    title: `Hasil Analisa AI — ${analysis.symbol}`,
    html,
    width: 'min(680px, 94vw)',
    showCancelButton: true,
    confirmButtonText: 'Buka Panel Sentimen & AI',
    cancelButtonText: 'Tutup',
    ...theme,
  });
}
