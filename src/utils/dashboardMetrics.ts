import {
  Asistente,
  BonoProspeccion,
  Cita,
  ConfigGeneral,
  DatosEconomicosOperacion,
  EstadoCita,
  EstadoCierre,
  EstadoOperacionComercial,
  InteresadoComercialEntry,
  LiquidacionMensual,
  ObjetivoAsistente,
  OperacionComercial,
  TipoOperacionCita,
} from '../types';
import {
  DashboardPeriodKey,
  diffDaysYmd,
  getLocalDateString,
  isDateInRange,
  resolveDashboardPeriodRange,
} from './date';
import {
  getEffectiveModalidad,
  getOperacionEstadoLabel,
  groupCommercialTotalsByCurrency,
  normalizeOperacionEstado,
} from './commercial';
import { getEffectiveMotivoCancelacion } from './citaStatus';
import { getActiveBasicoProspeccionForDate, roundMoney2 } from './prospectionBonuses';
import type { KpiDelta } from '../components/dashboard/KpiCard';

export interface DashboardFilterState {
  periodKey: DashboardPeriodKey;
  customFrom: string;
  customTo: string;
  asistenteId: string; // 'TODOS' or id
  distrito: string; // 'TODOS' or distrito
  tipoInmueble: string; // 'TODOS' or tipo
  tipoOperacion: 'TODOS' | 'Venta' | 'Alquiler';
}

export interface DrilldownRecord {
  id: string;
  kind: 'CITA' | 'OPERACION' | 'BONO' | 'INTERESADO';
  title: string;
  subtitle: string;
  date: string;
  status: string;
  amountLabel?: string;
  asistente?: string;
  citaId?: string;
  operacionId?: string;
}

export interface FunnelStepMetric {
  orden: number;
  etapa: string;
  unidad: string;
  cantidad: number;
  pctAnterior: number | null;
  pctInicial: number | null;
  color: string;
  nota: string;
}

