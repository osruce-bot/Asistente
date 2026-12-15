/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const LIMA_TIMEZONE = 'America/Lima';

/**
 * Formats a date string from YYYY-MM-DD to DD-MM-YYYY.
 */
export function formatToDDMMYYYY(dateStr: string | undefined | null): string {
  if (!dateStr) return '--';
  const cleanStr = dateStr.trim();
  const yyyymmddRegex = /^(\d{4})-(\d{2})-(\d{2})$/;
  const match = cleanStr.match(yyyymmddRegex);
  if (match) {
    const [, year, month, day] = match;
    return `${day}-${month}-${year}`;
  }
  const yyyymmRegex = /^(\d{4})-(\d{2})$/;
  const matchYM = cleanStr.match(yyyymmRegex);
  if (matchYM) {
    const [, year, month] = matchYM;
    return `${month}-${year}`;
  }
  return dateStr;
}

/**
 * Convierte cualquier instancia Date a fecha YYYY-MM-DD usando estrictamente la zona horaria de Lima, Perú (America/Lima).
 */
export function toLimaDateString(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: LIMA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) {
      return `${y}-${m}-${d}`;
    }
  } catch {
    // Fallback UTC-5 si Intl no soporta timeZone
  }
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const lima = new Date(utcMs - 5 * 3600000);
  const year = lima.getFullYear();
  const month = String(lima.getMonth() + 1).padStart(2, '0');
  const day = String(lima.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Gets today's date in YYYY-MM-DD format in Lima, Peru (America/Lima).
 */
export function getLocalDateString(): string {
  return toLimaDateString(new Date());
}

/**
 * Formatea una fecha ISO a fecha y hora legible de Lima, Perú.
 */
export function formatLimaDateTime(iso?: string | null): string {
  if (!iso) return '--';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('es-PE', {
      timeZone: LIMA_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/**
 * Aritmética pura de fechas YYYY-MM-DD en calendario UTC (inmune a DST o zona del navegador).
 */
export function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = toYmd.slice(0, 10).split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86400000);
}

export function getMonthLastDayYmd(year: number, month1To12: number): string {
  const dt = new Date(Date.UTC(year, month1To12, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export type DashboardPeriodKey =
  | 'HOY'
  | 'AYER'
  | 'ESTA_SEMANA'
  | 'SEMANA_ANTERIOR'
  | 'ESTE_MES'
  | 'MES_ANTERIOR'
  | 'ESTE_TRIMESTRE'
  | 'ESTE_ANIO'
  | 'PERSONALIZADO'
  | 'HISTORICO';

export interface ResolvedPeriodRange {
  key: DashboardPeriodKey;
  label: string;
  from: string | null; // YYYY-MM-DD (null si HISTORICO)
  to: string | null;   // YYYY-MM-DD (null si HISTORICO)
  prevFrom: string | null;
  prevTo: string | null;
  prevLabel: string | null;
  daysSpan: number | null;
}

/**
 * Resuelve el rango exacto del periodo seleccionado y su periodo comparativo inmediato anterior
 * usando exclusivamente la fecha vigente en Lima, Perú (America/Lima).
 */
export function resolveDashboardPeriodRange(
  key: DashboardPeriodKey,
  customFrom?: string,
  customTo?: string,
  todayLimaOverride?: string
): ResolvedPeriodRange {
  const today = todayLimaOverride || getLocalDateString();
  const [y, m, d] = today.split('-').map(Number);

  const getMonday = (ymd: string): string => {
    const [yy, mm, dd] = ymd.split('-').map(Number);
    const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay(); // 0=Dom..6=Sab
    const offset = dow === 0 ? -6 : 1 - dow;
    return addDaysYmd(ymd, offset);
  };

  switch (key) {
    case 'HOY': {
      const yesterday = addDaysYmd(today, -1);
      return {
        key,
        label: `Hoy (${formatToDDMMYYYY(today)})`,
        from: today,
        to: today,
        prevFrom: yesterday,
        prevTo: yesterday,
        prevLabel: `Ayer (${formatToDDMMYYYY(yesterday)})`,
        daysSpan: 1,
      };
    }
    case 'AYER': {
      const yesterday = addDaysYmd(today, -1);
      const beforeYesterday = addDaysYmd(today, -2);
      return {
        key,
        label: `Ayer (${formatToDDMMYYYY(yesterday)})`,
        from: yesterday,
        to: yesterday,
        prevFrom: beforeYesterday,
        prevTo: beforeYesterday,
        prevLabel: `${formatToDDMMYYYY(beforeYesterday)}`,
        daysSpan: 1,
      };
    }
    case 'ESTA_SEMANA': {
      const mon = getMonday(today);
      const sun = addDaysYmd(mon, 6);
      const prevMon = addDaysYmd(mon, -7);
      const prevSun = addDaysYmd(mon, -1);
      return {
        key,
        label: `Esta semana (${formatToDDMMYYYY(mon)} al ${formatToDDMMYYYY(sun)})`,
        from: mon,
        to: sun,
        prevFrom: prevMon,
        prevTo: prevSun,
        prevLabel: `Semana anterior (${formatToDDMMYYYY(prevMon)} al ${formatToDDMMYYYY(prevSun)})`,
        daysSpan: 7,
      };
    }
    case 'SEMANA_ANTERIOR': {
      const mon = addDaysYmd(getMonday(today), -7);
      const sun = addDaysYmd(mon, 6);
      const prevMon = addDaysYmd(mon, -7);
      const prevSun = addDaysYmd(mon, -1);
      return {
        key,
        label: `Semana anterior (${formatToDDMMYYYY(mon)} al ${formatToDDMMYYYY(sun)})`,
        from: mon,
        to: sun,
        prevFrom: prevMon,
        prevTo: prevSun,
        prevLabel: `Semana previa (${formatToDDMMYYYY(prevMon)} al ${formatToDDMMYYYY(prevSun)})`,
        daysSpan: 7,
      };
    }
    case 'ESTE_MES': {
      const from = `${y}-${String(m).padStart(2, '0')}-01`;
      const to = getMonthLastDayYmd(y, m);
      const prevYear = m === 1 ? y - 1 : y;
      const prevMonth = m === 1 ? 12 : m - 1;
      const prevFrom = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
      const prevTo = getMonthLastDayYmd(prevYear, prevMonth);
      return {
        key,
        label: `Este mes (${formatToDDMMYYYY(from)} al ${formatToDDMMYYYY(to)})`,
        from,
        to,
        prevFrom,
        prevTo,
        prevLabel: `Mes anterior (${String(prevMonth).padStart(2, '0')}-${prevYear})`,
        daysSpan: diffDaysYmd(from, to) + 1,
      };
    }
    case 'MES_ANTERIOR': {
      const targetYear = m === 1 ? y - 1 : y;
      const targetMonth = m === 1 ? 12 : m - 1;
      const from = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
      const to = getMonthLastDayYmd(targetYear, targetMonth);
      const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
      const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
      const prevFrom = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
      const prevTo = getMonthLastDayYmd(prevYear, prevMonth);
      return {
        key,
        label: `Mes anterior (${formatToDDMMYYYY(from)} al ${formatToDDMMYYYY(to)})`,
        from,
        to,
        prevFrom,
        prevTo,
        prevLabel: `Mes previo (${String(prevMonth).padStart(2, '0')}-${prevYear})`,
        daysSpan: diffDaysYmd(from, to) + 1,
      };
    }
    case 'ESTE_TRIMESTRE': {
      const qIndex = Math.floor((m - 1) / 3); // 0..3
      const qStartMonth = qIndex * 3 + 1;
      const qEndMonth = qStartMonth + 2;
      const from = `${y}-${String(qStartMonth).padStart(2, '0')}-01`;
      const to = getMonthLastDayYmd(y, qEndMonth);
      const prevQYear = qIndex === 0 ? y - 1 : y;
      const prevQStartMonth = qIndex === 0 ? 10 : (qIndex - 1) * 3 + 1;
      const prevQEndMonth = prevQStartMonth + 2;
      const prevFrom = `${prevQYear}-${String(prevQStartMonth).padStart(2, '0')}-01`;
      const prevTo = getMonthLastDayYmd(prevQYear, prevQEndMonth);
      return {
        key,
        label: `T${qIndex + 1} ${y} (${formatToDDMMYYYY(from)} al ${formatToDDMMYYYY(to)})`,
        from,
        to,
        prevFrom,
        prevTo,
        prevLabel: `Trimestre anterior (T${qIndex === 0 ? 4 : qIndex} ${prevQYear})`,
        daysSpan: diffDaysYmd(from, to) + 1,
      };
    }
    case 'ESTE_ANIO': {
      const from = `${y}-01-01`;
      const to = `${y}-12-31`;
      const prevFrom = `${y - 1}-01-01`;
      const prevTo = `${y - 1}-12-31`;
      return {
        key,
        label: `Año ${y} (${formatToDDMMYYYY(from)} al ${formatToDDMMYYYY(to)})`,
        from,
        to,
        prevFrom,
        prevTo,
        prevLabel: `Año ${y - 1}`,
        daysSpan: diffDaysYmd(from, to) + 1,
      };
    }
    case 'PERSONALIZADO': {
      const from = customFrom || `${y}-${String(m).padStart(2, '0')}-01`;
      const to = customTo || today;
      const safeFrom = from <= to ? from : to;
      const safeTo = from <= to ? to : from;
      const span = Math.max(1, diffDaysYmd(safeFrom, safeTo) + 1);
      const prevTo = addDaysYmd(safeFrom, -1);
      const prevFrom = addDaysYmd(prevTo, -(span - 1));
      return {
        key,
        label: `Personalizado (${formatToDDMMYYYY(safeFrom)} al ${formatToDDMMYYYY(safeTo)})`,
        from: safeFrom,
        to: safeTo,
        prevFrom,
        prevTo,
        prevLabel: `Periodo previo (${formatToDDMMYYYY(prevFrom)} al ${formatToDDMMYYYY(prevTo)})`,
        daysSpan: span,
      };
    }
    case 'HISTORICO':
    default:
      return {
        key: 'HISTORICO',
        label: 'Histórico completo (todos los registros)',
        from: null,
        to: null,
        prevFrom: null,
        prevTo: null,
        prevLabel: null,
        daysSpan: null,
      };
  }
}

export function isDateInRange(
  dateStr: string | undefined | null,
  from: string | null,
  to: string | null
): boolean {
  if (!from && !to) return true;
  if (!dateStr) return false;
  const ymd = dateStr.slice(0, 10);
  if (from && ymd < from) return false;
  if (to && ymd > to) return false;
  return true;
}

/**
 * Sugerencias de horarios cada 30 minutos entre 07:00 y 21:30.
 */
export const HORAS_CITA_SUGERIDAS: string[] = Array.from({ length: 30 }, (_, idx) => {
  const totalMinutes = 7 * 60 + idx * 30;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
});

/**
 * Normaliza entradas de hora en formato 24h, compacto o 12h AM/PM a HH:MM.
 * Acepta: "10:30", "15:00", "9:5", "1500", "3:30 pm", "12 pm", "9 am".
 */
export function normalizeHoraCitaInput(raw: string): { valid: boolean; normalized: string } {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return { valid: true, normalized: '' };

  let meridiem: 'am' | 'pm' | null = null;
  let body = cleaned;
  const meridiemMatch = body.match(/\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/);
  if (meridiemMatch) {
    meridiem = meridiemMatch[1].startsWith('p') ? 'pm' : 'am';
    body = body.slice(0, meridiemMatch.index).trim();
  }

  let hours = -1;
  let minutes = 0;

  const sepMatch = body.match(/^(\d{1,2})[:.hH](\d{1,2})$/);
  if (sepMatch) {
    hours = Number(sepMatch[1]);
    minutes = Number(sepMatch[2]);
  } else if (/^\d{3,4}$/.test(body)) {
    const padded = body.padStart(4, '0');
    hours = Number(padded.slice(0, 2));
    minutes = Number(padded.slice(2, 4));
  } else if (/^\d{1,2}$/.test(body)) {
    hours = Number(body);
    minutes = 0;
  } else {
    return { valid: false, normalized: raw };
  }

  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return { valid: false, normalized: raw };
  }

  if (meridiem) {
    if (hours < 1 || hours > 12) return { valid: false, normalized: raw };
    if (meridiem === 'pm' && hours !== 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
  } else if (hours < 0 || hours > 23) {
    return { valid: false, normalized: raw };
  }

  return {
    valid: true,
    normalized: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
  };
}
