import { getLocalDateString } from './date';

export const GOOGLE_FINANCE_USD_PEN_URL = 'https://www.google.com/finance/quote/USD-PEN';
export const GOOGLE_FINANCE_SOURCE_LABEL = 'Google Finance (USD-PEN)';

export interface ExchangeRateLookupResult {
  ok: boolean;
  rate?: number;
  source: string;
  sourceUrl: string;
  quoteTimestampIso?: string | null;
  quoteDateLima?: string | null;
  todayLima: string;
  isTodayQuote?: boolean;
  queriedAtIso: string;
  error?: string;
}

/**
 * Fetches live USD/PEN exchange rate strictly from Google Finance via server-side route.
 * Never falls back silently to another provider or stale rate.
 */
export async function fetchGoogleFinanceUsdPenRate(): Promise<ExchangeRateLookupResult> {
  const todayLima = getLocalDateString();
  const queriedAtIso = new Date().toISOString();

  try {
    const response = await fetch('/api/exchange-rate/usd-pen', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        source: GOOGLE_FINANCE_SOURCE_LABEL,
        sourceUrl: GOOGLE_FINANCE_USD_PEN_URL,
        todayLima,
        queriedAtIso,
        error: `No fue posible consultar Google Finance (HTTP ${response.status}). Ingrese el tipo de cambio manualmente tomando como referencia Google Finance.`,
      };
    }

    const data = (await response.json()) as Partial<ExchangeRateLookupResult>;

    if (!data.ok || typeof data.rate !== 'number' || !Number.isFinite(data.rate) || data.rate <= 0) {
      return {
        ok: false,
        source: data.source || GOOGLE_FINANCE_SOURCE_LABEL,
        sourceUrl: data.sourceUrl || GOOGLE_FINANCE_USD_PEN_URL,
        todayLima: data.todayLima || todayLima,
        queriedAtIso: data.queriedAtIso || queriedAtIso,
        error:
          data.error ||
          'No se obtuvo un tipo de cambio válido de Google Finance. Ingrese el tipo de cambio manualmente tomando como referencia Google Finance.',
      };
    }

    return {
      ok: true,
      rate: data.rate,
      source: data.source || GOOGLE_FINANCE_SOURCE_LABEL,
      sourceUrl: data.sourceUrl || GOOGLE_FINANCE_USD_PEN_URL,
      quoteTimestampIso: data.quoteTimestampIso ?? null,
      quoteDateLima: data.quoteDateLima ?? null,
      todayLima: data.todayLima || todayLima,
      isTodayQuote: Boolean(data.isTodayQuote),
      queriedAtIso: data.queriedAtIso || queriedAtIso,
    };
  } catch {
    return {
      ok: false,
      source: GOOGLE_FINANCE_SOURCE_LABEL,
      sourceUrl: GOOGLE_FINANCE_USD_PEN_URL,
      todayLima,
      queriedAtIso,
      error:
        'No se pudo contactar al servicio de consulta de Google Finance. Ingrese el tipo de cambio manualmente tomando como referencia Google Finance.',
    };
  }
}

export function validateManualExchangeRate(rawValue: string): { valid: boolean; value: number; error?: string } {
  const normalized = rawValue.trim().replace(',', '.');
  if (!normalized) {
    return { valid: false, value: 0, error: 'Ingrese un tipo de cambio USD/PEN válido.' };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, value: 0, error: 'El tipo de cambio debe ser un número mayor a cero.' };
  }
  if (num < 1.5 || num > 8.0) {
    return {
      valid: false,
      value: 0,
      error: 'El tipo de cambio USD/PEN ingresado está fuera de un rango razonable (1.50 – 8.00). Verifique en Google Finance.',
    };
  }
  return { valid: true, value: num };
}