export function safePct(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function formatRatioPct(val: number | null): string {
  if (val === null) return 'Sin datos suficientes';
  return `${val.toFixed(1)}%`;
}

export function formatAvgDays(values: number[]): string {
  if (values.length === 0) return 'Sin datos suficientes';
  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  return `${avg.toFixed(1)} días`;
}

export function computeValidDelta(current: number, previous: number | null): KpiDelta | null {
  if (previous === null || previous <= 0) return null;
  const pct = ((current - previous) / previous) * 100;
  if (!Number.isFinite(pct)) return null;
  return {
    pct: Math.round(pct * 10) / 10,
    previousValue: previous,
  };
}

function matchesTipoOperacionFilter(
  opType: string | undefined,
  filterVal: DashboardFilterState['tipoOperacion']
): boolean {
  if (filterVal === 'TODOS') return true;
  const norm = (opType || '').toLowerCase();
  if (filterVal === 'Venta') return norm === 'venta';
  if (filterVal === 'Alquiler') return norm === 'alquiler';
  return true;
}

function getCitaPrimaryDate(c: Cita): string {
  return (c.fechaLlamada || c.fechaCita || c.fechaCierre || '').slice(0, 10);
}

function getOperacionPrimaryDate(op: OperacionComercial): string {
  return (op.fechaCierre || op.fechaCaptacion || op.fechaCreacion || '').slice(0, 10);
}

export function filterCitasByRange(
  citas: Cita[],
  filters: DashboardFilterState,
  from: string | null,
  to: string | null,
  onlyProspectionModalidad = false,
  asistentesById?: Map<string, Asistente>
): Cita[] {
  return citas.filter((c) => {
    if (onlyProspectionModalidad) {
      const as = asistentesById?.get(c.asistenteId);
      const mod = c.modalidadOrigen || (as ? getEffectiveModalidad(as) : 'BASICO_BONOS');
      if (mod === 'COMISION_CIERRE') return false;
    }

    if (from || to) {
      const d1 = (c.fechaLlamada || '').slice(0, 10);
      const d2 = (c.fechaCita || '').slice(0, 10);
      const d3 = (c.fechaCierre || '').slice(0, 10);
      const match =
        (d1 && isDateInRange(d1, from, to)) ||
        (d2 && isDateInRange(d2, from, to)) ||
        (d3 && isDateInRange(d3, from, to));
      if (!match) return false;
    }

    if (filters.asistenteId !== 'TODOS' && c.asistenteId !== filters.asistenteId) return false;
    if (filters.distrito !== 'TODOS' && (c.distritoPropiedad || '') !== filters.distrito) return false;
    if (filters.tipoInmueble !== 'TODOS' && (c.tipoPropiedad || '') !== filters.tipoInmueble) return false;
    if (!matchesTipoOperacionFilter(c.tipoOperacion, filters.tipoOperacion)) return false;

    return true;
  });
}

export function filterOperacionesByRange(
  operaciones: OperacionComercial[],
  filters: DashboardFilterState,
  from: string | null,
  to: string | null
): OperacionComercial[] {
  return operaciones.filter((op) => {
    if (from || to) {
      const d1 = (op.fechaCaptacion || '').slice(0, 10);
      const d2 = (op.fechaCierre || '').slice(0, 10);
      const d3 = (op.fechaCreacion || '').slice(0, 10);
      const match =
        (d1 && isDateInRange(d1, from, to)) ||
        (d2 && isDateInRange(d2, from, to)) ||
        (d3 && isDateInRange(d3, from, to));
      if (!match) return false;
    }
    if (filters.asistenteId !== 'TODOS' && op.asistenteOrigenId !== filters.asistenteId) return false;
    if (filters.distrito !== 'TODOS' && (op.distritoPropiedad || '') !== filters.distrito) return false;
    if (filters.tipoInmueble !== 'TODOS' && (op.tipoPropiedad || '') !== filters.tipoInmueble) return false;
    if (!matchesTipoOperacionFilter(op.tipoOperacion, filters.tipoOperacion)) return false;
    return true;
  });
}

export function filterBonosByRange(
  bonos: BonoProspeccion[],
  filters: DashboardFilterState,
  from: string | null,
  to: string | null,
  citasById: Map<string, Cita>
): BonoProspeccion[] {
  return bonos.filter((b) => {
    if (b.estadoBono === 'ANULADO') return false;
    if (from || to) {
      const refDates = [
        b.fechaCierre,
        b.fechaCobroHonorarios,
        b.fechaPago,
        b.createdAt?.slice(0, 10),
      ].filter(Boolean) as string[];
      const match = refDates.some((d) => isDateInRange(d, from, to));
      if (!match) return false;
    }
    if (filters.asistenteId !== 'TODOS' && b.asistenteId !== filters.asistenteId) return false;
    if (!matchesTipoOperacionFilter(b.tipoOperacion, filters.tipoOperacion)) return false;
    const cita = b.citaId ? citasById.get(b.citaId) : undefined;
    if (filters.distrito !== 'TODOS' && (cita?.distritoPropiedad || '') !== filters.distrito) {
      return false;
    }
    if (filters.tipoInmueble !== 'TODOS' && (cita?.tipoPropiedad || '') !== filters.tipoInmueble) {
      return false;
    }
    return true;
  });
}

export function citaToDrilldown(c: Cita): DrilldownRecord {
  return {
    id: c.id,
    kind: 'CITA',
    title: `${c.clienteNombre || 'Propietario sin nombre'} · ${c.distritoPropiedad || 'Sin distrito'}`,
    subtitle: `${c.tipoPropiedad || 'Inmueble'} (${c.tipoOperacion}) · ${c.direccionPropiedad || 'Sin dirección'}`,
    date: c.fechaCita || c.fechaLlamada || '--',
    status: `${c.estadoCita} · ${c.estadoCierre}`,
    asistente: c.asistenteNombre,
    citaId: c.id,
  };
}

export function operacionToDrilldown(op: OperacionComercial): DrilldownRecord {
  return {
    id: op.id,
    kind: 'OPERACION',
    title: `${op.inmuebleCodigo || op.id} · ${op.distritoPropiedad || 'Sin distrito'}`,
    subtitle: `${op.tipoPropiedad || 'Inmueble'} (${op.tipoOperacion}) · ${op.clienteNombre || 'Propietario'}`,
    date: op.fechaCierre || op.fechaCaptacion || op.fechaCreacion.slice(0, 10),
    status: getOperacionEstadoLabel(normalizeOperacionEstado(op.estado)),
    asistente: op.asistenteOrigenNombre,
    operacionId: op.id,
  };
}

export function bonoToDrilldown(b: BonoProspeccion): DrilldownRecord {
  const penStr = typeof b.montoSolesDefinitivo === 'number' ? ` · S/ ${b.montoSolesDefinitivo.toFixed(2)}` : '';
  return {
    id: b.id,
    kind: 'BONO',
    title: `${b.clienteNombre || b.codigoInmueble || b.operacionUniqueId} (${b.tipoOperacion})`,
    subtitle: `Honorarios: ${b.estadoCobroHonorarios} · Estado bono: ${b.estadoBono}`,
    date: b.fechaPago || b.fechaCobroHonorarios || b.fechaCierre,
    status: b.estadoBono,
    amountLabel: `US$ ${b.montoUsd.toFixed(2)}${penStr}`,
    asistente: b.asistenteNombre,
    citaId: b.citaId,
  };
}

export function computeProspectionMetrics(params: {
  citas: Cita[];
  prevCitas: Cita[];
  bonos: BonoProspeccion[];
  operaciones: OperacionComercial[];
  liquidaciones: LiquidacionMensual[];
  asistentes: Asistente[];
  config: ConfigGeneral;
  todayStr: string;
  rangeFrom: string | null;
  rangeTo: string | null;
  hasPrevPeriod: boolean;
  filterAsistenteId: string;
}) {
  const {
    citas,
    prevCitas,
    bonos,
    operaciones,
    liquidaciones,
    asistentes,
    config,
    todayStr,
    rangeFrom,
    rangeTo,
    hasPrevPeriod,
    filterAsistenteId,
  } = params;

  const totalProspectados = citas.length;
  const nuevosPeriodo = citas.filter((c) => {
    const regDate = (c.fechaLlamada || '').slice(0, 10);
    return regDate ? isDateInRange(regDate, rangeFrom, rangeTo) : false;
  });

  const contactados = citas.filter(
    (c) =>
      c.estadoCita !== EstadoCita.PROSPECTO ||
      (c.intentosContacto || 0) > 0 ||
      c.contactoEfectivo === true
  );
  const noContestaron = citas.filter(
    (c) =>
      (c.intentosContacto || 0) > 0 &&
      c.contactoEfectivo !== true &&
      c.estadoCita !== EstadoCita.AGENDADA &&
      c.estadoCita !== EstadoCita.REALIZADA
  );
  const seguimientosRealizados = citas.filter(
    (c) =>
      (c.intentosContacto || 0) > 1 ||
      (c.historialCambios && c.historialCambios.length > 0) ||
      Boolean(c.fechaNuevaLlamada)
  );
  const seguimientosPendientes = citas.filter(
    (c) =>
      c.estadoCita === EstadoCita.REPROGRAMAR ||
      (Boolean(c.fechaNuevaLlamada) &&
        c.fechaNuevaLlamada! >= todayStr &&
        c.estadoCita !== EstadoCita.CANCELADA &&
        c.estadoCierre !== EstadoCierre.DESCARTADO &&
        c.estadoCierre !== EstadoCierre.CERRADO &&
        c.estadoCierre !== EstadoCierre.LIQUIDADO)
  );
  const seguimientosVencidos = citas.filter(
    (c) =>
      Boolean(c.fechaNuevaLlamada) &&
      c.fechaNuevaLlamada! < todayStr &&
      c.estadoCita !== EstadoCita.CANCELADA &&
      c.estadoCierre !== EstadoCierre.DESCARTADO &&
      c.estadoCierre !== EstadoCierre.CERRADO &&
      c.estadoCierre !== EstadoCierre.LIQUIDADO
  );

  const totalIntentos = citas.reduce((s, c) => s + (Number(c.intentosContacto) || 0), 0);
  const promedioIntentos = totalProspectados > 0 ? totalIntentos / totalProspectados : null;

  const sinSeguimientoVencido = citas.filter((c) => {
    if (
      c.estadoCita === EstadoCita.CANCELADA ||
      c.estadoCierre === EstadoCierre.DESCARTADO ||
      c.estadoCierre === EstadoCierre.CERRADO ||
      c.estadoCierre === EstadoCierre.LIQUIDADO
    ) {
      return false;
    }
    if (c.fechaNuevaLlamada) return false;
    const refDate = getCitaPrimaryDate(c);
    const days = diffDaysYmd(refDate, todayStr);
    return days !== null && days >= 3;
  });

  // Citas de captación (5.2)
  const citasAgendadas = citas.filter((c) => c.estadoCita === EstadoCita.AGENDADA);
  const citasConfirmadas = citasAgendadas.filter((c) => Boolean(c.fechaCita) && c.fechaCita >= todayStr);
  const citasRealizadas = citas.filter((c) => c.estadoCita === EstadoCita.REALIZADA);
  const citasReprogramadas = citas.filter((c) => c.estadoCita === EstadoCita.REPROGRAMAR);
  const citasCanceladas = citas.filter((c) => c.estadoCita === EstadoCita.CANCELADA);
  const citasNoAsistidas = citasCanceladas.filter((c) => {
    const motivo = (getEffectiveMotivoCancelacion(c) || '').toLowerCase();
    return motivo.includes('asist') || motivo.includes('fallid') || motivo.includes('no se present');
  });
  const citasPendientesRealizar = citasAgendadas.filter((c) => !c.fechaCita || c.fechaCita >= todayStr);

  // Resultados inmobiliarios (5.3)
  const inmueblesCaptados = citas.filter(
    (c) =>
      c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE ||
      c.estadoCierre === EstadoCierre.EN_SEGUIMIENTO ||
      c.estadoCierre === EstadoCierre.CERRADO ||
      c.estadoCierre === EstadoCierre.LIQUIDADO
  );
  const captacionesCarteraActiva = citas.filter(
    (c) =>
      c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE ||
      c.estadoCierre === EstadoCierre.EN_SEGUIMIENTO
  );
  const operacionesEnNegociacion = citas.filter(
    (c) => c.estadoCierre === EstadoCierre.EN_SEGUIMIENTO
  );
  const operacionesCerradasOriginadas = citas.filter(
    (c) => c.estadoCierre === EstadoCierre.CERRADO || c.estadoCierre === EstadoCierre.LIQUIDADO
  );
  const cierresVentaOriginados = operacionesCerradasOriginadas.filter(
    (c) => c.tipoOperacion === TipoOperacionCita.VENTA
  );
  const cierresAlquilerOriginados = operacionesCerradasOriginadas.filter(
    (c) => c.tipoOperacion === TipoOperacionCita.ALQUILER
  );

  // Operaciones cerradas por otros miembros (modalidad COMISION_CIERRE) para diferenciación explícita
  const cierresOtrosMiembros = operaciones.filter(
    (op) =>
      op.estado === EstadoOperacionComercial.CERRADO &&
      op.modalidadOrigen === 'COMISION_CIERRE'
  );

  // Eficiencia y conversión (5.4)
  const totalCitasValidas = citasAgendadas.length + citasRealizadas.length;
  const pctContactabilidad = safePct(contactados.length, totalProspectados);
  const pctConversionCita = safePct(totalCitasValidas, totalProspectados);
  const pctAsistenciaCitas = safePct(citasRealizadas.length, totalCitasValidas);
  const pctCitaACaptacion = safePct(inmueblesCaptados.length, citasRealizadas.length);
  const pctCaptacionACierre = safePct(
    operacionesCerradasOriginadas.length,
    inmueblesCaptados.length
  );

  const diasContactoACita: number[] = [];
  const diasCaptacionACierre: number[] = [];
  citas.forEach((c) => {
    if (c.fechaLlamada && c.fechaCita) {
      const d = diffDaysYmd(c.fechaLlamada, c.fechaCita);
      if (d !== null && d >= 0 && d <= 365) diasContactoACita.push(d);
    }
    if (
      (c.estadoCierre === EstadoCierre.CERRADO || c.estadoCierre === EstadoCierre.LIQUIDADO) &&
      c.fechaCierre
    ) {
      const baseDate = c.fechaCita || c.fechaLlamada;
      if (baseDate) {
        const d = diffDaysYmd(baseDate, c.fechaCierre);
        if (d !== null && d >= 0 && d <= 730) diasCaptacionACierre.push(d);
      }
    }
  });

  // KPI económicos de prospección (5.5)
  const basicoFijoVigente = getActiveBasicoProspeccionForDate(config, todayStr);
  const bonosHonorariosPendientes = bonos.filter(
    (b) => b.estadoCobroHonorarios !== 'COBRADO'
  );
  const bonosHonorariosCobrados = bonos.filter(
    (b) => b.estadoCobroHonorarios === 'COBRADO'
  );
  const bonosAlquiler = bonos.filter((b) => b.tipoOperacion === TipoOperacionCita.ALQUILER);
  const bonosVenta = bonos.filter((b) => b.tipoOperacion === TipoOperacionCita.VENTA);
  const bonosHabilitados = bonos.filter(
    (b) => b.estadoBono === 'HABILITADO_PAGO' || b.estadoBono === 'INCLUIDO_LIQUIDACION'
  );
  const bonosPagados = bonos.filter((b) => b.estadoBono === 'PAGADO');

  const bonosHabilitadosUsd = roundMoney2(
    bonosHabilitados.reduce((s, b) => s + Number(b.montoUsd || 0), 0)
  );
  const bonosPendientesHonorariosUsd = roundMoney2(
    bonosHonorariosPendientes.reduce((s, b) => s + Number(b.montoUsd || 0), 0)
  );
  const bonosPagadosUsd = roundMoney2(
    bonosPagados.reduce((s, b) => s + Number(b.montoUsd || 0), 0)
  );
  const bonosPagadosPen = roundMoney2(
    bonosPagados.reduce((s, b) => s + Number(b.montoSolesDefinitivo || 0), 0)
  );

  const prospectionAsistentesIds = new Set(
    asistentes
      .filter((a) => getEffectiveModalidad(a) === 'BASICO_BONOS')
      .map((a) => a.id)
  );

  const scopedLiquidaciones = liquidaciones.filter((l) => {
    if (!prospectionAsistentesIds.has(l.asistenteId)) return false;
    if (filterAsistenteId !== 'TODOS' && l.asistenteId !== filterAsistenteId) return false;
    if (rangeFrom || rangeTo) {
      const monthStart = `${l.mes}-01`;
      const monthEnd = `${l.mes}-31`;
      if (rangeTo && monthStart > rangeTo) return false;
      if (rangeFrom && monthEnd < rangeFrom) return false;
    }
    return true;
  });

  const totalLiquidadoPen = roundMoney2(
    scopedLiquidaciones.reduce(
      (s, l) => s + Number(l.quincenaPagada || 0) + Number(l.finMesPagado || 0),
      0
    )
  );

  // Previous period counts (for valid deltas only)
  const prevTotalProspectados = hasPrevPeriod ? prevCitas.length : null;
  const prevCitasAgendadas = hasPrevPeriod
    ? prevCitas.filter((c) => c.estadoCita === EstadoCita.AGENDADA).length
    : null;
  const prevCitasRealizadas = hasPrevPeriod
    ? prevCitas.filter((c) => c.estadoCita === EstadoCita.REALIZADA).length
    : null;
  const prevCaptados = hasPrevPeriod
    ? prevCitas.filter(
        (c) =>
          c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE ||
          c.estadoCierre === EstadoCierre.EN_SEGUIMIENTO ||
          c.estadoCierre === EstadoCierre.CERRADO ||
          c.estadoCierre === EstadoCierre.LIQUIDADO
      ).length
    : null;
  const prevCierres = hasPrevPeriod
    ? prevCitas.filter(
        (c) => c.estadoCierre === EstadoCierre.CERRADO || c.estadoCierre === EstadoCierre.LIQUIDADO
      ).length
    : null;

  // Embudo Prospección y Captación (Unidad: Propietarios / Inmuebles)
  const rawSteps = [
    { orden: 1, etapa: 'Propietarios prospectados', count: totalProspectados, color: '#38BDF8' },
    { orden: 2, etapa: 'Propietarios contactados', count: contactados.length, color: '#60A5FA' },
    { orden: 3, etapa: 'Citas de captación agendadas/realizadas', count: totalCitasValidas, color: '#3B82F6' },
    { orden: 4, etapa: 'Citas de captación realizadas', count: citasRealizadas.length, color: '#10B981' },
    { orden: 5, etapa: 'Inmuebles captados', count: inmueblesCaptados.length, color: '#14B8A6' },
    { orden: 6, etapa: 'En negociación', count: operacionesEnNegociacion.length + operacionesCerradasOriginadas.length, color: '#F59E0B' },
    { orden: 7, etapa: 'Operaciones cerradas originadas', count: operacionesCerradasOriginadas.length, color: '#22C55E' },
  ];

  const embudoProspeccion: FunnelStepMetric[] = rawSteps.map((s, idx) => {
    const prev = idx === 0 ? s.count : rawSteps[idx - 1].count;
    return {
      orden: s.orden,
      etapa: s.etapa,
      unidad: 'inmuebles / propietarios',
      cantidad: s.count,
      pctAnterior: idx === 0 ? 100 : safePct(s.count, prev),
      pctInicial: safePct(s.count, totalProspectados),
      color: s.color,
      nota: 'Unidad de medida: registros de prospección / inmuebles captados',
    };
  });

  // Motivos de cancelación
  const motivosMap = new Map<string, number>();
  citas.forEach((c) => {
    const m = getEffectiveMotivoCancelacion(c);
    if (m) motivosMap.set(m, (motivosMap.get(m) || 0) + 1);
  });
  const totalMotivos = Array.from(motivosMap.values()).reduce((s, n) => s + n, 0) || 1;
  const motivosCancelacion = Array.from(motivosMap.entries())
    .map(([motivo, cantidad]) => ({
      motivo,
      cantidad,
      porcentaje: Number(((cantidad / totalMotivos) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.cantidad - a.cantidad);

  // Captaciones por distrito y operación
  const distritosMap = new Map<string, { distrito: string; venta: number; alquiler: number; total: number }>();
  inmueblesCaptados.forEach((c) => {
    const d = (c.distritoPropiedad || 'Sin distrito').trim();
    const cur = distritosMap.get(d) || { distrito: d, venta: 0, alquiler: 0, total: 0 };
    if (c.tipoOperacion === TipoOperacionCita.VENTA) cur.venta++;
    else cur.alquiler++;
    cur.total++;
    distritosMap.set(d, cur);
  });
  const captacionesPorDistrito = Array.from(distritosMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  return {
    actividad: {
      totalProspectados,
      nuevosPeriodo,
      contactados,
      noContestaron,
      seguimientosRealizados,
      seguimientosPendientes,
      seguimientosVencidos,
      promedioIntentos,
      sinSeguimientoVencido,
      deltaProspectados: computeValidDelta(totalProspectados, prevTotalProspectados),
    },
    citasCaptacion: {
      agendadas: citasAgendadas,
      confirmadas: citasConfirmadas,
      realizadas: citasRealizadas,
      reprogramadas: citasReprogramadas,
      canceladas: citasCanceladas,
      noAsistidas: citasNoAsistidas,
      pendientesRealizar: citasPendientesRealizar,
      deltaAgendadas: computeValidDelta(citasAgendadas.length, prevCitasAgendadas),
      deltaRealizadas: computeValidDelta(citasRealizadas.length, prevCitasRealizadas),
    },
    resultados: {
      inmueblesCaptados,
      captacionesCarteraActiva,
      operacionesEnNegociacion,
      operacionesCerradasOriginadas,
      cierresVentaOriginados,
      cierresAlquilerOriginados,
      cierresOtrosMiembros,
      deltaCaptados: computeValidDelta(inmueblesCaptados.length, prevCaptados),
      deltaCierres: computeValidDelta(operacionesCerradasOriginadas.length, prevCierres),
    },
    eficiencia: {
      pctContactabilidad,
      pctConversionCita,
      pctAsistenciaCitas,
      pctCitaACaptacion,
      pctCaptacionACierre,
      tiempoContactoACita: formatAvgDays(diasContactoACita),
      tiempoCaptacionACierre: formatAvgDays(diasCaptacionACierre),
    },
    economico: {
      basicoFijoVigente,
      bonosHonorariosPendientes,
      bonosHonorariosCobrados,
      bonosAlquiler,
      bonosVenta,
      bonosHabilitados,
      bonosHabilitadosUsd,
      bonosPendientesHonorariosUsd,
      bonosPagados,
      bonosPagadosUsd,
      bonosPagadosPen,
      totalLiquidadoPen,
    },
    embudoProspeccion,
    motivosCancelacion,
    captacionesPorDistrito,
  };
}

export function computeCommercialMetrics(params: {
  operaciones: OperacionComercial[];
  prevOperaciones: OperacionComercial[];
  datosEconomicos: DatosEconomicosOperacion[];
  todayStr: string;
  hasPrevPeriod: boolean;
}) {
  const { operaciones, prevOperaciones, datosEconomicos, todayStr, hasPrevPeriod } = params;

  const opIds = new Set(operaciones.map((o) => o.id));
  const econScoped = datosEconomicos.filter((d) => opIds.has(d.operacionId));

  // Interesados / Leads reales registrados en operaciones
  const allInteresados: Array<{ op: OperacionComercial; item: InteresadoComercialEntry }> = [];
  operaciones.forEach((op) => {
    (op.interesadosComerciales || []).forEach((item) => {
      allInteresados.push({ op, item });
    });
  });

  // 6.1 Atención comercial
  const leadsRecibidos = allInteresados;
  const leadsAtendidos = allInteresados.filter(
    (x) => x.item.estadoAtencion !== 'PENDIENTE' || x.item.consultaAtendida === true
  );
  const leadsSinAtender = allInteresados.filter(
    (x) => x.item.estadoAtencion === 'PENDIENTE' && !x.item.consultaAtendida
  );
  const leadsCalificados = allInteresados.filter(
    (x) => x.item.estadoAtencion === 'CALIFICADO'
  );
  const leadsEnSeguimiento = allInteresados.filter(
    (x) =>
      x.item.estadoAtencion !== 'DESCARTADO' &&
      !x.item.perdido &&
      Boolean(x.item.fechaSeguimiento) &&
      !x.item.seguimientoCompletado
  );
  const leadsDescartados = allInteresados.filter(
    (x) => x.item.estadoAtencion === 'DESCARTADO' || x.item.perdido === true
  );
  const consultasVenta = allInteresados.filter((x) => x.op.tipoOperacion === TipoOperacionCita.VENTA);
  const consultasAlquiler = allInteresados.filter((x) => x.op.tipoOperacion === TipoOperacionCita.ALQUILER);

  const responseHours: number[] = [];
  allInteresados.forEach(({ item }) => {
    if (item.fechaRegistro && item.fechaPrimeraRespuesta) {
      const t1 = new Date(item.fechaRegistro).getTime();
      const t2 = new Date(item.fechaPrimeraRespuesta).getTime();
      if (Number.isFinite(t1) && Number.isFinite(t2) && t2 >= t1) {
        responseHours.push((t2 - t1) / (1000 * 60 * 60));
      }
    }
  });
  operaciones.forEach((op) => {
    if (op.fechaCreacion && op.fechaPrimeraRespuesta && responseHours.length === 0) {
      const t1 = new Date(op.fechaCreacion).getTime();
      const t2 = new Date(op.fechaPrimeraRespuesta).getTime();
      if (Number.isFinite(t1) && Number.isFinite(t2) && t2 >= t1) {
        responseHours.push((t2 - t1) / (1000 * 60 * 60));
      }
    }
  });
  const tiempoPrimeraRespuesta =
    responseHours.length > 0
      ? `${(responseHours.reduce((s, h) => s + h, 0) / responseHours.length).toFixed(1)} h`
      : 'Sin datos suficientes';

  // 6.2 Seguimiento comercial
  const seguimientosRealizados = allInteresados.filter(
    (x) => x.item.seguimientoCompletado === true || x.item.estadoAtencion !== 'PENDIENTE'
  ).length;
  const seguimientosPendientes = allInteresados.filter(
    (x) =>
      Boolean(x.item.fechaSeguimiento) &&
      !x.item.seguimientoCompletado &&
      x.item.fechaSeguimiento! >= todayStr &&
      x.item.estadoAtencion !== 'DESCARTADO' &&
      !x.item.perdido
  );
  const seguimientosVencidos = allInteresados.filter(
    (x) =>
      Boolean(x.item.fechaSeguimiento) &&
      !x.item.seguimientoCompletado &&
      x.item.fechaSeguimiento! < todayStr &&
      x.item.estadoAtencion !== 'DESCARTADO' &&
      !x.item.perdido
  );
  const clientesSinSeguimiento = allInteresados.filter(
    (x) =>
      !x.item.fechaSeguimiento &&
      x.item.estadoAtencion !== 'DESCARTADO' &&
      !x.item.perdido
  );
  const promedioInteracciones =
    allInteresados.length > 0 ? seguimientosRealizados / allInteresados.length : null;
  const oportunidadesActivas = operaciones.filter((o) => {
    const st = normalizeOperacionEstado(o.estado);
    return (
      st !== EstadoOperacionComercial.CERRADO &&
      st !== EstadoOperacionComercial.CANCELADO &&
      st !== EstadoOperacionComercial.NO_CAPTADO
    );
  });
  const oportunidadesEstancadas = oportunidadesActivas.filter((o) => {
    const lastUpd = (o.fechaUltimaActualizacion || o.fechaCreacion || '').slice(0, 10);
    const d = diffDaysYmd(lastUpd, todayStr);
    return d !== null && d > 7;
  });
  const tasaRespuestaClientes = safePct(leadsAtendidos.length, leadsRecibidos.length);

  // 6.3 Visitas a inmuebles (strictly distinct from captación citas)
  const visitasProgramadas = allInteresados.filter(
    (x) =>
      x.item.visitaEstado === 'AGENDADA' ||
      x.item.visitaEstado === 'PENDIENTE_CONFIRMACION' ||
      x.item.visitaEstado === 'CONFIRMADA'
  );
  const visitasConfirmadas = allInteresados.filter((x) => x.item.visitaEstado === 'CONFIRMADA');
  const visitasRealizadas = allInteresados.filter((x) => x.item.visitaEstado === 'REALIZADA');
  const visitasReprogramadas = allInteresados.filter((x) => x.item.visitaEstado === 'REPROGRAMADA');
  const visitasCanceladas = allInteresados.filter((x) => x.item.visitaEstado === 'CANCELADA');
  const visitasNoAsistio = allInteresados.filter(
    (x) =>
      x.item.visitaEstado === 'CANCELADA' &&
      (x.item.notas || '').toLowerCase().includes('no asist')
  );
  const promedioVisitasPorInmueble =
    oportunidadesActivas.length > 0 && visitasRealizadas.length > 0
      ? visitasRealizadas.length / oportunidadesActivas.length
      : null;

  // 6.4 Gestión de cartera (estado compacto CAPTADO + compatibilidad histórica)
  const carteraActiva = operaciones.filter(
    (o) => normalizeOperacionEstado(o.estado) === EstadoOperacionComercial.CAPTADO
  );
  const carteraVenta = carteraActiva.filter((o) => o.tipoOperacion === TipoOperacionCita.VENTA);
  const carteraAlquiler = carteraActiva.filter((o) => o.tipoOperacion === TipoOperacionCita.ALQUILER);
  const publicadosPortales = operaciones.filter(
    (o) => Boolean((o.portalUrls || '').trim()) || o.estado === EstadoOperacionComercial.PUBLICADO
  );
  const actualizadosRecientemente = carteraActiva.filter((o) => {
    const d = diffDaysYmd((o.fechaUltimaActualizacion || o.fechaCreacion).slice(0, 10), todayStr);
    return d !== null && d <= 7;
  });
  const sinActividadReciente = carteraActiva.filter((o) => {
    const d = diffDaysYmd((o.fechaUltimaActualizacion || o.fechaCreacion).slice(0, 10), todayStr);
    return d !== null && d > 14;
  });
  const sinVisitasRecientes = carteraActiva.filter((o) => {
    const visits = (o.interesadosComerciales || []).filter(
      (i) => i.visitaEstado === 'REALIZADA' && i.fechaVisita
    );
    if (visits.length === 0) return true;
    const latest = visits.map((v) => v.fechaVisita!).sort().reverse()[0];
    const d = diffDaysYmd(latest, todayStr);
    return d !== null && d > 14;
  });
  const permanenciaDias: number[] = [];
  carteraActiva.forEach((o) => {
    const start = (o.fechaCaptacion || o.fechaCreacion).slice(0, 10);
    const d = diffDaysYmd(start, todayStr);
    if (d !== null && d >= 0) permanenciaDias.push(d);
  });

  // 6.5 Negociación y cierre
  const ofertasRecibidas = allInteresados.filter(
    (x) => x.item.ofertaEstado && x.item.ofertaEstado !== 'NINGUNA'
  );
  const ofertasEvaluacion = allInteresados.filter(
    (x) => x.item.ofertaEstado === 'PENDIENTE_EVALUACION'
  );
  const contraofertas = allInteresados.filter((x) => x.item.ofertaEstado === 'ACEPTADA');
  const reservas = allInteresados.filter((x) => x.item.ofertaEstado === 'ACEPTADA');
  const enNegociacion = operaciones.filter((o) => {
    const st = normalizeOperacionEstado(o.estado);
    if (
      st === EstadoOperacionComercial.CERRADO ||
      st === EstadoOperacionComercial.CANCELADO ||
      st === EstadoOperacionComercial.NO_CAPTADO
    ) {
      return false;
    }
    return (
      o.estado === EstadoOperacionComercial.NEGOCIACION ||
      (o.interesadosComerciales || []).some((i) => i.ofertaEstado === 'PENDIENTE_EVALUACION')
    );
  });
  const cerradas = operaciones.filter(
    (o) => o.estado === EstadoOperacionComercial.CERRADO
  );
  const ventasCerradas = cerradas.filter((o) => o.tipoOperacion === TipoOperacionCita.VENTA);
  const alquileresCerrados = cerradas.filter((o) => o.tipoOperacion === TipoOperacionCita.ALQUILER);
  const caidasCanceladas = operaciones.filter(
    (o) =>
      o.estado === EstadoOperacionComercial.CANCELADO ||
      o.estado === EstadoOperacionComercial.NO_CAPTADO
  );

  const econCobrados = econScoped.filter(
    (e) =>
      e.estadoEconomico === 'COBRADA_INTEGRA' ||
      e.estadoEconomico === 'RXH_PENDIENTE' ||
      e.estadoEconomico === 'PENDIENTE_PAGO' ||
      e.estadoEconomico === 'PAGADA'
  );
  const econPendientesCobro = econScoped.filter(
    (e) =>
      e.estadoEconomico === 'CERRADA_PENDIENTE_COBRO' ||
      e.estadoEconomico === 'PENDIENTE_CIERRE'
  );

  const totalsByCurrency = groupCommercialTotalsByCurrency(econScoped);

  // 6.6 Eficiencia comercial (strictly verified ratios & real dates)
  const pctAtencionOportuna = safePct(
    responseHours.filter((h) => h <= 24).length,
    responseHours.length
  );
  const pctCalificacionLeads = safePct(leadsCalificados.length, leadsRecibidos.length);
  const pctLeadsAVisitas = safePct(visitasRealizadas.length, leadsRecibidos.length);
  const totalVisitasIntentadas = visitasProgramadas.length + visitasRealizadas.length;
  const pctAsistenciaVisitas = safePct(visitasRealizadas.length, totalVisitasIntentadas);
  const pctVisitasAOfertas = safePct(ofertasRecibidas.length, visitasRealizadas.length);
  const pctOfertasACierres = safePct(cerradas.length, ofertasRecibidas.length);
  const pctConversionGlobalLeads = safePct(cerradas.length, leadsRecibidos.length);

  const diasPubAPrimeraVisita: number[] = [];
  const diasVisitaAOferta: number[] = [];
  const diasCaptacionACierre: number[] = [];

  operaciones.forEach((op) => {
    const start = (op.fechaPublicacion || op.fechaCaptacion || op.fechaCreacion).slice(0, 10);
    const visits = (op.interesadosComerciales || [])
      .map((i) => i.fechaVisita)
      .filter(Boolean)
      .sort() as string[];
    if (visits.length > 0 && start) {
      const d = diffDaysYmd(start, visits[0]);
      if (d !== null && d >= 0) diasPubAPrimeraVisita.push(d);
    }
    (op.interesadosComerciales || []).forEach((i) => {
      if (i.fechaVisita && i.fechaOferta) {
        const d = diffDaysYmd(i.fechaVisita, i.fechaOferta);
        if (d !== null && d >= 0) diasVisitaAOferta.push(d);
      }
    });
    if (op.estado === EstadoOperacionComercial.CERRADO && op.fechaCierre && start) {
      const d = diffDaysYmd(start, op.fechaCierre);
      if (d !== null && d >= 0) diasCaptacionACierre.push(d);
    }
  });

  // Ticket promedio separado por moneda (PEN / USD) y tipo (Venta / Alquiler)
  const calcAvgTicket = (tipo: TipoOperacionCita, moneda: 'PEN' | 'USD'): number | null => {
    const items = econScoped.filter(
      (e) => e.tipoOperacion === tipo && e.moneda === moneda && e.importeCierre > 0
    );
    if (items.length === 0) return null;
    return roundMoney2(items.reduce((s, e) => s + e.importeCierre, 0) / items.length);
  };

  // Embudo Comercial (Unidad: Leads / Oportunidades comerciales -> Cierres)
  const rawCommercialFunnel = [
    { orden: 1, etapa: 'Leads comerciales recibidos', count: leadsRecibidos.length, color: '#38BDF8' },
    { orden: 2, etapa: 'Leads calificados', count: leadsCalificados.length, color: '#60A5FA' },
    { orden: 3, etapa: 'Visitas a inmuebles realizadas', count: visitasRealizadas.length, color: '#818CF8' },
    { orden: 4, etapa: 'Ofertas recibidas', count: ofertasRecibidas.length, color: '#F59E0B' },
    { orden: 5, etapa: 'Operaciones en negociación', count: enNegociacion.length, color: '#14B8A6' },
    { orden: 6, etapa: 'Operaciones comerciales cerradas', count: cerradas.length, color: '#22C55E' },
  ];
  const embudoComercial: FunnelStepMetric[] = rawCommercialFunnel.map((s, idx) => {
    const prev = idx === 0 ? s.count : rawCommercialFunnel[idx - 1].count;
    return {
      orden: s.orden,
      etapa: s.etapa,
      unidad: idx < 4 ? 'leads / interesados' : 'operaciones',
      cantidad: s.count,
      pctAnterior: idx === 0 ? (s.count > 0 ? 100 : null) : safePct(s.count, prev),
      pctInicial: safePct(s.count, leadsRecibidos.length),
      color: s.color,
      nota:
        idx < 4
          ? 'Unidad: interesados/leads comerciales registrados en operaciones'
          : 'Unidad: operaciones inmobiliarias en etapa de cierre',
    };
  });

  const prevCerradas = hasPrevPeriod
    ? prevOperaciones.filter((o) => o.estado === EstadoOperacionComercial.CERRADO).length
    : null;
  const prevTotalOps = hasPrevPeriod ? prevOperaciones.length : null;

  return {
    atencion: {
      leadsRecibidos,
      leadsAtendidos,
      leadsSinAtender,
      tiempoPrimeraRespuesta,
      leadsCalificados,
      leadsEnSeguimiento,
      leadsDescartados,
      consultasVenta,
      consultasAlquiler,
    },
    seguimiento: {
      seguimientosRealizados,
      seguimientosPendientes,
      seguimientosVencidos,
      clientesSinSeguimiento,
      promedioInteracciones,
      oportunidadesActivas,
      oportunidadesEstancadas,
      tasaRespuestaClientes,
    },
    visitas: {
      programadas: visitasProgramadas,
      confirmadas: visitasConfirmadas,
      realizadas: visitasRealizadas,
      reprogramadas: visitasReprogramadas,
      canceladas: visitasCanceladas,
      noAsistio: visitasNoAsistio,
      promedioVisitasPorInmueble,
    },
    cartera: {
      totalAsignados: operaciones,
      carteraActiva,
      carteraVenta,
      carteraAlquiler,
      publicadosPortales,
      actualizadosRecientemente,
      sinActividadReciente,
      sinVisitasRecientes,
      tiempoPromedioPermanencia: formatAvgDays(permanenciaDias),
      deltaTotalOps: computeValidDelta(operaciones.length, prevTotalOps),
    },
    negociacion: {
      ofertasRecibidas,
      ofertasEvaluacion,
      contraofertas,
      reservas,
      enNegociacion,
      ventasCerradas,
      alquileresCerrados,
      cerradas,
      caidasCanceladas,
      econCobrados,
      econPendientesCobro,
      totalsByCurrency,
      deltaCerradas: computeValidDelta(cerradas.length, prevCerradas),
    },
    eficiencia: {
      pctAtencionOportuna,
      pctCalificacionLeads,
      pctLeadsAVisitas,
      pctAsistenciaVisitas,
      pctVisitasAOfertas,
      pctOfertasACierres,
      pctConversionGlobalLeads,
      tiempoPubAPrimeraVisita: formatAvgDays(diasPubAPrimeraVisita),
      tiempoVisitaAOferta: formatAvgDays(diasVisitaAOferta),
      tiempoCaptacionACierre: formatAvgDays(diasCaptacionACierre),
      ticketVentaUsd: calcAvgTicket(TipoOperacionCita.VENTA, 'USD'),
      ticketVentaPen: calcAvgTicket(TipoOperacionCita.VENTA, 'PEN'),
      ticketAlquilerUsd: calcAvgTicket(TipoOperacionCita.ALQUILER, 'USD'),
      ticketAlquilerPen: calcAvgTicket(TipoOperacionCita.ALQUILER, 'PEN'),
    },
    embudoComercial,
  };
}

export function resolveDashboardContext(filters: DashboardFilterState, todayStr = getLocalDateString()) {
  const period = resolveDashboardPeriodRange(filters.periodKey, todayStr, filters.customFrom, filters.customTo);
  return {
    todayStr,
    period,
  };
}

export function getGoalForAssistant(
  config: ConfigGeneral,
  asistenteId: string
): ObjetivoAsistente | undefined {
  const raw = config.objetivosAsistentes;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  return raw[asistenteId];
}
