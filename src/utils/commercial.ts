/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Asistente,
  CondicionComercialVersion,
  CondicionIgv,
  ConfigGeneral,
  DatosEconomicosOperacion,
  DEFAULT_CONDICION_COMERCIAL,
  EstadoEconomicoOperacion,
  EstadoOperacionComercial,
  LiquidacionComercial,
  MetodoComision,
  ModalidadColaborador,
  MonedaComercial,
  TipoRepartoColega,
} from '../types';

/**
 * Redondeo exacto a 2 decimales usando escala entera de centavos.
 */
export function round2Exact(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const scaled = Math.round((value + Math.sign(value) * Number.EPSILON) * 100);
  return scaled / 100;
}

function toCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Math.sign(value) * Number.EPSILON) * 100);
}

function fromCents(cents: number): number {
  return cents / 100;
}

/**
 * Compatibilidad retroactiva: cualquier colaborador histórico sin campo modalidad
 * pertenece por defecto a BASICO_BONOS.
 */
export function getEffectiveModalidad(
  asistente?: Pick<Asistente, 'modalidad'> | null
): ModalidadColaborador {
  return asistente?.modalidad === 'COMISION_CIERRE' ? 'COMISION_CIERRE' : 'BASICO_BONOS';
}

export function isBasicoBonos(asistente?: Pick<Asistente, 'modalidad'> | null): boolean {
  return getEffectiveModalidad(asistente) === 'BASICO_BONOS';
}

export function isComisionCierre(asistente?: Pick<Asistente, 'modalidad'> | null): boolean {
  return getEffectiveModalidad(asistente) === 'COMISION_CIERRE';
}

export function getModalidadLabel(modalidad?: ModalidadColaborador): string {
  return modalidad === 'COMISION_CIERRE'
    ? 'Comisión sobre cierre (Asistente comercial)'
    : 'Básico + bonos (Asistente de prospección)';
}

export function getModalidadShortLabel(modalidad?: ModalidadColaborador): string {
  return modalidad === 'COMISION_CIERRE' ? 'Comisión cierre' : 'Básico + bonos';
}

/**
 * Normaliza un número telefónico peruano a solo dígitos (removiendo prefijo +51/51 de 11 dígitos si aplica).
 */
export function normalizePhoneNumber(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('51')) {
    return digits.slice(2);
  }
  return digits;
}

/**
 * Hash SHA-256 determinístico del teléfono normalizado para validación global de duplicados
 * sin exponer PII de terceros en telefonos_registrados/{hash}.
 */
export async function hashPhoneSHA256(phone: string): Promise<string> {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) return '';
  const payload = `remax_expo_tel_v1:${normalized}`;

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback SHA-256 puro en entornos sin SubtleCrypto
  return sha256Fallback(payload);
}

function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;
  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, number> = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let padded = ascii + '\x80';
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function getRepartoPercentages(repartoTipo: TipoRepartoColega): {
  repartoOscar: number;
  repartoColega: number;
} {
  switch (repartoTipo) {
    case '50_50':
      return { repartoOscar: 50, repartoColega: 50 };
    case '60_40':
      return { repartoOscar: 60, repartoColega: 40 };
    case '40_60':
      return { repartoOscar: 40, repartoColega: 60 };
    case 'INDIVIDUAL':
    default:
      return { repartoOscar: 100, repartoColega: 0 };
  }
}

export function getRepartoLabel(repartoTipo: TipoRepartoColega): string {
  switch (repartoTipo) {
    case '50_50':
      return 'Compartida 50% / 50%';
    case '60_40':
      return 'Compartida 60% / 40%';
    case '40_60':
      return 'Compartida 40% / 60%';
    case 'INDIVIDUAL':
    default:
      return 'Individual (100% Oscar)';
  }
}

export interface CommercialWaterfallInput {
  importeCierre: number;
  metodoComision: MetodoComision;
  porcentajePactado: number;
  importeFijo: number;
  condicionIgv: CondicionIgv;
  tasaIgv?: number; // Default 18
  repartoTipo: TipoRepartoColega;
  participacionOscar?: number; // Default 45
  participacionAsistente?: number; // Default 20
}

export interface CommercialWaterfallResult {
  comisionBase: number;
  comisionTotal: number;
  repartoOscar: number;
  repartoColega: number;
  partePropia: number;
  importeColega: number;
  importeOficina: number;
  importeOscarInicial: number;
  importeAsistente: number;
  importeOscarFinal: number;
  participacionOscar: number;
  participacionAsistente: number;
  tasaIgv: number;
}

