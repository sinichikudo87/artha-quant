export function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return 'http://localhost:3000';
  return raw.startsWith('http://') || raw.startsWith('https://')
    ? raw.replace(/\/+$/, '')
    : `https://${raw.replace(/\/+$/, '')}`;
}

export const SEO_CONFIG = {
  siteName: 'Wita Trade',
  title: 'Wita Trade — Analisa Saham & Prediksi AI',
  description:
    'Analisa saham IDX dan global real-time dengan grafik interaktif, backtest strategi, paper trading, dan prediksi AI di Wita Trade.',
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
    'Wita Trade',
  ],
} as const;
