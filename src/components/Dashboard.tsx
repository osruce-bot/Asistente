/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Users,
  Calendar,
  Activity,
  Phone,
  Layers,
  ChevronRight,
  PieChart as PieChartIcon,
  Target,
  Filter,
  PlusCircle,
  ClipboardList,
  Coins,
  CalendarDays,
  Briefcase,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Asistente,
  Cita,
  EstadoCita,
  EstadoCierre,
  ConfigGeneral,
  ModalidadColaborador,
  OperacionComercial,
  DatosEconomicosOperacion,
  EstadoOperacionComercial,
  MonedaComercial,
} from '../types';
import { formatPEN, formatCurrency } from '../utils/currency';
import {
  formatMonedaTag,
  getEffectiveModalidad,
  groupCommercialTotalsByCurrency,
} from '../utils/commercial';

interface DashboardProps {
  asistentes: Asistente[];
  citas: Cita[];
  config: ConfigGeneral;
  onNavigateToTab: (tab: string) => void;
  userRole?: 'admin' | 'asistente' | null;
  userModalidad?: ModalidadColaborador;
  operaciones?: OperacionComercial[];
  datosEconomicos?: DatosEconomicosOperacion[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    payload: {
      name: string;
      value: number;
      color: string;
      pct: string | number;
      unitLabel?: string;
    };
  }>;
}