/**
 * Motor económico exclusivo para modalidad COMISION_CIERRE (Sección 7.5).
 * Redondeo exacto a 2 decimales por etapa con asignación de diferencias residuales
 * a los importes obtenidos por resta (colega, oficina, Oscar final).
 */
export function calculateCommercialWaterfall(
  input: CommercialWaterfallInput
): CommercialWaterfallResult {
  const importeCierre = Math.max(0, Number(input.importeCierre) || 0);
  const porcentajePactado = Math.max(0, Number(input.porcentajePactado) || 0);
  const importeFijo = Math.max(0, Number(input.importeFijo) || 0);
  const tasaIgv = input.tasaIgv !== undefined && Number.isFinite(input.tasaIgv) ? Math.max(0, input.tasaIgv) : 18;
  const participacionOscar =
    input.participacionOscar !== undefined && Number.isFinite(input.participacionOscar)
      ? Math.min(100, Math.max(0, input.participacionOscar))
      : 45;
  const participacionAsistente =
    input.participacionAsistente !== undefined && Number.isFinite(input.participacionAsistente)
      ? Math.min(100, Math.max(0, input.participacionAsistente))
      : 20;

  const { repartoOscar, repartoColega } = getRepartoPercentages(input.repartoTipo);

  // Etapa 1: Comisión base
  const comisionBaseCents =
    input.metodoComision === 'PORCENTAJE'
      ? toCents((importeCierre * porcentajePactado) / 100)
      : toCents(importeFijo);

  // Etapa 2: Comisión total con tratamiento de IGV
  const comisionTotalCents =
    input.condicionIgv === 'INCLUIDO'
      ? comisionBaseCents
      : toCents(fromCents(comisionBaseCents) * (1 + tasaIgv / 100));

  // Etapa 3: Reparto con colega (diferencia residual asignada al colega por resta)
  const partePropiaCents = toCents((fromCents(comisionTotalCents) * repartoOscar) / 100);
  const importeColegaCents = comisionTotalCents - partePropiaCents;

  // Etapa 4: Reparto oficina / Oscar inicial (diferencia residual asignada a oficina por resta)
  const importeOscarInicialCents = toCents(
    (fromCents(partePropiaCents) * participacionOscar) / 100
  );
  const importeOficinaCents = partePropiaCents - importeOscarInicialCents;

  // Etapa 5: Comisión del asistente y neto final de Oscar (diferencia residual a Oscar final por resta)
  const importeAsistenteCents = toCents(
    (fromCents(importeOscarInicialCents) * participacionAsistente) / 100
  );
  const importeOscarFinalCents = importeOscarInicialCents - importeAsistenteCents;

  return {
    comisionBase: fromCents(comisionBaseCents),
    comisionTotal: fromCents(comisionTotalCents),
    repartoOscar,
    repartoColega,
    partePropia: fromCents(partePropiaCents),
    importeColega: fromCents(importeColegaCents),
    importeOficina: fromCents(importeOficinaCents),
    importeOscarInicial: fromCents(importeOscarInicialCents),
    importeAsistente: fromCents(importeAsistenteCents),
    importeOscarFinal: fromCents(importeOscarFinalCents),
    participacionOscar,
    participacionAsistente,
    tasaIgv,
  };
}

/**
 * Resuelve las condiciones comerciales vigentes (Oscar % / Asistente %) según el colaborador
 * o el historial versionado global para la fecha dada.
 */
export function resolveEffectiveCommercialCondition(
  asistente: Asistente | undefined,
  config: ConfigGeneral,
  dateYYYYMMDD: string
): CondicionComercialVersion {
  if (asistente?.condicionesComerciales) {
    return asistente.condicionesComerciales;
  }
  const history = config.historialCondicionesComerciales;
  if (!history || history.length === 0) {
    return DEFAULT_CONDICION_COMERCIAL;
  }
  const sorted = [...history].sort((a, b) => {
    const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
    if (cmp !== 0) return cmp;
    return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
  });
  let selected = sorted[0];
  for (const item of sorted) {
    if (item.fechaVigencia <= dateYYYYMMDD) {
      selected = item;
    }
  }
  return selected;
}

