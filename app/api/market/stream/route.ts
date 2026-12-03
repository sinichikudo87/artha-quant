import { NextRequest } from 'next/server';
import { fetchBatchWatchlistQuotes } from '@/lib/providers';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('symbols') || 'BBCA.JK,NVDA,AAPL,TSLA';
  const symbols = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let ticking = false;

      const sendEvent = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      const pushTick = async () => {
        if (closed || ticking) return;
        ticking = true;
        try {
          const quotes = await fetchBatchWatchlistQuotes(symbols);
          sendEvent('quotes', { quotes, timestamp: Date.now() });
        } catch (err) {
          sendEvent('error', {
            message: err instanceof Error ? err.message : 'Stream poll error',
          });
        } finally {
          ticking = false;
        }
      };

      // Initial snapshot
      await pushTick();

      const timer = setInterval(() => {
        void pushTick();
      }, 10000);

      req.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // ignore already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
