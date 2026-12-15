/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Asistente,
  BonoProspeccion,
  Cita,
  ConfigGeneral,
  DEFAULT_BASICO_PROSPECCION,
  EstadoCierre,
  LiquidacionMensual,
  PagoBloqueEstado,
  RmvHistoryEntry,
  RxhEstado,
  TipoOperacionCita,
  TramoSalarialAplicado,
} from '../types';
import { formatToDDMMYYYY, getLocalDateString } from './date';
import {
  calculateProspectionRemunerationSummary,
  getActiveBasicoProspeccionForDate,
  getEffectiveBasicoProspeccionHistory,
  getEffectiveNewSchemeDate,
  isPeriodUnderNewProspectionScheme,
  ProspectionRemunerationSummary,
} from './prospectionBonuses';

/**
 * Redondeo monetario estándar a 2 decimales (S/ 0.01).
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Normaliza y ordena cronológicamente el historial de RMV.
 * Si no existe historial previo (registros antiguos), sintetiza una entrada base con la RMV vigente.
 */
export function getEffectiveRmvHistory(config: ConfigGeneral): RmvHistoryEntry[] {
  const baseRmv = typeof config.rmvVigente === 'number' && config.rmvVigente > 0 ? config.rmvVigente : 1130;
  const raw = config.historialRmv;
  if (!raw || raw.length === 0) {
    return [
      {
        id: 'rmv-inicial',
        monto: baseRmv,
        fechaVigencia: '2020-01-01',
        observacion: 'RMV vigente inicial',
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
 * Obtiene la RMV vigente para una fecha YYYY-MM-DD dada.
 */
export function getActiveRmvForDate(
  history: RmvHistoryEntry[],
  dateYYYYMMDD: string,
  fallbackRmv = 1130
): number {
  if (!history || history.length === 0) return fallbackRmv;
  const sorted = [...history].sort((a, b) => {
    const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
    if (cmp !== 0) return cmp;
    return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
  });
  let active = sorted[0].monto;
  let foundBeforeOrEqual = false;
  for (const entry of sorted) {
    if (entry.fechaVigencia <= dateYYYYMMDD) {
      active = entry.monto;
      foundBeforeOrEqual = true;
    }
  }
  return foundBeforeOrEqual ? active : fallbackRmv;
}

export interface ProportionalSalaryOptions {
  fechaIngreso?: string; // YYYY-MM-DD
}

export interface ProportionalSalaryResult {
  mes: string;
  sueldoBase: number;
  sueldoQ1: number;
  sueldoQ2: number;
  tramos: TramoSalarialAplicado[];
  huboVariacionEnMes: boolean;
  prorrateadoPorIngreso: boolean;
  diasComputados: number;
  notaDia31?: string;
  notaProrrateo?: string;
}

/**
 * Calcula el sueldo mensual proporcional bajo el criterio aprobado:
 * - Mes comercial fijo de 30 días (Q1: días 1-15, Q2: días 16-30).
 * - Redondeo a 2 decimales por cada tramo de vigencia.
 * - Soporta variaciones de RMV en cualquier día del mes (1ra o 2da quincena y múltiples cambios).
 * - Soporta prorrateo automático por fecha de ingreso del colaborador en el mes o meses futuros.
 */
export function calculateProportionalSalaryForMonth(
  mesYYYYMM: string,
  history: RmvHistoryEntry[],
  fallbackRmv = 1130,
  options?: ProportionalSalaryOptions
): ProportionalSalaryResult {
  const sorted = [...history].sort((a, b) => {
    const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
    if (cmp !== 0) return cmp;
    return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
  });

  // Cambios de RMV con vigencia dentro del mes (días 2 al 30)
  const changesMap = new Map<number, RmvHistoryEntry>();
  let hasDay31Change = false;

  for (const entry of sorted) {
    if (entry.fechaVigencia.startsWith(`${mesYYYYMM}-`)) {
      const dayNum = parseInt(entry.fechaVigencia.slice(8, 10), 10);
      if (dayNum >= 2 && dayNum <= 30) {
        changesMap.set(dayNum, entry);
      } else if (dayNum === 31) {
        hasDay31Change = true;
      }
    }
  }

  const changeDays = Array.from(changesMap.keys()).sort((a, b) => a - b);
  const notaDia31 = hasDay31Change
    ? 'Una variación con vigencia el día 31 aplica desde el día 1 del mes siguiente bajo el criterio de mes comercial de 30 días.'
    : undefined;

  // Evaluación de fecha de ingreso del colaborador
  const rawIngreso = options?.fechaIngreso?.trim() || '';
  const hasValidIngreso = /^\d{4}-\d{2}-\d{2}$/.test(rawIngreso);
  let effectiveStartDay = 1;
  let prorrateadoPorIngreso = false;

  if (hasValidIngreso) {
    const ingMonth = rawIngreso.slice(0, 7);
    const ingDay = parseInt(rawIngreso.slice(8, 10), 10);

    if (mesYYYYMM < ingMonth) {
      return {
        mes: mesYYYYMM,
        sueldoBase: 0,
        sueldoQ1: 0,
        sueldoQ2: 0,
        tramos: [],
        huboVariacionEnMes: changeDays.length > 0,
        prorrateadoPorIngreso: true,
        diasComputados: 0,
        notaDia31,
        notaProrrateo: `Ingreso registrado el ${formatToDDMMYYYY(rawIngreso)} (posterior al periodo consultado).`,
      };
    }

    if (mesYYYYMM === ingMonth) {
      if (ingDay === 31) {
        return {
          mes: mesYYYYMM,
          sueldoBase: 0,
          sueldoQ1: 0,
          sueldoQ2: 0,
          tramos: [],
          huboVariacionEnMes: changeDays.length > 0,
          prorrateadoPorIngreso: true,
          diasComputados: 0,
          notaDia31,
          notaProrrateo: `Ingreso registrado el ${formatToDDMMYYYY(rawIngreso)} (día 31): bajo mes comercial de 30 días corresponde 0 días en este periodo.`,
        };
      }
      if (ingDay >= 2 && ingDay <= 30) {
        effectiveStartDay = ingDay;
        prorrateadoPorIngreso = true;
      }
    }
  }

  const getEntryAtDay = (day: number): { monto: number; fechaVigencia: string } => {
    const dayStr = `${mesYYYYMM}-${String(day).padStart(2, '0')}`;
    let activeEntry: RmvHistoryEntry | null = null;
    for (const entry of sorted) {
      if (entry.fechaVigencia <= dayStr) {
        activeEntry = entry;
      }
    }
    return {
      monto: activeEntry ? activeEntry.monto : fallbackRmv,
      fechaVigencia: activeEntry ? activeEntry.fechaVigencia : dayStr,
    };
  };

  // Construye tramos dentro de un bloque [startDay..endDay]
  const buildBlock = (
    startDay: number,
    endDay: number,
    quincena: 1 | 2
  ): TramoSalarialAplicado[] => {
    if (startDay > endDay) return [];

    const startEntry = getEntryAtDay(startDay);
    const tramos: TramoSalarialAplicado[] = [];
    let cursorDay = startDay;
    let currentRmv = startEntry.monto;
    let currentVigencia = startEntry.fechaVigencia;

    const relevantChanges = changeDays.filter((d) => d > startDay && d <= endDay);
    for (const cDay of relevantChanges) {
      const prevEnd = cDay - 1;
      if (prevEnd >= cursorDay) {
        const dias = prevEnd - cursorDay + 1;
        tramos.push({
          rmv: currentRmv,
          desdeDia: cursorDay,
          hastaDia: prevEnd,
          dias,
          quincena,
          monto: round2((currentRmv / 30) * dias),
          fechaVigencia: currentVigencia,
        });
      }
      const nextEntry = changesMap.get(cDay)!;
      cursorDay = cDay;
      currentRmv = nextEntry.monto;
      currentVigencia = nextEntry.fechaVigencia;
    }

    if (cursorDay <= endDay) {
      const dias = endDay - cursorDay + 1;
      tramos.push({
        rmv: currentRmv,
        desdeDia: cursorDay,
        hastaDia: endDay,
        dias,
        quincena,
        monto: round2((currentRmv / 30) * dias),
        fechaVigencia: currentVigencia,
      });
    }

    return tramos;
  };

  // Q1: días [effectiveStartDay..15] (vacío si ingresó del día 16 en adelante)
  const q1Tramos = effectiveStartDay <= 15 ? buildBlock(effectiveStartDay, 15, 1) : [];

  // Q2: días [max(16, effectiveStartDay)..30]
  const q2StartDay = Math.max(16, effectiveStartDay);
  const q2Tramos = buildBlock(q2StartDay, 30, 2);

  const sueldoQ1 = round2(q1Tramos.reduce((sum, t) => sum + t.monto, 0));
  const sueldoQ2 = round2(q2Tramos.reduce((sum, t) => sum + t.monto, 0));
  const sueldoBase = round2(sueldoQ1 + sueldoQ2);
  const tramos = [...q1Tramos, ...q2Tramos];
  const diasComputados = tramos.reduce((sum, t) => sum + t.dias, 0);
  const q1Dias = q1Tramos.reduce((sum, t) => sum + t.dias, 0);
  const q2Dias = q2Tramos.reduce((sum, t) => sum + t.dias, 0);

  const distinctRmvs = new Set(tramos.map((t) => t.rmv));
  const huboVariacionEnMes =
    distinctRmvs.size > 1 || changeDays.some((d) => d >= effectiveStartDay && d <= 30);

  let notaProrrateo: string | undefined;
  if (prorrateadoPorIngreso) {
    notaProrrateo = `Ingreso el ${formatToDDMMYYYY(rawIngreso)}: cálculo proporcional sobre ${diasComputados} días comerciales (Q1: ${q1Dias} d., Q2: ${q2Dias} d.).`;
  }

  return {
    mes: mesYYYYMM,
    sueldoBase,
    sueldoQ1,
    sueldoQ2,
    tramos,
    huboVariacionEnMes,
    prorrateadoPorIngreso,
    diasComputados,
    notaDia31,
    notaProrrateo,
  };
}

/**
 * Determina la retribución básica mensual de un colaborador de prospección para un mes YYYY-MM:
 * - Para periodos a partir de la fecha de vigencia del nuevo esquema: utiliza la retribución básica
 *   fija de prospección (S/ 1,500.00, independiente de la RMV). No cambia si varía la RMV en Perú.
 * - Para periodos históricos anteriores: conserva el historial de RMV vigente de esa fecha sin recalcular.
 * - Respeta un sueldo personalizado explícito únicamente si fue definido distinto a RMV/1130/1500.
 */
export function resolveCollaboratorSalaryForMonth(
  asistente: Asistente,
  mesYYYYMM: string,
  config: ConfigGeneral
): ProportionalSalaryResult & { esPersonalizado: boolean; esquemaFijoProspeccion: boolean } {
  const underNewScheme = isPeriodUnderNewProspectionScheme(mesYYYYMM, config);

  if (underNewScheme) {
    const fixedHistory = getEffectiveBasicoProspeccionHistory(config);
    const fixedAsRmvEntries: RmvHistoryEntry[] = fixedHistory.map((item) => ({
      id: item.id,
      monto: item.monto,
      fechaVigencia: item.fechaVigencia,
      observacion: item.observacion,
      fechaRegistro: item.fechaRegistro,
    }));
    const legacyHistory = getEffectiveRmvHistory(config);
    const schemeStart = getEffectiveNewSchemeDate(config);
    // Combinar historial previo (solo si el cambio ocurre a mitad del mes) con el nuevo esquema fijo independiente de RMV
    const mergedHistory: RmvHistoryEntry[] = [
      ...legacyHistory.filter((h) => h.fechaVigencia < schemeStart),
      ...fixedAsRmvEntries,
    ];
    const currentFixed =
      getActiveBasicoProspeccionForDate(config, getLocalDateString()) ??
      config.basicoProspeccionVigente ??
      DEFAULT_BASICO_PROSPECCION;

    const knownStandardValues = new Set<number>([
      1130,
      DEFAULT_BASICO_PROSPECCION,
      config.rmvVigente,
      currentFixed,
      ...legacyHistory.map((h) => h.monto),
      ...fixedHistory.map((h) => h.monto),
    ]);

    const usesStandardFixed = !asistente.sueldoBasico || knownStandardValues.has(asistente.sueldoBasico);
    if (usesStandardFixed) {
      const prop = calculateProportionalSalaryForMonth(mesYYYYMM, mergedHistory, currentFixed, {
        fechaIngreso: asistente.fechaIngreso,
      });
      return { ...prop, esPersonalizado: false, esquemaFijoProspeccion: true };
    }
  } else {
    const history = getEffectiveRmvHistory(config);
    const currentRmv = getActiveRmvForDate(history, `${mesYYYYMM}-15`, config.rmvVigente);
    const knownRmvs = new Set<number>([
      1130,
      config.rmvVigente,
      currentRmv,
      ...history.map((h) => h.monto),
    ]);

    const usesStandardRmv = !asistente.sueldoBasico || knownRmvs.has(asistente.sueldoBasico);

    if (usesStandardRmv) {
      const prop = calculateProportionalSalaryForMonth(mesYYYYMM, history, config.rmvVigente, {
        fechaIngreso: asistente.fechaIngreso,
      });
      return { ...prop, esPersonalizado: false, esquemaFijoProspeccion: false };
    }
  }

  // Sueldo personalizado explícito del colaborador: se respeta monto y se prorratea si ingresó en el mes
  const customTotal = round2(asistente.sueldoBasico);
  const rawIngreso = asistente.fechaIngreso?.trim() || '';
  const hasValidIngreso = /^\d{4}-\d{2}-\d{2}$/.test(rawIngreso);

  if (hasValidIngreso) {
    const ingMonth = rawIngreso.slice(0, 7);
    const ingDay = parseInt(rawIngreso.slice(8, 10), 10);

    if (mesYYYYMM < ingMonth) {
      return {
        mes: mesYYYYMM,
        sueldoBase: 0,
        sueldoQ1: 0,
        sueldoQ2: 0,
        tramos: [],
        huboVariacionEnMes: false,
        prorrateadoPorIngreso: true,
        diasComputados: 0,
        notaProrrateo: `Ingreso registrado el ${formatToDDMMYYYY(rawIngreso)} (posterior al periodo consultado).`,
        esPersonalizado: true,
        esquemaFijoProspeccion: underNewScheme,
      };
    }

    if (mesYYYYMM === ingMonth && ingDay === 31) {
      return {
        mes: mesYYYYMM,
        sueldoBase: 0,
        sueldoQ1: 0,
        sueldoQ2: 0,
        tramos: [],
        huboVariacionEnMes: false,
        prorrateadoPorIngreso: true,
        diasComputados: 0,
        notaProrrateo: `Ingreso registrado el ${formatToDDMMYYYY(rawIngreso)} (día 31): bajo mes comercial de 30 días corresponde 0 días en este periodo.`,
        esPersonalizado: true,
        esquemaFijoProspeccion: underNewScheme,
      };
    }

    if (mesYYYYMM === ingMonth && ingDay >= 2 && ingDay <= 30) {
      const tramos: TramoSalarialAplicado[] = [];
      let q1 = 0;
      let q1Dias = 0;
      if (ingDay <= 15) {
        q1Dias = 15 - ingDay + 1;
        q1 = round2((customTotal / 30) * q1Dias);
        tramos.push({
          rmv: customTotal,
          desdeDia: ingDay,
          hastaDia: 15,
          dias: q1Dias,
          quincena: 1,
          monto: q1,
          fechaVigencia: rawIngreso,
        });
      }
      const q2Start = Math.max(16, ingDay);
      const q2Dias = 30 - q2Start + 1;
      const q2 = round2((customTotal / 30) * q2Dias);
      tramos.push({
        rmv: customTotal,
        desdeDia: q2Start,
        hastaDia: 30,
        dias: q2Dias,
        quincena: 2,
        monto: q2,
        fechaVigencia: rawIngreso,
      });

      const diasComputados = q1Dias + q2Dias;
      return {
        mes: mesYYYYMM,
        sueldoBase: round2(q1 + q2),
        sueldoQ1: q1,
        sueldoQ2: q2,
        tramos,
        huboVariacionEnMes: false,
        prorrateadoPorIngreso: true,
        diasComputados,
        notaProrrateo: `Ingreso el ${formatToDDMMYYYY(rawIngreso)}: cálculo proporcional sobre ${diasComputados} días comerciales (Q1: ${q1Dias} d., Q2: ${q2Dias} d.).`,
        esPersonalizado: true,
        esquemaFijoProspeccion: underNewScheme,
      };
    }
  }

  const q1 = round2(customTotal / 2);
  const q2 = round2(customTotal - q1);
  return {
    mes: mesYYYYMM,
    sueldoBase: customTotal,
    sueldoQ1: q1,
    sueldoQ2: q2,
    tramos: [
      {
        rmv: customTotal,
        desdeDia: 1,
        hastaDia: 15,
        dias: 15,
        quincena: 1,
        monto: q1,
        fechaVigencia: rawIngreso || `${mesYYYYMM}-01`,
      },
      {
        rmv: customTotal,
        desdeDia: 16,
        hastaDia: 30,
        dias: 15,
        quincena: 2,
        monto: q2,
        fechaVigencia: rawIngreso || `${mesYYYYMM}-01`,
      },
    ],
    huboVariacionEnMes: false,
    prorrateadoPorIngreso: false,
    diasComputados: 30,
    esPersonalizado: true,
    esquemaFijoProspeccion: underNewScheme,
  };
}

export function computePagoEstado(calculado: number, pagado: number): PagoBloqueEstado {
  const calc = round2(Math.max(0, calculado));
  const paid = round2(Math.max(0, pagado));
  if (paid <= 0) {
    return calc === 0 ? 'pagado' : 'pendiente';
  }
  if (paid + 0.005 >= calc) {
    return 'pagado';
  }
  return 'parcial';
}

export interface MonthlyPayrollRow {
  asistente: Asistente;
  esPersonalizado: boolean;
  esCerradaHistorica: boolean;
  esquemaProspeccionV2: boolean;
  sueldoBase: number;
  sueldoQ1: number;
  sueldoQ2: number;
  tramos: TramoSalarialAplicado[];
  prorrateadoPorIngreso: boolean;
  huboVariacionEnMes: boolean;
  diasComputados: number;
  notaDia31?: string;
  notaProrrateo?: string;
  closedCitas: Cita[];
  liquidatedCitas: Cita[];
  // Bonos del nuevo esquema USD/PEN vinculados al colaborador en el periodo
  bonosProspeccionPeriodo: BonoProspeccion[];
  remuneracionV2Summary?: ProspectionRemunerationSummary;
  bonosVenta: number;
  bonosAlquiler: number;
  bonosPendientes: number;
  bonosLiquidados: number;
  totalBonos: number;
  adelantosAdicionales: number;
  totalMensual: number;
  // Bloque Quincena
  quincenaProgramada: number;
  quincenaPagada: number;
  quincenaSaldo: number;
  quincenaEstado: PagoBloqueEstado;
  quincenaFechaPago: string;
  // Bloque Fin de Mes
  finMesCalculado: number;
  finMesPagado: number;
  finMesSaldo: number;
  finMesEstado: PagoBloqueEstado;
  finMesFechaPago: string;
  // Totales de caja del periodo
  totalPagado: number;
  saldoPendiente: number;
  // Control RxH independiente
  rxhQuincenaEstado: RxhEstado;
  rxhQuincenaFecha: string;
  rxhQuincenaNumero: string;
  rxhFinMesEstado: RxhEstado;
  rxhFinMesFecha: string;
  rxhFinMesNumero: string;
  existingLiq?: LiquidacionMensual;
}

/**
 * Calcula la fila de planilla dinámica para un colaborador y mes YYYY-MM,
 * respetando de forma inmutable las liquidaciones históricas ya cerradas.
 */
export function buildMonthlyPayrollRow(
  asistente: Asistente,
  mesYYYYMM: string,
  citas: Cita[],
  config: ConfigGeneral,
  existingLiq?: LiquidacionMensual,
  bonosProspeccionAll: BonoProspeccion[] = [],
  referentialExchangeRate?: number | null
): MonthlyPayrollRow {
  const assistantCitas = citas.filter(
    (c) => c.asistenteId === asistente.id && c.fechaCierre && c.fechaCierre.startsWith(mesYYYYMM)
  );
  const closedCitas = assistantCitas.filter((c) => c.estadoCierre === EstadoCierre.CERRADO);
  const liquidatedCitas = assistantCitas.filter((c) => c.estadoCierre === EstadoCierre.LIQUIDADO);

  const bonosPeriodo = bonosProspeccionAll.filter((b) => {
    if (b.asistenteId !== asistente.id || b.estadoBono === 'ANULADO') return false;
    if (b.liquidacionMes) return b.liquidacionMes === mesYYYYMM;
    if (b.fechaPago) return b.fechaPago.startsWith(mesYYYYMM);
    if (b.fechaCobroHonorarios) return b.fechaCobroHonorarios.startsWith(mesYYYYMM);
    return (b.fechaCierre || '').startsWith(mesYYYYMM);
  });

  const isLegacyClosed =
    !!existingLiq &&
    existingLiq.estado === 'PAGADO' &&
    !existingLiq.esquemaProspeccionV2 &&
    (existingLiq.cerradaHistorica || existingLiq.finMesEstado === undefined);

  if (existingLiq && isLegacyClosed) {
    // Preservación estricta de liquidaciones históricas cerradas: no recalcular montos cerrados
    const sueldoBase = round2(existingLiq.sueldoBasico);
    const sueldoQ1 = existingLiq.sueldoQuincena1 ?? round2(sueldoBase / 2);
    const sueldoQ2 = existingLiq.sueldoQuincena2 ?? round2(sueldoBase - sueldoQ1);
    const totalBonos = round2(existingLiq.totalBonos);

    const relatedCitas = citas.filter((c) => existingLiq.citasLiquidadasIds?.includes(c.id));
    const bonosVenta =
      existingLiq.bonosVenta ??
      round2(
        relatedCitas
          .filter((c) => c.tipoOperacion === TipoOperacionCita.VENTA)
          .reduce((s, c) => s + c.montoBono, 0)
      );
    const bonosAlquiler =
      existingLiq.bonosAlquiler ??
      round2(
        relatedCitas
          .filter((c) => c.tipoOperacion === TipoOperacionCita.ALQUILER)
          .reduce((s, c) => s + c.montoBono, 0)
      );

    const qProg = existingLiq.quincenaProgramada ?? round2(existingLiq.montoAdelantoQuincena || 0);
    const qPag = existingLiq.quincenaPagada ?? round2(existingLiq.montoAdelantoQuincena || 0);
    const fCalc = existingLiq.finMesCalculado ?? round2(existingLiq.montoTotal);
    const fPag = existingLiq.finMesPagado ?? round2(existingLiq.montoTotal);
    const adelantos = existingLiq.adelantosAdicionales ?? 0;

    const totalMensual = round2(sueldoBase + totalBonos);
    const totalPagado = round2(qPag + fPag + adelantos);
    const saldoPendiente = round2(Math.max(0, totalMensual - totalPagado));

    const legacyTramos = existingLiq.tramosAplicados || [
      {
        rmv: sueldoBase,
        desdeDia: 1,
        hastaDia: 30,
        dias: 30,
        quincena: 1,
        monto: sueldoBase,
        fechaVigencia: `${mesYYYYMM}-01`,
      },
    ];
    const legacyDias = legacyTramos.reduce((s, t) => s + t.dias, 0);

    return {
      asistente,
      esPersonalizado: false,
      esCerradaHistorica: true,
      esquemaProspeccionV2: false,
      sueldoBase,
      sueldoQ1,
      sueldoQ2,
      tramos: legacyTramos,
      prorrateadoPorIngreso: legacyDias < 30,
      huboVariacionEnMes: new Set(legacyTramos.map((t) => t.rmv)).size > 1,
      diasComputados: legacyDias,
      closedCitas,
      liquidatedCitas,
      bonosProspeccionPeriodo: bonosPeriodo,
      bonosVenta,
      bonosAlquiler,
      bonosPendientes: round2(closedCitas.reduce((s, c) => s + c.montoBono, 0)),
      bonosLiquidados: totalBonos,
      totalBonos,
      adelantosAdicionales: adelantos,
      totalMensual,
      quincenaProgramada: qProg,
      quincenaPagada: qPag,
      quincenaSaldo: round2(Math.max(0, qProg - qPag)),
      quincenaEstado: existingLiq.quincenaEstado || (qProg > 0 ? 'pagado' : 'pendiente'),
      quincenaFechaPago: existingLiq.quincenaFechaPago || existingLiq.fechaPagoAdelanto || '',
      finMesCalculado: fCalc,
      finMesPagado: fPag,
      finMesSaldo: round2(Math.max(0, fCalc - fPag)),
      finMesEstado: existingLiq.finMesEstado || 'pagado',
      finMesFechaPago: existingLiq.finMesFechaPago || existingLiq.fechaPago || '',
      totalPagado,
      saldoPendiente,
      rxhQuincenaEstado:
        existingLiq.rxhQuincenaEstado || (existingLiq.reciboAdelantoEntregado ? 'recibido' : 'pendiente'),
      rxhQuincenaFecha: existingLiq.rxhQuincenaFecha || '',
      rxhQuincenaNumero: existingLiq.rxhQuincenaNumero || '',
      rxhFinMesEstado:
        existingLiq.rxhFinMesEstado || (existingLiq.reciboHonorariosEntregado ? 'recibido' : 'pendiente'),
      rxhFinMesFecha: existingLiq.rxhFinMesFecha || '',
      rxhFinMesNumero: existingLiq.rxhFinMesNumero || '',
      existingLiq,
    };
  }

  // Cálculo dinámico para periodo activo o en curso
  const salaryCalc = resolveCollaboratorSalaryForMonth(asistente, mesYYYYMM, config);
  const useV2Scheme = salaryCalc.esquemaFijoProspeccion;

  let bonosVenta = 0;
  let bonosAlquiler = 0;
  let bonosPendientes = 0;
  let bonosLiquidados = 0;
  let totalBonos = 0;
  let remuneracionV2Summary: ProspectionRemunerationSummary | undefined;

  if (useV2Scheme) {
    // Nuevo esquema: los bonos definitivos provienen exclusivamente de bonos_prospeccion pagados (TC propio congelado)
    // Los bonos pendientes de cobro de honorarios NUNCA se suman como exigibles ni pagados.
    remuneracionV2Summary = calculateProspectionRemunerationSummary({
      retribucionBasica: salaryCalc.sueldoBase,
      basicoPagadoPen: round2((existingLiq?.quincenaPagada || 0) + (existingLiq?.finMesPagado || 0)),
      bonos: bonosPeriodo,
      referentialExchangeRate,
    });
    bonosVenta = remuneracionV2Summary.bonosVentaPagadosPen;
    bonosAlquiler = remuneracionV2Summary.bonosAlquilerPagadosPen;
    bonosLiquidados = remuneracionV2Summary.totalBonosPagadosPen;
    bonosPendientes = round2(
      (remuneracionV2Summary.bonosHabilitadosReferencialPen || 0) +
        (remuneracionV2Summary.bonosIncluidosReferencialPen || 0)
    );
    totalBonos = remuneracionV2Summary.totalBonosPagadosPen;
  } else {
    // Periodo histórico anterior a la vigencia del nuevo esquema
    const allCitasInMonth = [...closedCitas, ...liquidatedCitas];
    bonosVenta = round2(
      allCitasInMonth
        .filter((c) => c.tipoOperacion === TipoOperacionCita.VENTA)
        .reduce((s, c) => s + c.montoBono, 0)
    );
    bonosAlquiler = round2(
      allCitasInMonth
        .filter((c) => c.tipoOperacion === TipoOperacionCita.ALQUILER)
        .reduce((s, c) => s + c.montoBono, 0)
    );
    bonosPendientes = round2(closedCitas.reduce((s, c) => s + c.montoBono, 0));
    bonosLiquidados = round2(liquidatedCitas.reduce((s, c) => s + c.montoBono, 0));
    totalBonos = round2(bonosPendientes + bonosLiquidados);
  }

  const adelantosAdicionales = round2(existingLiq?.adelantosAdicionales ?? 0);

  const totalMensual = round2(salaryCalc.sueldoBase + totalBonos);

  // Por defecto, quincena programada = sueldoQ1 (50% del básico mensual)
  const defaultQuincena = salaryCalc.sueldoQ1;
  const quincenaProgramada = round2(
    existingLiq?.quincenaProgramada !== undefined
      ? existingLiq.quincenaProgramada
      : existingLiq?.montoAdelantoQuincena && existingLiq.montoAdelantoQuincena > 0
      ? existingLiq.montoAdelantoQuincena
      : defaultQuincena
  );

  const quincenaPagada = round2(
    existingLiq?.quincenaPagada !== undefined
      ? existingLiq.quincenaPagada
      : existingLiq?.montoAdelantoQuincena || 0
  );

  const finMesCalculado = round2(
    Math.max(0, (useV2Scheme ? salaryCalc.sueldoBase : totalMensual) - adelantosAdicionales - quincenaProgramada)
  );
  const finMesPagado = round2(
    existingLiq?.finMesPagado !== undefined
      ? existingLiq.finMesPagado
      : existingLiq?.estado === 'PAGADO'
      ? finMesCalculado
      : 0
  );

  // En el nuevo esquema, los bonos pagados individualmente se contabilizan como efectivamente pagados junto al básico
  const totalPagado = round2(
    quincenaPagada + finMesPagado + adelantosAdicionales + (useV2Scheme ? totalBonos : 0)
  );
  const saldoPendiente = round2(Math.max(0, totalMensual - totalPagado));

  const quincenaEstado =
    existingLiq?.quincenaEstado || computePagoEstado(quincenaProgramada, quincenaPagada);
  const finMesEstado =
    existingLiq?.finMesEstado || computePagoEstado(finMesCalculado, finMesPagado);

  return {
    asistente,
    esPersonalizado: salaryCalc.esPersonalizado,
    esCerradaHistorica: false,
    esquemaProspeccionV2: useV2Scheme,
    sueldoBase: salaryCalc.sueldoBase,
    sueldoQ1: salaryCalc.sueldoQ1,
    sueldoQ2: salaryCalc.sueldoQ2,
    tramos: salaryCalc.tramos,
    prorrateadoPorIngreso: salaryCalc.prorrateadoPorIngreso,
    huboVariacionEnMes: salaryCalc.huboVariacionEnMes,
    diasComputados: salaryCalc.diasComputados,
    notaDia31: salaryCalc.notaDia31,
    notaProrrateo: salaryCalc.notaProrrateo,
    closedCitas,
    liquidatedCitas,
    bonosProspeccionPeriodo: bonosPeriodo,
    remuneracionV2Summary,
    bonosVenta,
    bonosAlquiler,
    bonosPendientes,
    bonosLiquidados,
    totalBonos,
    adelantosAdicionales,
    totalMensual,
    quincenaProgramada,
    quincenaPagada,
    quincenaSaldo: round2(Math.max(0, quincenaProgramada - quincenaPagada)),
    quincenaEstado,
    quincenaFechaPago: existingLiq?.quincenaFechaPago || existingLiq?.fechaPagoAdelanto || '',
    finMesCalculado,
    finMesPagado,
    finMesSaldo: round2(Math.max(0, finMesCalculado - finMesPagado)),
    finMesEstado,
    finMesFechaPago:
      existingLiq?.finMesFechaPago || (existingLiq?.estado === 'PAGADO' ? existingLiq.fechaPago : ''),
    totalPagado,
    saldoPendiente,
    rxhQuincenaEstado:
      existingLiq?.rxhQuincenaEstado || (existingLiq?.reciboAdelantoEntregado ? 'recibido' : 'pendiente'),
    rxhQuincenaFecha: existingLiq?.rxhQuincenaFecha || '',
    rxhQuincenaNumero: existingLiq?.rxhQuincenaNumero || '',
    rxhFinMesEstado:
      existingLiq?.rxhFinMesEstado || (existingLiq?.reciboHonorariosEntregado ? 'recibido' : 'pendiente'),
    rxhFinMesFecha: existingLiq?.rxhFinMesFecha || '',
    rxhFinMesNumero: existingLiq?.rxhFinMesNumero || '',
    existingLiq,
  };
}