/**
 * Valida que el cobro registrado corresponda íntegramente a la parte propia esperada (sin cobros parciales).
 */
export function validateFullCollectionMatch(
  importeCobrado: number,
  partePropiaEsperada: number
): { ok: boolean; difference: number; error?: string } {
  const cobradoCents = toCents(importeCobrado);
  const esperadoCents = toCents(partePropiaEsperada);
  if (cobradoCents <= 0) {
    return {
      ok: false,
      difference: fromCents(esperadoCents),
      error: 'El importe cobrado debe ser mayor a cero.',
    };
  }
  const diffCents = cobradoCents - esperadoCents;
  if (diffCents !== 0) {
    return {
      ok: false,
      difference: fromCents(diffCents),
      error:
        diffCents < 0
          ? `No se permiten cobros parciales en modalidad comercial. Falta ${fromCents(Math.abs(diffCents)).toFixed(2)} respecto a la parte propia esperada (${fromCents(esperadoCents).toFixed(2)}).`
          : `El importe cobrado excede la parte propia esperada (${fromCents(esperadoCents).toFixed(2)}) en ${fromCents(diffCents).toFixed(2)}. Corrija la operación mediante auditoría si corresponde.`,
    };
  }
  return { ok: true, difference: 0 };
}

/**
 * Valida elegibilidad para pago único íntegro de comisión comercial (Sección 7.6).
 */
export function validateSinglePayoutEligibility(
  econ: DatosEconomicosOperacion,
  liq: LiquidacionComercial | undefined,
  importeAPagar: number
): { ok: boolean; error?: string } {
  if (!econ.congeladoAlCierre || !econ.fechaCierre) {
    return { ok: false, error: 'La operación aún no tiene cierre formal congelado.' };
  }
  if (!econ.fechaCobro || toCents(econ.importeCobrado || 0) !== toCents(econ.partePropia)) {
    return {
      ok: false,
      error: 'No se puede pagar la comisión sin confirmación previa del cobro íntegro de la parte propia.',
    };
  }
  if (!liq) {
    return { ok: false, error: 'Debe registrar primero el Recibo por Honorarios (RxH) de esta operación.' };
  }
  if (liq.estadoEconomico === 'PAGADA' || econ.estadoEconomico === 'PAGADA') {
    return {
      ok: false,
      error: 'Esta operación ya fue liquidada y pagada en pago único. No se permiten pagos duplicados.',
    };
  }
  if (liq.rxhEstado !== 'VALIDADO' || !liq.rxhNumero.trim()) {
    return {
      ok: false,
      error: 'El Recibo por Honorarios (RxH) debe estar registrado y validado antes de confirmar el pago.',
    };
  }
  if (liq.retencionAplicable) {
    return {
      ok: false,
      error:
        'Se marcó retención legal aplicable (importe neto distinto al bruto). Regularice la constancia de suspensión o el tratamiento tributario antes de emitir el pago.',
    };
  }
  if (toCents(liq.importeComisionBruto) !== toCents(liq.importeComisionNeto)) {
    return {
      ok: false,
      error: 'El importe neto del RxH no coincide con la comisión bruta calculada.',
    };
  }
  if (toCents(importeAPagar) !== toCents(econ.importeAsistente)) {
    return {
      ok: false,
      error: `No se permiten pagos parciales ni montos distintos. El pago único debe ser exactamente ${econ.importeAsistente.toFixed(2)} ${econ.moneda}.`,
    };
  }
  return { ok: true };
}

export interface CurrencySeparatedSummary {
  PEN: {
    operaciones: number;
    volumenCierre: number;
    comisionTotal: number;
    partePropia: number;
    oficina: number;
    oscarFinal: number;
    asistenteTotal: number;
    asistentePorCobrar: number;
    asistentePendientePago: number;
    asistentePagada: number;
  };
  USD: {
    operaciones: number;
    volumenCierre: number;
    comisionTotal: number;
    partePropia: number;
    oficina: number;
    oscarFinal: number;
    asistenteTotal: number;
    asistentePorCobrar: number;
    asistentePendientePago: number;
    asistentePagada: number;
  };
}

function emptyCurrencyBucket() {
  return {
    operaciones: 0,
    volumenCierre: 0,
    comisionTotal: 0,
    partePropia: 0,
    oficina: 0,
    oscarFinal: 0,
    asistenteTotal: 0,
    asistentePorCobrar: 0,
    asistentePendientePago: 0,
    asistentePagada: 0,
  };
}

