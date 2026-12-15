/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Asistente,
  BasicoProspeccionVersion,
  BONO_ALQUILER_USD,
  BONO_VENTA_USD,
  BonoProspeccion,
  Cita,
  ConfigGeneral,
  DEFAULT_BASICO_PROSPECCION,
  EstadoBonoProspeccion,
  EstadoCierre,
  EstadoCobroHonorariosProspeccion,
  TipoCambioMetodo,
  TipoOperacionCita,
} from '../types';
import { getLocalDateString } from './date';
import { isBasicoBonos } from './commercial';

export const GOOGLE_FINANCE_USD_PEN_SOURCE = 'Google Finance (USD-PEN)';
export const GOOGLE_FINANCE_USD_PEN_URL = 'https://www.google.com/finance/quote/USD-PEN';

/**
 * Redondeo monetario de precisión decimal exacta (evita errores de punto flotante).
 * Redondea únicamente el importe monetario final a dos decimales.
 */
export function roundMoney2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  // Escala segura con corrección de signo para exactitud de centavos
  return Math.round((value + Math.sign(value) * 1e-10) * 100) / 100;
}

/**
 * Convierte un importe en USD a PEN manteniendo toda la precisión disponible del tipo de cambio
 * durante la multiplicación y redondeando únicamente el resultado final del bono a 2 decimales.
 */
export function convertUsdBonusToPen(montoUsd: number, tipoCambio: number): number {
  if (!Number.isFinite(montoUsd) || !Number.isFinite(tipoCambio) || montoUsd <= 0 || tipoCambio <= 0) {
    return 0;
  }
  // Multiplicación mediante enteros a 6 decimales para evitar artefactos IEEE-754
  const usdMicro = Math.round(montoUsd * 1_000_000);
  const tcMicro = Math.round(tipoCambio * 1_000_000);
  const exactPen = (usdMicro * tcMicro) / 1_000_000_000_000;
  return roundMoney2(exactPen);
}

/**
 * Determina el importe fijo en USD según el tipo de operación concretada (Sección 9.2).
 * Sin límite máximo mensual de bonos.
 */
export function getBonoUsdAmount(
  tipoOperacion: TipoOperacionCita,
  config?: Pick<ConfigGeneral, 'bonoAlquilerUsd' | 'bonoVentaUsd'>
): number {
  if (tipoOperacion === TipoOperacionCita.VENTA) {
    return typeof config?.bonoVentaUsd === 'number' && config.bonoVentaUsd > 0
      ? config.bonoVentaUsd
      : BONO_VENTA_USD;
  }
  return typeof config?.bonoAlquilerUsd === 'number' && config.bonoAlquilerUsd > 0
    ? config.bonoAlquilerUsd
    : BONO_ALQUILER_USD;
}

/**
 * Identificador determinístico del documento de bono por operación inmobiliaria.
 * Impide a nivel de aplicación y base de datos generar dos bonos para una misma operación.
 */
