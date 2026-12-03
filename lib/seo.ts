export function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return 'http://localhost:3000';
  return raw.startsWith('http://') || raw.startsWith('https://')
    ? raw.replace(/\/+$/, '')
    : `https://${raw.replace(/\/+$/, '')}`;
}

export const SEO_CONFIG = {
  siteName: 'Wita horee',
  title: 'Wita horee — Analisa Saham & Prediksi AI',
  description:
    'Analisa saham IDX dan global real-time dengan grafik interaktif, backtest strategi, paper trading, dan prediksi AI di Wita horee.',
  keywords: [
    'analisa saham',
    'saham IDX',
    'IHSG',
    'grafik saham interaktif',
    'screener saham',
    'prediksi saham AI',
    'sentimen pasar',
    'paper trading',
    'backtest strategi',
    'indikator teknikal',
    'Wita horee',
  ],
} as const;