/**
 * Agrupa totales económicos comerciales separando estrictamente PEN y USD.
 * Nunca suma soles con dólares ni aplica conversiones implícitas.
 */
export function groupCommercialTotalsByCurrency(
  economicos: DatosEconomicosOperacion[]
): CurrencySeparatedSummary {
  const summary: CurrencySeparatedSummary = {
    PEN: emptyCurrencyBucket(),
    USD: emptyCurrencyBucket(),
  };

  for (const econ of economicos) {
    const bucket = econ.moneda === 'USD' ? summary.USD : summary.PEN;
    bucket.operaciones += 1;
    bucket.volumenCierre = round2Exact(bucket.volumenCierre + (econ.importeCierre || 0));
    bucket.comisionTotal = round2Exact(bucket.comisionTotal + (econ.comisionTotal || 0));
    bucket.partePropia = round2Exact(bucket.partePropia + (econ.partePropia || 0));
    bucket.oficina = round2Exact(bucket.oficina + (econ.importeOficina || 0));
    bucket.oscarFinal = round2Exact(bucket.oscarFinal + (econ.importeOscarFinal || 0));
    bucket.asistenteTotal = round2Exact(bucket.asistenteTotal + (econ.importeAsistente || 0));

    if (econ.estadoEconomico === 'CERRADA_PENDIENTE_COBRO') {
      bucket.asistentePorCobrar = round2Exact(bucket.asistentePorCobrar + (econ.importeAsistente || 0));
    } else if (
      econ.estadoEconomico === 'COBRADA_INTEGRA' ||
      econ.estadoEconomico === 'RXH_PENDIENTE' ||
      econ.estadoEconomico === 'PENDIENTE_PAGO'
    ) {
      bucket.asistentePendientePago = round2Exact(
        bucket.asistentePendientePago + (econ.importeAsistente || 0)
      );
    } else if (econ.estadoEconomico === 'PAGADA') {
      bucket.asistentePagada = round2Exact(bucket.asistentePagada + (econ.importeAsistente || 0));
    }
  }

  return summary;
}

// =========================================================================
// METADATOS DE LOS 7 ESTADOS COMERCIALES COMPACTOS Y 6 ESTADOS ECONÓMICOS
// =========================================================================

/**
 * Normaliza cualquier estado comercial (incluyendo estados intermedios históricos)
 * al flujo compacto vigente de 7 estados.
 */
export function normalizeOperacionEstado(
  estado?: EstadoOperacionComercial | string | null
): EstadoOperacionComercial {
  switch (estado) {
    case EstadoOperacionComercial.PROSPECTO:
    case EstadoOperacionComercial.CONTACTADO:
    case EstadoOperacionComercial.INTERESADO:
      return EstadoOperacionComercial.PROSPECTO;
    case EstadoOperacionComercial.CITA_AGENDADA:
    case EstadoOperacionComercial.CITA_CONFIRMADA:
    case EstadoOperacionComercial.CITA_REALIZADA:
      return EstadoOperacionComercial.CITA_AGENDADA;
    case EstadoOperacionComercial.CAPTADO:
    case EstadoOperacionComercial.PRODUCCION_AUDIOVISUAL:
    case EstadoOperacionComercial.PUBLICADO:
    case EstadoOperacionComercial.GESTION_COMERCIAL:
    case EstadoOperacionComercial.NEGOCIACION:
      return EstadoOperacionComercial.CAPTADO;
    case EstadoOperacionComercial.CERRADO:
      return EstadoOperacionComercial.CERRADO;
    case EstadoOperacionComercial.SUSPENDIDO:
      return EstadoOperacionComercial.SUSPENDIDO;
    case EstadoOperacionComercial.CANCELADO:
      return EstadoOperacionComercial.CANCELADO;
    case EstadoOperacionComercial.NO_CAPTADO:
      return EstadoOperacionComercial.NO_CAPTADO;
    default:
      return EstadoOperacionComercial.PROSPECTO;
  }
}

export const ASSISTANT_ALLOWED_OP_STATES: EstadoOperacionComercial[] = [
  EstadoOperacionComercial.PROSPECTO,
  EstadoOperacionComercial.CITA_AGENDADA,
];