export function getBonoDocId(operacionUniqueId: string): string {
  const clean = (operacionUniqueId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  return `bono-${clean}`;
}

/**
 * Devuelve la fecha de vigencia del nuevo esquema de prospección (S/ 1,500 + Bonos US$ 50/100).
 * Si el administrador aún no la modificó, toma el primer día del mes actual (Lima) para
 * proteger cualquier periodo histórico anterior.
 */
export function getEffectiveNewSchemeDate(config?: ConfigGeneral): string {
  if (config?.fechaVigenciaNuevoEsquemaProspeccion && /^\d{4}-\d{2}-\d{2}$/.test(config.fechaVigenciaNuevoEsquemaProspeccion)) {
    return config.fechaVigenciaNuevoEsquemaProspeccion;
  }
  const today = getLocalDateString();
  return `${today.slice(0, 7)}-01`;
}

/**
 * Normaliza y ordena el historial de retribución básica mensual fija de prospección (independiente de la RMV).
 */
export function getEffectiveBasicoProspeccionHistory(config?: ConfigGeneral): BasicoProspeccionVersion[] {
  const effectiveStart = getEffectiveNewSchemeDate(config);
  const currentFixed =
    typeof config?.basicoProspeccionVigente === 'number' && config.basicoProspeccionVigente > 0
      ? config.basicoProspeccionVigente
      : DEFAULT_BASICO_PROSPECCION;

  const raw = config?.historialBasicoProspeccion;
  if (!raw || raw.length === 0) {
    return [
      {
        id: 'basico-prosp-v2-inicial',
        monto: currentFixed,
        fechaVigencia: effectiveStart,
        usuario: 'Administrador',
        observacion: 'Retribución básica fija mensual de prospección (independiente de la RMV)',
        fechaRegistro: new Date().toISOString(),
      },
    ];
  }

  return [...raw].sort((a, b) => {
    const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
    if (cmp !== 0) return cmp;
    return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
  });
}

/**
 * Verifica si un periodo mensual YYYY-MM o fecha YYYY-MM-DD cae bajo el nuevo esquema (S/ 1,500 + Bonos USD).
 */
export function isPeriodUnderNewProspectionScheme(
  mesOrDate: string,
  config?: ConfigGeneral
): boolean {
  const startDate = getEffectiveNewSchemeDate(config);
  const normalizedDate = mesOrDate.length === 7 ? `${mesOrDate}-30` : mesOrDate.slice(0, 10);
  return normalizedDate >= startDate;
}

/**
 * Obtiene la retribución básica fija mensual vigente de prospección para una fecha dada (YYYY-MM-DD).
 * Nunca se actualiza automáticamente ante cambios de la RMV en Perú.
 */
export function getActiveBasicoProspeccionForDate(
  config: ConfigGeneral | undefined,
  dateYYYYMMDD: string
): number | null {
  const history = getEffectiveBasicoProspeccionHistory(config);
  let active: number | null = null;
  for (const entry of history) {
    if (entry.fechaVigencia <= dateYYYYMMDD) {
      active = entry.monto;
    }
  }
  return active;
}

/**
 * Evalúa las 6 condiciones obligatorias simultáneas para habilitar el pago de un bono (Sección 9.3).
 */
export interface BonusEligibilityCheck {
  eligible: boolean;
  reasons: string[];
}

export function evaluateBonusPaymentEligibility(params: {
  cita?: Cita;
  asistente?: Asistente;
  bono?: BonoProspeccion;
  allBonos?: BonoProspeccion[];
  adminValidated?: boolean;
}): BonusEligibilityCheck {
  const reasons: string[] = [];
  const { cita, asistente, bono, allBonos = [], adminValidated } = params;

  // 1. Operación concretada
  const isClosed =
    bono
      ? bono.estadoBono !== 'ANULADO' && Boolean(bono.fechaCierre)
      : Boolean(cita && (cita.estadoCierre === EstadoCierre.CERRADO || cita.estadoCierre === EstadoCierre.LIQUIDADO) && !cita.eliminado);
  if (!isClosed) {
    reasons.push('La operación no se encuentra concretada (Cierre).');
  }

  // 2. Identificada como venta o alquiler
  const tipoOp = bono?.tipoOperacion || cita?.tipoOperacion;
  if (tipoOp !== TipoOperacionCita.VENTA && tipoOp !== TipoOperacionCita.ALQUILER) {
    reasons.push('La operación no está identificada como Venta o Alquiler.');
  }

  // 3. Asistente de prospección (BASICO_BONOS) responsable del origen
  const modalOrigen = cita?.modalidadOrigen;
  const isProspectionOrigin =
    modalOrigen === 'COMISION_CIERRE'
      ? false
      : asistente
      ? isBasicoBonos(asistente)
      : Boolean(bono?.asistenteId || cita?.asistenteId);
  if (!isProspectionOrigin) {
    reasons.push('La operación no fue originada por una asistente de prospección.');
  }

  // 4. Honorarios inmobiliarios efectivamente cobrados (cobro parcial NO habilita)
  const estadoCobro = bono?.estadoCobroHonorarios || 'PENDIENTE_COBRO';
  if (estadoCobro !== 'COBRADO') {
    reasons.push(
      estadoCobro === 'COBRO_PARCIAL'
        ? 'Los honorarios tienen cobro parcial; el bono permanece pendiente hasta confirmar el cobro completo.'
        : 'Los honorarios inmobiliarios aún están pendientes de cobro.'
    );
  }

  // 5. No contar con bono previamente pagado para la misma operación
  const opUniqueId = bono?.operacionUniqueId || cita?.id || '';
  const alreadyPaid =
    bono?.estadoBono === 'PAGADO' ||
    allBonos.some(
      (b) =>
        b.operacionUniqueId === opUniqueId &&
        b.estadoBono === 'PAGADO' &&
        (!bono || b.id !== bono.id)
    );
  if (alreadyPaid) {
    reasons.push('Esta operación ya cuenta con un bono pagado previamente.');
  }

  // 6. Validación por administrador autorizado
  const isValidated =
    adminValidated !== undefined
      ? adminValidated
      : Boolean(bono?.honorariosValidadoPor && bono?.honorariosFechaValidacion);
  if (!isValidated) {
    reasons.push('Falta la validación administrativa del cobro y origen de la operación.');
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

/**
 * Crea un registro de bono inicial al concretarse una operación de prospección (en estado PENDIENTE_COBRO_HONORARIOS).
 * Garantiza prevención de duplicados retornando el bono existente si ya fue generado para la operación.
 */
export function buildOrPreserveProspectionBonus(params: {
  cita: Cita;
  asistente?: Asistente;
  existingBono?: BonoProspeccion;
  config?: ConfigGeneral;
  actorName: string;
}): { bono: BonoProspeccion | null; created: boolean; reason?: string } {
  const { cita, asistente, existingBono, config, actorName } = params;

  // Regla: solo operaciones originadas por asistente de prospección (nunca COMISION_CIERRE)
  if (cita.modalidadOrigen === 'COMISION_CIERRE' || (asistente && !isBasicoBonos(asistente))) {
    return {
      bono: null,
      created: false,
      reason: 'Operación de modalidad comercial: no genera bono de prospección.',
    };
  }

  // Si ya existe un bono para esta operación, NUNCA crear un segundo bono ni modificar uno pagado
  if (existingBono) {
    return {
      bono: existingBono,
      created: false,
      reason: 'La operación ya posee un registro único de bono.',
    };
  }

  // Solo operaciones concretadas (Cierre)
  if (cita.estadoCierre !== EstadoCierre.CERRADO || cita.eliminado) {
    return {
      bono: null,
      created: false,
      reason: 'Solo las operaciones concretadas en estado Cierre generan registro de bono.',
    };
  }

  const nowIso = new Date().toISOString();
  const opUniqueId = cita.id;
  const montoUsd = getBonoUsdAmount(cita.tipoOperacion, config);

  const bono: BonoProspeccion = {
    id: getBonoDocId(opUniqueId),
    ownerId: 'remax_expo',
    operacionUniqueId: opUniqueId,
    citaId: cita.id,
    asistenteId: cita.asistenteId,
    asistenteAuthUid: cita.asistenteAuthUid || asistente?.authUid || '',
    asistenteNombre: cita.asistenteNombre,
    tipoOperacion: cita.tipoOperacion,
    clienteNombre: cita.clienteNombre || 'Propietario',
    distritoPropiedad: cita.distritoPropiedad || 'Sin distrito',
    direccionPropiedad: cita.direccionPropiedad || '',
    tipoPropiedad: cita.tipoPropiedad || 'Inmueble',
    codigoInmueble: cita.codigoInmueble || '',
    fechaCierre: cita.fechaCierre || getLocalDateString(),
    estadoCobroHonorarios: 'PENDIENTE_COBRO',
    estadoBono: 'PENDIENTE_COBRO_HONORARIOS',
    montoUsd,
    historial: [
      {
        id: `bh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fecha: nowIso,
        usuario: actorName,
        accion: 'REGISTRO_INICIAL',
        valorNuevo: `PENDIENTE_COBRO_HONORARIOS (US$ ${montoUsd.toFixed(2)})`,
        motivo: 'Operación concretada originada por prospección. Pendiente de cobro y validación de honorarios.',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { bono, created: true };
}

/**
 * Actualiza el estado de cobro de honorarios de un bono (solo Admin).
 * - PENDIENTE_COBRO o COBRO_PARCIAL => el bono permanece en PENDIENTE_COBRO_HONORARIOS.
 * - COBRADO + validación admin => el bono pasa a HABILITADO_PAGO.
 * - Si el bono ya está PAGADO o ANULADO, nunca lo modifica.
 */
export function applyHonorariosUpdateToBono(
  bono: BonoProspeccion,
  update: {
    estadoCobroHonorarios: EstadoCobroHonorariosProspeccion;
    fechaCobroHonorarios?: string;
    importeHonorariosCobrado?: number;
    monedaHonorarios?: 'PEN' | 'USD';
    referenciaCobroHonorarios?: string;
    observaciones?: string;
    adminUser: string;
  }
): { ok: boolean; bono?: BonoProspeccion; error?: string } {
  if (bono.estadoBono === 'PAGADO') {
    return {
      ok: false,
      error: 'Este bono ya fue pagado. Sus datos históricos están bloqueados y no pueden modificarse automáticamente.',
    };
  }
  if (bono.estadoBono === 'ANULADO') {
    return {
      ok: false,
      error: 'Este bono se encuentra anulado.',
    };
  }
  if (bono.estadoBono === 'INCLUIDO_LIQUIDACION' && update.estadoCobroHonorarios !== 'COBRADO') {
    return {
      ok: false,
      error: 'El bono ya está incluido en una liquidación pendiente. Retírelo de la liquidación antes de revertir el cobro.',
    };
  }

  const nowIso = new Date().toISOString();
  const nextEstadoBono: EstadoBonoProspeccion =
    bono.estadoBono === 'INCLUIDO_LIQUIDACION'
      ? 'INCLUIDO_LIQUIDACION'
      : update.estadoCobroHonorarios === 'COBRADO'
      ? 'HABILITADO_PAGO'
      : 'PENDIENTE_COBRO_HONORARIOS';

  const historyEntry = {
    id: `bh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fecha: nowIso,
    usuario: update.adminUser,
    accion: 'VALIDACION_HONORARIOS',
    campo: 'estadoCobroHonorarios',
    valorAnterior: bono.estadoCobroHonorarios,
    valorNuevo: update.estadoCobroHonorarios,
    motivo:
      update.estadoCobroHonorarios === 'COBRADO'
        ? `Honorarios cobrados validados (${update.fechaCobroHonorarios || getLocalDateString()}). Bono habilitado para pago.`
        : update.estadoCobroHonorarios === 'COBRO_PARCIAL'
        ? 'Cobro parcial registrado. El bono permanece pendiente hasta confirmar el cobro completo.'
        : 'Marcado como pendiente de cobro de honorarios.',
  };

  const next: BonoProspeccion = {
    ...bono,
    estadoCobroHonorarios: update.estadoCobroHonorarios,
    fechaCobroHonorarios:
      update.estadoCobroHonorarios === 'PENDIENTE_COBRO'
        ? ''
        : update.fechaCobroHonorarios || bono.fechaCobroHonorarios || getLocalDateString(),
    importeHonorariosCobrado:
      update.importeHonorariosCobrado !== undefined
        ? roundMoney2(Math.max(0, update.importeHonorariosCobrado))
        : bono.importeHonorariosCobrado,
    monedaHonorarios: update.monedaHonorarios || bono.monedaHonorarios || 'USD',
    referenciaCobroHonorarios:
      update.referenciaCobroHonorarios !== undefined
        ? update.referenciaCobroHonorarios.trim()
        : bono.referenciaCobroHonorarios,
    honorariosValidadoPor:
      update.estadoCobroHonorarios === 'COBRADO' ? update.adminUser : bono.honorariosValidadoPor,
    honorariosFechaValidacion:
      update.estadoCobroHonorarios === 'COBRADO' ? nowIso : bono.honorariosFechaValidacion,
    estadoBono: nextEstadoBono,
    observaciones:
      update.observaciones !== undefined ? update.observaciones.trim() : bono.observaciones,
    historial: [...(bono.historial || []), historyEntry].slice(-100),
    updatedAt: nowIso,
  };

  return { ok: true, bono: next };
}

/**
 * Incluye un bono habilitado en una liquidación mensual pendiente, bloqueando la inclusión duplicada.
 */
export function includeBonoInLiquidation(
  bono: BonoProspeccion,
  liquidacionId: string,
  liquidacionMes: string,
  adminUser: string
): { ok: boolean; bono?: BonoProspeccion; error?: string } {
  if (bono.estadoBono === 'PAGADO') {
    return { ok: false, error: 'El bono ya fue pagado y no puede volver a liquidarse.' };
  }
  if (bono.estadoBono === 'ANULADO') {
    return { ok: false, error: 'Un bono anulado no puede incluirse en una liquidación.' };
  }
  if (bono.estadoBono === 'INCLUIDO_LIQUIDACION') {
    if (bono.liquidacionId && bono.liquidacionId !== liquidacionId) {
      return {
        ok: false,
        error: `Este bono ya está incluido en otra liquidación (${bono.liquidacionMes || bono.liquidacionId}). No puede incluirse en dos liquidaciones simultáneamente.`,
      };
    }
    return { ok: true, bono };
  }
  if (bono.estadoBono !== 'HABILITADO_PAGO' || bono.estadoCobroHonorarios !== 'COBRADO') {
    return {
      ok: false,
      error: 'Solo pueden incluirse en liquidación bonos con honorarios cobrados y estado "Habilitado para pago".',
    };
  }

  const nowIso = new Date().toISOString();
  const updated: BonoProspeccion = {
    ...bono,
    estadoBono: 'INCLUIDO_LIQUIDACION',
    liquidacionId,
    liquidacionMes,
    historial: [
      ...(bono.historial || []),
      {
        id: `bh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fecha: nowIso,
        usuario: adminUser,
        accion: 'INCLUIDO_LIQUIDACION',
        campo: 'estadoBono',
        valorAnterior: bono.estadoBono,
        valorNuevo: 'INCLUIDO_LIQUIDACION',
        motivo: `Incluido en liquidación ${liquidacionMes} (${liquidacionId})`,
      },
    ].slice(-100),
    updatedAt: nowIso,
  };
  return { ok: true, bono: updated };
}

/**
 * Registra el pago efectivo e inmutable de un bono en soles aplicando el tipo de cambio de su fecha de pago.
 * Bloquea el tipo de cambio, el monto definitivo en soles, fecha de pago y fuente.
 */
export function settleBonoPayment(
  bono: BonoProspeccion,
  payment: {
    fechaPago: string; // YYYY-MM-DD (Lima)
    tipoCambioAplicado: number;
    tipoCambioFechaCotizacion: string; // YYYY-MM-DD
    tipoCambioFechaConsulta?: string; // ISO
    tipoCambioMetodo: TipoCambioMetodo;
    tipoCambioObservacion?: string;
    referenciaPago?: string;
    observaciones?: string;
    liquidacionId?: string;
    liquidacionMes?: string;
    adminUser: string;
  }
): { ok: boolean; bono?: BonoProspeccion; error?: string } {
  if (bono.estadoBono === 'PAGADO') {
    return {
      ok: false,
      error: 'El bono ya fue pagado previamente. No se permiten pagos duplicados ni recálculos.',
    };
  }
  if (bono.estadoBono === 'ANULADO') {
    return { ok: false, error: 'No se puede pagar un bono anulado.' };
  }
  if (bono.estadoCobroHonorarios !== 'COBRADO') {
    return {
      ok: false,
      error: 'No se puede pagar un bono cuyos honorarios inmobiliarios no hayan sido cobrados y validados.',
    };
  }
  if (
    bono.estadoBono !== 'HABILITADO_PAGO' &&
    bono.estadoBono !== 'INCLUIDO_LIQUIDACION'
  ) {
    return {
      ok: false,
      error: 'El bono debe estar habilitado para pago o incluido en una liquidación.',
    };
  }
  if (!Number.isFinite(payment.tipoCambioAplicado) || payment.tipoCambioAplicado <= 0) {
    return {
      ok: false,
      error: 'Debe especificar un tipo de cambio USD/PEN válido mayor a cero.',
    };
  }
  if (!payment.fechaPago || !/^\d{4}-\d{2}-\d{2}$/.test(payment.fechaPago)) {
    return { ok: false, error: 'Debe especificar una fecha de pago válida (YYYY-MM-DD).' };
  }

  const nowIso = new Date().toISOString();
  const montoSolesDefinitivo = convertUsdBonusToPen(bono.montoUsd, payment.tipoCambioAplicado);

  const updated: BonoProspeccion = {
    ...bono,
    estadoBono: 'PAGADO',
    liquidacionId: payment.liquidacionId || bono.liquidacionId,
    liquidacionMes: payment.liquidacionMes || bono.liquidacionMes || payment.fechaPago.slice(0, 7),
    tipoCambioAplicado: payment.tipoCambioAplicado,
    tipoCambioFechaCotizacion: payment.tipoCambioFechaCotizacion || payment.fechaPago,
    tipoCambioFechaConsulta: payment.tipoCambioFechaConsulta || nowIso,
    tipoCambioFuente: GOOGLE_FINANCE_USD_PEN_SOURCE,
    tipoCambioMetodo: payment.tipoCambioMetodo,
    tipoCambioUsuario: payment.adminUser,
    tipoCambioObservacion: payment.tipoCambioObservacion?.trim() || '',
    montoSolesDefinitivo,
    fechaPago: payment.fechaPago,
    pagadoPor: payment.adminUser,
    referenciaPago: payment.referenciaPago?.trim() || '',
    observaciones:
      payment.observaciones !== undefined ? payment.observaciones.trim() : bono.observaciones,
    historial: [
      ...(bono.historial || []),
      {
        id: `bh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fecha: nowIso,
        usuario: payment.adminUser,
        accion: 'PAGO_DEFINITIVO',
        campo: 'estadoBono',
        valorAnterior: bono.estadoBono,
        valorNuevo: `PAGADO (S/ ${montoSolesDefinitivo.toFixed(2)} | TC ${payment.tipoCambioAplicado} ${payment.tipoCambioMetodo})`,
        motivo: `Pago efectivo registrado el ${payment.fechaPago}. Tipo de cambio bloqueado (${GOOGLE_FINANCE_USD_PEN_SOURCE}).`,
      },
    ].slice(-100),
    updatedAt: nowIso,
  };

  return { ok: true, bono: updated };
}

/**
 * Anula un bono NO pagado con motivo obligatorio.
 * Los bonos pagados NUNCA pueden anularse automáticamente (conservación histórica).
 */
export function annulUnpaidBono(
  bono: BonoProspeccion,
  motivo: string,
  adminUser: string
): { ok: boolean; bono?: BonoProspeccion; error?: string } {
  if (bono.estadoBono === 'PAGADO') {
    return {
      ok: false,
      error: 'Los bonos ya pagados no pueden anularse automáticamente. Deben conservarse como registros históricos y documentarse mediante ajuste administrativo.',
    };
  }
  if (!motivo || motivo.trim().length < 5) {
    return {
      ok: false,
      error: 'Debe ingresar un motivo de anulación claro (mínimo 5 caracteres).',
    };
  }

  const nowIso = new Date().toISOString();
  const updated: BonoProspeccion = {
    ...bono,
    estadoBono: 'ANULADO',
    liquidacionId: '',
    liquidacionMes: '',
    motivoAnulacion: motivo.trim(),
    anuladoPor: adminUser,
    fechaAnulacion: nowIso,
    historial: [
      ...(bono.historial || []),
      {
        id: `bh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fecha: nowIso,
        usuario: adminUser,
        accion: 'ANULACION',
        campo: 'estadoBono',
        valorAnterior: bono.estadoBono,
        valorNuevo: 'ANULADO',
        motivo: motivo.trim(),
      },
    ].slice(-100),
    updatedAt: nowIso,
  };

  return { ok: true, bono: updated };
}

/**
 * Resumen económico consolidado de remuneración de prospección para un periodo (Sección 13).
 * - Nunca suma bonos pendientes de cobro de honorarios como exigibles ni pagados.
 * - Cada bono pagado usa estrictamente su montoSolesDefinitivo congelado al día de su pago.
 * - Los bonos aún no pagados solo muestran importe referencial si se provee una cotización vigente de Google Finance.
 */
export interface ProspectionRemunerationSummary {
  retribucionBasica: number;
  cantidadAlquileresBonificables: number;
  cantidadVentasBonificables: number;
  // Bonos pagados (importes definitivos congelados en PEN)
  bonosAlquilerPagadosPen: number;
  bonosVentaPagadosPen: number;
  totalBonosPagadosPen: number;
  // Bonos incluidos en liquidación pendiente (referencial si hay TC)
  bonosIncluidosUsd: number;
  bonosIncluidosReferencialPen: number | null;
  // Bonos habilitados para pago (referencial si hay TC)
  bonosHabilitadosUsd: number;
  bonosHabilitadosReferencialPen: number | null;
  // Bonos pendientes de cobro de honorarios (NO exigibles, separados claramente)
  bonosPendientesCobroCount: number;
  bonosPendientesCobroUsd: number;
  bonosPendientesCobroReferencialPen: number | null;
  // Totales de retribución diferenciados
  retribucionMensualEstimadaPen: number | null; // básico + pagados + habilitados/incluidos referenciales
  retribucionMensualLiquidadaPen: number;       // básico + bonos pagados (definitivos)
  retribucionEfectivamentePagadaPen: number;    // pagos efectivos de básico + bonos pagados
  saldoPendientePen: number;
}

export function calculateProspectionRemunerationSummary(params: {
  retribucionBasica: number;
  basicoPagadoPen?: number;
  bonos: BonoProspeccion[];
  referentialExchangeRate?: number | null;
}): ProspectionRemunerationSummary {
  const { retribucionBasica, basicoPagadoPen = 0, bonos, referentialExchangeRate } = params;
  const hasRefTc =
    typeof referentialExchangeRate === 'number' &&
    Number.isFinite(referentialExchangeRate) &&
    referentialExchangeRate > 0;

  const activeBonos = bonos.filter((b) => b.estadoBono !== 'ANULADO');
  const pagados = activeBonos.filter((b) => b.estadoBono === 'PAGADO');
  const incluidos = activeBonos.filter((b) => b.estadoBono === 'INCLUIDO_LIQUIDACION');
  const habilitados = activeBonos.filter((b) => b.estadoBono === 'HABILITADO_PAGO');
  const pendientesCobro = activeBonos.filter((b) => b.estadoBono === 'PENDIENTE_COBRO_HONORARIOS');

  // Bonos elegibles o ya pagados (honorarios cobrados)
  const exigiblesOPagados = [...pagados, ...incluidos, ...habilitados];
  const cantidadAlquileresBonificables = exigiblesOPagados.filter(
    (b) => b.tipoOperacion === TipoOperacionCita.ALQUILER
  ).length;
  const cantidadVentasBonificables = exigiblesOPagados.filter(
    (b) => b.tipoOperacion === TipoOperacionCita.VENTA
  ).length;

  // Suma individual de bonos pagados con su TC propio congelado (nunca recalcular con un solo TC mensual)
  const bonosAlquilerPagadosPen = roundMoney2(
    pagados
      .filter((b) => b.tipoOperacion === TipoOperacionCita.ALQUILER)
      .reduce((sum, b) => sum + (b.montoSolesDefinitivo || 0), 0)
  );
  const bonosVentaPagadosPen = roundMoney2(
    pagados
      .filter((b) => b.tipoOperacion === TipoOperacionCita.VENTA)
      .reduce((sum, b) => sum + (b.montoSolesDefinitivo || 0), 0)
  );
  const totalBonosPagadosPen = roundMoney2(bonosAlquilerPagadosPen + bonosVentaPagadosPen);

  const bonosIncluidosUsd = roundMoney2(incluidos.reduce((s, b) => s + b.montoUsd, 0));
  const bonosIncluidosReferencialPen = hasRefTc
    ? roundMoney2(
        incluidos.reduce((s, b) => s + convertUsdBonusToPen(b.montoUsd, referentialExchangeRate!), 0)
      )
    : null;

  const bonosHabilitadosUsd = roundMoney2(habilitados.reduce((s, b) => s + b.montoUsd, 0));
  const bonosHabilitadosReferencialPen = hasRefTc
    ? roundMoney2(
        habilitados.reduce(
          (s, b) => s + convertUsdBonusToPen(b.montoUsd, referentialExchangeRate!),
          0
        )
      )
    : null;

  const bonosPendientesCobroCount = pendientesCobro.length;
  const bonosPendientesCobroUsd = roundMoney2(pendientesCobro.reduce((s, b) => s + b.montoUsd, 0));
  const bonosPendientesCobroReferencialPen = hasRefTc
    ? roundMoney2(
        pendientesCobro.reduce(
          (s, b) => s + convertUsdBonusToPen(b.montoUsd, referentialExchangeRate!),
          0
        )
      )
    : null;

  const retribucionMensualLiquidadaPen = roundMoney2(retribucionBasica + totalBonosPagadosPen);
  const retribucionEfectivamentePagadaPen = roundMoney2(basicoPagadoPen + totalBonosPagadosPen);

  const retribucionMensualEstimadaPen =
    incluidos.length === 0 && habilitados.length === 0
      ? retribucionMensualLiquidadaPen
      : hasRefTc
      ? roundMoney2(
          retribucionMensualLiquidadaPen +
            (bonosIncluidosReferencialPen || 0) +
            (bonosHabilitadosReferencialPen || 0)
        )
      : null;

  const saldoBasico = roundMoney2(Math.max(0, retribucionBasica - basicoPagadoPen));
  const saldoPendientePen =
    hasRefTc && (incluidos.length > 0 || habilitados.length > 0)
      ? roundMoney2(
          saldoBasico +
            (bonosIncluidosReferencialPen || 0) +
            (bonosHabilitadosReferencialPen || 0)
        )
      : saldoBasico;

  return {
    retribucionBasica: roundMoney2(retribucionBasica),
    cantidadAlquileresBonificables,
    cantidadVentasBonificables,
    bonosAlquilerPagadosPen,
    bonosVentaPagadosPen,
    totalBonosPagadosPen,
    bonosIncluidosUsd,
    bonosIncluidosReferencialPen,
    bonosHabilitadosUsd,
    bonosHabilitadosReferencialPen,
    bonosPendientesCobroCount,
    bonosPendientesCobroUsd,
    bonosPendientesCobroReferencialPen,
    retribucionMensualEstimadaPen,
    retribucionMensualLiquidadaPen,
    retribucionEfectivamentePagadaPen,
    saldoPendientePen,
  };
}

export function getEstadoCobroHonorariosLabel(estado: EstadoCobroHonorariosProspeccion): string {
  switch (estado) {
    case 'COBRADO':
      return 'Cobrado';
    case 'COBRO_PARCIAL':
      return 'Cobro parcial';
    case 'PENDIENTE_COBRO':
    default:
      return 'Pendiente de cobro';
  }
}

export function getEstadoBonoProspeccionLabel(estado: EstadoBonoProspeccion): string {
  switch (estado) {
    case 'PENDIENTE_COBRO_HONORARIOS':
      return 'Pendiente de cobro de honorarios';
    case 'HABILITADO_PAGO':
      return 'Habilitado para pago';
    case 'INCLUIDO_LIQUIDACION':
      return 'Incluido en liquidación';
    case 'PAGADO':
      return 'Pagado';
    case 'ANULADO':
      return 'Anulado';
    default:
      return estado;
  }
}

export function getEstadoBonoProspeccionBadge(estado: EstadoBonoProspeccion): string {
  switch (estado) {
    case 'PAGADO':
      return 'text-emerald-300 bg-emerald-500/15 border border-emerald-500/35';
    case 'HABILITADO_PAGO':
      return 'text-sky-300 bg-sky-500/15 border border-sky-500/35';
    case 'INCLUIDO_LIQUIDACION':
      return 'text-indigo-300 bg-indigo-500/15 border border-indigo-500/35';
    case 'ANULADO':
      return 'text-rose-300 bg-rose-500/15 border border-rose-500/35';
    case 'PENDIENTE_COBRO_HONORARIOS':
    default:
      return 'text-amber-300 bg-amber-500/15 border border-amber-500/35';
  }
}
