/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Download,
  Filter,
  Info,
  Layers,
  PlusCircle,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Asistente,
  BonoProspeccion,
  Cita,
  ConfigGeneral,
  DatosEconomicosOperacion,
  EstadoCita,
  EstadoCierre,
  EstadoOperacionComercial,
  LiquidacionComercial,
  LiquidacionMensual,
  ModalidadColaborador,
  MonedaComercial,
  ObjetivoAsistente,
  OperacionComercial,
} from '../types';
import { formatCurrency, formatPEN } from '../utils/currency';
import {
  DashboardPeriodKey,
  formatToDDMMYYYY,
  getLocalDateString,
  resolveDashboardPeriodRange,
} from '../utils/date';
import {
  formatMonedaTag,
  getEffectiveModalidad,
  getModalidadShortLabel,
} from '../utils/commercial';
import { AlertaSeguimiento, getAlertaTipoLabel } from '../utils/alerts';
import {
  bonoToDrilldown,
  citaToDrilldown,
  computeCommercialMetrics,
  computeProspectionMetrics,
  DashboardFilterState,
  DrilldownRecord,
  filterBonosByRange,
  filterCitasByRange,
  filterOperacionesByRange,
  formatRatioPct,
  FunnelStepMetric,
  getGoalForAssistant,
  operacionToDrilldown,
} from '../utils/dashboardMetrics';
import {
  DashboardKpiExportRow,
  EmbudoStageExportRow,
  exportDashboardViewToExcel,
  exportProductividadToExcel,
  ProductividadExportRow,
} from '../utils/export';
import { getActiveBasicoProspeccionForDate } from '../utils/prospectionBonuses';
import KpiCard from './dashboard/KpiCard';

export type InicioDashboardView = 'GENERAL' | 'PROSPECCION' | 'COMERCIAL';

interface DashboardProps {
  asistentes: Asistente[];
  citas: Cita[];
  config: ConfigGeneral;
  onNavigateToTab: (tab: string) => void;
  userRole?: 'admin' | 'asistente' | null;
  userModalidad?: ModalidadColaborador;
  operaciones?: OperacionComercial[];
  datosEconomicos?: DatosEconomicosOperacion[];
  bonosProspeccion?: BonoProspeccion[];
  liquidaciones?: LiquidacionMensual[];
  liquidacionesComerciales?: LiquidacionComercial[];
  alerts?: AlertaSeguimiento[];
  onOpenAlertCita?: (citaId: string) => void;
  onSaveConfig?: (newConfig: ConfigGeneral) => void | Promise<void>;
  onSoftDeleteCita?: (cita: Cita, motivo?: string) => Promise<void> | void;
  onHardDeleteCita?: (cita: Cita) => Promise<void> | void;
}

const PERIOD_OPTIONS: Array<{ id: DashboardPeriodKey; label: string }> = [
  { id: 'HOY', label: 'Hoy' },
  { id: 'AYER', label: 'Ayer' },
  { id: 'ESTA_SEMANA', label: 'Esta semana' },
  { id: 'SEMANA_ANTERIOR', label: 'Semana anterior' },
  { id: 'ESTE_MES', label: 'Este mes' },
  { id: 'MES_ANTERIOR', label: 'Mes anterior' },
  { id: 'ESTE_TRIMESTRE', label: 'Este trimestre' },
  { id: 'ESTE_ANIO', label: 'Este año' },
  { id: 'PERSONALIZADO', label: 'Personalizado' },
  { id: 'HISTORICO', label: 'Histórico' },
];