export const ADMIN_ONLY_OP_STATES: EstadoOperacionComercial[] = [
  EstadoOperacionComercial.CAPTADO,
  EstadoOperacionComercial.CERRADO,
  EstadoOperacionComercial.SUSPENDIDO,
  EstadoOperacionComercial.CANCELADO,
  EstadoOperacionComercial.NO_CAPTADO,
];

export const ALL_OP_STATES_ORDERED: EstadoOperacionComercial[] = [
  EstadoOperacionComercial.PROSPECTO,
  EstadoOperacionComercial.CITA_AGENDADA,
  EstadoOperacionComercial.CAPTADO,
  EstadoOperacionComercial.CERRADO,
  EstadoOperacionComercial.SUSPENDIDO,
  EstadoOperacionComercial.CANCELADO,
  EstadoOperacionComercial.NO_CAPTADO,
];

export function getOperacionEstadoLabel(
  estado: EstadoOperacionComercial,
  preserveLegacy = false
): string {
  const effective = preserveLegacy ? estado : normalizeOperacionEstado(estado);
  switch (effective) {
    case EstadoOperacionComercial.PROSPECTO:
      return 'Prospecto';
    case EstadoOperacionComercial.CONTACTADO:
      return 'Contactado';
    case EstadoOperacionComercial.INTERESADO:
      return 'Interesado';
    case EstadoOperacionComercial.CITA_AGENDADA:
      return 'Cita agendada';
    case EstadoOperacionComercial.CITA_CONFIRMADA:
      return 'Cita confirmada';
    case EstadoOperacionComercial.CITA_REALIZADA:
      return 'Cita realizada';
    case EstadoOperacionComercial.CAPTADO:
      return 'Captado';
    case EstadoOperacionComercial.PRODUCCION_AUDIOVISUAL:
      return 'Producción audiovisual';
    case EstadoOperacionComercial.PUBLICADO:
      return 'Publicado';
    case EstadoOperacionComercial.GESTION_COMERCIAL:
      return 'Gestión comercial';
    case EstadoOperacionComercial.NEGOCIACION:
      return 'Negociación';
    case EstadoOperacionComercial.CERRADO:
      return 'Cerrado';
    case EstadoOperacionComercial.SUSPENDIDO:
      return 'Suspendido';
    case EstadoOperacionComercial.CANCELADO:
      return 'Cancelado';
    case EstadoOperacionComercial.NO_CAPTADO:
      return 'No captado';
    default:
      return effective;
  }
}

export function getOperacionEstadoBadge(estado: EstadoOperacionComercial): string {
  switch (normalizeOperacionEstado(estado)) {
    case EstadoOperacionComercial.CERRADO:
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-bold';
    case EstadoOperacionComercial.CAPTADO:
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/35 font-bold';
    case EstadoOperacionComercial.CITA_AGENDADA:
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/35';
    case EstadoOperacionComercial.SUSPENDIDO:
      return 'bg-orange-500/15 text-orange-300 border border-orange-500/35';
    case EstadoOperacionComercial.CANCELADO:
    case EstadoOperacionComercial.NO_CAPTADO:
      return 'bg-rose-500/15 text-rose-300 border border-rose-500/35';
    case EstadoOperacionComercial.PROSPECTO:
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/35';
  }
}

export function getEstadoEconomicoLabel(estado: EstadoEconomicoOperacion): string {
  switch (estado) {
    case 'PENDIENTE_CIERRE':
      return 'Pendiente de cierre';
    case 'CERRADA_PENDIENTE_COBRO':
      return 'Cerrada · Pendiente de cobro';
    case 'COBRADA_INTEGRA':
      return 'Cobrada íntegra';
    case 'RXH_PENDIENTE':
      return 'RxH pendiente';
    case 'PENDIENTE_PAGO':
      return 'Pendiente de pago';
    case 'PAGADA':
      return 'Pagada (pago único)';
    default:
      return estado;
  }
}

export function getEstadoEconomicoBadge(estado: EstadoEconomicoOperacion): string {
  switch (estado) {
    case 'PAGADA':
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-bold';
    case 'PENDIENTE_PAGO':
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/40 font-bold';
    case 'COBRADA_INTEGRA':
    case 'RXH_PENDIENTE':
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/40 font-bold';
    case 'CERRADA_PENDIENTE_COBRO':
      return 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/40';
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/35';
  }
}

export function formatMonedaTag(moneda: MonedaComercial): string {
  return moneda === 'USD' ? 'USD (US$)' : 'PEN (S/)';
}