function CustomLegendTooltip({ active, payload }: CustomTooltipProps) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const unit = data.unitLabel || 'registros';
    return (
      <div className="bg-[#0B1120] text-white p-3 rounded-lg border border-[#2A3B5C] shadow-2xl text-xs space-y-1.5 min-w-[180px] z-50">
        <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-1.5">
          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: data.color }} />
          <span className="font-bold text-slate-100 leading-tight">{data.name}</span>
        </div>
        <div className="space-y-1 text-xs tabular-nums">
          <div className="flex justify-between items-center text-slate-300">
            <span>Cantidad:</span>
            <strong className="text-white">{data.value} {unit}</strong>
          </div>
          <div className="flex justify-between items-center text-slate-300">
            <span>Porcentaje:</span>
            <strong className="text-sky-400">{data.pct}%</strong>
          </div>
        </div>
      </div>
    );
  }
  return null;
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
}: DashboardProps) {
  const isAdmin = userRole === 'admin';
  const isCommercialAssistant = !isAdmin && userModalidad === 'COMISION_CIERRE';
  const [dashboardView, setDashboardView] = useState<'PROSPECCION' | 'COMERCIAL'>(
    isCommercialAssistant ? 'COMERCIAL' : 'PROSPECCION'
  );
  const [filterMonth, setFilterMonth] = useState<string>('');
  const [commercialFilterAsistente, setCommercialFilterAsistente] = useState<string>('TODOS');
  const [commercialFilterTipo, setCommercialFilterTipo] = useState<string>('TODOS');
  const [hoveredSliceChart1, setHoveredSliceChart1] = useState<string | null>(null);

  // En vista Prospección y Bonos (Admin), separar estrictamente registros BASICO_BONOS para no mezclar bonos con comisiones
  const scopedCitasProspeccion = isAdmin
    ? citas.filter((c) => c.modalidadOrigen !== 'COMISION_CIERRE')
    : citas;
  const scopedAsistentesProspeccion = isAdmin
    ? asistentes.filter((a) => getEffectiveModalidad(a) === 'BASICO_BONOS')
    : asistentes;

  // Datos comerciales filtrados
  const filteredOperaciones = operaciones.filter((op) => {
    if (filterMonth) {
      const refDate = op.fechaCierre || op.fechaCaptacion || op.fechaCreacion.slice(0, 10);
      if (!refDate.startsWith(filterMonth)) return false;
    }
    if (isAdmin && commercialFilterAsistente !== 'TODOS' && op.asistenteOrigenId !== commercialFilterAsistente) {
      return false;
    }
    if (commercialFilterTipo !== 'TODOS' && op.tipoOperacion !== commercialFilterTipo) {
      return false;
    }
    return true;
  });

  const filteredOpIds = new Set(filteredOperaciones.map((o) => o.id));
  const filteredEconomicos = datosEconomicos.filter((d) => {
    if (filterMonth && !d.fechaCierre.startsWith(filterMonth)) return false;
    if (isAdmin && commercialFilterAsistente !== 'TODOS' && d.asistenteOrigenId !== commercialFilterAsistente) {
      return false;
    }
    if (commercialFilterTipo !== 'TODOS' && d.tipoOperacion !== commercialFilterTipo) {
      return false;
    }
    return filteredOpIds.size === 0 || filteredOpIds.has(d.operacionId) || !filterMonth;
  });

  const commercialTotals = groupCommercialTotalsByCurrency(filteredEconomicos);
  const commercialAsistentesList = asistentes.filter(
    (a) => getEffectiveModalidad(a) === 'COMISION_CIERRE'
  );

  const totalRegistrosHistoricos = scopedCitasProspeccion.length;

  const filteredCitas = filterMonth
    ? scopedCitasProspeccion.filter(
        (c) =>
          c.estadoCita !== EstadoCita.PROSPECTO &&
          c.fechaCita &&
          c.fechaCita.startsWith(filterMonth)
      )
    : scopedCitasProspeccion.filter((c) => c.estadoCita !== EstadoCita.PROSPECTO);

  const llamadasFiltradas = filterMonth
    ? scopedCitasProspeccion.filter((c) => c.fechaLlamada?.startsWith(filterMonth))
    : scopedCitasProspeccion.filter((c) => !!c.fechaLlamada);

  const totalLlamadas = llamadasFiltradas.length;

  const fechasConLlamadas = Array.from(
    new Set(llamadasFiltradas.map((c) => c.fechaLlamada).filter(Boolean))
  ) as string[];
  const diasActivosLlamadas = fechasConLlamadas.length || 1;
  const promedioDiarioLlamadasDiasActivos = (totalLlamadas / diasActivosLlamadas).toFixed(1);

  const registrosPeriodo = filterMonth
    ? scopedCitasProspeccion.filter(
        (c) =>
          (c.fechaLlamada && c.fechaLlamada.startsWith(filterMonth)) ||
          (c.fechaCita && c.fechaCita.startsWith(filterMonth))
      ).length
    : totalRegistrosHistoricos;

  const citasAgendadas = filteredCitas.filter((c) => c.estadoCita === EstadoCita.AGENDADA).length;
  const citasRealizadas = filteredCitas.filter(
    (c) =>
      c.estadoCita === EstadoCita.REALIZADA ||
      c.estadoCierre === EstadoCierre.CERRADO ||
      c.estadoCierre === EstadoCierre.LIQUIDADO ||
      c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE
  ).length;
  const citasCanceladas = filteredCitas.filter(
    (c) =>
      c.estadoCita === EstadoCita.CANCELADA || c.estadoCita === EstadoCita.REPROGRAMAR
  ).length;

  const captacionesEnTramite = filteredCitas.filter(
    (c) => c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE
  ).length;
  const cierresConcretados = filteredCitas.filter(
    (c) =>
      c.estadoCierre === EstadoCierre.CERRADO || c.estadoCierre === EstadoCierre.LIQUIDADO
  ).length;
  const rellamarPendientes = scopedCitasProspeccion.filter(
    (c) => c.estadoCita === EstadoCita.REPROGRAMAR
  ).length;

  // Totales monetarios visibles únicamente para el Administrador
  const totalBonosPendientes = filteredCitas
    .filter((c) => c.estadoCierre === EstadoCierre.CERRADO)
    .reduce((sum, c) => sum + c.montoBono, 0);

  const totalBonosLiquidados = filteredCitas
    .filter((c) => c.estadoCierre === EstadoCierre.LIQUIDADO)
    .reduce((sum, c) => sum + c.montoBono, 0);

  const totalBonosGenerados = totalBonosPendientes + totalBonosLiquidados;

  const ratioLlamadasCitas =
    totalLlamadas > 0 ? ((citasRealizadas / totalLlamadas) * 100).toFixed(1) : '0.0';
  const ratioCitasCierres =
    citasRealizadas > 0 ? ((cierresConcretados / citasRealizadas) * 100).toFixed(1) : '0.0';
  const promedioLlamadasPorCierre =
    cierresConcretados > 0 ? (totalLlamadas / cierresConcretados).toFixed(1) : '0';

  const citasConMotivo = filterMonth
    ? scopedCitasProspeccion.filter((c) => {
        const dateStr = c.fechaCita || c.fechaLlamada || '';
        return dateStr.startsWith(filterMonth);
      })
    : scopedCitasProspeccion;

  const motivosList = [
    'Solo trato directo',
    'Trabaja en abierto (multiagente)',
    'Tiene exclusiva (otra agencia)',
    'Malas experiencias',
    'Agente Inmobiliario',
    'No contesta / Reagendar',
    'No desea exclusividad',
    'Ya vendido / Alquilado',
  ];

  const motivosStats = motivosList
    .map((motivo) => {
      const count = citasConMotivo.filter((c) => c.notas === motivo).length;
      const percentage =
        totalLlamadas > 0 ? Number(((count / totalLlamadas) * 100).toFixed(1)) : 0;
      return { motivo, count, percentage };
    })
    .filter((m) => m.count > 0)
    .sort((a, b) => b.count - a.count);

  const llamadasSinCita = Math.max(
    0,
    totalLlamadas - (citasRealizadas + citasAgendadas + citasCanceladas)
  );
  const totalPie1 = citasRealizadas + citasAgendadas + llamadasSinCita + citasCanceladas || 1;

  const pieDataEstadoCitas = [
    {
      name: 'Citas ejecutadas',
      value: citasRealizadas,
      color: '#10B981',
      pct: ((citasRealizadas / totalPie1) * 100).toFixed(1),
      unitLabel: 'citas',
    },
    {
      name: 'Citas agendadas',
      value: citasAgendadas,
      color: '#3B82F6',
      pct: ((citasAgendadas / totalPie1) * 100).toFixed(1),
      unitLabel: 'citas',
    },
    {
      name: 'Sin cita concretada',
      value: llamadasSinCita,
      color: '#64748B',
      pct: ((llamadasSinCita / totalPie1) * 100).toFixed(1),
      unitLabel: 'llamadas',
    },
    {
      name: 'Reprogramadas / Canceladas',
      value: citasCanceladas,
      color: '#F59E0B',
      pct: ((citasCanceladas / totalPie1) * 100).toFixed(1),
      unitLabel: 'registros',
    },
  ].filter((d) => d.value > 0);

  const pieColorsMotivos = [
    '#38BDF8',
    '#6366F1',
    '#3B82F6',
    '#10B981',
    '#F59E0B',
    '#EF4444',
    '#A855F7',
    '#64748B',
  ];

  const monthsMap: Record<
    string,
    { monthKey: string; monthLabel: string; llamadas: number; citas: number }
  > = {};
  const monthNames = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Oct',
    'Nov',
    'Dic',
  ];

  const startYear = 2026;
  const startMonth = 6; // Julio
  const now = new Date();
  let endYear = Math.max(startYear, now.getFullYear());
  let endMonth = endYear === startYear ? Math.max(11, now.getMonth()) : now.getMonth();

  citas.forEach((c) => {
    const dateStr = c.fechaLlamada || c.fechaCita;
    if (dateStr && dateStr.length >= 7) {
      const [yStr, mStr] = dateStr.slice(0, 7).split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      if (!isNaN(y) && !isNaN(m)) {
        if (y > endYear || (y === endYear && m > endMonth)) {
          endYear = y;
          endMonth = m;
        }
      }
    }
  });

  let currY = startYear;
  let currM = startMonth;
  while (currY < endYear || (currY === endYear && currM <= endMonth)) {
    const mKey = `${currY}-${String(currM + 1).padStart(2, '0')}`;
    monthsMap[mKey] = {
      monthKey: mKey,
      monthLabel: `${monthNames[currM]} ${currY.toString().slice(2)}`,
      llamadas: 0,
      citas: 0,
    };
    currM++;
    if (currM > 11) {
      currM = 0;
      currY++;
    }
  }

  citas.forEach((c) => {
    const dateStr = c.fechaLlamada || c.fechaCita;
    if (dateStr && dateStr.length >= 7) {
      const mStr = dateStr.slice(0, 7);
      if (monthsMap[mStr]) {
        if (c.fechaLlamada) monthsMap[mStr].llamadas++;
        if (
          c.estadoCita === EstadoCita.REALIZADA ||
          c.estadoCierre === EstadoCierre.CERRADO ||
          c.estadoCierre === EstadoCierre.LIQUIDADO ||
          c.estadoCierre === EstadoCierre.CAPTACION_EN_TRAMITE
        ) {
          monthsMap[mStr].citas++;
        }
      }
    }
  });

  const monthlyTrendData = Object.values(monthsMap).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  const availableYears = Array.from(
    new Set([
      String(new Date().getFullYear()),
      String(new Date().getFullYear() - 1),
      String(new Date().getFullYear() + 1),
      ...citas
        .map((c) =>
          c.fechaCita
            ? c.fechaCita.split('-')[0]
            : c.fechaLlamada
            ? c.fechaLlamada.split('-')[0]
            : ''
        )
        .filter(Boolean),
    ])
  )
    .sort()
    .reverse();

  return (
    <div className="space-y-6 animate-fade-in" id="dashboard_root">
      {/* Encabezado y accesos rápidos diarios */}
      <div
        className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 sm:p-6 space-y-5"
        id="dashboard_header"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Panel de control diario
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              RE/MAX Power Expo · Lima, Perú
              {isAdmin && (
                <>
                  {' · '}
                  <span className="text-emerald-400 font-bold tabular-nums">
                    RMV vigente: {formatPEN(config.rmvVigente)}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Filtro de periodo */}
          <div className="flex flex-wrap items-center gap-2 bg-[#0B1120] p-2 rounded-xl border border-[#1E2D4A]">
            <div className="flex items-center gap-1.5 px-2 text-sky-400">
              <Filter className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold text-slate-300">Periodo:</span>
            </div>

            <button
              type="button"
              onClick={() => setFilterMonth('')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                filterMonth === ''
                  ? 'bg-[#004CE6] text-white'
                  : 'bg-[#16223B] text-slate-300 hover:text-white'
              }`}
            >
              Histórico completo
            </button>

            <select
              id="dashboard_month_select"
              value={filterMonth ? filterMonth.split('-')[1] : ''}
              onChange={(e) => {
                const m = e.target.value;
                if (!m) {
                  setFilterMonth('');
                } else {
                  const y = filterMonth
                    ? filterMonth.split('-')[0]
                    : String(new Date().getFullYear());
                  setFilterMonth(`${y}-${m}`);
                }
              }}
              aria-label="Filtrar por mes"
              className="py-1.5 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white cursor-pointer"
            >
              <option value="">Todos los meses</option>
              <option value="01">Enero</option>
              <option value="02">Febrero</option>
              <option value="03">Marzo</option>
              <option value="04">Abril</option>
              <option value="05">Mayo</option>
              <option value="06">Junio</option>
              <option value="07">Julio</option>
              <option value="08">Agosto</option>
              <option value="09">Setiembre</option>
              <option value="10">Octubre</option>
              <option value="11">Noviembre</option>
              <option value="12">Diciembre</option>
            </select>

            <select
              id="dashboard_year_select"
              value={filterMonth ? filterMonth.split('-')[0] : String(new Date().getFullYear())}
              onChange={(e) => {
                const y = e.target.value;
                const currentM = filterMonth ? filterMonth.split('-')[1] : '';
                if (currentM) {
                  setFilterMonth(`${y}-${currentM}`);
                }
              }}
              aria-label="Filtrar por año"
              className="py-1.5 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selector de modalidad en Dashboard (Admin y Asistente comercial) */}
        {(isAdmin || isCommercialAssistant) && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E2D4A]">
            <div className="flex items-center gap-1.5 bg-[#0B1120] p-1 rounded-xl border border-[#1E2D4A]">
              <button
                type="button"
                onClick={() => setDashboardView('PROSPECCION')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  dashboardView === 'PROSPECCION'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {isAdmin ? 'Prospección y Bonos (Básico + bonos)' : 'Mi prospección y citas'}
              </button>
              <button
                type="button"
                onClick={() => setDashboardView('COMERCIAL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  dashboardView === 'COMERCIAL'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {isAdmin ? 'Vista Comercial (Comisión s/ cierre)' : 'Mis operaciones y comisiones'}
              </button>
            </div>

            {dashboardView === 'COMERCIAL' && (
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <select
                    value={commercialFilterAsistente}
                    onChange={(e) => setCommercialFilterAsistente(e.target.value)}
                    className="py-1.5 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  >
                    <option value="TODOS">Todos los asistentes comerciales</option>
                    {commercialAsistentesList.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nombreCompleto}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={commercialFilterTipo}
                  onChange={(e) => setCommercialFilterTipo(e.target.value)}
                  className="py-1.5 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                >
                  <option value="TODOS">Venta y Alquiler</option>
                  <option value="VENTA">Solo Venta</option>
                  <option value="ALQUILER">Solo Alquiler</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Accesos rápidos autorizados */}
        <div className="pt-2 border-t border-[#1E2D4A]">
          <p className="text-xs font-bold text-slate-400 mb-3">Accesos rápidos</p>
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-5' : isCommercialAssistant ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
            <button
              type="button"
              onClick={() => onNavigateToTab('registrar')}
              className="flex items-center justify-between px-4 py-3 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-xl text-sm font-bold transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <PlusCircle className="w-4 h-4 shrink-0" />
                Registrar prospecto
              </span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateToTab('calendario')}
              className="flex items-center justify-between px-4 py-3 bg-[#0B1120] hover:bg-[#16223B] text-slate-100 border border-[#2A3B5C] rounded-xl text-sm font-bold transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <CalendarDays className="w-4 h-4 text-sky-400 shrink-0" />
                Ver agenda
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {isCommercialAssistant ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateToTab('operaciones')}
                  className="flex items-center justify-between px-4 py-3 bg-[#0B1120] hover:bg-[#16223B] text-slate-100 border border-[#2A3B5C] rounded-xl text-sm font-bold transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Briefcase className="w-4 h-4 text-emerald-400 shrink-0" />
                    Operaciones
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateToTab('comisiones')}
                  className="flex items-center justify-between px-4 py-3 bg-[#0B1120] hover:bg-[#16223B] text-slate-100 border border-[#2A3B5C] rounded-xl text-sm font-bold transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                    Mis comisiones
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateToTab('citas')}
                className="flex items-center justify-between px-4 py-3 bg-[#0B1120] hover:bg-[#16223B] text-slate-100 border border-[#2A3B5C] rounded-xl text-sm font-bold transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <ClipboardList className="w-4 h-4 text-emerald-400 shrink-0" />
                  Consultar registros
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateToTab('operaciones')}
                  className="flex items-center justify-between px-4 py-3 bg-[#0B1120] hover:bg-[#16223B] text-slate-100 border border-[#2A3B5C] rounded-xl text-sm font-bold transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Briefcase className="w-4 h-4 text-emerald-400 shrink-0" />
                    Operaciones
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateToTab('liquidacion')}
                  className="flex items-center justify-between px-4 py-3 bg-[#0B1120] hover:bg-[#16223B] text-slate-100 border border-[#2A3B5C] rounded-xl text-sm font-bold transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                    Consultar planilla
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* VISTA COMERCIAL INDEPENDIENTE (PEN y USD separados, sin mezclar bonos ni planilla) */}
      {dashboardView === 'COMERCIAL' && (isAdmin || isCommercialAssistant) ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <button
              type="button"
              onClick={() => onNavigateToTab('operaciones')}
              className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-sky-500/40 cursor-pointer"
            >
              <span className="text-xs font-bold text-slate-400 block">Operaciones comerciales</span>
              <span className="text-3xl font-bold text-white block mt-2">
                {filteredOperaciones.length}
              </span>
              <span className="text-xs text-sky-400 block mt-1">
                {
                  filteredOperaciones.filter(
                    (o) =>
                      o.estado === EstadoOperacionComercial.CAPTADO ||
                      o.estado === EstadoOperacionComercial.PUBLICADO ||
                      o.estado === EstadoOperacionComercial.GESTION_COMERCIAL ||
                      o.estado === EstadoOperacionComercial.NEGOCIACION
                  ).length
                }{' '}
                en gestión activa
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToTab('operaciones')}
              className="text-left bg-[#111A2E] p-4 rounded-2xl border border-emerald-500/30 hover:border-emerald-400 cursor-pointer"
            >
              <span className="text-xs font-bold text-emerald-300 block">Cierres comerciales</span>
              <span className="text-3xl font-bold text-emerald-400 block mt-2">
                {
                  filteredOperaciones.filter(
                    (o) => o.estado === EstadoOperacionComercial.CERRADO
                  ).length
                }
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                {filteredEconomicos.length} con cálculo congelado
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToTab('comisiones')}
              className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-amber-500/40 cursor-pointer"
            >
              <span className="text-xs font-bold text-slate-400 block">Por cobrar / RxH</span>
              <span className="text-2xl font-bold text-amber-300 block mt-2">
                {
                  filteredEconomicos.filter((d) => d.estadoEconomico !== 'PAGADA').length
                }
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                Operaciones en trámite de liquidación
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToTab('comisiones')}
              className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-emerald-500/40 cursor-pointer"
            >
              <span className="text-xs font-bold text-slate-400 block">Comisiones pagadas</span>
              <span className="text-2xl font-bold text-emerald-400 block mt-2">
                {
                  filteredEconomicos.filter((d) => d.estadoEconomico === 'PAGADA').length
                }
              </span>
              <span className="text-xs text-slate-400 block mt-1">
                Liquidadas en pago único
              </span>
            </button>
          </div>

          {/* Totales comerciales estrictamente separados por moneda */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 tabular-nums">
            {(['USD', 'PEN'] as MonedaComercial[]).map((moneda) => {
              const bucket = moneda === 'USD' ? commercialTotals.USD : commercialTotals.PEN;
              return (
                <div
                  key={moneda}
                  className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                    <h3 className="text-sm font-bold text-white">
                      Consolidado Comercial en {formatMonedaTag(moneda)}
                    </h3>
                    <span className="text-xs text-slate-400">
                      {bucket.operaciones} cierres
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {isAdmin && (
                      <>
                        <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3">
                          <span className="text-slate-400 block">Comisión total</span>
                          <strong className="text-white text-sm block mt-0.5">
                            {formatCurrency(bucket.comisionTotal, moneda)}
                          </strong>
                        </div>
                        <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3">
                          <span className="text-slate-400 block">Oficina RE/MAX</span>
                          <strong className="text-slate-200 text-sm block mt-0.5">
                            {formatCurrency(bucket.oficina, moneda)}
                          </strong>
                        </div>
                        <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3">
                          <span className="text-slate-400 block">Neto final Oscar</span>
                          <strong className="text-sky-300 text-sm block mt-0.5">
                            {formatCurrency(bucket.oscarFinal, moneda)}
                          </strong>
                        </div>
                      </>
                    )}
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3">
                      <span className="text-slate-400 block">Comisión asistente pendiente</span>
                      <strong className="text-amber-300 text-sm block mt-0.5">
                        {formatCurrency(
                          bucket.asistentePorCobrar + bucket.asistentePendientePago,
                          moneda
                        )}
                      </strong>
                    </div>
                    <div className="bg-emerald-950/25 border border-emerald-500/35 rounded-xl p-3">
                      <span className="text-emerald-300 block">Comisión asistente pagada</span>
                      <strong className="text-emerald-400 text-sm block mt-0.5">
                        {formatCurrency(bucket.asistentePagada, moneda)}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>

      {/* Tarjetas de indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4" id="kpi_grid">
        <button
          type="button"
          onClick={() => onNavigateToTab('citas')}
          className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-sky-500/50 transition-colors flex flex-col justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-400">Base de prospectos</span>
          <div className="my-2 tabular-nums">
            <span className="text-3xl font-bold text-white block">{totalRegistrosHistoricos}</span>
            <span className="text-xs text-sky-400 mt-1 block">
              +{registrosPeriodo} en periodo
            </span>
          </div>
          <div className="text-xs font-bold text-slate-400 group-hover:text-sky-300 flex items-center justify-between border-t border-[#1E2D4A] pt-2.5">
            <span>Ver registros</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToTab('registrar')}
          className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-sky-500/50 transition-colors flex flex-col justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-400">Llamadas realizadas</span>
          <div className="my-2 tabular-nums">
            <span className="text-3xl font-bold text-white block">{totalLlamadas}</span>
            <span className="text-xs text-emerald-400 mt-1 block">
              Promedio: {promedioDiarioLlamadasDiasActivos} por día
            </span>
          </div>
          <div className="text-xs font-bold text-slate-400 group-hover:text-sky-300 flex items-center justify-between border-t border-[#1E2D4A] pt-2.5">
            <span>Nuevo registro</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToTab('citas')}
          className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-emerald-500/50 transition-colors flex flex-col justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-400">Citas ejecutadas y trámite</span>
          <div className="my-2 tabular-nums">
            <span className="text-3xl font-bold text-emerald-400 block">{citasRealizadas}</span>
            <span className="text-xs text-slate-300 mt-1 block">
              {citasAgendadas} citas agendadas
            </span>
          </div>
          <div className="text-xs font-bold text-slate-400 group-hover:text-emerald-300 flex items-center justify-between border-t border-[#1E2D4A] pt-2.5">
            <span>Ver citas</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToTab('citas')}
          className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-amber-500/50 transition-colors flex flex-col justify-between cursor-pointer group"
        >
          <span className="text-xs font-bold text-slate-400">Captaciones cerradas</span>
          <div className="my-2 tabular-nums">
            <span className="text-3xl font-bold text-amber-400 block">{cierresConcretados}</span>
            <span className="text-xs text-sky-400 mt-1 block">
              Efectividad: {ratioCitasCierres}%
            </span>
          </div>
          <div className="text-xs font-bold text-slate-400 group-hover:text-amber-300 flex items-center justify-between border-t border-[#1E2D4A] pt-2.5">
            <span>Ver captaciones</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </button>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => onNavigateToTab('liquidacion')}
            className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-purple-500/50 transition-colors flex flex-col justify-between cursor-pointer group sm:col-span-2 lg:col-span-1"
          >
            <span className="text-xs font-bold text-slate-400">Bonos generados</span>
            <div className="my-2 tabular-nums">
              <span className="text-2xl font-bold text-purple-300 block">
                {formatPEN(totalBonosGenerados)}
              </span>
              <span className="text-xs text-amber-400 mt-1 block">
                {formatPEN(totalBonosPendientes)} por liquidar
              </span>
            </div>
            <div className="text-xs font-bold text-slate-400 group-hover:text-purple-300 flex items-center justify-between border-t border-[#1E2D4A] pt-2.5">
              <span>Ir a planilla</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigateToTab('calendario')}
            className="text-left bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] hover:border-amber-500/50 transition-colors flex flex-col justify-between cursor-pointer group sm:col-span-2 lg:col-span-1"
          >
            <span className="text-xs font-bold text-slate-400">Seguimiento pendiente</span>
            <div className="my-2 tabular-nums">
              <span className="text-3xl font-bold text-amber-300 block">{rellamarPendientes}</span>
              <span className="text-xs text-slate-300 mt-1 block">
                {captacionesEnTramite} en trámite
              </span>
            </div>
            <div className="text-xs font-bold text-slate-400 group-hover:text-amber-300 flex items-center justify-between border-t border-[#1E2D4A] pt-2.5">
              <span>Abrir agenda</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        )}
      </div>

      {/* Gráficos y embudo */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Tendencia mensual */}
          <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#1E2D4A]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2D4A] pb-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-400" />
                  Actividad de prospección y citas en el tiempo
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Evolución mensual de llamadas y citas ejecutadas
                </p>
              </div>
              <span className="text-xs font-bold text-sky-400 tabular-nums">
                {filterMonth ? `Periodo: ${filterMonth}` : 'Desde julio 2026'}
              </span>
            </div>

            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyTrendData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="colorLlamadas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorCitas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" vertical={false} />
                  <XAxis dataKey="monthLabel" stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1120',
                      borderColor: '#2A3B5C',
                      borderRadius: '8px',
                      color: '#FFF',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="llamadas"
                    name="Llamadas"
                    stroke="#38BDF8"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorLlamadas)"
                  />
                  <Area
                    type="monotone"
                    dataKey="citas"
                    name="Citas ejecutadas"
                    stroke="#10B981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorCitas)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 border-t border-[#1E2D4A] pt-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-sky-400" />
                <span className="text-slate-300">Llamadas realizadas</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-400" />
                <span className="text-slate-300">Citas ejecutadas</span>
              </div>
            </div>
          </div>

          {/* Gráfico circular y objeciones */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#1E2D4A] flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-3 mb-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <PieChartIcon className="w-4 h-4 text-emerald-400" />
                  Estado de prospección y citas
                </h3>
              </div>

              <div className="h-[200px] w-full relative my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieDataEstadoCitas}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                      dataKey="value"
                      onMouseEnter={(data) => setHoveredSliceChart1(data.name)}
                      onMouseLeave={() => setHoveredSliceChart1(null)}
                    >
                      {pieDataEstadoCitas.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.color}
                          stroke={hoveredSliceChart1 === entry.name ? '#FFF' : 'none'}
                          strokeWidth={hoveredSliceChart1 === entry.name ? 2 : 0}
                          style={{ cursor: 'pointer' }}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomLegendTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none tabular-nums">
                  <span className="text-2xl font-bold text-white">{totalLlamadas}</span>
                  <span className="text-xs text-slate-400">Llamadas</span>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#1E2D4A] text-xs tabular-nums">
                {pieDataEstadoCitas.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between text-slate-300"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate max-w-[160px]">{item.name}</span>
                    </span>
                    <strong className="text-white">
                      {item.value} ({item.pct}%)
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#1E2D4A] flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-3 mb-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-sky-400" />
                  Distribución de objeciones
                </h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {motivosStats.length} tipos
                </span>
              </div>

              <div className="space-y-3 my-2 flex-1">
                {motivosStats.length === 0 ? (
                  <p className="text-slate-400 text-xs py-6 text-center">
                    No hay objeciones registradas en este periodo.
                  </p>
                ) : (
                  motivosStats.map((item, idx) => {
                    const color = pieColorsMotivos[idx % pieColorsMotivos.length];
                    return (
                      <div key={item.motivo} className="space-y-1">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-200">{item.motivo}</span>
                          <span className="text-sky-400 font-bold ml-2 shrink-0 tabular-nums">
                            {item.count}{' '}
                            <span className="text-slate-400 font-normal">
                              ({item.percentage}%)
                            </span>
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#0B1120] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, item.percentage)}%`,
                              backgroundColor: color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-2 border-t border-[#1E2D4A] text-xs text-slate-400 flex justify-between items-center tabular-nums">
                <span>Total registradas:</span>
                <strong className="text-white">
                  {motivosStats.reduce((s, m) => s + m.count, 0)} objeciones
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Columna derecha: Embudo y Desempeño del equipo */}
        <div className="space-y-6">
          <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#1E2D4A] space-y-4">
            <div className="border-b border-[#1E2D4A] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-400" />
                Embudo de captación
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Conversión desde prospección hasta cierre
              </p>
            </div>

            <div className="space-y-2.5 flex flex-col items-center tabular-nums">
              <button
                type="button"
                onClick={() => onNavigateToTab('registrar')}
                className="w-full bg-[#0B1120] hover:bg-[#16223B] border border-sky-500/40 p-3 rounded-xl text-center cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-sky-400">1. Prospección (llamadas)</div>
                <div className="text-xl font-bold text-white mt-0.5">{totalLlamadas}</div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateToTab('citas')}
                className="w-[92%] bg-[#0B1120] hover:bg-[#16223B] border border-blue-500/40 p-3 rounded-xl text-center cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-blue-400">2. Citas agendadas</div>
                <div className="text-xl font-bold text-white mt-0.5">{citasAgendadas}</div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateToTab('citas')}
                className="w-[84%] bg-[#0B1120] hover:bg-[#16223B] border border-emerald-500/40 p-3 rounded-xl text-center cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-emerald-400">
                  3. Citas ejecutadas / en trámite
                </div>
                <div className="text-xl font-bold text-white mt-0.5">{citasRealizadas}</div>
                <div className="text-xs text-slate-300 mt-0.5">
                  {ratioLlamadasCitas}% conversión ({captacionesEnTramite} en trámite)
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateToTab('citas')}
                className="w-[76%] bg-[#0B1120] hover:bg-[#16223B] border border-amber-500/40 p-3 rounded-xl text-center cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-amber-400">4. Captaciones cerradas</div>
                <div className="text-xl font-bold text-white mt-0.5">{cierresConcretados}</div>
                <div className="text-xs text-slate-300 mt-0.5">
                  {ratioCitasCierres}% de citas
                </div>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('liquidacion')}
                  className="w-[68%] bg-[#0B1120] hover:bg-[#16223B] border border-purple-500/40 p-3 rounded-xl text-center cursor-pointer transition-colors"
                >
                  <div className="text-xs font-bold text-purple-300">5. Bonos generados</div>
                  <div className="text-lg font-bold text-white mt-0.5 truncate">
                    {formatPEN(totalBonosGenerados)}
                  </div>
                </button>
              )}
            </div>

            <div className="p-3 bg-[#0B1120] rounded-xl border border-[#1E2D4A] text-xs text-slate-300 space-y-1.5 tabular-nums">
              <div className="flex justify-between items-center">
                <span>Efectividad de prospección:</span>
                <strong className="text-emerald-400">{ratioLlamadasCitas}%</strong>
              </div>
              <div className="flex justify-between items-center">
                <span>Conversión cita a captación:</span>
                <strong className="text-amber-400">{ratioCitasCierres}%</strong>
              </div>
              <div className="flex justify-between items-center border-t border-[#1E2D4A] pt-1.5">
                <span>Llamadas por cada cierre:</span>
                <strong className="text-sky-400">{promedioLlamadasPorCierre}</strong>
              </div>
            </div>
          </div>

          {/* Desempeño del equipo (exclusivo Administrador · Sección 7.7) */}
          {isAdmin && (
            <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#1E2D4A] space-y-3">
              <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-400" />
                    Desempeño del equipo (Básico + bonos)
                  </h3>
                  <p className="text-xs text-slate-400">Resumen operativo de captación</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateToTab('asistentes')}
                  className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  Ver RRHH →
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#1E2D4A]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-xs font-bold text-slate-400">
                      <th className="py-2.5 px-3">Colaborador</th>
                      <th className="py-2.5 px-2 text-center">Llam.</th>
                      <th className="py-2.5 px-2 text-center">Citas</th>
                      <th className="py-2.5 px-2 text-center">Cierres</th>
                      <th className="py-2.5 px-3 text-right">Efect.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2D4A] text-xs text-slate-200 tabular-nums">
                    {scopedAsistentesProspeccion.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 px-3 text-center text-slate-400">
                          No hay colaboradores registrados.
                        </td>
                      </tr>
                    ) : (
                      scopedAsistentesProspeccion.map((as) => {
                        const llamadasDelMes = filterMonth
                          ? scopedCitasProspeccion.filter(
                              (c) =>
                                c.asistenteId === as.id &&
                                c.fechaLlamada?.startsWith(filterMonth)
                            ).length
                          : scopedCitasProspeccion.filter(
                              (c) => c.asistenteId === as.id && !!c.fechaLlamada
                            ).length;

                        const citasAsistente = scopedCitasProspeccion.filter(
                          (c) =>
                            c.asistenteId === as.id &&
                            c.estadoCita !== EstadoCita.PROSPECTO
                        );
                        const citasFiltradas = filterMonth
                          ? citasAsistente.filter(
                              (c) => c.fechaCita && c.fechaCita.startsWith(filterMonth)
                            )
                          : citasAsistente;

                        const citasEjecutadasAsistente = citasFiltradas.filter(
                          (c) =>
                            c.estadoCita === EstadoCita.REALIZADA ||
                            c.estadoCierre === EstadoCierre.CERRADO ||
                            c.estadoCierre === EstadoCierre.LIQUIDADO
                        ).length;

                        const cierresFiltrados = citasFiltradas.filter(
                          (c) =>
                            c.estadoCierre === EstadoCierre.CERRADO ||
                            c.estadoCierre === EstadoCierre.LIQUIDADO
                        );

                        const ratio =
                          llamadasDelMes > 0
                            ? ((citasEjecutadasAsistente / llamadasDelMes) * 100).toFixed(1)
                            : '0.0';

                        return (
                          <tr key={as.id} className="hover:bg-[#16223B] transition-colors">
                            <td className="py-2.5 px-3">
                              <span className="font-bold text-white block truncate max-w-[125px]">
                                {as.nombreCompleto}
                              </span>
                              <span className="text-xs text-slate-400">{as.cargo}</span>
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-white">
                              {llamadasDelMes}
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-emerald-400">
                              {citasEjecutadasAsistente}
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-amber-400">
                              {cierresFiltrados.length}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-sky-400">
                              {ratio}%
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