function formatUsd(amount: number): string {
  return `US$ ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function FunnelCard({
  title,
  subtitle,
  steps,
}: {
  title: string;
  subtitle: string;
  steps: FunnelStepMetric[];
}) {
  const maxVal = Math.max(1, ...steps.map((s) => s.cantidad));
  return (
    <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-400" />
          {title}
        </h3>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
      <div className="space-y-2.5">
        {steps.map((step) => {
          const widthPct = step.cantidad > 0 ? Math.max(4, (step.cantidad / maxVal) * 100) : 0;
          return (
            <div key={step.orden} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-200 font-medium truncate">
                  {step.orden}. {step.etapa}
                </span>
                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                  <span className="font-bold text-white">{step.cantidad}</span>
                  <span className="text-[11px] text-slate-400 w-16 text-right">
                    {step.pctAnterior !== null ? `${step.pctAnterior.toFixed(1)}% ant.` : '—'}
                  </span>
                </div>
              </div>
              <div className="h-2 bg-[#0B1120] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${widthPct}%`, backgroundColor: step.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Dashboard({
  asistentes,
  citas,
  config,
  onNavigateToTab,
  userRole = 'admin',
  userModalidad = 'BASICO_BONOS',
  operaciones = [],
  datosEconomicos = [],
  bonosProspeccion = [],
  liquidaciones = [],
  alerts = [],
  onOpenAlertCita,
  onSaveConfig,
  onSoftDeleteCita,
  onHardDeleteCita,
}: DashboardProps) {
  const isAdmin = userRole === 'admin';
  const isCommercialAssistant = !isAdmin && userModalidad === 'COMISION_CIERRE';
  const todayStr = getLocalDateString();
  const currentMonthStr = todayStr.slice(0, 7);

  const defaultView: InicioDashboardView = isAdmin
    ? 'GENERAL'
    : isCommercialAssistant
    ? 'COMERCIAL'
    : 'PROSPECCION';

  const [activeView, setActiveView] = useState<InicioDashboardView>(defaultView);

  useEffect(() => {
    if (!isAdmin) {
      setActiveView(isCommercialAssistant ? 'COMERCIAL' : 'PROSPECCION');
    }
  }, [isAdmin, isCommercialAssistant]);

  const [filters, setFilters] = useState<DashboardFilterState>({
    periodKey: 'ESTE_MES',
    customFrom: `${currentMonthStr}-01`,
    customTo: todayStr,
    asistenteId: 'TODOS',
    distrito: 'TODOS',
    tipoInmueble: 'TODOS',
    tipoOperacion: 'TODOS',
  });

  // Drilldown drawer state (Kommo-style interactive record inspection)
  const [drilldown, setDrilldown] = useState<{
    title: string;
    subtitle: string;
    records: DrilldownRecord[];
  } | null>(null);
  const [confirmDeleteRecId, setConfirmDeleteRecId] = useState<string | null>(null);
  const [deletingRecId, setDeletingRecId] = useState<string | null>(null);
  const [drilldownError, setDrilldownError] = useState('');

  // Goals configuration modal (Admin)
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [draftGoals, setDraftGoals] = useState<Record<string, ObjetivoAsistente>>({});
  const [savingGoals, setSavingGoals] = useState(false);
  const [goalsMessage, setGoalsMessage] = useState('');

  const periodRange = useMemo(
    () =>
      resolveDashboardPeriodRange(
        filters.periodKey,
        todayStr,
        filters.customFrom,
        filters.customTo
      ),
    [filters.periodKey, todayStr, filters.customFrom, filters.customTo]
  );

  const asistentesById = useMemo(
    () => new Map(asistentes.map((a) => [a.id, a])),
    [asistentes]
  );

  const citasById = useMemo(() => new Map(citas.map((c) => [c.id, c])), [citas]);

  const prospectionAsistentes = useMemo(
    () => asistentes.filter((a) => getEffectiveModalidad(a) === 'BASICO_BONOS'),
    [asistentes]
  );
  const commercialAsistentes = useMemo(
    () => asistentes.filter((a) => getEffectiveModalidad(a) === 'COMISION_CIERRE'),
    [asistentes]
  );

  const availableDistritos = useMemo(() => {
    const set = new Set<string>();
    citas.forEach((c) => {
      if ((c.distritoPropiedad || '').trim()) set.add(c.distritoPropiedad.trim());
    });
    operaciones.forEach((o) => {
      if ((o.distritoPropiedad || '').trim()) set.add(o.distritoPropiedad.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [citas, operaciones]);

  const availableTiposInmueble = useMemo(() => {
    const set = new Set<string>();
    citas.forEach((c) => {
      if ((c.tipoPropiedad || '').trim()) set.add(c.tipoPropiedad.trim());
    });
    operaciones.forEach((o) => {
      if ((o.tipoPropiedad || '').trim()) set.add(o.tipoPropiedad.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [citas, operaciones]);

  const visibleFilterAsistentes = useMemo(() => {
    if (activeView === 'PROSPECCION') return prospectionAsistentes;
    if (activeView === 'COMERCIAL') return commercialAsistentes;
    return asistentes;
  }, [activeView, asistentes, prospectionAsistentes, commercialAsistentes]);

  const effectiveFilters = useMemo<DashboardFilterState>(() => {
    if (!isAdmin) {
      return { ...filters, asistenteId: 'TODOS' };
    }
    if (
      filters.asistenteId !== 'TODOS' &&
      !visibleFilterAsistentes.some((a) => a.id === filters.asistenteId)
    ) {
      return { ...filters, asistenteId: 'TODOS' };
    }
    return filters;
  }, [filters, isAdmin, visibleFilterAsistentes]);

  // Filtered datasets for current and previous periods
  const hasPrevPeriod = Boolean(periodRange.prevFrom && periodRange.prevTo);

  const filteredProspectionCitas = useMemo(
    () =>
      filterCitasByRange(
        citas,
        effectiveFilters,
        periodRange.from,
        periodRange.to,
        activeView === 'PROSPECCION',
        asistentesById
      ),
    [citas, effectiveFilters, periodRange.from, periodRange.to, activeView, asistentesById]
  );

  const prevProspectionCitas = useMemo(
    () =>
      hasPrevPeriod
        ? filterCitasByRange(
            citas,
            effectiveFilters,
            periodRange.prevFrom,
            periodRange.prevTo,
            activeView === 'PROSPECCION',
            asistentesById
          )
        : [],
    [
      citas,
      effectiveFilters,
      hasPrevPeriod,
      periodRange.prevFrom,
      periodRange.prevTo,
      activeView,
      asistentesById,
    ]
  );

  const filteredOperaciones = useMemo(
    () =>
      filterOperacionesByRange(
        operaciones,
        effectiveFilters,
        periodRange.from,
        periodRange.to
      ),
    [operaciones, effectiveFilters, periodRange.from, periodRange.to]
  );

  const prevOperaciones = useMemo(
    () =>
      hasPrevPeriod
        ? filterOperacionesByRange(
            operaciones,
            effectiveFilters,
            periodRange.prevFrom,
            periodRange.prevTo
          )
        : [],
    [operaciones, effectiveFilters, hasPrevPeriod, periodRange.prevFrom, periodRange.prevTo]
  );

  const filteredBonos = useMemo(
    () =>
      filterBonosByRange(
        bonosProspeccion,
        effectiveFilters,
        periodRange.from,
        periodRange.to,
        citasById
      ),
    [bonosProspeccion, effectiveFilters, periodRange.from, periodRange.to, citasById]
  );

  const prospectionMetrics = useMemo(
    () =>
      computeProspectionMetrics({
        citas: filteredProspectionCitas,
        prevCitas: prevProspectionCitas,
        bonos: filteredBonos,
        operaciones: filteredOperaciones,
        liquidaciones,
        asistentes,
        config,
        todayStr,
        rangeFrom: periodRange.from,
        rangeTo: periodRange.to,
        hasPrevPeriod,
        filterAsistenteId: effectiveFilters.asistenteId,
      }),
    [
      filteredProspectionCitas,
      prevProspectionCitas,
      filteredBonos,
      filteredOperaciones,
      liquidaciones,
      asistentes,
      config,
      todayStr,
      periodRange.from,
      periodRange.to,
      hasPrevPeriod,
      effectiveFilters.asistenteId,
    ]
  );

  const commercialMetrics = useMemo(
    () =>
      computeCommercialMetrics({
        operaciones: filteredOperaciones,
        prevOperaciones,
        datosEconomicos,
        todayStr,
        hasPrevPeriod,
      }),
    [filteredOperaciones, prevOperaciones, datosEconomicos, todayStr, hasPrevPeriod]
  );

  // Selected single assistant goal (when viewing individual assistant or assistant logged in)
  const activeSingleProspectionGoal = useMemo<ObjetivoAsistente | undefined>(() => {
    if (!isAdmin && asistentes.length === 1) {
      return getGoalForAssistant(config, asistentes[0].id);
    }
    if (effectiveFilters.asistenteId !== 'TODOS') {
      return getGoalForAssistant(config, effectiveFilters.asistenteId);
    }
    if (prospectionAsistentes.length === 1) {
      return getGoalForAssistant(config, prospectionAsistentes[0].id);
    }
    return undefined;
  }, [isAdmin, asistentes, config, effectiveFilters.asistenteId, prospectionAsistentes]);

  const activeSingleCommercialGoal = useMemo<ObjetivoAsistente | undefined>(() => {
    if (!isAdmin && asistentes.length === 1) {
      return getGoalForAssistant(config, asistentes[0].id);
    }
    if (effectiveFilters.asistenteId !== 'TODOS') {
      return getGoalForAssistant(config, effectiveFilters.asistenteId);
    }
    if (commercialAsistentes.length === 1) {
      return getGoalForAssistant(config, commercialAsistentes[0].id);
    }
    return undefined;
  }, [isAdmin, asistentes, config, effectiveFilters.asistenteId, commercialAsistentes]);

  // Monthly trend chart for Prospection
  const prospectionTrendData = useMemo(() => {
    const months = new Map<string, { mes: string; prospectos: number; citasRealizadas: number; cierres: number }>();
    filteredProspectionCitas.forEach((c) => {
      const m = (c.fechaLlamada || c.fechaCita || c.fechaCierre || '').slice(0, 7);
      if (!m) return;
      const row = months.get(m) || { mes: m, prospectos: 0, citasRealizadas: 0, cierres: 0 };
      row.prospectos += 1;
      if (c.estadoCita === EstadoCita.REALIZADA) row.citasRealizadas += 1;
      if (c.estadoCierre === EstadoCierre.CERRADO || c.estadoCierre === EstadoCierre.LIQUIDADO) {
        row.cierres += 1;
      }
      months.set(m, row);
    });
    return Array.from(months.values()).sort((a, b) => a.mes.localeCompare(b.mes));
  }, [filteredProspectionCitas]);

  // Pie distribution of Citas de Captación
  const citasEstadoPieData = useMemo(() => {
    const items = [
      { name: 'Realizadas', value: prospectionMetrics.citasCaptacion.realizadas.length, color: '#10B981' },
      { name: 'Agendadas', value: prospectionMetrics.citasCaptacion.agendadas.length, color: '#3B82F6' },
      { name: 'Reprogramadas', value: prospectionMetrics.citasCaptacion.reprogramadas.length, color: '#F59E0B' },
      { name: 'Canceladas', value: prospectionMetrics.citasCaptacion.canceladas.length, color: '#EF4444' },
    ];
    return items.filter((i) => i.value > 0);
  }, [prospectionMetrics.citasCaptacion]);

  // Commercial monthly trend
  const commercialTrendData = useMemo(() => {
    const months = new Map<string, { mes: string; cartera: number; cerradas: number }>();
    filteredOperaciones.forEach((op) => {
      const m = (op.fechaCierre || op.fechaCaptacion || op.fechaCreacion || '').slice(0, 7);
      if (!m) return;
      const row = months.get(m) || { mes: m, cartera: 0, cerradas: 0 };
      row.cartera += 1;
      if (op.estado === EstadoOperacionComercial.CERRADO) row.cerradas += 1;
      months.set(m, row);
    });
    return Array.from(months.values()).sort((a, b) => a.mes.localeCompare(b.mes));
  }, [filteredOperaciones]);

  // Role-separated productivity tables (Admin General View)
  const prospectionTeamRows = useMemo(() => {
    return prospectionAsistentes.map((as) => {
      const asCitas = filteredProspectionCitas.filter((c) => c.asistenteId === as.id);
      const asBonos = filteredBonos.filter((b) => b.asistenteId === as.id);
      const citasRealizadas = asCitas.filter((c) => c.estadoCita === EstadoCita.REALIZADA).length;
      const citasAgendadas = asCitas.filter((c) => c.estadoCita === EstadoCita.AGENDADA).length;
      const captados = asCitas.filter(
        (c) =>
          c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE ||
          c.estadoCierre === EstadoCierre.EN_SEGUIMIENTO ||
          c.estadoCierre === EstadoCierre.CERRADO ||
          c.estadoCierre === EstadoCierre.LIQUIDADO
      ).length;
      const cierres = asCitas.filter(
        (c) => c.estadoCierre === EstadoCierre.CERRADO || c.estadoCierre === EstadoCierre.LIQUIDADO
      ).length;
      const bonosUsdPagados = asBonos
        .filter((b) => b.estadoBono === 'PAGADO')
        .reduce((s, b) => s + b.montoUsd, 0);
      const bonosUsdPend = asBonos
        .filter((b) => b.estadoBono !== 'PAGADO' && b.estadoBono !== 'ANULADO')
        .reduce((s, b) => s + b.montoUsd, 0);
      const goal = getGoalForAssistant(config, as.id);
      const goalCitas = goal?.citasMensuales;
      const pctMeta =
        goalCitas && goalCitas > 0 ? ((citasAgendadas + citasRealizadas) / goalCitas) * 100 : null;
      return {
        asistente: as,
        prospectos: asCitas.length,
        citasAgendadas,
        citasRealizadas,
        captados,
        cierres,
        bonosUsdPend,
        bonosUsdPagados,
        goalCitas,
        pctMeta,
      };
    });
  }, [prospectionAsistentes, filteredProspectionCitas, filteredBonos, config]);

  const commercialTeamRows = useMemo(() => {
    return commercialAsistentes.map((as) => {
      const asOps = filteredOperaciones.filter((o) => o.asistenteOrigenId === as.id);
      const asLeads = asOps.reduce((s, o) => s + (o.interesadosComerciales?.length || 0), 0);
      const asVisitas = asOps.reduce(
        (s, o) =>
          s + (o.interesadosComerciales || []).filter((i) => i.visitaEstado === 'REALIZADA').length,
        0
      );
      const cerradas = asOps.filter((o) => o.estado === EstadoOperacionComercial.CERRADO).length;
      const opIds = new Set(asOps.map((o) => o.id));
      const asEcon = datosEconomicos.filter((d) => opIds.has(d.operacionId));
      const comPen = asEcon
        .filter((d) => d.moneda === 'PEN')
        .reduce((s, d) => s + d.importeAsistente, 0);
      const comUsd = asEcon
        .filter((d) => d.moneda === 'USD')
        .reduce((s, d) => s + d.importeAsistente, 0);
      const goal = getGoalForAssistant(config, as.id);
      const goalCierres = goal?.cierresComercialesMensual;
      const pctMeta = goalCierres && goalCierres > 0 ? (cerradas / goalCierres) * 100 : null;
      return {
        asistente: as,
        cartera: asOps.length,
        leads: asLeads,
        visitas: asVisitas,
        cerradas,
        comPen,
        comUsd,
        goalCierres,
        pctMeta,
      };
    });
  }, [commercialAsistentes, filteredOperaciones, datosEconomicos, config]);

  // Consolidated Admin operational & economic alerts (Section 7.4)
  const consolidatedAlerts = useMemo(() => {
    const extra: Array<{
      id: string;
      severity: 'high' | 'medium' | 'info';
      title: string;
      detail: string;
      actionLabel: string;
      onAction: () => void;
    }> = [];

    if (prospectionMetrics.economico.bonosHonorariosPendientes.length > 0) {
      extra.push({
        id: 'alert_hon_pend',
        severity: 'high',
        title: `${prospectionMetrics.economico.bonosHonorariosPendientes.length} operación(es) de prospección con honorarios pendientes`,
        detail: `Bonos retenidos por ${formatUsd(prospectionMetrics.economico.bonosPendientesHonorariosUsd)} hasta cobro íntegro.`,
        actionLabel: 'Validar en Planilla',
        onAction: () => onNavigateToTab('liquidacion'),
      });
    }

    if (prospectionMetrics.economico.bonosHabilitados.length > 0) {
      extra.push({
        id: 'alert_bonos_hab',
        severity: 'medium',
        title: `${prospectionMetrics.economico.bonosHabilitados.length} bono(s) habilitados listos para pago`,
        detail: `Total habilitado: ${formatUsd(prospectionMetrics.economico.bonosHabilitadosUsd)} (aplicar TC Google Finance al pagar).`,
        actionLabel: 'Pagar bonos',
        onAction: () => onNavigateToTab('liquidacion'),
      });
    }

    if (commercialMetrics.cartera.sinActividadReciente.length > 0) {
      extra.push({
        id: 'alert_cartera_estancada',
        severity: 'medium',
        title: `${commercialMetrics.cartera.sinActividadReciente.length} inmueble(s) en cartera sin actividad (>14 días)`,
        detail: 'Revise seguimiento comercial y programación de visitas en Operaciones.',
        actionLabel: 'Ver operaciones',
        onAction: () => onNavigateToTab('operaciones'),
      });
    }

    const pendingPayrolls = liquidaciones.filter(
      (l) => l.estadoRevision === 'PENDIENTE_REVISION' || l.estadoRevision === 'PARCIALMENTE_PAGADA'
    );
    if (pendingPayrolls.length > 0 && isAdmin) {
      extra.push({
        id: 'alert_planillas_pend',
        severity: 'info',
        title: `${pendingPayrolls.length} liquidación(es) mensual(es) pendientes de cierre o saldo`,
        detail: 'Revise quincenas, fin de mes o bonos incluidos en el módulo de Planilla.',
        actionLabel: 'Ir a Planilla',
        onAction: () => onNavigateToTab('liquidacion'),
      });
    }

    return extra;
  }, [prospectionMetrics.economico, commercialMetrics.cartera.sinActividadReciente, liquidaciones, isAdmin, onNavigateToTab]);

  const openDrilldown = (title: string, subtitle: string, records: DrilldownRecord[]) => {
    setDrilldown({ title, subtitle, records });
  };

  // Excel export handler adapting to current view
  const handleExportActiveViewExcel = async () => {
    const filtersSummaryParts = [periodRange.label];
    if (effectiveFilters.asistenteId !== 'TODOS') {
      const a = asistentesById.get(effectiveFilters.asistenteId);
      if (a) filtersSummaryParts.push(`Asistente: ${a.nombreCompleto}`);
    }
    if (effectiveFilters.distrito !== 'TODOS') filtersSummaryParts.push(`Distrito: ${effectiveFilters.distrito}`);
    if (effectiveFilters.tipoInmueble !== 'TODOS')
      filtersSummaryParts.push(`Inmueble: ${effectiveFilters.tipoInmueble}`);
    if (effectiveFilters.tipoOperacion !== 'TODOS')
      filtersSummaryParts.push(`Operación: ${effectiveFilters.tipoOperacion}`);

    const filtersLabel = filtersSummaryParts.join(' · ');

    if (activeView === 'PROSPECCION') {
      const p = prospectionMetrics;
      const kpiRows: DashboardKpiExportRow[] = [
        { seccion: 'Actividad', indicador: 'Total propietarios prospectados', valor: p.actividad.totalProspectados },
        { seccion: 'Actividad', indicador: 'Propietarios nuevos del periodo', valor: p.actividad.nuevosPeriodo.length },
        { seccion: 'Actividad', indicador: 'Propietarios contactados', valor: p.actividad.contactados.length },
        { seccion: 'Actividad', indicador: 'No contestaron', valor: p.actividad.noContestaron.length },
        { seccion: 'Actividad', indicador: 'Seguimientos realizados', valor: p.actividad.seguimientosRealizados.length },
        { seccion: 'Actividad', indicador: 'Seguimientos pendientes', valor: p.actividad.seguimientosPendientes.length },
        { seccion: 'Actividad', indicador: 'Seguimientos vencidos', valor: p.actividad.seguimientosVencidos.length },
        {
          seccion: 'Actividad',
          indicador: 'Promedio intentos por propietario',
          valor: p.actividad.promedioIntentos !== null ? p.actividad.promedioIntentos.toFixed(2) : 'Sin datos suficientes',
        },
        { seccion: 'Citas captación', indicador: 'Citas agendadas', valor: p.citasCaptacion.agendadas.length },
        { seccion: 'Citas captación', indicador: 'Citas realizadas', valor: p.citasCaptacion.realizadas.length },
        { seccion: 'Citas captación', indicador: 'Citas reprogramadas', valor: p.citasCaptacion.reprogramadas.length },
        { seccion: 'Citas captación', indicador: 'Citas canceladas', valor: p.citasCaptacion.canceladas.length },
        { seccion: 'Resultados', indicador: 'Inmuebles captados', valor: p.resultados.inmueblesCaptados.length },
        { seccion: 'Resultados', indicador: 'Captaciones cartera activa', valor: p.resultados.captacionesCarteraActiva.length },
        { seccion: 'Resultados', indicador: 'Operaciones cerradas originadas', valor: p.resultados.operacionesCerradasOriginadas.length },
        { seccion: 'Eficiencia', indicador: '% Contactabilidad', valor: formatRatioPct(p.eficiencia.pctContactabilidad) },
        { seccion: 'Eficiencia', indicador: '% Conversión a cita', valor: formatRatioPct(p.eficiencia.pctConversionCita) },
        { seccion: 'Eficiencia', indicador: '% Asistencia a citas', valor: formatRatioPct(p.eficiencia.pctAsistenciaCitas) },
        { seccion: 'Eficiencia', indicador: '% Cita a captación', valor: formatRatioPct(p.eficiencia.pctCitaACaptacion) },
        { seccion: 'Eficiencia', indicador: '% Captación a cierre', valor: formatRatioPct(p.eficiencia.pctCaptacionACierre) },
        { seccion: 'Económico', indicador: 'Sueldo básico fijo vigente', valor: formatPEN(p.economico.basicoFijoVigente) },
        { seccion: 'Económico', indicador: 'Bonos alquiler (US$ 50)', valor: p.economico.bonosAlquiler.length },
        { seccion: 'Económico', indicador: 'Bonos venta (US$ 100)', valor: p.economico.bonosVenta.length },
        { seccion: 'Económico', indicador: 'Bonos pendientes honorarios (USD)', valor: formatUsd(p.economico.bonosPendientesHonorariosUsd) },
        { seccion: 'Económico', indicador: 'Bonos habilitados para pago (USD)', valor: formatUsd(p.economico.bonosHabilitadosUsd) },
        { seccion: 'Económico', indicador: 'Bonos pagados (USD)', valor: formatUsd(p.economico.bonosPagadosUsd) },
        { seccion: 'Económico', indicador: 'Bonos pagados (PEN)', valor: formatPEN(p.economico.bonosPagadosPen) },
      ];

      await exportDashboardViewToExcel({
        viewTitle: 'Dashboard Asistente de Prospección',
        filePrefix: 'Dashboard_Prospeccion',
        periodLabel: periodRange.label,
        filtersLabel,
        userLabel: isAdmin ? 'Administrador' : 'Asistente de Prospección',
        kpiRows,
        funnelRows: p.embudoProspeccion.map((f) => ({
          orden: f.orden,
          etapa: f.etapa,
          unidad: f.unidad,
          cantidad: f.cantidad,
          pctAnterior: formatRatioPct(f.pctAnterior),
          pctInicial: formatRatioPct(f.pctInicial),
          nota: f.nota,
        })),
        config,
      });
      return;
    }

    if (activeView === 'COMERCIAL') {
      const c = commercialMetrics;
      const kpiRows: DashboardKpiExportRow[] = [
        { seccion: 'Atención comercial', indicador: 'Leads recibidos', valor: c.atencion.leadsRecibidos.length },
        { seccion: 'Atención comercial', indicador: 'Leads atendidos', valor: c.atencion.leadsAtendidos.length },
        { seccion: 'Atención comercial', indicador: 'Leads sin atender', valor: c.atencion.leadsSinAtender.length },
        { seccion: 'Atención comercial', indicador: 'Tiempo promedio 1ra respuesta', valor: c.atencion.tiempoPrimeraRespuesta },
        { seccion: 'Visitas', indicador: 'Visitas programadas', valor: c.visitas.programadas.length },
        { seccion: 'Visitas', indicador: 'Visitas realizadas', valor: c.visitas.realizadas.length },
        { seccion: 'Cartera', indicador: 'Inmuebles asignados', valor: c.cartera.totalAsignados.length },
        { seccion: 'Cartera', indicador: 'Cartera activa', valor: c.cartera.carteraActiva.length },
        { seccion: 'Cartera', indicador: 'Sin actividad (>14 días)', valor: c.cartera.sinActividadReciente.length },
        { seccion: 'Negociación y cierre', indicador: 'Ofertas recibidas', valor: c.negociacion.ofertasRecibidas.length },
        { seccion: 'Negociación y cierre', indicador: 'Reservas / separaciones', valor: c.negociacion.reservas.length },
        { seccion: 'Negociación y cierre', indicador: 'Ventas cerradas', valor: c.negociacion.ventasCerradas.length },
        { seccion: 'Negociación y cierre', indicador: 'Alquileres cerrados', valor: c.negociacion.alquileresCerrados.length },
        { seccion: 'Eficiencia', indicador: '% Leads a visitas', valor: formatRatioPct(c.eficiencia.pctLeadsAVisitas) },
        { seccion: 'Eficiencia', indicador: '% Ofertas a cierres', valor: formatRatioPct(c.eficiencia.pctOfertasACierres) },
        { seccion: 'Eficiencia', indicador: 'Tiempo captación a cierre', valor: c.eficiencia.tiempoCaptacionACierre },
      ];
      await exportDashboardViewToExcel({
        viewTitle: 'Dashboard Asistente Comercial',
        filePrefix: 'Dashboard_Comercial',
        periodLabel: periodRange.label,
        filtersLabel,
        userLabel: isAdmin ? 'Administrador' : 'Asistente Comercial',
        kpiRows,
        funnelRows: c.embudoComercial.map((f) => ({
          orden: f.orden,
          etapa: f.etapa,
          unidad: f.unidad,
          cantidad: f.cantidad,
          pctAnterior: formatRatioPct(f.pctAnterior),
          pctInicial: formatRatioPct(f.pctInicial),
          nota: f.nota,
        })),
        config,
      });
      return;
    }

    // Vista general -> Productividad + Embudo
    const prodRows: ProductividadExportRow[] = prospectionTeamRows.map((r) => ({
      asistente: r.asistente.nombreCompleto,
      modalidad: getModalidadShortLabel(getEffectiveModalidad(r.asistente)),
      prospectosUnicos: r.prospectos,
      porContactar: 0,
      intentosContacto: 0,
      contactosEfectivos: r.citasAgendadas + r.citasRealizadas,
      seguimientosPendientes: 0,
      citasAgendadas: r.citasAgendadas,
      citasRealizadas: r.citasRealizadas,
      citasCanceladas: 0,
      captados: r.captados,
      negociacion: 0,
      cierres: r.cierres,
      canceladosCaptacion: 0,
      pctCitaSobreProspecto: r.prospectos > 0 ? ((r.citasAgendadas + r.citasRealizadas) / r.prospectos) * 100 : 0,
      pctCierreSobreCita: r.citasRealizadas > 0 ? (r.cierres / r.citasRealizadas) * 100 : 0,
      objetivoCitasMes: r.goalCitas,
      pctCumplimientoCitas: r.pctMeta ?? undefined,
    }));

    const funnelRows: EmbudoStageExportRow[] = prospectionMetrics.embudoProspeccion.map((f) => ({
      orden: f.orden,
      etapa: f.etapa,
      cantidad: f.cantidad,
      conversionEtapaAnterior: formatRatioPct(f.pctAnterior),
      conversionDesdeInicio: formatRatioPct(f.pctInicial),
      nota: f.nota,
    }));

    await exportProductividadToExcel(prodRows, funnelRows, {
      periodLabel: filtersLabel,
      funnelModeLabel: 'Vista General Ejecutiva',
      userLabel: 'Administrador',
      empresa: config.nombreEmpresa,
      ruc: config.rucEmpresa,
    });
  };

  // Goals Modal Handlers (Prospección + Comercial)
  const openGoalsModal = () => {
    const initial: Record<string, ObjetivoAsistente> = {};
    asistentes.forEach((as) => {
      const existing = getGoalForAssistant(config, as.id);
      initial[as.id] = existing ? { ...existing } : { asistenteId: as.id };
    });
    setDraftGoals(initial);
    setGoalsMessage('');
    setGoalsModalOpen(true);
  };

  const updateDraftGoal = (
    asistenteId: string,
    field: keyof Omit<ObjetivoAsistente, 'asistenteId' | 'updatedAt'>,
    raw: string
  ) => {
    const parsed = raw.trim() === '' ? undefined : Math.max(0, Number(raw));
    setDraftGoals((prev) => ({
      ...prev,
      [asistenteId]: {
        ...(prev[asistenteId] || { asistenteId }),
        [field]: parsed !== undefined && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined,
      },
    }));
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveConfig) return;
    setSavingGoals(true);
    try {
      const nowIso = new Date().toISOString();
      const cleaned: Record<string, ObjetivoAsistente> = {};
      Object.values(draftGoals).forEach((g) => {
        const entry: ObjetivoAsistente = { asistenteId: g.asistenteId, updatedAt: nowIso };
        const fields: Array<keyof Omit<ObjetivoAsistente, 'asistenteId' | 'updatedAt'>> = [
          'prospectosDiarios',
          'citasSemanales',
          'citasMensuales',
          'captacionesMensuales',
          'cierresMensuales',
          'interesadosAtendidosMensual',
          'visitasRealizadasMensual',
          'ofertasGeneradasMensual',
          'cierresComercialesMensual',
          'seguimientosComercialMensual',
        ];
        let anyVal = false;
        fields.forEach((f) => {
          const val = g[f];
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            entry[f] = val;
            anyVal = true;
          }
        });
        if (anyVal) cleaned[g.asistenteId] = entry;
      });

      await onSaveConfig({ ...config, objetivosAsistentes: cleaned });
      setGoalsMessage('Objetivos actualizados correctamente.');
      setTimeout(() => {
        setGoalsModalOpen(false);
        setGoalsMessage('');
      }, 650);
    } finally {
      setSavingGoals(false);
    }
  };

  const basicoFijoVigente = getActiveBasicoProspeccionForDate(config, todayStr);

  return (
    <div className="space-y-6 animate-fade-in" id="dashboard_root">
      {/* Top Cockpit Header + 3-View Selector + Filters */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Centro de control operativo y comercial
              </h2>
              <span className="text-xs font-semibold text-sky-400 tabular-nums">
                {periodRange.label}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400">
              RE/MAX Power Expo · Lima, Perú (America/Lima)
              {isAdmin && (
                <>
                  {' · '}
                  <span className="text-emerald-400 font-semibold tabular-nums">
                    Básico fijo prospección: {formatPEN(basicoFijoVigente)}
                  </span>
                  {' · '}
                  <span className="text-slate-300 tabular-nums">
                    Bonos: Alquiler US$ {config.bonoAlquilerUsd ?? 50} / Venta US$ {config.bonoVentaUsd ?? 100}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onSaveConfig && (
              <button
                type="button"
                onClick={openGoalsModal}
                className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                id="dashboard_config_goals_btn"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Objetivos por rol
              </button>
            )}
            <button
              type="button"
              onClick={handleExportActiveViewExcel}
              className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              id="dashboard_export_excel_btn"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* 3-View Selector inside Inicio (Section 3.1) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1E2D4A]">
          <div
            className="inline-flex flex-wrap items-center gap-1 bg-[#0B1120] p-1 rounded-xl border border-[#1E2D4A]"
            role="tablist"
            aria-label="Selector de vista del dashboard"
          >
            {isAdmin && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'GENERAL'}
                onClick={() => setActiveView('GENERAL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeView === 'GENERAL'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Vista general
              </button>
            )}
            {(isAdmin || !isCommercialAssistant) && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'PROSPECCION'}
                onClick={() => setActiveView('PROSPECCION')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeView === 'PROSPECCION'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Asistente de prospección
              </button>
            )}
            {(isAdmin || isCommercialAssistant) && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'COMERCIAL'}
                onClick={() => setActiveView('COMERCIAL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeView === 'COMERCIAL'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Asistente comercial
              </button>
            )}
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateToTab('registrar')}
              className="px-3 py-1.5 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Registrar prospecto
            </button>
            <button
              type="button"
              onClick={() => onNavigateToTab('citas')}
              className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 border border-[#2A3B5C] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Registros
            </button>
            {(isAdmin || isCommercialAssistant) && (
              <button
                type="button"
                onClick={() => onNavigateToTab('operaciones')}
                className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 border border-[#2A3B5C] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Briefcase className="w-3.5 h-3.5" />
                Operaciones
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateToTab('liquidacion')}
              className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 border border-[#2A3B5C] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5" />
              Planilla y bonos
            </button>
          </div>
        </div>

        {/* Dynamic Filters Bar (Section 3.2) */}
        <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 mr-1">
              <Filter className="w-3.5 h-3.5 text-sky-400" />
              Periodo:
            </span>
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilters((f) => ({ ...f, periodKey: opt.id }))}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                  filters.periodKey === opt.id
                    ? 'bg-[#004CE6] text-white'
                    : 'bg-[#16223B] text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {filters.periodKey === 'PERSONALIZADO' && (
              <div className="flex flex-wrap items-center gap-1.5 ml-1 text-xs">
                <input
                  type="date"
                  value={filters.customFrom}
                  onChange={(e) => setFilters((f) => ({ ...f, customFrom: e.target.value }))}
                  className="py-1 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums text-xs"
                />
                <span className="text-slate-400">a</span>
                <input
                  type="date"
                  value={filters.customTo}
                  onChange={(e) => setFilters((f) => ({ ...f, customTo: e.target.value }))}
                  className="py-1 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1E2D4A]/70">
            {isAdmin && (
              <select
                value={effectiveFilters.asistenteId}
                onChange={(e) => setFilters((f) => ({ ...f, asistenteId: e.target.value }))}
                className="py-1.5 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white cursor-pointer"
                aria-label="Filtrar por asistente"
              >
                <option value="TODOS">Todos los asistentes</option>
                {visibleFilterAsistentes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombreCompleto} ({getModalidadShortLabel(getEffectiveModalidad(a))})
                  </option>
                ))}
              </select>
            )}

            <select
              value={filters.distrito}
              onChange={(e) => setFilters((f) => ({ ...f, distrito: e.target.value }))}
              className="py-1.5 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white cursor-pointer"
              aria-label="Filtrar por distrito"
            >
              <option value="TODOS">Todos los distritos</option>
              {availableDistritos.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={filters.tipoInmueble}
              onChange={(e) => setFilters((f) => ({ ...f, tipoInmueble: e.target.value }))}
              className="py-1.5 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white cursor-pointer"
              aria-label="Filtrar por tipo de inmueble"
            >
              <option value="TODOS">Todos los inmuebles</option>
              {availableTiposInmueble.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={filters.tipoOperacion}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  tipoOperacion: e.target.value as DashboardFilterState['tipoOperacion'],
                }))
              }
              className="py-1.5 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white cursor-pointer"
              aria-label="Filtrar por tipo de operación"
            >
              <option value="TODOS">Venta y Alquiler</option>
              <option value="Venta">Solo Venta</option>
              <option value="Alquiler">Solo Alquiler</option>
            </select>

            {(filters.asistenteId !== 'TODOS' ||
              filters.distrito !== 'TODOS' ||
              filters.tipoInmueble !== 'TODOS' ||
              filters.tipoOperacion !== 'TODOS') && (
              <button
                type="button"
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    asistenteId: 'TODOS',
                    distrito: 'TODOS',
                    tipoInmueble: 'TODOS',
                    tipoOperacion: 'TODOS',
                  }))
                }
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-[#16223B] rounded-lg cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* VISTA 1: VISTA GENERAL (ADMINISTRADOR — Sección 7)                    */}
      {/* ===================================================================== */}
      {activeView === 'GENERAL' && isAdmin && (
        <div className="space-y-6">
          {/* 7.1 15 Core KPIs */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <Activity className="w-4 h-4 text-sky-400" />
                Indicadores principales de gestión
              </h3>
              <span className="text-xs text-slate-400">
                Haga clic en una tarjeta para inspeccionar registros
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
              <KpiCard
                title="Propietarios prospectados"
                value={prospectionMetrics.actividad.totalProspectados}
                accent="blue"
                delta={prospectionMetrics.actividad.deltaProspectados}
                subtitle={`Nuevos: ${prospectionMetrics.actividad.nuevosPeriodo.length}`}
                onClick={() =>
                  openDrilldown(
                    'Propietarios prospectados',
                    periodRange.label,
                    filteredProspectionCitas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Citas captación agendadas"
                value={prospectionMetrics.citasCaptacion.agendadas.length}
                accent="blue"
                delta={prospectionMetrics.citasCaptacion.deltaAgendadas}
                subtitle={`Pendientes: ${prospectionMetrics.citasCaptacion.pendientesRealizar.length}`}
                onClick={() =>
                  openDrilldown(
                    'Citas de captación agendadas',
                    periodRange.label,
                    prospectionMetrics.citasCaptacion.agendadas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Citas captación realizadas"
                value={prospectionMetrics.citasCaptacion.realizadas.length}
                accent="emerald"
                delta={prospectionMetrics.citasCaptacion.deltaRealizadas}
                subtitle={`Asistencia: ${formatRatioPct(prospectionMetrics.eficiencia.pctAsistenciaCitas)}`}
                onClick={() =>
                  openDrilldown(
                    'Citas de captación realizadas',
                    periodRange.label,
                    prospectionMetrics.citasCaptacion.realizadas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Inmuebles captados"
                value={prospectionMetrics.resultados.inmueblesCaptados.length}
                accent="emerald"
                delta={prospectionMetrics.resultados.deltaCaptados}
                subtitle={`Conversión cita: ${formatRatioPct(prospectionMetrics.eficiencia.pctCitaACaptacion)}`}
                onClick={() =>
                  openDrilldown(
                    'Inmuebles captados',
                    periodRange.label,
                    prospectionMetrics.resultados.inmueblesCaptados.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Inmuebles en cartera activa"
                value={
                  prospectionMetrics.resultados.captacionesCarteraActiva.length +
                  commercialMetrics.cartera.carteraActiva.length
                }
                accent="violet"
                subtitle={`Prosp: ${prospectionMetrics.resultados.captacionesCarteraActiva.length} · Com: ${commercialMetrics.cartera.carteraActiva.length}`}
                onClick={() =>
                  openDrilldown(
                    'Cartera activa comercial',
                    periodRange.label,
                    commercialMetrics.cartera.carteraActiva.map(operacionToDrilldown)
                  )
                }
              />

              <KpiCard
                title="Leads comerciales atendidos"
                value={commercialMetrics.atencion.leadsAtendidos.length}
                accent="blue"
                subtitle={`Recibidos: ${commercialMetrics.atencion.leadsRecibidos.length} · Sin atender: ${commercialMetrics.atencion.leadsSinAtender.length}`}
              />
              <KpiCard
                title="Visitas a inmuebles realizadas"
                value={commercialMetrics.visitas.realizadas.length}
                accent="emerald"
                subtitle={`Programadas: ${commercialMetrics.visitas.programadas.length}`}
              />
              <KpiCard
                title="Operaciones en negociación"
                value={
                  prospectionMetrics.resultados.operacionesEnNegociacion.length +
                  commercialMetrics.negociacion.enNegociacion.length +
                  commercialMetrics.negociacion.reservas.length
                }
                accent="amber"
                subtitle={`Reservas comerciales: ${commercialMetrics.negociacion.reservas.length}`}
                onClick={() =>
                  openDrilldown(
                    'Operaciones en negociación / reserva',
                    periodRange.label,
                    [
                      ...prospectionMetrics.resultados.operacionesEnNegociacion.map(citaToDrilldown),
                      ...commercialMetrics.negociacion.enNegociacion.map(operacionToDrilldown),
                      ...commercialMetrics.negociacion.reservas.map((r) => operacionToDrilldown(r.op)),
                    ]
                  )
                }
              />
              <KpiCard
                title="Ventas cerradas"
                value={
                  prospectionMetrics.resultados.cierresVentaOriginados.length +
                  commercialMetrics.negociacion.ventasCerradas.length
                }
                accent="emerald"
                subtitle={`Prosp: ${prospectionMetrics.resultados.cierresVentaOriginados.length} · Com: ${commercialMetrics.negociacion.ventasCerradas.length}`}
                onClick={() =>
                  openDrilldown(
                    'Ventas cerradas',
                    periodRange.label,
                    [
                      ...prospectionMetrics.resultados.cierresVentaOriginados.map(citaToDrilldown),
                      ...commercialMetrics.negociacion.ventasCerradas.map(operacionToDrilldown),
                    ]
                  )
                }
              />
              <KpiCard
                title="Alquileres cerrados"
                value={
                  prospectionMetrics.resultados.cierresAlquilerOriginados.length +
                  commercialMetrics.negociacion.alquileresCerrados.length
                }
                accent="emerald"
                subtitle={`Prosp: ${prospectionMetrics.resultados.cierresAlquilerOriginados.length} · Com: ${commercialMetrics.negociacion.alquileresCerrados.length}`}
                onClick={() =>
                  openDrilldown(
                    'Alquileres cerrados',
                    periodRange.label,
                    [
                      ...prospectionMetrics.resultados.cierresAlquilerOriginados.map(citaToDrilldown),
                      ...commercialMetrics.negociacion.alquileresCerrados.map(operacionToDrilldown),
                    ]
                  )
                }
              />

              <KpiCard
                title="Honorarios cobrados"
                value={
                  prospectionMetrics.economico.bonosHonorariosCobrados.length +
                  commercialMetrics.negociacion.econCobrados.length
                }
                accent="emerald"
                subtitle={`Prosp: ${prospectionMetrics.economico.bonosHonorariosCobrados.length} · Com: ${commercialMetrics.negociacion.econCobrados.length}`}
                onClick={() =>
                  openDrilldown(
                    'Bonos de prospección con honorarios cobrados',
                    periodRange.label,
                    prospectionMetrics.economico.bonosHonorariosCobrados.map(bonoToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Honorarios pendientes"
                value={
                  prospectionMetrics.economico.bonosHonorariosPendientes.length +
                  commercialMetrics.negociacion.econPendientesCobro.length
                }
                accent="amber"
                subtitle={`Prosp: ${prospectionMetrics.economico.bonosHonorariosPendientes.length} · Com: ${commercialMetrics.negociacion.econPendientesCobro.length}`}
                onClick={() =>
                  openDrilldown(
                    'Bonos pendientes por cobro de honorarios',
                    periodRange.label,
                    prospectionMetrics.economico.bonosHonorariosPendientes.map(bonoToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Bonos prospección pendientes"
                value={formatUsd(
                  prospectionMetrics.economico.bonosPendientesHonorariosUsd +
                    prospectionMetrics.economico.bonosHabilitadosUsd
                )}
                accent="amber"
                subtitle={`Habilitados: ${formatUsd(prospectionMetrics.economico.bonosHabilitadosUsd)}`}
                onClick={() =>
                  openDrilldown(
                    'Bonos pendientes / habilitados',
                    periodRange.label,
                    [
                      ...prospectionMetrics.economico.bonosHonorariosPendientes,
                      ...prospectionMetrics.economico.bonosHabilitados,
                    ].map(bonoToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Bonos prospección pagados"
                value={formatUsd(prospectionMetrics.economico.bonosPagadosUsd)}
                accent="emerald"
                subtitle={`Desembolsado: ${formatPEN(prospectionMetrics.economico.bonosPagadosPen)}`}
                onClick={() =>
                  openDrilldown(
                    'Bonos de prospección pagados',
                    periodRange.label,
                    prospectionMetrics.economico.bonosPagados.map(bonoToDrilldown)
                  )
                }
              />
              <KpiCard
                title="Remuneración prospección (PEN)"
                value={formatPEN(
                  prospectionMetrics.economico.totalLiquidadoPen +
                    prospectionMetrics.economico.bonosPagadosPen
                )}
                accent="blue"
                subtitle={`Planilla: ${formatPEN(prospectionMetrics.economico.totalLiquidadoPen)} + Bonos: ${formatPEN(prospectionMetrics.economico.bonosPagadosPen)}`}
                onClick={() => onNavigateToTab('planilla')}
              />
            </div>
          </section>

          {/* 7.3 Dual Related Funnels (explicitly separated measurement units) */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FunnelCard
              title="Embudo 1 · Prospección y Captación"
              subtitle="Unidad de medida: propietarios / inmuebles captados"
              steps={prospectionMetrics.embudoProspeccion}
            />
            <FunnelCard
              title="Embudo 2 · Atención Comercial y Cierre"
              subtitle="Unidad de medida: leads / visitas / ofertas → operaciones cerradas"
              steps={commercialMetrics.embudoComercial}
            />
          </section>

          {/* 7.2 Role-Separated Productivity Comparison */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-400" />
                    Productividad · Asistentes de Prospección
                  </h3>
                  <p className="text-xs text-slate-400">
                    Modalidad Básico Fijo ({formatPEN(basicoFijoVigente)}) + Bonos USD
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1E2D4A] text-slate-400 uppercase text-[10px]">
                      <th className="py-2 pr-2">Asistente</th>
                      <th className="py-2 px-2 text-right">Prosp.</th>
                      <th className="py-2 px-2 text-right">Citas real.</th>
                      <th className="py-2 px-2 text-right">Capt.</th>
                      <th className="py-2 px-2 text-right">Cierres</th>
                      <th className="py-2 px-2 text-right">Meta</th>
                      <th className="py-2 pl-2 text-right">Bonos USD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2D4A]/60 tabular-nums">
                    {prospectionTeamRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-slate-500">
                          Sin asistentes de prospección registrados.
                        </td>
                      </tr>
                    ) : (
                      prospectionTeamRows.map((r) => (
                        <tr key={r.asistente.id} className="hover:bg-[#16223B]/50">
                          <td className="py-2.5 pr-2 font-semibold text-white">
                            {r.asistente.nombreCompleto}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-200">{r.prospectos}</td>
                          <td className="py-2.5 px-2 text-right text-emerald-400 font-semibold">
                            {r.citasRealizadas}
                          </td>
                          <td className="py-2.5 px-2 text-right text-sky-400">{r.captados}</td>
                          <td className="py-2.5 px-2 text-right text-white font-bold">{r.cierres}</td>
                          <td className="py-2.5 px-2 text-right text-slate-300">
                            {r.pctMeta !== null ? `${r.pctMeta.toFixed(0)}%` : '—'}
                          </td>
                          <td className="py-2.5 pl-2 text-right text-amber-300">
                            {formatUsd(r.bonosUsdPagados + r.bonosUsdPend)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  Productividad · Asistentes Comerciales
                </h3>
                <p className="text-xs text-slate-400">
                  Modalidad Comisión sobre Cierre (monedas separadas PEN / USD)
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1E2D4A] text-slate-400 uppercase text-[10px]">
                      <th className="py-2 pr-2">Asistente</th>
                      <th className="py-2 px-2 text-right">Cartera</th>
                      <th className="py-2 px-2 text-right">Leads</th>
                      <th className="py-2 px-2 text-right">Visitas</th>
                      <th className="py-2 px-2 text-right">Cierres</th>
                      <th className="py-2 px-2 text-right">Com. PEN</th>
                      <th className="py-2 pl-2 text-right">Com. USD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2D4A]/60 tabular-nums">
                    {commercialTeamRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-slate-500">
                          Sin asistentes comerciales registrados.
                        </td>
                      </tr>
                    ) : (
                      commercialTeamRows.map((r) => (
                        <tr key={r.asistente.id} className="hover:bg-[#16223B]/50">
                          <td className="py-2.5 pr-2 font-semibold text-white">
                            {r.asistente.nombreCompleto}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-200">{r.cartera}</td>
                          <td className="py-2.5 px-2 text-right text-sky-400">{r.leads}</td>
                          <td className="py-2.5 px-2 text-right text-violet-300">{r.visitas}</td>
                          <td className="py-2.5 px-2 text-right text-emerald-400 font-bold">
                            {r.cerradas}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-200">
                            {formatPEN(r.comPen)}
                          </td>
                          <td className="py-2.5 pl-2 text-right text-emerald-300">
                            {formatUsd(r.comUsd)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* 7.4 Consolidated Alerts */}
          <section className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400" />
                Alertas administrativas y de seguimiento
              </h3>
              <span className="text-xs text-slate-400 tabular-nums">
                {alerts.length + consolidatedAlerts.length} alertas activas
              </span>
            </div>

            {alerts.length === 0 && consolidatedAlerts.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-400 bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4">
                <CheckCircle2 className="w-4 h-4" />
                No hay alertas críticas ni vencidas pendientes en este momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {consolidatedAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            a.severity === 'high'
                              ? 'text-rose-400'
                              : a.severity === 'medium'
                              ? 'text-amber-400'
                              : 'text-sky-400'
                          }`}
                        />
                        {a.title}
                      </p>
                      <p className="text-[11px] text-slate-400">{a.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={a.onAction}
                      className="px-2.5 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      {a.actionLabel}
                    </button>
                  </div>
                ))}

                {alerts.slice(0, 6).map((al) => (
                  <div
                    key={al.id}
                    className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Clock
                          className={`w-3.5 h-3.5 shrink-0 ${
                            al.severidad === 'vencida' ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        />
                        {getAlertaTipoLabel(al.tipo)} · {al.titulo}
                      </p>
                      <p className="text-[11px] text-slate-400">{al.detalle}</p>
                    </div>
                    {onOpenAlertCita && (
                      <button
                        type="button"
                        onClick={() => onOpenAlertCita(al.citaId)}
                        className="px-2.5 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Abrir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISTA 2: ASISTENTE DE PROSPECCIÓN (Sección 5)                         */}
      {/* ===================================================================== */}
      {activeView === 'PROSPECCION' && (
        <div className="space-y-6">
          {/* 5.1 Actividad */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              1. Actividad de prospección
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              <KpiCard
                compact
                title="Propietarios prospectados"
                value={prospectionMetrics.actividad.totalProspectados}
                accent="blue"
                delta={prospectionMetrics.actividad.deltaProspectados}
                goal={
                  activeSingleProspectionGoal?.prospectosDiarios && filters.periodKey === 'HOY'
                    ? {
                        target: activeSingleProspectionGoal.prospectosDiarios,
                        achieved: prospectionMetrics.actividad.totalProspectados,
                        label: 'Meta diaria',
                      }
                    : null
                }
                onClick={() =>
                  openDrilldown(
                    'Propietarios prospectados',
                    periodRange.label,
                    filteredProspectionCitas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Propietarios nuevos"
                value={prospectionMetrics.actividad.nuevosPeriodo.length}
                accent="blue"
                onClick={() =>
                  openDrilldown(
                    'Propietarios nuevos del periodo',
                    periodRange.label,
                    prospectionMetrics.actividad.nuevosPeriodo.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Propietarios contactados"
                value={prospectionMetrics.actividad.contactados.length}
                accent="emerald"
                onClick={() =>
                  openDrilldown(
                    'Propietarios contactados',
                    periodRange.label,
                    prospectionMetrics.actividad.contactados.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="No contestaron"
                value={prospectionMetrics.actividad.noContestaron.length}
                accent="amber"
                onClick={() =>
                  openDrilldown(
                    'Propietarios que no contestaron',
                    periodRange.label,
                    prospectionMetrics.actividad.noContestaron.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Seguimientos realizados"
                value={prospectionMetrics.actividad.seguimientosRealizados.length}
                accent="slate"
              />
              <KpiCard
                compact
                title="Seguimientos pendientes"
                value={prospectionMetrics.actividad.seguimientosPendientes.length}
                accent="amber"
                onClick={() =>
                  openDrilldown(
                    'Seguimientos pendientes',
                    periodRange.label,
                    prospectionMetrics.actividad.seguimientosPendientes.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Seguimientos vencidos"
                value={prospectionMetrics.actividad.seguimientosVencidos.length}
                accent="rose"
                onClick={() =>
                  openDrilldown(
                    'Seguimientos vencidos',
                    periodRange.label,
                    prospectionMetrics.actividad.seguimientosVencidos.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Promedio intentos / propietario"
                value={
                  prospectionMetrics.actividad.promedioIntentos !== null
                    ? prospectionMetrics.actividad.promedioIntentos.toFixed(2)
                    : 'Sin datos'
                }
                accent="slate"
              />
              <KpiCard
                compact
                title="Sin seguimiento (>3 días)"
                value={prospectionMetrics.actividad.sinSeguimientoVencido.length}
                accent="rose"
                onClick={() =>
                  openDrilldown(
                    'Prospectos sin seguimiento programado (>3 días)',
                    periodRange.label,
                    prospectionMetrics.actividad.sinSeguimientoVencido.map(citaToDrilldown)
                  )
                }
              />
            </div>
          </section>

          {/* 5.2 Citas de captación */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              2. Citas de captación
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              <KpiCard
                compact
                title="Agendadas"
                value={prospectionMetrics.citasCaptacion.agendadas.length}
                accent="blue"
                delta={prospectionMetrics.citasCaptacion.deltaAgendadas}
                goal={
                  activeSingleProspectionGoal?.citasMensuales
                    ? {
                        target: activeSingleProspectionGoal.citasMensuales,
                        achieved:
                          prospectionMetrics.citasCaptacion.agendadas.length +
                          prospectionMetrics.citasCaptacion.realizadas.length,
                        label: 'Meta mes',
                      }
                    : null
                }
                onClick={() =>
                  openDrilldown(
                    'Citas de captación agendadas',
                    periodRange.label,
                    prospectionMetrics.citasCaptacion.agendadas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Confirmadas"
                value={prospectionMetrics.citasCaptacion.confirmadas.length}
                accent="blue"
              />
              <KpiCard
                compact
                title="Realizadas"
                value={prospectionMetrics.citasCaptacion.realizadas.length}
                accent="emerald"
                delta={prospectionMetrics.citasCaptacion.deltaRealizadas}
                onClick={() =>
                  openDrilldown(
                    'Citas de captación realizadas',
                    periodRange.label,
                    prospectionMetrics.citasCaptacion.realizadas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Reprogramadas"
                value={prospectionMetrics.citasCaptacion.reprogramadas.length}
                accent="amber"
              />
              <KpiCard
                compact
                title="Canceladas"
                value={prospectionMetrics.citasCaptacion.canceladas.length}
                accent="rose"
                onClick={() =>
                  openDrilldown(
                    'Citas canceladas',
                    periodRange.label,
                    prospectionMetrics.citasCaptacion.canceladas.map(citaToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="No asistidas"
                value={prospectionMetrics.citasCaptacion.noAsistidas.length}
                accent="rose"
              />
              <KpiCard
                compact
                title="Pendientes por realizar"
                value={prospectionMetrics.citasCaptacion.pendientesRealizar.length}
                accent="violet"
              />
            </div>
          </section>

          {/* 5.3 Resultados inmobiliarios + 5.4 Eficiencia y conversión */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                3. Resultados inmobiliarios originados
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <KpiCard
                  compact
                  title="Inmuebles captados"
                  value={prospectionMetrics.resultados.inmueblesCaptados.length}
                  accent="emerald"
                  delta={prospectionMetrics.resultados.deltaCaptados}
                  goal={
                    activeSingleProspectionGoal?.captacionesMensuales
                      ? {
                          target: activeSingleProspectionGoal.captacionesMensuales,
                          achieved: prospectionMetrics.resultados.inmueblesCaptados.length,
                          label: 'Meta mes',
                        }
                      : null
                  }
                  onClick={() =>
                    openDrilldown(
                      'Inmuebles captados',
                      periodRange.label,
                      prospectionMetrics.resultados.inmueblesCaptados.map(citaToDrilldown)
                    )
                  }
                />
                <KpiCard
                  compact
                  title="Cartera activa"
                  value={prospectionMetrics.resultados.captacionesCarteraActiva.length}
                  accent="blue"
                />
                <KpiCard
                  compact
                  title="En negociación"
                  value={prospectionMetrics.resultados.operacionesEnNegociacion.length}
                  accent="amber"
                />
                <KpiCard
                  compact
                  title="Cierres originados (Total)"
                  value={prospectionMetrics.resultados.operacionesCerradasOriginadas.length}
                  accent="emerald"
                  delta={prospectionMetrics.resultados.deltaCierres}
                  subtitle={`Venta: ${prospectionMetrics.resultados.cierresVentaOriginados.length} · Alquiler: ${prospectionMetrics.resultados.cierresAlquilerOriginados.length}`}
                  onClick={() =>
                    openDrilldown(
                      'Operaciones cerradas originadas por prospección',
                      periodRange.label,
                      prospectionMetrics.resultados.operacionesCerradasOriginadas.map(citaToDrilldown)
                    )
                  }
                />
                <KpiCard
                  compact
                  title="Ventas originadas"
                  value={prospectionMetrics.resultados.cierresVentaOriginados.length}
                  accent="emerald"
                  subtitle="Bono US$ 100 al cobro"
                />
                <KpiCard
                  compact
                  title="Alquileres originados"
                  value={prospectionMetrics.resultados.cierresAlquilerOriginados.length}
                  accent="emerald"
                  subtitle={`Otros roles (ref.): ${prospectionMetrics.resultados.cierresOtrosMiembros.length}`}
                />
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                4. Eficiencia y conversión (verificado)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <KpiCard
                  compact
                  title="% Contactabilidad"
                  value={formatRatioPct(prospectionMetrics.eficiencia.pctContactabilidad)}
                  accent="blue"
                />
                <KpiCard
                  compact
                  title="% Conversión a cita"
                  value={formatRatioPct(prospectionMetrics.eficiencia.pctConversionCita)}
                  accent="blue"
                />
                <KpiCard
                  compact
                  title="% Asistencia a citas"
                  value={formatRatioPct(prospectionMetrics.eficiencia.pctAsistenciaCitas)}
                  accent="emerald"
                />
                <KpiCard
                  compact
                  title="% Cita → captación"
                  value={formatRatioPct(prospectionMetrics.eficiencia.pctCitaACaptacion)}
                  accent="emerald"
                />
                <KpiCard
                  compact
                  title="% Captación → cierre"
                  value={formatRatioPct(prospectionMetrics.eficiencia.pctCaptacionACierre)}
                  accent="emerald"
                />
                <KpiCard
                  compact
                  title="T. promedio contacto → cita"
                  value={prospectionMetrics.eficiencia.tiempoContactoACita}
                  accent="slate"
                  subtitle={`Captación → cierre: ${prospectionMetrics.eficiencia.tiempoCaptacionACierre}`}
                />
              </div>
            </div>
          </section>

          {/* 5.5 KPI Económicos de Prospección (S/ 1,500 + Bonos US$ 50/100) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                5. Indicadores económicos de prospección (Básico fijo S/ 1,500 + Bonos USD)
              </h3>
              <button
                type="button"
                onClick={() => onNavigateToTab('planilla')}
                className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Gestionar honorarios y pagos →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              <KpiCard
                compact
                title="Sueldo básico fijo vigente"
                value={formatPEN(prospectionMetrics.economico.basicoFijoVigente)}
                accent="blue"
                subtitle="Independiente de la RMV"
              />
              <KpiCard
                compact
                title="Cerradas honorarios pendientes"
                value={prospectionMetrics.economico.bonosHonorariosPendientes.length}
                accent="amber"
                subtitle={`Retenido: ${formatUsd(prospectionMetrics.economico.bonosPendientesHonorariosUsd)}`}
                onClick={() =>
                  openDrilldown(
                    'Bonos pendientes por cobro de honorarios',
                    periodRange.label,
                    prospectionMetrics.economico.bonosHonorariosPendientes.map(bonoToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Cerradas honorarios cobrados"
                value={prospectionMetrics.economico.bonosHonorariosCobrados.length}
                accent="emerald"
                subtitle={`Alquiler: ${prospectionMetrics.economico.bonosAlquiler.length} · Venta: ${prospectionMetrics.economico.bonosVenta.length}`}
              />
              <KpiCard
                compact
                title="Bonos habilitados para pago"
                value={formatUsd(prospectionMetrics.economico.bonosHabilitadosUsd)}
                accent="amber"
                subtitle={`${prospectionMetrics.economico.bonosHabilitados.length} bono(s) · TC al pagar`}
                onClick={() =>
                  openDrilldown(
                    'Bonos habilitados para pago',
                    periodRange.label,
                    prospectionMetrics.economico.bonosHabilitados.map(bonoToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Bonos pagados (USD / PEN)"
                value={formatUsd(prospectionMetrics.economico.bonosPagadosUsd)}
                accent="emerald"
                subtitle={`Pagado: ${formatPEN(prospectionMetrics.economico.bonosPagadosPen)} · Liq. total: ${formatPEN(prospectionMetrics.economico.totalLiquidadoPen)}`}
                onClick={() =>
                  openDrilldown(
                    'Bonos pagados en el periodo',
                    periodRange.label,
                    prospectionMetrics.economico.bonosPagados.map(bonoToDrilldown)
                  )
                }
              />
            </div>
          </section>

          {/* 5.6 Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FunnelCard
              title="Embudo de prospección y captación"
              subtitle="Unidad: propietarios / inmuebles"
              steps={prospectionMetrics.embudoProspeccion}
            />

            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-sky-400" />
                Evolución de actividad y citas realizadas
              </h3>
              <div className="h-64 w-full">
                {prospectionTrendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Sin datos en el periodo seleccionado.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={prospectionTrendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                      <XAxis dataKey="mes" stroke="#94A3B8" fontSize={11} />
                      <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1120',
                          borderColor: '#1E2D4A',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="prospectos"
                        name="Prospectados"
                        stroke="#38BDF8"
                        fill="#38BDF8"
                        fillOpacity={0.18}
                      />
                      <Area
                        type="monotone"
                        dataKey="citasRealizadas"
                        name="Citas realizadas"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.22}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-400" />
                Captaciones por distrito y operación
              </h3>
              <div className="h-60 w-full">
                {prospectionMetrics.captacionesPorDistrito.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Sin inmuebles captados en el periodo seleccionado.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={prospectionMetrics.captacionesPorDistrito}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                      <XAxis dataKey="distrito" stroke="#94A3B8" fontSize={11} />
                      <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1120',
                          borderColor: '#1E2D4A',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="venta" name="Venta" stackId="a" fill="#004CE6" />
                      <Bar dataKey="alquiler" name="Alquiler" stackId="a" fill="#10B981" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-amber-400" />
                Distribución de citas y motivos de cancelación
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="h-52">
                  {citasEstadoPieData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500">
                      Sin citas en el periodo.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={citasEstadoPieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={45}
                          outerRadius={76}
                          paddingAngle={3}
                        >
                          {citasEstadoPieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0B1120',
                            borderColor: '#1E2D4A',
                            borderRadius: '10px',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <div className="space-y-2 text-xs">
                  <p className="font-bold text-slate-300">Motivos de cancelación</p>
                  {prospectionMetrics.motivosCancelacion.length === 0 ? (
                    <p className="text-slate-500">Sin motivos registrados en el periodo.</p>
                  ) : (
                    prospectionMetrics.motivosCancelacion.slice(0, 5).map((m) => (
                      <div key={m.motivo} className="flex items-center justify-between gap-2">
                        <span className="text-slate-300 truncate">{m.motivo}</span>
                        <span className="font-bold text-white tabular-nums">
                          {m.cantidad} ({m.porcentaje}%)
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISTA 3: ASISTENTE COMERCIAL (Sección 6)                              */}
      {/* ===================================================================== */}
      {activeView === 'COMERCIAL' && (isAdmin || isCommercialAssistant) && (
        <div className="space-y-6">
          {/* 6.1 Atención comercial & 6.2 Seguimiento comercial */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                1. Atención y seguimiento comercial (leads e interesados reales)
              </h3>
              <button
                type="button"
                onClick={() => onNavigateToTab('operaciones')}
                className="text-xs font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                Registrar interesados / visitas en Operaciones →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              <KpiCard
                compact
                title="Leads recibidos"
                value={commercialMetrics.atencion.leadsRecibidos.length}
                accent="blue"
                subtitle={`Venta: ${commercialMetrics.atencion.consultasVenta.length} · Alquiler: ${commercialMetrics.atencion.consultasAlquiler.length}`}
              />
              <KpiCard
                compact
                title="Leads atendidos"
                value={commercialMetrics.atencion.leadsAtendidos.length}
                accent="emerald"
                goal={
                  activeSingleCommercialGoal?.interesadosAtendidosMensual
                    ? {
                        target: activeSingleCommercialGoal.interesadosAtendidosMensual,
                        achieved: commercialMetrics.atencion.leadsAtendidos.length,
                        label: 'Meta mes',
                      }
                    : null
                }
              />
              <KpiCard
                compact
                title="Leads sin atender"
                value={commercialMetrics.atencion.leadsSinAtender.length}
                accent="rose"
              />
              <KpiCard
                compact
                title="Tiempo 1ra respuesta"
                value={commercialMetrics.atencion.tiempoPrimeraRespuesta}
                accent="violet"
                subtitle="Medido sobre fechas reales"
              />
              <KpiCard
                compact
                title="Leads calificados"
                value={commercialMetrics.atencion.leadsCalificados.length}
                accent="blue"
                subtitle={`Descartados: ${commercialMetrics.atencion.leadsDescartados.length}`}
              />
              <KpiCard
                compact
                title="Seguimientos realizados"
                value={commercialMetrics.seguimiento.seguimientosRealizados}
                accent="slate"
                subtitle={
                  commercialMetrics.seguimiento.promedioInteracciones !== null
                    ? `Prom: ${commercialMetrics.seguimiento.promedioInteracciones.toFixed(1)} / cliente`
                    : 'Sin datos suficientes'
                }
              />
              <KpiCard
                compact
                title="Seguimientos pendientes"
                value={commercialMetrics.seguimiento.seguimientosPendientes.length}
                accent="amber"
              />
              <KpiCard
                compact
                title="Seguimientos vencidos"
                value={commercialMetrics.seguimiento.seguimientosVencidos.length}
                accent="rose"
              />
              <KpiCard
                compact
                title="Oportunidades activas"
                value={commercialMetrics.seguimiento.oportunidadesActivas.length}
                accent="blue"
                onClick={() =>
                  openDrilldown(
                    'Oportunidades comerciales activas',
                    periodRange.label,
                    commercialMetrics.seguimiento.oportunidadesActivas.map(operacionToDrilldown)
                  )
                }
              />
              <KpiCard
                compact
                title="Oportunidades estancadas"
                value={commercialMetrics.seguimiento.oportunidadesEstancadas.length}
                accent="rose"
                subtitle="Sin actividad > 7 días"
                onClick={() =>
                  openDrilldown(
                    'Oportunidades comerciales estancadas (>7 días)',
                    periodRange.label,
                    commercialMetrics.seguimiento.oportunidadesEstancadas.map(operacionToDrilldown)
                  )
                }
              />
            </div>
          </section>

          {/* 6.3 Visitas a inmuebles (distinct from captación citas) */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              2. Visitas a inmuebles (comercial — diferenciado de citas de captación)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              <KpiCard
                compact
                title="Visitas programadas"
                value={commercialMetrics.visitas.programadas.length}
                accent="blue"
              />
              <KpiCard
                compact
                title="Visitas confirmadas"
                value={commercialMetrics.visitas.confirmadas.length}
                accent="blue"
              />
              <KpiCard
                compact
                title="Visitas realizadas"
                value={commercialMetrics.visitas.realizadas.length}
                accent="emerald"
                goal={
                  activeSingleCommercialGoal?.visitasRealizadasMensual
                    ? {
                        target: activeSingleCommercialGoal.visitasRealizadasMensual,
                        achieved: commercialMetrics.visitas.realizadas.length,
                        label: 'Meta mes',
                      }
                    : null
                }
              />
              <KpiCard
                compact
                title="Reprogramadas"
                value={commercialMetrics.visitas.reprogramadas.length}
                accent="amber"
              />
              <KpiCard
                compact
                title="Canceladas"
                value={commercialMetrics.visitas.canceladas.length}
                accent="rose"
              />
              <KpiCard
                compact
                title="No asistieron"
                value={commercialMetrics.visitas.noAsistio.length}
                accent="rose"
              />
              <KpiCard
                compact
                title="Prom. visitas / inmueble"
                value={
                  commercialMetrics.visitas.promedioVisitasPorInmueble !== null
                    ? commercialMetrics.visitas.promedioVisitasPorInmueble.toFixed(2)
                    : 'Sin datos'
                }
                accent="slate"
              />
            </div>
          </section>

          {/* 6.4 Gestión de cartera & 6.5 Negociación y cierre */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                3. Gestión de cartera asignada
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <KpiCard
                  compact
                  title="Inmuebles asignados"
                  value={commercialMetrics.cartera.totalAsignados.length}
                  accent="blue"
                  delta={commercialMetrics.cartera.deltaTotalOps}
                  onClick={() =>
                    openDrilldown(
                      'Inmuebles asignados en cartera',
                      periodRange.label,
                      commercialMetrics.cartera.totalAsignados.map(operacionToDrilldown)
                    )
                  }
                />
                <KpiCard
                  compact
                  title="En promoción activa"
                  value={commercialMetrics.cartera.carteraActiva.length}
                  accent="emerald"
                  subtitle={`Venta: ${commercialMetrics.cartera.carteraVenta.length} · Alquiler: ${commercialMetrics.cartera.carteraAlquiler.length}`}
                />
                <KpiCard
                  compact
                  title="Con código / portal"
                  value={commercialMetrics.cartera.publicadosPortales.length}
                  accent="blue"
                />
                <KpiCard
                  compact
                  title="Actualizados (≤ 7 días)"
                  value={commercialMetrics.cartera.actualizadosRecientemente.length}
                  accent="emerald"
                />
                <KpiCard
                  compact
                  title="Sin actividad (> 14 días)"
                  value={commercialMetrics.cartera.sinActividadReciente.length}
                  accent="rose"
                  onClick={() =>
                    openDrilldown(
                      'Cartera sin actividad reciente (>14 días)',
                      periodRange.label,
                      commercialMetrics.cartera.sinActividadReciente.map(operacionToDrilldown)
                    )
                  }
                />
                <KpiCard
                  compact
                  title="Permanencia promedio"
                  value={commercialMetrics.cartera.tiempoPromedioPermanencia}
                  accent="slate"
                  subtitle={`Sin visitas (>14d): ${commercialMetrics.cartera.sinVisitasRecientes.length}`}
                />
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                4. Negociación, cierres y comisiones (monedas separadas)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <KpiCard
                  compact
                  title="Ofertas recibidas"
                  value={commercialMetrics.negociacion.ofertasRecibidas.length}
                  accent="amber"
                  subtitle={`Eval: ${commercialMetrics.negociacion.ofertasEvaluacion.length} · Contra: ${commercialMetrics.negociacion.contraofertas.length}`}
                  goal={
                    activeSingleCommercialGoal?.ofertasGeneradasMensual
                      ? {
                          target: activeSingleCommercialGoal.ofertasGeneradasMensual,
                          achieved: commercialMetrics.negociacion.ofertasRecibidas.length,
                          label: 'Meta mes',
                        }
                      : null
                  }
                />
                <KpiCard
                  compact
                  title="Reservas / negociación"
                  value={
                    commercialMetrics.negociacion.reservas.length +
                    commercialMetrics.negociacion.enNegociacion.length
                  }
                  accent="violet"
                  subtitle={`Aceptadas: ${commercialMetrics.negociacion.reservas.length}`}
                />
                <KpiCard
                  compact
                  title="Cierres comerciales"
                  value={commercialMetrics.negociacion.cerradas.length}
                  accent="emerald"
                  delta={commercialMetrics.negociacion.deltaCerradas}
                  subtitle={`Venta: ${commercialMetrics.negociacion.ventasCerradas.length} · Alquiler: ${commercialMetrics.negociacion.alquileresCerrados.length}`}
                  goal={
                    activeSingleCommercialGoal?.cierresComercialesMensual
                      ? {
                          target: activeSingleCommercialGoal.cierresComercialesMensual,
                          achieved: commercialMetrics.negociacion.cerradas.length,
                          label: 'Meta mes',
                        }
                      : null
                  }
                  onClick={() =>
                    openDrilldown(
                      'Operaciones comerciales cerradas',
                      periodRange.label,
                      commercialMetrics.negociacion.cerradas.map(operacionToDrilldown)
                    )
                  }
                />
                <KpiCard
                  compact
                  title="Caídas / canceladas"
                  value={commercialMetrics.negociacion.caidasCanceladas.length}
                  accent="rose"
                />
                <KpiCard
                  compact
                  title="Honorarios cobrados"
                  value={commercialMetrics.negociacion.econCobrados.length}
                  accent="emerald"
                  subtitle={`Pendientes cobro: ${commercialMetrics.negociacion.econPendientesCobro.length}`}
                />
                <KpiCard
                  compact
                  title="Comisión asistente"
                  value={
                    commercialMetrics.negociacion.totalsByCurrency.PEN.operaciones === 0 &&
                    commercialMetrics.negociacion.totalsByCurrency.USD.operaciones === 0
                      ? 'Sin cierres'
                      : [
                          commercialMetrics.negociacion.totalsByCurrency.USD.operaciones > 0
                            ? formatCurrency(
                                commercialMetrics.negociacion.totalsByCurrency.USD.asistenteTotal,
                                'USD'
                              )
                            : null,
                          commercialMetrics.negociacion.totalsByCurrency.PEN.operaciones > 0
                            ? formatCurrency(
                                commercialMetrics.negociacion.totalsByCurrency.PEN.asistenteTotal,
                                'PEN'
                              )
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                  }
                  accent="emerald"
                  subtitle="Moneda original sin mezclar"
                />
              </div>
            </div>
          </section>

          {/* 6.6 Eficiencia comercial */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              5. Eficiencia comercial y tiempos reales
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              <KpiCard
                compact
                title="% Atención oportuna (≤24h)"
                value={formatRatioPct(commercialMetrics.eficiencia.pctAtencionOportuna)}
                accent="blue"
              />
              <KpiCard
                compact
                title="% Calificación leads"
                value={formatRatioPct(commercialMetrics.eficiencia.pctCalificacionLeads)}
                accent="blue"
              />
              <KpiCard
                compact
                title="% Leads → visitas"
                value={formatRatioPct(commercialMetrics.eficiencia.pctLeadsAVisitas)}
                accent="violet"
              />
              <KpiCard
                compact
                title="% Visitas → ofertas"
                value={formatRatioPct(commercialMetrics.eficiencia.pctVisitasAOfertas)}
                accent="amber"
              />
              <KpiCard
                compact
                title="% Ofertas → cierres"
                value={formatRatioPct(commercialMetrics.eficiencia.pctOfertasACierres)}
                accent="emerald"
              />
              <KpiCard
                compact
                title="T. captación → cierre"
                value={commercialMetrics.eficiencia.tiempoCaptacionACierre}
                accent="slate"
                subtitle={`Pub → 1ra visita: ${commercialMetrics.eficiencia.tiempoPubAPrimeraVisita}`}
              />
            </div>

            {/* Ticket promedio separado por moneda */}
            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2 text-slate-300 font-semibold">
                <Info className="w-4 h-4 text-sky-400 shrink-0" />
                Ticket promedio de cierre (separado por moneda original):
              </div>
              <div className="flex flex-wrap items-center gap-4 tabular-nums">
                <span className="text-slate-300">
                  Venta USD:{' '}
                  <strong className="text-white">
                    {commercialMetrics.eficiencia.ticketVentaUsd !== null
                      ? formatUsd(commercialMetrics.eficiencia.ticketVentaUsd)
                      : 'Sin datos'}
                  </strong>
                </span>
                <span className="text-slate-300">
                  Venta PEN:{' '}
                  <strong className="text-white">
                    {commercialMetrics.eficiencia.ticketVentaPen !== null
                      ? formatPEN(commercialMetrics.eficiencia.ticketVentaPen)
                      : 'Sin datos'}
                  </strong>
                </span>
                <span className="text-slate-300">
                  Alquiler USD:{' '}
                  <strong className="text-white">
                    {commercialMetrics.eficiencia.ticketAlquilerUsd !== null
                      ? formatUsd(commercialMetrics.eficiencia.ticketAlquilerUsd)
                      : 'Sin datos'}
                  </strong>
                </span>
                <span className="text-slate-300">
                  Alquiler PEN:{' '}
                  <strong className="text-white">
                    {commercialMetrics.eficiencia.ticketAlquilerPen !== null
                      ? formatPEN(commercialMetrics.eficiencia.ticketAlquilerPen)
                      : 'Sin datos'}
                  </strong>
                </span>
              </div>
            </div>
          </section>

          {/* 6.8 Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FunnelCard
              title="Embudo comercial"
              subtitle="Leads → Calificados → Visitas → Ofertas → Negociación → Cierres"
              steps={commercialMetrics.embudoComercial}
            />

            <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                Evolución mensual de cartera y cierres comerciales
              </h3>
              <div className="h-64 w-full">
                {commercialTrendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Sin operaciones comerciales registradas en el periodo.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={commercialTrendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                      <XAxis dataKey="mes" stroke="#94A3B8" fontSize={11} />
                      <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1120',
                          borderColor: '#1E2D4A',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="cartera" name="Operaciones" fill="#3B82F6" />
                      <Bar dataKey="cerradas" name="Cerradas" fill="#10B981" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* DRILLDOWN DRAWER (Click on any KPI card)                              */}
      {/* ===================================================================== */}
      {drilldown && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-xl bg-[#0B1120] border-l border-[#1E2D4A] h-full flex flex-col">
            <div className="p-5 border-b border-[#1E2D4A] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">{drilldown.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {drilldown.subtitle} · {drilldown.records.length} registro(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrilldown(null);
                  setConfirmDeleteRecId(null);
                  setDrilldownError('');
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg bg-[#111A2E] cursor-pointer"
                aria-label="Cerrar detalle"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {drilldownError && (
                <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs text-rose-200">
                  {drilldownError}
                </div>
              )}
              {drilldown.records.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">
                  No se encontraron registros para este indicador en el periodo y filtros seleccionados.
                </p>
              ) : (
                drilldown.records.map((rec) => {
                  const recCita = rec.citaId ? citasById.get(rec.citaId) : undefined;
                  const canDeleteRec =
                    isAdmin &&
                    rec.kind === 'CITA' &&
                    Boolean(recCita) &&
                    Boolean(onSoftDeleteCita || onHardDeleteCita);
                  const isConfirming = confirmDeleteRecId === rec.id;
                  const isDeleting = deletingRecId === rec.id;

                  return (
                    <div
                      key={`${rec.kind}_${rec.id}`}
                      className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs font-bold text-white truncate">{rec.title}</p>
                          <p className="text-[11px] text-slate-400 truncate">{rec.subtitle}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 tabular-nums">
                            <span>Fecha: {rec.date ? formatToDDMMYYYY(rec.date) : '--'}</span>
                            <span>Estado: {rec.status}</span>
                            {rec.asistente && <span>Asistente: {rec.asistente}</span>}
                            {rec.amountLabel && (
                              <span className="font-bold text-emerald-400">{rec.amountLabel}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {rec.citaId && onOpenAlertCita && (
                            <button
                              type="button"
                              onClick={() => {
                                setDrilldown(null);
                                setConfirmDeleteRecId(null);
                                onOpenAlertCita(rec.citaId!);
                              }}
                              className="px-2.5 py-1.5 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Ver ficha
                            </button>
                          )}
                          {canDeleteRec && !isConfirming && (
                            <button
                              type="button"
                              onClick={() => {
                                setDrilldownError('');
                                setConfirmDeleteRecId(rec.id);
                              }}
                              className="px-2.5 py-1.5 bg-rose-600/15 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Anular o eliminar registro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Eliminar
                            </button>
                          )}
                          {rec.kind === 'OPERACION' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDrilldown(null);
                                onNavigateToTab('operaciones');
                              }}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Operaciones
                            </button>
                          )}
                          {rec.kind === 'BONO' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDrilldown(null);
                                onNavigateToTab('planilla');
                              }}
                              className="px-2.5 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Planilla
                            </button>
                          )}
                        </div>
                      </div>

                      {canDeleteRec && isConfirming && recCita && (
                        <div className="pt-2.5 border-t border-rose-500/30 flex flex-wrap items-center justify-between gap-2 bg-rose-950/20 -mx-3.5 -mb-3.5 px-3.5 py-2.5 rounded-b-xl">
                          <span className="text-[11px] text-rose-200 font-semibold">
                            ¿Anular o eliminar definitivamente este registro?
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteRecId(null)}
                              className="px-2.5 py-1 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Cancelar
                            </button>
                            {onSoftDeleteCita && (
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={async () => {
                                  setDrilldownError('');
                                  setDeletingRecId(rec.id);
                                  try {
                                    await onSoftDeleteCita(
                                      recCita,
                                      'Anulado desde el panel de control'
                                    );
                                    setDrilldown((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            records: prev.records.filter((r) => r.id !== rec.id),
                                          }
                                        : null
                                    );
                                    setConfirmDeleteRecId(null);
                                  } catch (err: any) {
                                    setDrilldownError(
                                      err?.message || 'No se pudo enviar el registro a la papelera.'
                                    );
                                  } finally {
                                    setDeletingRecId(null);
                                  }
                                }}
                                className="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 text-amber-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                {isDeleting ? 'Procesando...' : 'Enviar a papelera'}
                              </button>
                            )}
                            {onHardDeleteCita && (
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={async () => {
                                  setDrilldownError('');
                                  setDeletingRecId(rec.id);
                                  try {
                                    await onHardDeleteCita(recCita);
                                    setDrilldown((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            records: prev.records.filter((r) => r.id !== rec.id),
                                          }
                                        : null
                                    );
                                    setConfirmDeleteRecId(null);
                                  } catch (err: any) {
                                    setDrilldownError(
                                      err?.message ||
                                        'No se pudo eliminar definitivamente el registro.'
                                    );
                                  } finally {
                                    setDeletingRecId(null);
                                  }
                                }}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                {isDeleting ? 'Eliminando...' : 'Eliminar definitivamente'}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL CONFIGURACIÓN DE OBJETIVOS POR ROL (PROSPECCIÓN Y COMERCIAL)    */}
      {/* ===================================================================== */}
      {goalsModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGoals}
            className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
          >
            <div className="p-5 border-b border-[#1E2D4A] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-sky-400" />
                  Objetivos individuales por asistente y rol
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Solo los indicadores con meta definida mostrarán barra de cumplimiento.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGoalsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg bg-[#0B1120] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {asistentes.map((as) => {
                const mod = getEffectiveModalidad(as);
                const g = draftGoals[as.id] || { asistenteId: as.id };
                return (
                  <div
                    key={as.id}
                    className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{as.nombreCompleto}</span>
                      <span className="text-xs font-semibold text-sky-400">
                        {getModalidadShortLabel(mod)}
                      </span>
                    </div>

                    {mod === 'BASICO_BONOS' ? (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                        <label className="space-y-1">
                          <span className="text-slate-400">Prospectos / día</span>
                          <input
                            type="number"
                            min={0}
                            value={g.prospectosDiarios ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'prospectosDiarios', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Citas / semana</span>
                          <input
                            type="number"
                            min={0}
                            value={g.citasSemanales ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'citasSemanales', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Citas / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.citasMensuales ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'citasMensuales', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Captaciones / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.captacionesMensuales ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'captacionesMensuales', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Cierres / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.cierresMensuales ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'cierresMensuales', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                        <label className="space-y-1">
                          <span className="text-slate-400">Leads atendidos / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.interesadosAtendidosMensual ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'interesadosAtendidosMensual', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Visitas / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.visitasRealizadasMensual ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'visitasRealizadasMensual', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Ofertas / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.ofertasGeneradasMensual ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'ofertasGeneradasMensual', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Cierres / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.cierresComercialesMensual ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'cierresComercialesMensual', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Seguimientos / mes</span>
                          <input
                            type="number"
                            min={0}
                            value={g.seguimientosComercialMensual ?? ''}
                            onChange={(e) =>
                              updateDraftGoal(as.id, 'seguimientosComercialMensual', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}

              {goalsMessage && (
                <p className="text-xs font-bold text-emerald-400">{goalsMessage}</p>
              )}
            </div>

            <div className="p-4 border-t border-[#1E2D4A] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setGoalsModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-300 bg-[#0B1120] border border-[#2A3B5C] rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGoals}
                className="px-4 py-2 text-xs font-bold text-white bg-[#004CE6] hover:bg-[#003EC2] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {savingGoals ? 'Guardando...' : 'Guardar objetivos'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
