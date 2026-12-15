import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_FINANCE_USD_PEN_URL = 'https://www.google.com/finance/quote/USD-PEN';
const PORT = 3000;

function formatLimaDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

interface ParsedGoogleFinanceQuote {
  rate: number;
  quoteTimestampIso: string | null;
  quoteDateLima: string | null;
}

function parseGoogleFinanceHtml(html: string): ParsedGoogleFinanceQuote | null {
  // Primary structured attribute emitted by Google Finance quote pages
  const priceAttrMatch = html.match(/data-last-price="([0-9]+(?:\.[0-9]+)?)"/i);
  const tsAttrMatch = html.match(/data-last-normal-market-timestamp="([0-9]+)"/i);

  let rawRateStr = priceAttrMatch?.[1] ?? null;

  // Secondary fallback strictly within the same Google Finance page DOM
  if (!rawRateStr) {
    const classPriceMatch = html.match(/class="[^"]*YMlKec\s+fxKbKc[^"]*"[^>]*>\s*([0-9]+(?:\.[0-9]+)?)\s*</i);
    rawRateStr = classPriceMatch?.[1] ?? null;
  }

  if (!rawRateStr) return null;

  const rate = Number(rawRateStr);
  if (!Number.isFinite(rate) || rate < 1.5 || rate > 8.0) {
    return null;
  }

  let quoteTimestampIso: string | null = null;
  let quoteDateLima: string | null = null;

  if (tsAttrMatch?.[1]) {
    const epochSeconds = Number(tsAttrMatch[1]);
    if (Number.isFinite(epochSeconds) && epochSeconds > 1_600_000_000) {
      const quoteDate = new Date(epochSeconds * 1000);
      quoteTimestampIso = quoteDate.toISOString();
      quoteDateLima = formatLimaDate(quoteDate);
    }
  }

  return {
    rate,
    quoteTimestampIso,
    quoteDateLima,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Strictly dedicated endpoint for Google Finance USD/PEN quote (no user-supplied URLs)
  app.get('/api/exchange-rate/usd-pen', async (_req, res) => {
    const now = new Date();
    const todayLima = formatLimaDate(now);
    const queriedAtIso = now.toISOString();

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    try {
      const response = await fetch(GOOGLE_FINANCE_USD_PEN_URL, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'es-PE,es;q=0.9,en;q=0.8',
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      if (!response.ok) {
        return res.status(200).json({
          ok: false,
          source: 'Google Finance (USD-PEN)',
          sourceUrl: GOOGLE_FINANCE_USD_PEN_URL,
          todayLima,
          queriedAtIso,
          error: `Google Finance respondió con estado HTTP ${response.status}. Registre el tipo de cambio manualmente tomando como referencia Google Finance.`,
        });
      }

      const html = await response.text();
      const parsed = parseGoogleFinanceHtml(html);

      if (!parsed) {
        return res.status(200).json({
          ok: false,
          source: 'Google Finance (USD-PEN)',
          sourceUrl: GOOGLE_FINANCE_USD_PEN_URL,
          todayLima,
          queriedAtIso,
          error:
            'No se pudo extraer la cotización USD/PEN vigente desde Google Finance. Ingrese el tipo de cambio manualmente tomando como referencia Google Finance.',
        });
      }

      const isTodayQuote = parsed.quoteDateLima ? parsed.quoteDateLima === todayLima : false;

      return res.status(200).json({
        ok: true,
        rate: parsed.rate,
        source: 'Google Finance (USD-PEN)',
        sourceUrl: GOOGLE_FINANCE_USD_PEN_URL,
        quoteTimestampIso: parsed.quoteTimestampIso,
        quoteDateLima: parsed.quoteDateLima,
        todayLima,
        isTodayQuote,
        queriedAtIso,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Tiempo de espera agotado al consultar Google Finance (USD-PEN).'
          : 'No se pudo establecer conexión con Google Finance (USD-PEN).';
      return res.status(200).json({
        ok: false,
        source: 'Google Finance (USD-PEN)',
        sourceUrl: GOOGLE_FINANCE_USD_PEN_URL,
        todayLima,
        queriedAtIso,
        error: `${message} Ingrese el tipo de cambio manualmente tomando como referencia Google Finance.`,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
