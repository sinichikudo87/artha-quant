import { ImageResponse } from 'next/og';

export const alt = 'Wita horee — Analisa Saham & Prediksi AI';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  const bars = [
    { h: 72, up: true },
    { h: 58, up: false },
    { h: 94, up: true },
    { h: 112, up: true },
    { h: 86, up: false },
    { h: 132, up: true },
    { h: 148, up: true },
    { h: 124, up: false },
    { h: 168, up: true },
    { h: 196, up: true },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#090D14',
          color: '#F8FAFC',
          padding: '56px 64px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '10px',
                backgroundColor: '#0284C7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '24px',
                fontWeight: 700,
                color: '#FFFFFF',
              }}
            >
              W
            </div>
            <span
              style={{
                fontSize: '28px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
              }}
            >
              Wita horee
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #1E293B',
              backgroundColor: '#0F172A',
              color: '#38BDF8',
              fontSize: '18px',
              fontWeight: 600,
            }}
          >
            IDX &amp; Pasar Global Real-Time
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '48px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              maxWidth: '660px',
              gap: '18px',
            }}
          >
            <div
              style={{
                fontSize: '52px',
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
              }}
            >
              Terminal Analisa Saham, Grafik Pro &amp; Prediksi AI
            </div>
            <div
              style={{
                fontSize: '23px',
                lineHeight: 1.45,
                color: '#94A3B8',
              }}
            >
              Konsensus multi-provider gratis, backtest strategi teknikal, paper
              trading otomatis, dan riset sentimen pasar.
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: '12px',
              padding: '24px',
              borderRadius: '14px',
              border: '1px solid #1E293B',
              backgroundColor: '#0B101B',
            }}
          >
            {bars.map((b, i) => (
              <div
                key={i}
                style={{
                  width: '18px',
                  height: `${b.h}px`,
                  borderRadius: '4px',
                  backgroundColor: b.up ? '#10B981' : '#EF4444',
                }}
              />
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '28px',
            borderTop: '1px solid #1E293B',
            paddingTop: '20px',
            fontSize: '18px',
            color: '#94A3B8',
          }}
        >
          <span>Grafik Interaktif</span>
          <span>Screener IDX</span>
          <span>Backtester Historis</span>
          <span>Paper Trading</span>
          <span>Makro Global</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
