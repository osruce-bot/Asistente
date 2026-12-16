/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  FileText,
  Coins,
  Calendar,
  Users,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Trash2,
  Save,
  Undo2,
  ChevronDown,
  ChevronUp,
  Receipt,
  RotateCcw,
  Download,
  ShieldAlert,
  Banknote,
  Printer,
  ShieldCheck,
  AlertTriangle,
  PlusCircle,
  X,
} from 'lucide-react';
import {
  Asistente,
  Cita,
  ConfigGeneral,
  LiquidacionMensual,
  LiquidacionComercial,
  BonoProspeccion,
  TipoCambioRegistro,
  EstadoCobroHonorariosProspeccion,
  TipoCambioMetodo,
  AuditLog,
  PagoBloqueEstado,
  RxhEstado,
  AjusteLiquidacionMensual,
  EstadoCierre,
} from '../types';
import { formatPEN } from '../utils/currency';
import { exportCitasToPDF, exportPlanillaConsolidadaToExcel } from '../utils/export';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { capitalizeWords, maskSensitiveNumber } from '../utils/string';
import {
  buildMonthlyPayrollRow,
  computePagoEstado,
  MonthlyPayrollRow,
  round2,
} from '../utils/payroll';
import { isBasicoBonos } from '../utils/commercial';
import ProspectionBonusesPanel from './ProspectionBonusesPanel';

interface ReportesLiquidacionProps {
  asistentes: Asistente[];
  citas: Cita[];
  allCitas?: Cita[];
  config: ConfigGeneral;
  liquidaciones?: LiquidacionMensual[];
  liquidacionesComerciales?: LiquidacionComercial[];
  bonosProspeccion?: BonoProspeccion[];
  tiposCambio?: TipoCambioRegistro[];
  auditLogs?: AuditLog[];
  userRole?: 'admin' | 'asistente' | null;
  currentUserName?: string;
  cloudOnline?: boolean;
  onLiquidateAppointments: (
    asistenteId: string,
    mes: string,
    citasIds: string[],
    sueldoBasico: number,
    totalBonos: number,
    montoAdelanto?: number,
    reciboAdelantoEntregado?: boolean,
    payrollSnapshot?: Partial<LiquidacionMensual>
  ) => void | Promise<void>;
  onUpdateLiquidacion?: (liq: LiquidacionMensual, customAudit?: Partial<AuditLog>) => void | Promise<void>;
  onDeleteLiquidacion?: (liqId: string) => void | Promise<void>;
  onSyncBonosProspeccion?: () => Promise<number>;
  onUpdateBonoHonorarios?: (
    bono: BonoProspeccion,
    nuevoEstado: EstadoCobroHonorariosProspeccion,
    fechaCobro?: string,
    observacion?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onIncludeBonoInLiquidacion?: (
    bono: BonoProspeccion,
    liquidacionId: string,
    liquidacionMes: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPayBonoProspeccion?: (params: {
    bono: BonoProspeccion;
    fechaPagoBono: string;
    tipoCambio: number;
    tipoCambioMetodo: TipoCambioMetodo;
    tipoCambioFuente: string;
    tipoCambioFechaCotizacion?: string;
    referenciaPago?: string;
    observacion?: string;
  }) => Promise<{ ok: boolean; error?: string; bono?: BonoProspeccion }>;
  onAnnulBonoProspeccion?: (
    bono: BonoProspeccion,
    motivo: string
  ) => Promise<{ ok: boolean; error?: string }>;
  isSyncing: boolean;
}

const getPagoBadgeClass = (estado: PagoBloqueEstado) => {
  switch (estado) {
    case 'pagado':
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40';
    case 'parcial':
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/40';
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/35';
  }
};

const getPagoLabel = (estado: PagoBloqueEstado) => {
  switch (estado) {
    case 'pagado':
      return 'Pagado';
    case 'parcial':
      return 'Parcial';
    default:
      return 'Pendiente';
  }
};

const getRxhBadgeClass = (estado: RxhEstado) =>
  estado === 'recibido'
    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
    : 'bg-amber-500/15 text-amber-300 border border-amber-500/40';

export default function ReportesLiquidacion({
  asistentes,
  citas,
  allCitas,
  config,
  liquidaciones = [],
  liquidacionesComerciales = [],
  bonosProspeccion = [],
  tiposCambio = [],
  userRole = 'admin',
  currentUserName = 'Administrador',
  cloudOnline = true,
  onLiquidateAppointments,
  onUpdateLiquidacion,
  onDeleteLiquidacion,
  onSyncBonosProspeccion,
  onUpdateBonoHonorarios,
  onIncludeBonoInLiquidacion,
  onPayBonoProspeccion,
  onAnnulBonoProspeccion,
}: ReportesLiquidacionProps) {
  if (userRole !== 'admin') {
    return (
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Acceso restringido</h3>
        <p className="text-sm text-slate-400">
          El módulo de Planilla está disponible exclusivamente para el perfil Administrador.
        </p>
      </div>
    );
  }

  const todayStr = getLocalDateString();

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedAsistenteId, setSelectedAsistenteId] = useState('TODOS');
  const [expandedTramos, setExpandedTramos] = useState<{ [id: string]: boolean }>({});
  const [previewRowId, setPreviewRowId] = useState<string | null>(null);

  // Drafts por colaborador para edición administrativa antes de pulsar "Registrar pago" / "Guardar"
  const [quincenaProgDrafts, setQuincenaProgDrafts] = useState<{ [key: string]: string }>({});
  const [adelantosDrafts, setAdelantosDrafts] = useState<{ [key: string]: string }>({});

  const [qPagoMontoDrafts, setQPagoMontoDrafts] = useState<{ [key: string]: string }>({});
  const [qPagoFechaDrafts, setQPagoFechaDrafts] = useState<{ [key: string]: string }>({});
  const [fPagoMontoDrafts, setFPagoMontoDrafts] = useState<{ [key: string]: string }>({});
  const [fPagoFechaDrafts, setFPagoFechaDrafts] = useState<{ [key: string]: string }>({});

  const [rxhQEstadoDrafts, setRxhQEstadoDrafts] = useState<{ [key: string]: RxhEstado }>({});
  const [rxhQFechaDrafts, setRxhQFechaDrafts] = useState<{ [key: string]: string }>({});
  const [rxhQNumDrafts, setRxhQNumDrafts] = useState<{ [key: string]: string }>({});

  const [rxhFEstadoDrafts, setRxhFEstadoDrafts] = useState<{ [key: string]: RxhEstado }>({});
  const [rxhFFechaDrafts, setRxhFFechaDrafts] = useState<{ [key: string]: string }>({});
  const [rxhFNumDrafts, setRxhFNumDrafts] = useState<{ [key: string]: string }>({});

  // Confirmación para liquidación de bonos cerrados
  const [confirmBonosRow, setConfirmBonosRow] = useState<MonthlyPayrollRow | null>(null);
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);

  // Filtros del historial permanente (6 filtros)
  const [histFilterAsistente, setHistFilterAsistente] = useState('TODOS');
  const [histFilterMes, setHistFilterMes] = useState('TODOS');
  const [histFilterAnio, setHistFilterAnio] = useState('TODOS');
  const [histFilterBloque, setHistFilterBloque] = useState<'TODOS' | 'QUINCENA' | 'FIN_MES'>('TODOS');
  const [histFilterPagoEstado, setHistFilterPagoEstado] = useState<'TODOS' | PagoBloqueEstado>('TODOS');
  const [histFilterRxhEstado, setHistFilterRxhEstado] = useState<'TODOS' | RxhEstado>('TODOS');

  // Edición en historial
  const [editingLiqId, setEditingLiqId] = useState<string | null>(null);
  const [editSueldo, setEditSueldo] = useState<number>(0);
  const [editBonos, setEditBonos] = useState<number>(0);
  const [editAdelanto, setEditAdelanto] = useState<number>(0);
  const [editBanco, setEditBanco] = useState<string>('');
  const [editCuenta, setEditCuenta] = useState<string>('');
  const [editCci, setEditCci] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal de ajuste autorizado auditado (Sección 11)
  const [ajusteRow, setAjusteRow] = useState<MonthlyPayrollRow | null>(null);
  const [ajusteMonto, setAjusteMonto] = useState<string>('');
  const [ajusteMotivo, setAjusteMotivo] = useState<string>('');
  const [ajusteError, setAjusteError] = useState<string>('');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Exclusivamente modalidad BASICO_BONOS (COMISION_CIERRE nunca ingresa a planilla mensual)
  const citasBasicoBonos = useMemo(
    () => citas.filter((c) => c.modalidadOrigen !== 'COMISION_CIERRE'),
    [citas]
  );

  // Colaboradores en planilla: exclusivamente asistentes activos de modalidad BASICO_BONOS
  const relevantAsistentes = useMemo(
    () => asistentes.filter((as) => as.activo && isBasicoBonos(as)),
    [asistentes]
  );

  const activeAsistentesIds = useMemo(
    () => new Set(asistentes.filter((as) => as.activo).map((as) => as.id)),
    [asistentes]
  );

  const activeBasicoIds = useMemo(
    () => new Set(relevantAsistentes.map((as) => as.id)),
    [relevantAsistentes]
  );

  const activeBonosProspeccion = useMemo(
    () => bonosProspeccion.filter((b) => activeBasicoIds.has(b.asistenteId)),
    [bonosProspeccion, activeBasicoIds]
  );

  const activeLiquidaciones = useMemo(
    () => liquidaciones.filter((l) => activeBasicoIds.has(l.asistenteId)),
    [liquidaciones, activeBasicoIds]
  );

  const activeLiquidacionesComerciales = useMemo(
    () => liquidacionesComerciales.filter((l) => activeAsistentesIds.has(l.asistenteId)),
    [liquidacionesComerciales, activeAsistentesIds]
  );

  const payrollRows = useMemo<MonthlyPayrollRow[]>(() => {
    return relevantAsistentes
      .filter((as) => selectedAsistenteId === 'TODOS' || as.id === selectedAsistenteId)
      .map((as) => {
        const existingLiq = activeLiquidaciones.find(
          (l) => l.asistenteId === as.id && l.mes === selectedMonth
        );
        return buildMonthlyPayrollRow(
          as,
          selectedMonth,
          citasBasicoBonos,
          config,
          existingLiq,
          activeBonosProspeccion
        );
      });
  }, [
    relevantAsistentes,
    selectedAsistenteId,
    activeLiquidaciones,
    selectedMonth,
    citasBasicoBonos,
    config,
    activeBonosProspeccion,
  ]);

  // Resumen superior (8 tarjetas)
  const periodSummary = useMemo(() => {
    let totalRemuneraciones = 0;
    let totalBonos = 0;
    let totalQuincena = 0;
    let totalFinMes = 0;
    let totalPagado = 0;
    let saldoPendiente = 0;
    let pagosPendientesCount = 0;
    let rxhPendientesCount = 0;

    payrollRows.forEach((r) => {
      totalRemuneraciones = round2(totalRemuneraciones + r.sueldoBase);
      totalBonos = round2(totalBonos + r.totalBonos);
      totalQuincena = round2(totalQuincena + r.quincenaProgramada);
      totalFinMes = round2(totalFinMes + r.finMesCalculado);
      totalPagado = round2(totalPagado + r.totalPagado);
      saldoPendiente = round2(saldoPendiente + r.saldoPendiente);

      if (r.quincenaProgramada > 0 && r.quincenaEstado !== 'pagado') {
        pagosPendientesCount += 1;
      }
      if (r.finMesCalculado > 0 && r.finMesEstado !== 'pagado') {
        pagosPendientesCount += 1;
      }
      if ((r.quincenaProgramada > 0 || r.quincenaPagada > 0) && r.rxhQuincenaEstado === 'pendiente') {
        rxhPendientesCount += 1;
      }
      if ((r.finMesCalculado > 0 || r.finMesPagado > 0) && r.rxhFinMesEstado === 'pendiente') {
        rxhPendientesCount += 1;
      }
    });

    return {
      totalRemuneraciones,
      totalBonos,
      totalQuincena,
      totalFinMes,
      totalPagado,
      saldoPendiente,
      pagosPendientesCount,
      rxhPendientesCount,
    };
  }, [payrollRows]);

  const draftKey = (asId: string) => `${asId}_${selectedMonth}`;

  // Construye un objeto LiquidacionMensual completo y compatible a partir de una fila + parches
  const buildUpdatedLiqFromRow = (
    row: MonthlyPayrollRow,
    patch: Partial<LiquidacionMensual>
  ): LiquidacionMensual => {
    const base = row.existingLiq;
    const liqId = base?.id || `liq-${row.asistente.id}-${selectedMonth}`;

    const qProg = patch.quincenaProgramada ?? row.quincenaProgramada;
    const qPag = patch.quincenaPagada ?? row.quincenaPagada;
    const qEst = patch.quincenaEstado ?? computePagoEstado(qProg, qPag);
    const qFecha = patch.quincenaFechaPago ?? row.quincenaFechaPago;

    const adelantos = patch.adelantosAdicionales ?? row.adelantosAdicionales;
    const fCalc =
      patch.finMesCalculado ??
      round2(Math.max(0, row.totalMensual - adelantos - qProg));
    const fPag = patch.finMesPagado ?? row.finMesPagado;
    const fEst = patch.finMesEstado ?? computePagoEstado(fCalc, fPag);
    const fFecha = patch.finMesFechaPago ?? row.finMesFechaPago;

    const rxhQEst = patch.rxhQuincenaEstado ?? row.rxhQuincenaEstado;
    const rxhFEst = patch.rxhFinMesEstado ?? row.rxhFinMesEstado;

    const overallEstado: 'PENDIENTE' | 'PAGADO' =
      qEst === 'pagado' && fEst === 'pagado' ? 'PAGADO' : 'PENDIENTE';

    return {
      id: liqId,
      asistenteId: row.asistente.id,
      asistenteNombre: row.asistente.nombreCompleto,
      mes: selectedMonth,
      sueldoBasico: row.sueldoBase,
      totalBonos: row.totalBonos,
      montoTotal: fCalc,
      fechaPago: fFecha || base?.fechaPago || todayStr,
      estado: overallEstado,
      citasLiquidadasIds: base?.citasLiquidadasIds || row.liquidatedCitas.map((c) => c.id),
      banco: base?.banco || row.asistente.banco || '--',
      numeroCuenta: base?.numeroCuenta || row.asistente.numeroCuenta || '--',
      cci: base?.cci || row.asistente.cci || '--',

      // Campos heredados sincronizados
      montoAdelantoQuincena: qPag,
      reciboAdelantoEntregado: rxhQEst === 'recibido',
      fechaPagoAdelanto: qFecha || base?.fechaPagoAdelanto || '',
      estadoAdelanto: qPag > 0 ? 'PAGADO' : 'PENDIENTE',
      reciboHonorariosEntregado: rxhFEst === 'recibido',

      // Campos dinámicos
      cerradaHistorica: row.esCerradaHistorica,
      sueldoQuincena1: row.sueldoQ1,
      sueldoQuincena2: row.sueldoQ2,
      tramosAplicados: row.tramos,
      bonosVenta: row.bonosVenta,
      bonosAlquiler: row.bonosAlquiler,
      adelantosAdicionales: adelantos,

      quincenaProgramada: qProg,
      quincenaPagada: qPag,
      quincenaEstado: qEst,
      quincenaFechaPago: qFecha,

      finMesCalculado: fCalc,
      finMesPagado: fPag,
      finMesEstado: fEst,
      finMesFechaPago: fFecha,

      rxhQuincenaEstado: rxhQEst,
      rxhQuincenaFecha: patch.rxhQuincenaFecha ?? row.rxhQuincenaFecha,
      rxhQuincenaNumero: patch.rxhQuincenaNumero ?? row.rxhQuincenaNumero,
      rxhFinMesEstado: rxhFEst,
      rxhFinMesFecha: patch.rxhFinMesFecha ?? row.rxhFinMesFecha,
      rxhFinMesNumero: patch.rxhFinMesNumero ?? row.rxhFinMesNumero,

      // Control administrativo de revisión y ajustes autorizados (Sección 11)
      estadoRevision:
        patch.estadoRevision ??
        (overallEstado === 'PAGADO' ? 'PAGADA' : base?.estadoRevision || 'PENDIENTE_REVISION'),
      validadoPor: patch.validadoPor ?? base?.validadoPor,
      fechaValidacion: patch.fechaValidacion ?? base?.fechaValidacion,
      referenciaPago: patch.referenciaPago ?? base?.referenciaPago,
      ajustesAutorizados: patch.ajustesAutorizados ?? base?.ajustesAutorizados ?? [],
    };
  };

  const handleValidateLiquidacion = async (row: MonthlyPayrollRow) => {
    if (!onUpdateLiquidacion) return;
    const nowIso = new Date().toISOString();
    const updated = buildUpdatedLiqFromRow(row, {
      estadoRevision: 'VALIDADA',
      validadoPor: currentUserName,
      fechaValidacion: nowIso,
    });
    try {
      await onUpdateLiquidacion(updated, {
        action: 'PAGO_PLANILLA',
        details: `Liquidación de ${row.asistente.nombreCompleto} (${selectedMonth}) marcada como Validada por ${currentUserName}.`,
        monto: row.totalMensual,
      });
      showToast(`Liquidación de ${row.asistente.nombreCompleto} validada.`);
    } catch (err: any) {
      showToast(err?.message || 'No se pudo validar la liquidación.', 'error');
    }
  };

  const handleConfirmAjusteAutorizado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ajusteRow || !onUpdateLiquidacion) return;
    const montoNum = round2(parseFloat(ajusteMonto));
    if (!Number.isFinite(montoNum) || montoNum === 0) {
      setAjusteError('Ingrese un monto distinto de cero (puede ser positivo o negativo).');
      return;
    }
    if (ajusteMotivo.trim().length < 6) {
      setAjusteError('Ingrese un motivo claro del ajuste autorizado (mínimo 6 caracteres).');
      return;
    }

    const nuevoAjuste: AjusteLiquidacionMensual = {
      id: `ajm-${Date.now().toString(36)}`,
      fecha: new Date().toISOString(),
      monto: montoNum,
      motivo: ajusteMotivo.trim(),
      usuario: currentUserName,
    };

    const existingAjustes = ajusteRow.existingLiq?.ajustesAutorizados || [];
    const updated = buildUpdatedLiqFromRow(ajusteRow, {
      ajustesAutorizados: [...existingAjustes, nuevoAjuste],
    });
    try {
      await onUpdateLiquidacion(updated, {
        action: 'PAGO_PLANILLA',
        details: `Ajuste autorizado (${formatPEN(montoNum)}) para ${ajusteRow.asistente.nombreCompleto} (${selectedMonth}). Motivo: ${nuevoAjuste.motivo}.`,
        monto: montoNum,
      });
      setAjusteRow(null);
      setAjusteMonto('');
      setAjusteMotivo('');
      setAjusteError('');
      showToast('Ajuste autorizado registrado en la liquidación y auditoría.');
    } catch (err: any) {
      setAjusteError(err?.message || 'No se pudo registrar el ajuste autorizado.');
    }
  };

  // Ajustar monto programado de quincena y adelantos
  const handleSaveQuincenaProgramada = async (row: MonthlyPayrollRow, newProgramado: number) => {
    if (!onUpdateLiquidacion || row.esCerradaHistorica) return;
    const clampedProg = round2(Math.max(0, Math.min(newProgramado, row.totalMensual - row.adelantosAdicionales)));
    const newFinMesCalc = round2(Math.max(0, row.totalMensual - row.adelantosAdicionales - clampedProg));

    const updated = buildUpdatedLiqFromRow(row, {
      quincenaProgramada: clampedProg,
      quincenaEstado: computePagoEstado(clampedProg, row.quincenaPagada),
      finMesCalculado: newFinMesCalc,
      finMesEstado: computePagoEstado(newFinMesCalc, row.finMesPagado),
    });

    try {
      await onUpdateLiquidacion(updated, {
        action: 'PAGO_PLANILLA',
        details: `Se ajustó la quincena programada a ${formatPEN(clampedProg)} para ${row.asistente.nombreCompleto} (${selectedMonth}). Nuevo saldo fin de mes: ${formatPEN(newFinMesCalc)}.`,
        monto: clampedProg,
      });
      showToast(`Quincena programada actualizada a ${formatPEN(clampedProg)}. Saldo fin de mes recalculado.`);
    } catch (err: any) {
      showToast(err?.message || 'No se pudo actualizar la quincena programada.', 'error');
    }
  };

  const handleSaveAdelantoAdicional = async (row: MonthlyPayrollRow, monto: number) => {
    if (!onUpdateLiquidacion || row.esCerradaHistorica) return;
    const clean = round2(Math.max(0, Math.min(monto, row.totalMensual)));
    const newFinMesCalc = round2(Math.max(0, row.totalMensual - clean - row.quincenaProgramada));

    const updated = buildUpdatedLiqFromRow(row, {
      adelantosAdicionales: clean,
      finMesCalculado: newFinMesCalc,
      finMesEstado: computePagoEstado(newFinMesCalc, row.finMesPagado),
    });

    try {
      await onUpdateLiquidacion(updated, {
        action: 'PAGO_PLANILLA',
        details: `Se actualizaron adelantos adicionales a ${formatPEN(clean)} para ${row.asistente.nombreCompleto} (${selectedMonth}).`,
        monto: clean,
      });
      showToast(`Adelantos adicionales actualizados a ${formatPEN(clean)}.`);
    } catch (err: any) {
      showToast(err?.message || 'No se pudieron actualizar los adelantos adicionales.', 'error');
    }
  };

  // Registro administrativo de pago (Quincena o Fin de Mes) evitando duplicados/excesos
  const handleRegisterBlockPayment = async (
    row: MonthlyPayrollRow,
    block: 'quincena' | 'fin_mes',
    amountInput: number,
    dateInput: string
  ) => {
    if (!onUpdateLiquidacion || row.esCerradaHistorica) return;
    const key = draftKey(row.asistente.id);

    const calcAmount = block === 'quincena' ? row.quincenaProgramada : row.finMesCalculado;
    const currentPaid = block === 'quincena' ? row.quincenaPagada : row.finMesPagado;
    const currentEstado = block === 'quincena' ? row.quincenaEstado : row.finMesEstado;
    const cleanAmount = round2(Math.max(0, amountInput));
    const effectiveDate = dateInput || todayStr;

    if (cleanAmount <= 0 && currentPaid === 0) {
      showToast('Ingrese un importe mayor a S/ 0.00 para registrar el pago.', 'error');
      return;
    }

    if (cleanAmount > calcAmount + 0.01) {
      showToast(
        `El monto ingresado (${formatPEN(cleanAmount)}) supera el importe calculado (${formatPEN(calcAmount)}). Ajuste primero el monto programado si corresponde.`,
        'error'
      );
      return;
    }

    if (currentEstado === 'pagado' && round2(currentPaid) === cleanAmount) {
      showToast(
        `El pago de ${block === 'quincena' ? 'quincena' : 'fin de mes'} ya fue registrado por el monto total.`,
        'error'
      );
      return;
    }

    const newEstado = computePagoEstado(calcAmount, cleanAmount);
    const patch: Partial<LiquidacionMensual> =
      block === 'quincena'
        ? {
            quincenaPagada: cleanAmount,
            quincenaEstado: newEstado,
            quincenaFechaPago: effectiveDate,
            montoAdelantoQuincena: cleanAmount,
            fechaPagoAdelanto: effectiveDate,
          }
        : {
            finMesPagado: cleanAmount,
            finMesEstado: newEstado,
            finMesFechaPago: effectiveDate,
            fechaPago: effectiveDate,
          };

    const updated = buildUpdatedLiqFromRow(row, patch);

    try {
      await onUpdateLiquidacion(updated, {
        action: 'PAGO_PLANILLA',
        details: `Registro administrativo de pago (${block === 'quincena' ? 'Quincena' : 'Fin de mes'}) para ${row.asistente.nombreCompleto} (${selectedMonth}): ${formatPEN(cleanAmount)} (${getPagoLabel(newEstado)}) con fecha ${effectiveDate}.`,
        monto: cleanAmount,
      });

      if (block === 'quincena') {
        setQPagoMontoDrafts((p) => {
          const copy = { ...p };
          delete copy[key];
          return copy;
        });
      } else {
        setFPagoMontoDrafts((p) => {
          const copy = { ...p };
          delete copy[key];
          return copy;
        });
      }

      showToast(
        `Pago de ${block === 'quincena' ? 'quincena' : 'fin de mes'} registrado: ${formatPEN(cleanAmount)} (${getPagoLabel(newEstado)}).`
      );
    } catch (err: any) {
      showToast(err?.message || 'No se pudo registrar el pago.', 'error');
    }
  };

  // Control RxH independiente
  const handleSaveRxhBlock = async (
    row: MonthlyPayrollRow,
    block: 'quincena' | 'fin_mes',
    estado: RxhEstado,
    fecha: string,
    numero: string
  ) => {
    if (!onUpdateLiquidacion) return;
    const cleanNum = numero.trim();
    const cleanDate = estado === 'recibido' ? fecha || todayStr : fecha;

    const patch: Partial<LiquidacionMensual> =
      block === 'quincena'
        ? {
            rxhQuincenaEstado: estado,
            rxhQuincenaFecha: cleanDate,
            rxhQuincenaNumero: cleanNum,
            reciboAdelantoEntregado: estado === 'recibido',
          }
        : {
            rxhFinMesEstado: estado,
            rxhFinMesFecha: cleanDate,
            rxhFinMesNumero: cleanNum,
            reciboHonorariosEntregado: estado === 'recibido',
          };

    const updated = buildUpdatedLiqFromRow(row, patch);
    try {
      await onUpdateLiquidacion(updated, {
        action: 'ENTREGA_RHE',
        details: `Control RxH ${block === 'quincena' ? 'Quincena' : 'Fin de mes'} actualizado a "${estado === 'recibido' ? 'Recibido' : 'Pendiente'}"${cleanNum ? ` (N° ${cleanNum})` : ''} para ${row.asistente.nombreCompleto} (${selectedMonth}).`,
        monto: block === 'quincena' ? row.quincenaPagada : row.finMesPagado,
      });
      showToast(
        `Control RxH (${block === 'quincena' ? 'Quincena' : 'Fin de mes'}) guardado como ${
          estado === 'recibido' ? 'Recibido' : 'Pendiente'
        }.`
      );
    } catch (err: any) {
      showToast(err?.message || 'No se pudo guardar el control de RxH.', 'error');
    }
  };

  // Liquidación formal de bonos cerrados
  const executeBonosLiquidation = async () => {
    if (!confirmBonosRow) return;
    const row = confirmBonosRow;
    const ids = row.closedCitas.map((c) => c.id);
    const snapshot: Partial<LiquidacionMensual> = {
      sueldoQuincena1: row.sueldoQ1,
      sueldoQuincena2: row.sueldoQ2,
      tramosAplicados: row.tramos,
      bonosVenta: row.bonosVenta,
      bonosAlquiler: row.bonosAlquiler,
      adelantosAdicionales: row.adelantosAdicionales,
      quincenaProgramada: row.quincenaProgramada,
      quincenaPagada: row.quincenaPagada,
      quincenaEstado: row.quincenaEstado,
      quincenaFechaPago: row.quincenaFechaPago,
      finMesCalculado: row.finMesCalculado,
      finMesPagado: row.finMesPagado,
      finMesEstado: row.finMesEstado,
      finMesFechaPago: row.finMesFechaPago,
      rxhQuincenaEstado: row.rxhQuincenaEstado,
      rxhQuincenaFecha: row.rxhQuincenaFecha,
      rxhQuincenaNumero: row.rxhQuincenaNumero,
      rxhFinMesEstado: row.rxhFinMesEstado,
      rxhFinMesFecha: row.rxhFinMesFecha,
      rxhFinMesNumero: row.rxhFinMesNumero,
    };

    try {
      await onLiquidateAppointments(
        row.asistente.id,
        selectedMonth,
        ids,
        row.sueldoBase,
        row.totalBonos,
        row.quincenaPagada,
        row.rxhQuincenaEstado === 'recibido',
        snapshot
      );
      setConfirmBonosRow(null);
      showToast(
        `Bonos cerrados liquidados para ${row.asistente.nombreCompleto}. Las citas pasaron a estado Liquidado.`
      );
    } catch (err: any) {
      setConfirmBonosRow(null);
      showToast(err?.message || 'No se pudieron liquidar los bonos.', 'error');
    }
  };

  // Descargas de boleta y TXT
  const handleDownloadRowPdf = async (row: MonthlyPayrollRow) => {
    const combinedCitas = [...row.closedCitas, ...row.liquidatedCitas];
    await exportCitasToPDF(combinedCitas, selectedMonth, row.asistente, {
      sueldoBasico: row.sueldoBase,
      totalBonos: row.totalBonos,
      totalPagar: row.finMesCalculado,
      montoAdelantoQuincena: row.quincenaPagada,
      sueldoQ1: row.sueldoQ1,
      sueldoQ2: row.sueldoQ2,
      tramosAplicados: row.tramos,
      bonosVenta: row.bonosVenta,
      bonosAlquiler: row.bonosAlquiler,
      adelantosAdicionales: row.adelantosAdicionales,
      quincenaProgramada: row.quincenaProgramada,
      quincenaPagada: row.quincenaPagada,
      quincenaFechaPago: row.quincenaFechaPago,
      finMesCalculado: row.finMesCalculado,
      finMesPagado: row.finMesPagado,
      finMesFechaPago: row.finMesFechaPago,
      saldoPendiente: row.saldoPendiente,
      rxhQuincena:
        row.rxhQuincenaEstado === 'recibido'
          ? `Recibido${row.rxhQuincenaNumero ? ` (${row.rxhQuincenaNumero})` : ''}`
          : 'Pendiente',
      rxhFinMes:
        row.rxhFinMesEstado === 'recibido'
          ? `Recibido${row.rxhFinMesNumero ? ` (${row.rxhFinMesNumero})` : ''}`
          : 'Pendiente',
    });
  };

  const handleDownloadTxt = (row: MonthlyPayrollRow) => {
    const as = row.asistente;
    const content = `========================================================
HOJA DE PLANILLA ADMINISTRATIVA - OSCAR RUSSO (RUC: 10077932823)
========================================================
FECHA DE EMISIÓN: ${todayStr}
PERIODO MENSUAL:  ${selectedMonth}
--------------------------------------------------------
COLABORADOR:      ${as.nombreCompleto}
DNI:              ${as.dni}
CARGO:            ${as.cargo}
BANCO:            ${as.banco} (${as.tipoCuenta})
NÚMERO DE CUENTA: ${as.numeroCuenta}
CCI:              ${as.cci || 'No registrado'}
--------------------------------------------------------
DETALLE MENSUAL:
Días comerciales computados:  ${row.diasComputados} día(s)
Sueldo Base Calculado:       ${formatPEN(row.sueldoBase)} (Q1: ${formatPEN(row.sueldoQ1)} | Q2: ${formatPEN(row.sueldoQ2)})
Bonos por Venta:             ${formatPEN(row.bonosVenta)}
Bonos por Alquiler:          ${formatPEN(row.bonosAlquiler)}
Adelantos Adicionales:      -${formatPEN(row.adelantosAdicionales)}
Total Mensual:               ${formatPEN(row.totalMensual)}
--------------------------------------------------------
TRAMOS APLICADOS:
${row.tramos.length > 0 ? row.tramos.map((t) => `- ${t.quincena === 1 ? '1ra Q' : '2da Q'} | Días ${t.desdeDia}..${t.hastaDia} (${t.dias} d.) | RMV ${formatPEN(t.rmv)} -> ${formatPEN(t.monto)}`).join('\n') : '- Sin días computados en el periodo'}
--------------------------------------------------------
QUINCENA:   Calc ${formatPEN(row.quincenaProgramada)} | Pagado ${formatPEN(row.quincenaPagada)} (${getPagoLabel(row.quincenaEstado)})
FIN DE MES: Calc ${formatPEN(row.finMesCalculado)} | Pagado ${formatPEN(row.finMesPagado)} (${getPagoLabel(row.finMesEstado)})
SALDO PENDIENTE TOTAL:       ${formatPEN(row.saldoPendiente)}
========================================================
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `planilla_${as.nombreCompleto.replace(/\s+/g, '_')}_${selectedMonth}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPastPdf = async (liq: LiquidacionMensual) => {
    const as = asistentes.find((a) => a.id === liq.asistenteId) || {
      id: liq.asistenteId,
      nombreCompleto: liq.asistenteNombre,
      dni: '--',
      celular: '--',
      correo: '--',
      banco: liq.banco,
      tipoCuenta: '--',
      numeroCuenta: liq.numeroCuenta,
      cci: liq.cci,
      fechaIngreso: '',
      cargo: 'Colaborador',
      sueldoBasico: liq.sueldoBasico,
      activo: true,
    };
    const liquidatedCitas = citas.filter(
      (c) =>
        liq.citasLiquidadasIds?.includes(c.id) ||
        (c.asistenteId === liq.asistenteId && c.fechaCierre?.startsWith(liq.mes))
    );

    const row = buildMonthlyPayrollRow(as, liq.mes, citas, config, liq);

    await exportCitasToPDF(liquidatedCitas, liq.mes, as, {
      sueldoBasico: liq.sueldoBasico,
      totalBonos: liq.totalBonos,
      totalPagar: liq.montoTotal,
      montoAdelantoQuincena: liq.montoAdelantoQuincena,
      sueldoQ1: row.sueldoQ1,
      sueldoQ2: row.sueldoQ2,
      tramosAplicados: row.tramos,
      bonosVenta: row.bonosVenta,
      bonosAlquiler: row.bonosAlquiler,
      adelantosAdicionales: row.adelantosAdicionales,
      quincenaProgramada: row.quincenaProgramada,
      quincenaPagada: row.quincenaPagada,
      quincenaFechaPago: row.quincenaFechaPago,
      finMesCalculado: row.finMesCalculado,
      finMesPagado: row.finMesPagado,
      finMesFechaPago: row.finMesFechaPago,
      saldoPendiente: row.saldoPendiente,
      rxhQuincena: row.rxhQuincenaEstado === 'recibido' ? 'Recibido' : 'Pendiente',
      rxhFinMes: row.rxhFinMesEstado === 'recibido' ? 'Recibido' : 'Pendiente',
    });
  };

  // Años disponibles para filtro de historial (solo asistentes activos)
  const availableYears = useMemo(() => {
    const years = new Set<string>([todayStr.slice(0, 4)]);
    activeLiquidaciones.forEach((l) => {
      if (l.mes && l.mes.length >= 4) years.add(l.mes.slice(0, 4));
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [activeLiquidaciones, todayStr]);

  // Historial filtrado (6 criterios, solo asistentes activos)
  const filteredHistory = useMemo(() => {
    return [...activeLiquidaciones]
      .sort((a, b) => b.mes.localeCompare(a.mes))
      .filter((liq) => {
        if (histFilterAsistente !== 'TODOS' && liq.asistenteId !== histFilterAsistente) return false;
        if (histFilterAnio !== 'TODOS' && !liq.mes.startsWith(histFilterAnio)) return false;
        if (histFilterMes !== 'TODOS' && liq.mes.slice(5, 7) !== histFilterMes) return false;

        const qProg = liq.quincenaProgramada ?? round2(liq.montoAdelantoQuincena || 0);
        const qPag = liq.quincenaPagada ?? round2(liq.montoAdelantoQuincena || 0);
        const qEst: PagoBloqueEstado = liq.quincenaEstado || computePagoEstado(qProg, qPag);

        const fCalc = liq.finMesCalculado ?? round2(liq.montoTotal);
        const fPag =
          liq.finMesPagado ?? (liq.estado === 'PAGADO' ? round2(liq.montoTotal) : 0);
        const fEst: PagoBloqueEstado = liq.finMesEstado || computePagoEstado(fCalc, fPag);

        const rxhQEst: RxhEstado =
          liq.rxhQuincenaEstado || (liq.reciboAdelantoEntregado ? 'recibido' : 'pendiente');
        const rxhFEst: RxhEstado =
          liq.rxhFinMesEstado || (liq.reciboHonorariosEntregado ? 'recibido' : 'pendiente');

        if (histFilterBloque === 'QUINCENA' && qProg <= 0 && qPag <= 0) return false;
        if (histFilterBloque === 'FIN_MES' && fCalc <= 0 && fPag <= 0) return false;

        if (histFilterPagoEstado !== 'TODOS') {
          if (histFilterBloque === 'QUINCENA' && qEst !== histFilterPagoEstado) return false;
          if (histFilterBloque === 'FIN_MES' && fEst !== histFilterPagoEstado) return false;
          if (
            histFilterBloque === 'TODOS' &&
            qEst !== histFilterPagoEstado &&
            fEst !== histFilterPagoEstado
          ) {
            return false;
          }
        }

        if (histFilterRxhEstado !== 'TODOS') {
          if (histFilterBloque === 'QUINCENA' && rxhQEst !== histFilterRxhEstado) return false;
          if (histFilterBloque === 'FIN_MES' && rxhFEst !== histFilterRxhEstado) return false;
          if (
            histFilterBloque === 'TODOS' &&
            rxhQEst !== histFilterRxhEstado &&
            rxhFEst !== histFilterRxhEstado
          ) {
            return false;
          }
        }

        return true;
      });
  }, [
    activeLiquidaciones,
    histFilterAsistente,
    histFilterMes,
    histFilterAnio,
    histFilterBloque,
    histFilterPagoEstado,
    histFilterRxhEstado,
  ]);

  const hasHistoryFilters =
    histFilterAsistente !== 'TODOS' ||
    histFilterMes !== 'TODOS' ||
    histFilterAnio !== 'TODOS' ||
    histFilterBloque !== 'TODOS' ||
    histFilterPagoEstado !== 'TODOS' ||
    histFilterRxhEstado !== 'TODOS';

  const clearHistoryFilters = () => {
    setHistFilterAsistente('TODOS');
    setHistFilterMes('TODOS');
    setHistFilterAnio('TODOS');
    setHistFilterBloque('TODOS');
    setHistFilterPagoEstado('TODOS');
    setHistFilterRxhEstado('TODOS');
  };

  // Edición de fila histórica
  const startEditing = (liq: LiquidacionMensual) => {
    setEditingLiqId(liq.id);
    setEditSueldo(liq.sueldoBasico);
    setEditBonos(liq.totalBonos);
    setEditAdelanto(liq.montoAdelantoQuincena || 0);
    setEditBanco(liq.banco || '');
    setEditCuenta(liq.numeroCuenta || '');
    setEditCci(liq.cci || '');
  };

  const saveEditing = async (liq: LiquidacionMensual) => {
    if (!onUpdateLiquidacion) return;
    const totalNet = round2(editSueldo + editBonos - editAdelanto);
    try {
      await onUpdateLiquidacion({
        ...liq,
        sueldoBasico: editSueldo,
        totalBonos: editBonos,
        montoAdelantoQuincena: editAdelanto,
        montoTotal: totalNet,
        banco: editBanco,
        numeroCuenta: editCuenta,
        cci: editCci,
      });
      setEditingLiqId(null);
      showToast('Registro actualizado en el historial.');
    } catch (err: any) {
      showToast(err?.message || 'No se pudo actualizar el registro histórico.', 'error');
    }
  };

  const confirmDelete = async (liqId: string) => {
    if (onDeleteLiquidacion) {
      try {
        await onDeleteLiquidacion(liqId);
        showToast('Registro eliminado del historial y citas revertidas a Cerrado.');
      } catch (err: any) {
        showToast(err?.message || 'No se pudo eliminar el registro.', 'error');
      }
    }
    setConfirmDeleteId(null);
  };

  const previewRow = payrollRows.find((r) => r.asistente.id === previewRowId) || null;

  return (
    <div className="space-y-6 animate-fade-in" id="reportes_liquidacion_root">
      {/* Cabecera y selector de periodo */}
      <div
        className="bg-[#111A2E] p-5 rounded-2xl border border-[#1E2D4A] flex flex-col md:flex-row md:items-center justify-between gap-4"
        id="payroll_filters"
      >
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-sky-400" />
            Planilla dinámica, pagos y recibos por honorarios (Básico + bonos)
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Exclusiva para modalidad Básico + bonos. Cálculo proporcional automático sobre mes comercial de 30 días, control independiente de quincena y fin de mes y seguimiento de RxH.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg px-3 py-2">
            <Calendar className="w-4 h-4 text-sky-400" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="text-sm bg-transparent focus:outline-none text-white font-bold tabular-nums"
            />
          </div>

          <select
            value={selectedAsistenteId}
            onChange={(e) => setSelectedAsistenteId(e.target.value)}
            className="py-2.5 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
          >
            <option value="TODOS">Todos los colaboradores</option>
            {relevantAsistentes.map((as) => (
              <option key={as.id} value={as.id}>
                {as.nombreCompleto}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => exportPlanillaConsolidadaToExcel(payrollRows, selectedMonth, config)}
            disabled={payrollRows.length === 0}
            className="px-3.5 py-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            id="planilla_export_excel_btn"
          >
            <Download className="w-4 h-4" />
            Exportar Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer print:hidden"
            title="Imprimir resumen de planilla"
          >
            <Printer className="w-4 h-4 text-sky-400" />
            Imprimir
          </button>
        </div>
      </div>

      {/* Resumen de planilla del periodo (8 indicadores clave) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Total remuneraciones</span>
          <span className="text-lg font-bold text-white tabular-nums mt-1 block">
            {formatPEN(periodSummary.totalRemuneraciones)}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Total bonos del periodo</span>
          <span className="text-lg font-bold text-emerald-400 tabular-nums mt-1 block">
            {formatPEN(periodSummary.totalBonos)}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">A pagar en quincena</span>
          <span className="text-lg font-bold text-sky-300 tabular-nums mt-1 block">
            {formatPEN(periodSummary.totalQuincena)}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">A pagar a fin de mes</span>
          <span className="text-lg font-bold text-sky-300 tabular-nums mt-1 block">
            {formatPEN(periodSummary.totalFinMes)}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Total pagado acumulado</span>
          <span className="text-lg font-bold text-emerald-400 tabular-nums mt-1 block">
            {formatPEN(periodSummary.totalPagado)}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Saldo pendiente</span>
          <span
            className={`text-lg font-bold tabular-nums mt-1 block ${
              periodSummary.saldoPendiente > 0 ? 'text-amber-300' : 'text-slate-200'
            }`}
          >
            {formatPEN(periodSummary.saldoPendiente)}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Pagos pendientes</span>
          <span className="text-lg font-bold text-amber-300 tabular-nums mt-1 block">
            {periodSummary.pagosPendientesCount} bloque(s)
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">RxH pendientes</span>
          <span
            className={`text-lg font-bold tabular-nums mt-1 block ${
              periodSummary.rxhPendientesCount > 0 ? 'text-amber-300' : 'text-emerald-400'
            }`}
          >
            {periodSummary.rxhPendientesCount} recibo(s)
          </span>
        </div>
      </div>

      {/* Panel de Control de Honorarios, Bonos USD/PEN y Tipo de Cambio Google Finance */}
      <ProspectionBonusesPanel
        bonos={activeBonosProspeccion}
        tiposCambio={tiposCambio}
        asistentes={relevantAsistentes}
        liquidaciones={activeLiquidaciones}
        liquidacionesComerciales={activeLiquidacionesComerciales}
        config={config}
        selectedMonth={selectedMonth}
        cloudOnline={cloudOnline}
        onSyncBonos={onSyncBonosProspeccion}
        onUpdateHonorarios={onUpdateBonoHonorarios}
        onIncludeInLiquidacion={onIncludeBonoInLiquidacion}
        onPayBono={onPayBonoProspeccion}
        onAnnulBono={onAnnulBonoProspeccion}
        onNotify={showToast}
      />

      {/* Fichas detalladas por colaborador */}
      <div className="space-y-5" id="payroll_table_card">
        {payrollRows.length === 0 ? (
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] p-10 text-center text-slate-400 space-y-2">
            <Users className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-sm font-bold text-slate-200">
              No hay colaboradores activos o registros para este periodo.
            </p>
          </div>
        ) : (
          payrollRows.map((row) => {
            const key = draftKey(row.asistente.id);
            const showTramos =
              expandedTramos[row.asistente.id] ??
              (row.prorrateadoPorIngreso || row.huboVariacionEnMes);

            const qProgVal =
              quincenaProgDrafts[key] !== undefined
                ? quincenaProgDrafts[key]
                : String(row.quincenaProgramada);
            const adelantoVal =
              adelantosDrafts[key] !== undefined
                ? adelantosDrafts[key]
                : String(row.adelantosAdicionales);

            const qPayAmountVal =
              qPagoMontoDrafts[key] !== undefined
                ? qPagoMontoDrafts[key]
                : String(row.quincenaPagada > 0 ? row.quincenaPagada : row.quincenaProgramada);
            const qPayDateVal = qPagoFechaDrafts[key] ?? (row.quincenaFechaPago || todayStr);

            const fPayAmountVal =
              fPagoMontoDrafts[key] !== undefined
                ? fPagoMontoDrafts[key]
                : String(row.finMesPagado > 0 ? row.finMesPagado : row.finMesCalculado);
            const fPayDateVal = fPagoFechaDrafts[key] ?? (row.finMesFechaPago || todayStr);

            const rxhQEst = rxhQEstadoDrafts[key] ?? row.rxhQuincenaEstado;
            const rxhQFecha = rxhQFechaDrafts[key] ?? row.rxhQuincenaFecha;
            const rxhQNum = rxhQNumDrafts[key] ?? row.rxhQuincenaNumero;

            const rxhFEst = rxhFEstadoDrafts[key] ?? row.rxhFinMesEstado;
            const rxhFFecha = rxhFFechaDrafts[key] ?? row.rxhFinMesFecha;
            const rxhFNum = rxhFNumDrafts[key] ?? row.rxhFinMesNumero;

            const alertRxhQ = (row.quincenaPagada > 0 || row.quincenaEstado !== 'pendiente') && row.rxhQuincenaEstado === 'pendiente';
            const alertRxhF = (row.finMesPagado > 0 || row.finMesEstado !== 'pendiente') && row.rxhFinMesEstado === 'pendiente';

            const revEstado =
              row.saldoPendiente <= 0 && row.totalPagado > 0
                ? 'PAGADA'
                : row.existingLiq?.estadoRevision || 'PENDIENTE_REVISION';
            const ajustesList = row.existingLiq?.ajustesAutorizados || [];
            const ajustesTotal = round2(ajustesList.reduce((s, a) => s + Number(a.monto || 0), 0));

            // Detección de cambios posteriores al pago en citas ya liquidadas (sin alterar pagos previos)
            const citasLookup = allCitas || citas;
            const driftedCitas = (row.existingLiq?.citasLiquidadasIds || [])
              .map((cid) => citasLookup.find((c) => c.id === cid))
              .filter(
                (c): c is Cita =>
                  Boolean(c) &&
                  (c!.eliminado === true ||
                    (c!.estadoCierre !== EstadoCierre.LIQUIDADO &&
                      c!.estadoCierre !== EstadoCierre.CERRADO))
              );

            return (
              <div
                key={row.asistente.id}
                id={`payroll_item_${row.asistente.id}`}
                className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden shadow-lg"
              >
                {/* Cabecera del colaborador */}
                <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">
                        {row.asistente.nombreCompleto}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold border ${
                          revEstado === 'PAGADA'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : revEstado === 'VALIDADA'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        {revEstado === 'PAGADA'
                          ? 'Liquidación pagada'
                          : revEstado === 'VALIDADA'
                          ? 'Validada'
                          : 'Pendiente de revisión'}
                      </span>
                      {row.esCerradaHistorica && (
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-500/15 text-blue-300 border border-blue-500/35">
                          Liquidación histórica cerrada
                        </span>
                      )}
                      {row.esPersonalizado && (
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                          Sueldo base personalizado
                        </span>
                      )}
                      {row.prorrateadoPorIngreso && (
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/35 tabular-nums">
                          Prorrateo por ingreso ({row.diasComputados} d.)
                        </span>
                      )}
                      {row.huboVariacionEnMes && (
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                          Variación de RMV en el mes
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      DNI: {row.asistente.dni} · {row.asistente.cargo} · Ingreso:{' '}
                      {formatToDDMMYYYY(row.asistente.fechaIngreso)}
                      {row.existingLiq?.validadoPor && (
                        <>
                          {' · '}
                          <span className="text-sky-300">
                            Validada por {row.existingLiq.validadoPor}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="text-left lg:text-right text-xs text-slate-300 tabular-nums">
                    <span className="font-bold text-white">
                      {row.asistente.banco} ({row.asistente.tipoCuenta})
                    </span>{' '}
                    · Cuenta: {maskSensitiveNumber(row.asistente.numeroCuenta)}
                  </div>
                </div>

                <div className="p-5 space-y-5">
                  {driftedCitas.length > 0 && (
                    <div className="p-3.5 bg-amber-950/35 border border-amber-500/45 rounded-xl flex items-start gap-2.5 text-xs text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-amber-300">
                          Alerta de revisión posterior al pago ({driftedCitas.length} registro{driftedCitas.length === 1 ? '' : 's'})
                        </p>
                        <p className="mt-0.5 text-amber-100/90">
                          Se detectó que {driftedCitas.map((c) => `${c.clienteNombre || c.clienteCelular} (${c.eliminado ? 'en papelera' : 'estado revertido'})`).join(', ')} cambió de estado después de haberse liquidado. El pago histórico no ha sido alterado; evalúe si corresponde registrar un ajuste autorizado.
                        </p>
                      </div>
                    </div>
                  )}
                  {/* Bloque A: Desglose de remuneración y bonos */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 bg-[#0B1120] p-4 rounded-xl border border-[#1E2D4A]">
                    <div>
                      <span className="text-xs text-slate-400 block">Sueldo base</span>
                      <span className="text-sm font-bold text-white tabular-nums">
                        {formatPEN(row.sueldoBase)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Prop. 1ra quincena</span>
                      <span className="text-sm font-bold text-slate-200 tabular-nums">
                        {formatPEN(row.sueldoQ1)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Prop. 2da quincena</span>
                      <span className="text-sm font-bold text-slate-200 tabular-nums">
                        {formatPEN(row.sueldoQ2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Bonos venta</span>
                      <span className="text-sm font-bold text-emerald-400 tabular-nums">
                        {formatPEN(row.bonosVenta)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Bonos alquiler</span>
                      <span className="text-sm font-bold text-emerald-400 tabular-nums">
                        {formatPEN(row.bonosAlquiler)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Total mensual</span>
                      <span className="text-sm font-bold text-sky-300 tabular-nums">
                        {formatPEN(row.totalMensual)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Total pagado</span>
                      <span className="text-sm font-bold text-emerald-400 tabular-nums">
                        {formatPEN(row.totalPagado)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Saldo pendiente</span>
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          row.saldoPendiente > 0 ? 'text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        {formatPEN(row.saldoPendiente)}
                      </span>
                    </div>
                  </div>

                  {/* Detalle de tramos de vigencia RMV + Ajuste de quincena y adelantos */}
                  <div className="flex flex-col lg:flex-row gap-4">
                    <div className="flex-1 bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4 space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTramos((p) => ({
                            ...p,
                            [row.asistente.id]: !showTramos,
                          }))
                        }
                        className="w-full flex items-center justify-between text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        <span className="tabular-nums">
                          Detalle del cálculo por tramos de vigencia ({row.tramos.length} tramo
                          {row.tramos.length === 1 ? '' : 's'} · {row.diasComputados} d.)
                        </span>
                        {showTramos ? (
                          <ChevronUp className="w-4 h-4 text-sky-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-sky-400" />
                        )}
                      </button>

                      {showTramos && (
                        <div className="space-y-2 pt-2 border-t border-[#1E2D4A]">
                          {row.tramos.length === 0 ? (
                            <p className="text-xs text-slate-400 py-1">
                              Sin días computados en este periodo.
                            </p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs text-left">
                                <thead>
                                  <tr className="text-slate-400 border-b border-[#1E2D4A]">
                                    <th className="py-1.5 pr-2">Bloque</th>
                                    <th className="py-1.5 pr-2">Días</th>
                                    <th className="py-1.5 pr-2">RMV aplicada</th>
                                    <th className="py-1.5 pr-2">Vigencia</th>
                                    <th className="py-1.5 text-right">Subtotal</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1E2D4A]/60 text-slate-200 tabular-nums">
                                  {row.tramos.map((t, idx) => (
                                    <tr key={idx}>
                                      <td className="py-1.5 pr-2">
                                        {t.quincena === 1 ? '1ra quincena' : '2da quincena'}
                                      </td>
                                      <td className="py-1.5 pr-2">
                                        Del {t.desdeDia} al {t.hastaDia} ({t.dias} d.)
                                      </td>
                                      <td className="py-1.5 pr-2">{formatPEN(t.rmv)}</td>
                                      <td className="py-1.5 pr-2 text-slate-400">
                                        {formatToDDMMYYYY(t.fechaVigencia)}
                                      </td>
                                      <td className="py-1.5 text-right font-bold text-white">
                                        {formatPEN(t.monto)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          {row.notaProrrateo && (
                            <p className="text-xs text-sky-300">{row.notaProrrateo}</p>
                          )}
                          {row.notaDia31 && (
                            <p className="text-xs text-amber-300">{row.notaDia31}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {!row.esCerradaHistorica && (
                      <div className="flex-1 bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-bold text-slate-300 block mb-1">
                            Quincena programada (S/)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={qProgVal}
                              onChange={(e) =>
                                setQuincenaProgDrafts((p) => ({ ...p, [key]: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveQuincenaProgramada(row, parseFloat(qProgVal) || 0)
                              }
                              className="px-2.5 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 text-xs font-bold rounded-lg cursor-pointer shrink-0"
                              title="Aplicar monto programado y recalcular fin de mes"
                            >
                              Ajustar
                            </button>
                          </div>
                          {Math.abs(row.quincenaProgramada - row.sueldoQ1) > 0.01 && (
                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-300 tabular-nums">
                              <span>Calculado Q1: {formatPEN(row.sueldoQ1)}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuincenaProgDrafts((p) => ({
                                    ...p,
                                    [key]: String(row.sueldoQ1),
                                  }));
                                  handleSaveQuincenaProgramada(row, row.sueldoQ1);
                                }}
                                className="text-sky-300 hover:text-sky-200 underline font-bold cursor-pointer"
                              >
                                Usar calculado
                              </button>
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="text-xs font-bold text-slate-300 block mb-1">
                            Adelantos adicionales (S/)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={adelantoVal}
                              onChange={(e) =>
                                setAdelantosDrafts((p) => ({ ...p, [key]: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveAdelantoAdicional(row, parseFloat(adelantoVal) || 0)
                              }
                              className="px-2.5 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 text-xs font-bold rounded-lg cursor-pointer shrink-0"
                            >
                              Guardar
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Bloque B: Dos bloques independientes de Pago (Quincena y Fin de Mes) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Pago de Quincena */}
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2">
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          <Banknote className="w-4 h-4 text-sky-400" />
                          Pago de quincena
                        </h4>
                        <span
                          className={`px-2.5 py-0.5 rounded text-xs font-bold ${getPagoBadgeClass(
                            row.quincenaEstado
                          )}`}
                        >
                          {getPagoLabel(row.quincenaEstado)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block">Importe calculado</span>
                          <span className="text-sm font-bold text-white tabular-nums">
                            {formatPEN(row.quincenaProgramada)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Saldo pendiente del bloque</span>
                          <span className="text-sm font-bold text-amber-300 tabular-nums">
                            {formatPEN(row.quincenaSaldo)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-xs text-slate-300 block mb-1">
                            Importe pagado (S/)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={row.esCerradaHistorica}
                            value={qPayAmountVal}
                            onChange={(e) =>
                              setQPagoMontoDrafts((p) => ({ ...p, [key]: e.target.value }))
                            }
                            className="w-full px-2.5 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-300 block mb-1">
                            Fecha efectiva de pago
                          </label>
                          <input
                            type="date"
                            disabled={row.esCerradaHistorica}
                            value={qPayDateVal}
                            onChange={(e) =>
                              setQPagoFechaDrafts((p) => ({ ...p, [key]: e.target.value }))
                            }
                            className="w-full px-2.5 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {!row.esCerradaHistorica && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-400">
                            Control administrativo interno
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRegisterBlockPayment(
                                row,
                                'quincena',
                                parseFloat(qPayAmountVal) || 0,
                                qPayDateVal
                              )
                            }
                            className="px-3.5 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
                          >
                            Registrar pago
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Pago de Fin de Mes */}
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2">
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          <Banknote className="w-4 h-4 text-emerald-400" />
                          Pago de fin de mes
                        </h4>
                        <span
                          className={`px-2.5 py-0.5 rounded text-xs font-bold ${getPagoBadgeClass(
                            row.finMesEstado
                          )}`}
                        >
                          {getPagoLabel(row.finMesEstado)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block">Importe calculado</span>
                          <span className="text-sm font-bold text-white tabular-nums">
                            {formatPEN(row.finMesCalculado)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Saldo pendiente del bloque</span>
                          <span className="text-sm font-bold text-amber-300 tabular-nums">
                            {formatPEN(row.finMesSaldo)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-xs text-slate-300 block mb-1">
                            Importe pagado (S/)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={row.esCerradaHistorica}
                            value={fPayAmountVal}
                            onChange={(e) =>
                              setFPagoMontoDrafts((p) => ({ ...p, [key]: e.target.value }))
                            }
                            className="w-full px-2.5 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-300 block mb-1">
                            Fecha efectiva de pago
                          </label>
                          <input
                            type="date"
                            disabled={row.esCerradaHistorica}
                            value={fPayDateVal}
                            onChange={(e) =>
                              setFPagoFechaDrafts((p) => ({ ...p, [key]: e.target.value }))
                            }
                            className="w-full px-2.5 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {!row.esCerradaHistorica && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-400">
                            Control administrativo interno
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRegisterBlockPayment(
                                row,
                                'fin_mes',
                                parseFloat(fPayAmountVal) || 0,
                                fPayDateVal
                              )
                            }
                            className="px-3.5 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
                          >
                            Registrar pago
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bloque C: Control independiente de RxH (Quincena y Fin de Mes) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* RxH Quincena */}
                    <div
                      className={`p-4 rounded-xl border space-y-3 ${
                        alertRxhQ
                          ? 'bg-amber-950/20 border-amber-500/40'
                          : 'bg-[#0B1120] border-[#1E2D4A]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Receipt className="w-4 h-4 text-sky-400" />
                          Recibo por Honorarios — Quincena
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold ${getRxhBadgeClass(
                            row.rxhQuincenaEstado
                          )}`}
                        >
                          {row.rxhQuincenaEstado === 'recibido' ? 'Recibido' : 'Pendiente'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={rxhQEst}
                          onChange={(e) =>
                            setRxhQEstadoDrafts((p) => ({
                              ...p,
                              [key]: e.target.value as RxhEstado,
                            }))
                          }
                          className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        >
                          <option value="pendiente">Pendiente</option>
                          <option value="recibido">Recibido</option>
                        </select>
                        <input
                          type="date"
                          value={rxhQFecha}
                          onChange={(e) =>
                            setRxhQFechaDrafts((p) => ({ ...p, [key]: e.target.value }))
                          }
                          className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          title="Fecha de recepción"
                        />
                        <input
                          type="text"
                          value={rxhQNum}
                          onChange={(e) =>
                            setRxhQNumDrafts((p) => ({ ...p, [key]: e.target.value }))
                          }
                          placeholder="N° RxH (E001-...)"
                          className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {alertRxhQ ? (
                          <span className="text-xs text-amber-300 font-bold">
                            Pago registrado con RxH pendiente de entrega.
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Control tributario independiente</span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveRxhBlock(row, 'quincena', rxhQEst, rxhQFecha, rxhQNum)
                          }
                          className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 text-xs font-bold rounded-lg cursor-pointer shrink-0"
                        >
                          Guardar RxH
                        </button>
                      </div>
                    </div>

                    {/* RxH Fin de Mes */}
                    <div
                      className={`p-4 rounded-xl border space-y-3 ${
                        alertRxhF
                          ? 'bg-amber-950/20 border-amber-500/40'
                          : 'bg-[#0B1120] border-[#1E2D4A]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Receipt className="w-4 h-4 text-emerald-400" />
                          Recibo por Honorarios — Fin de mes
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold ${getRxhBadgeClass(
                            row.rxhFinMesEstado
                          )}`}
                        >
                          {row.rxhFinMesEstado === 'recibido' ? 'Recibido' : 'Pendiente'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={rxhFEst}
                          onChange={(e) =>
                            setRxhFEstadoDrafts((p) => ({
                              ...p,
                              [key]: e.target.value as RxhEstado,
                            }))
                          }
                          className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        >
                          <option value="pendiente">Pendiente</option>
                          <option value="recibido">Recibido</option>
                        </select>
                        <input
                          type="date"
                          value={rxhFFecha}
                          onChange={(e) =>
                            setRxhFFechaDrafts((p) => ({ ...p, [key]: e.target.value }))
                          }
                          className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                          title="Fecha de recepción"
                        />
                        <input
                          type="text"
                          value={rxhFNum}
                          onChange={(e) =>
                            setRxhFNumDrafts((p) => ({ ...p, [key]: e.target.value }))
                          }
                          placeholder="N° RxH (E001-...)"
                          className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {alertRxhF ? (
                          <span className="text-xs text-amber-300 font-bold">
                            Pago registrado con RxH pendiente de entrega.
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Control tributario independiente</span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveRxhBlock(row, 'fin_mes', rxhFEst, rxhFFecha, rxhFNum)
                          }
                          className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 text-xs font-bold rounded-lg cursor-pointer shrink-0"
                        >
                          Guardar RxH
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Ajustes autorizados auditados (si existen) */}
                  {ajustesList.length > 0 && (
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-200">
                          Ajustes autorizados registrados ({ajustesList.length})
                        </span>
                        <span
                          className={`font-bold tabular-nums ${
                            ajustesTotal >= 0 ? 'text-emerald-400' : 'text-rose-300'
                          }`}
                        >
                          Neto ajustes: {ajustesTotal >= 0 ? '+' : ''}
                          {formatPEN(ajustesTotal)}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {ajustesList.map((aj) => (
                          <div
                            key={aj.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-[#1E2D4A]/60 pt-1"
                          >
                            <span>
                              {new Date(aj.fecha).toLocaleDateString('es-PE')} ·{' '}
                              <strong className="text-white">{aj.motivo}</strong> ({aj.usuario})
                            </span>
                            <span
                              className={`font-bold tabular-nums ${
                                aj.monto >= 0 ? 'text-emerald-400' : 'text-rose-300'
                              }`}
                            >
                              {aj.monto >= 0 ? '+' : ''}
                              {formatPEN(aj.monto)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Barra inferior de acciones del colaborador */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E2D4A]">
                    <div className="text-xs text-slate-400">
                      Citas del periodo:{' '}
                      <strong className="text-amber-300">{row.closedCitas.length} cerrada(s) por liquidar</strong> ·{' '}
                      <strong className="text-emerald-400">{row.liquidatedCitas.length} liquidada(s)</strong>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {revEstado === 'PENDIENTE_REVISION' && (
                        <button
                          type="button"
                          onClick={() => handleValidateLiquidacion(row)}
                          className="px-3 py-2 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Validar liquidación
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAjusteRow(row);
                          setAjusteMonto('');
                          setAjusteMotivo('');
                          setAjusteError('');
                        }}
                        className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                      >
                        <PlusCircle className="w-3.5 h-3.5 text-sky-400" />
                        Ajuste autorizado
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPreviewRowId(previewRowId === row.asistente.id ? null : row.asistente.id)
                        }
                        className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-sky-400" />
                        {previewRowId === row.asistente.id ? 'Ocultar vista previa' : 'Ver boleta'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadRowPdf(row)}
                        className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 text-amber-400" />
                        PDF
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadTxt(row)}
                        className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        TXT
                      </button>

                      {row.closedCitas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setConfirmBonosRow(row)}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Liquidar {row.closedCitas.length} bono(s) ({formatPEN(row.bonosPendientes)})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Vista previa expandible de boleta */}
                  {previewRow && previewRow.asistente.id === row.asistente.id && (
                    <div className="bg-[#0B1120] border border-sky-500/30 rounded-xl p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-3">
                        <div>
                          <h4 className="text-sm font-bold text-white">
                            Vista previa de boleta — {selectedMonth}
                          </h4>
                          <p className="text-xs text-slate-400">
                            {config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'} (RUC{' '}
                            {config.rucEmpresa || '10077932823'})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadRowPdf(row)}
                          className="px-3 py-1.5 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Descargar PDF
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Sueldo base (Q1 + Q2):</span>
                            <span className="font-bold text-white tabular-nums">
                              {formatPEN(row.sueldoBase)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Bonos venta + alquiler:</span>
                            <span className="font-bold text-emerald-400 tabular-nums">
                              {formatPEN(row.totalBonos)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Adelantos adicionales:</span>
                            <span className="font-bold text-amber-300 tabular-nums">
                              -{formatPEN(row.adelantosAdicionales)}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1.5 border-t border-[#1E2D4A]">
                            <span className="font-bold text-white">Total mensual:</span>
                            <span className="font-bold text-sky-300 tabular-nums">
                              {formatPEN(row.totalMensual)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Quincena pagada:</span>
                            <span className="font-bold text-white tabular-nums">
                              {formatPEN(row.quincenaPagada)} / {formatPEN(row.quincenaProgramada)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Fin de mes pagado:</span>
                            <span className="font-bold text-white tabular-nums">
                              {formatPEN(row.finMesPagado)} / {formatPEN(row.finMesCalculado)}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1.5 border-t border-[#1E2D4A]">
                            <span className="font-bold text-white">Saldo pendiente total:</span>
                            <span className="font-bold text-amber-300 tabular-nums">
                              {formatPEN(row.saldoPendiente)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* HISTORIAL PERMANENTE DE PAGOS Y CONTROL DE RXH (6 FILTROS) */}
      <div
        className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-lg overflow-hidden"
        id="past_liquidations_card"
      >
        <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap justify-between items-center gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-sky-400" />
              Historial permanente de pagos y RxH
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Registro consolidado de planillas históricas y actuales. Los periodos cerrados históricos conservan sus montos originales.
            </p>
          </div>
          <span className="text-xs bg-[#16223B] text-slate-200 px-3 py-1 rounded-lg border border-[#2A3B5C] tabular-nums">
            Mostrando {filteredHistory.length} de {activeLiquidaciones.length}
          </span>
        </div>

        <div className="p-5 space-y-4">
          {/* 6 Filtros */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A]">
            <select
              value={histFilterAsistente}
              onChange={(e) => setHistFilterAsistente(e.target.value)}
              className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
            >
              <option value="TODOS">Todos los colaboradores</option>
              {relevantAsistentes.map((as) => (
                <option key={as.id} value={as.id}>
                  {as.nombreCompleto}
                </option>
              ))}
            </select>

            <select
              value={histFilterMes}
              onChange={(e) => setHistFilterMes(e.target.value)}
              className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
            >
              <option value="TODOS">Todos los meses</option>
              <option value="01">Enero</option>
              <option value="02">Febrero</option>
              <option value="03">Marzo</option>
              <option value="04">Abril</option>
              <option value="05">Mayo</option>
              <option value="06">Junio</option>
              <option value="07">Julio</option>
              <option value="08">Agosto</option>
              <option value="09">Septiembre</option>
              <option value="10">Octubre</option>
              <option value="11">Noviembre</option>
              <option value="12">Diciembre</option>
            </select>

            <select
              value={histFilterAnio}
              onChange={(e) => setHistFilterAnio(e.target.value)}
              className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
            >
              <option value="TODOS">Todos los años</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={histFilterBloque}
              onChange={(e) =>
                setHistFilterBloque(e.target.value as 'TODOS' | 'QUINCENA' | 'FIN_MES')
              }
              className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
            >
              <option value="TODOS">Todos los bloques</option>
              <option value="QUINCENA">Quincena</option>
              <option value="FIN_MES">Fin de mes</option>
            </select>

            <select
              value={histFilterPagoEstado}
              onChange={(e) =>
                setHistFilterPagoEstado(e.target.value as 'TODOS' | PagoBloqueEstado)
              }
              className="px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
            >
              <option value="TODOS">Todos los estados de pago</option>
              <option value="pendiente">Pendiente</option>
              <option value="parcial">Parcial</option>
              <option value="pagado">Pagado</option>
            </select>

            <div className="flex items-center gap-1.5">
              <select
                value={histFilterRxhEstado}
                onChange={(e) => setHistFilterRxhEstado(e.target.value as 'TODOS' | RxhEstado)}
                className="flex-1 px-2.5 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
              >
                <option value="TODOS">Todos RxH</option>
                <option value="pendiente">RxH pendiente</option>
                <option value="recibido">RxH recibido</option>
              </select>

              {hasHistoryFilters && (
                <button
                  type="button"
                  onClick={clearHistoryFilters}
                  className="p-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 rounded-lg cursor-pointer"
                  title="Limpiar filtros del historial"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="text-center py-10 text-slate-400 border border-dashed border-[#1E2D4A] rounded-xl">
              <FileText className="w-8 h-8 mx-auto text-slate-500 mb-2" />
              <p className="text-sm font-bold text-slate-300">
                {hasHistoryFilters
                  ? 'No hay registros históricos que coincidan con los filtros seleccionados.'
                  : 'Aún no hay liquidaciones registradas en el historial.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 font-bold">
                    <th className="p-3">Periodo</th>
                    <th className="p-3">Colaborador</th>
                    <th className="p-3">Base / Bonos</th>
                    <th className="p-3">Quincena</th>
                    <th className="p-3">Fin de mes</th>
                    <th className="p-3">RxH Quincena</th>
                    <th className="p-3">RxH Fin de mes</th>
                    <th className="p-3 text-center">Boleta</th>
                    <th className="p-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A] text-slate-300">
                  {filteredHistory.map((liq) => {
                    const isEditing = editingLiqId === liq.id;
                    const isConfirmingDelete = confirmDeleteId === liq.id;

                    const qProg = liq.quincenaProgramada ?? round2(liq.montoAdelantoQuincena || 0);
                    const qPag = liq.quincenaPagada ?? round2(liq.montoAdelantoQuincena || 0);
                    const qEst = liq.quincenaEstado || computePagoEstado(qProg, qPag);

                    const fCalc = liq.finMesCalculado ?? round2(liq.montoTotal);
                    const fPag =
                      liq.finMesPagado ?? (liq.estado === 'PAGADO' ? round2(liq.montoTotal) : 0);
                    const fEst = liq.finMesEstado || computePagoEstado(fCalc, fPag);

                    const rxhQEst: RxhEstado =
                      liq.rxhQuincenaEstado ||
                      (liq.reciboAdelantoEntregado ? 'recibido' : 'pendiente');
                    const rxhFEst: RxhEstado =
                      liq.rxhFinMesEstado ||
                      (liq.reciboHonorariosEntregado ? 'recibido' : 'pendiente');

                    if (isEditing) {
                      return (
                        <tr key={liq.id} className="bg-[#16223B]/60">
                          <td className="p-3 font-bold text-white tabular-nums">{liq.mes}</td>
                          <td className="p-3 font-bold text-white">{liq.asistenteNombre}</td>
                          <td className="p-3 space-y-1">
                            <input
                              type="number"
                              value={editSueldo}
                              onChange={(e) => setEditSueldo(Number(e.target.value))}
                              className="w-24 px-2 py-1 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded text-white tabular-nums"
                              title="Sueldo base"
                            />
                            <input
                              type="number"
                              value={editBonos}
                              onChange={(e) => setEditBonos(Number(e.target.value))}
                              className="w-24 px-2 py-1 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded text-emerald-300 tabular-nums"
                              title="Total bonos"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              value={editAdelanto}
                              onChange={(e) => setEditAdelanto(Number(e.target.value))}
                              className="w-24 px-2 py-1 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded text-amber-300 tabular-nums"
                            />
                          </td>
                          <td className="p-3 font-bold text-white tabular-nums">
                            {formatPEN(editSueldo + editBonos - editAdelanto)}
                          </td>
                          <td className="p-3 space-y-1" colSpan={2}>
                            <input
                              type="text"
                              value={editBanco}
                              onChange={(e) => setEditBanco(capitalizeWords(e.target.value))}
                              placeholder="Banco"
                              className="w-full px-2 py-1 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded text-white"
                            />
                            <input
                              type="text"
                              value={editCuenta}
                              onChange={(e) => setEditCuenta(e.target.value)}
                              placeholder="Cuenta"
                              className="w-full px-2 py-1 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded text-white"
                            />
                          </td>
                          <td className="p-3 text-center text-slate-500">—</td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEditing(liq)}
                                className="px-2 py-1 bg-emerald-600 text-white rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLiqId(null)}
                                className="px-2 py-1 bg-[#1E2D4A] text-slate-200 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Undo2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={liq.id} className="hover:bg-[#1E2D4A]/35 transition-colors">
                        <td className="p-3 font-bold text-white tabular-nums">{liq.mes}</td>
                        <td className="p-3">
                          <span className="font-bold text-white block">{liq.asistenteNombre}</span>
                          <span className="text-[11px] text-slate-400">
                            {liq.banco} · {maskSensitiveNumber(liq.numeroCuenta)}
                          </span>
                        </td>
                        <td className="p-3 tabular-nums">
                          <span className="block text-white font-bold">{formatPEN(liq.sueldoBasico)}</span>
                          <span className="block text-emerald-400">+{formatPEN(liq.totalBonos)}</span>
                        </td>
                        <td className="p-3 tabular-nums space-y-1">
                          <div className="font-bold text-white">
                            {formatPEN(qPag)}{' '}
                            <span className="text-slate-400 font-normal">/ {formatPEN(qProg)}</span>
                          </div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${getPagoBadgeClass(
                              qEst
                            )}`}
                          >
                            {getPagoLabel(qEst)}
                          </span>
                        </td>
                        <td className="p-3 tabular-nums space-y-1">
                          <div className="font-bold text-white">
                            {formatPEN(fPag)}{' '}
                            <span className="text-slate-400 font-normal">/ {formatPEN(fCalc)}</span>
                          </div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${getPagoBadgeClass(
                              fEst
                            )}`}
                          >
                            {getPagoLabel(fEst)}
                          </span>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!onUpdateLiquidacion) return;
                              const next: RxhEstado =
                                rxhQEst === 'recibido' ? 'pendiente' : 'recibido';
                              try {
                                await onUpdateLiquidacion({
                                  ...liq,
                                  rxhQuincenaEstado: next,
                                  rxhQuincenaFecha:
                                    next === 'recibido' ? liq.rxhQuincenaFecha || todayStr : '',
                                  reciboAdelantoEntregado: next === 'recibido',
                                });
                              } catch (err: any) {
                                showToast(err?.message || 'No se pudo actualizar el RxH.', 'error');
                              }
                            }}
                            className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${getRxhBadgeClass(
                              rxhQEst
                            )}`}
                          >
                            {rxhQEst === 'recibido' ? 'Recibido' : 'Pendiente'}
                          </button>
                          {liq.rxhQuincenaNumero && (
                            <span className="block text-[11px] text-slate-400 mt-0.5">
                              N° {liq.rxhQuincenaNumero}
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!onUpdateLiquidacion) return;
                              const next: RxhEstado =
                                rxhFEst === 'recibido' ? 'pendiente' : 'recibido';
                              try {
                                await onUpdateLiquidacion({
                                  ...liq,
                                  rxhFinMesEstado: next,
                                  rxhFinMesFecha:
                                    next === 'recibido' ? liq.rxhFinMesFecha || todayStr : '',
                                  reciboHonorariosEntregado: next === 'recibido',
                                });
                              } catch (err: any) {
                                showToast(err?.message || 'No se pudo actualizar el RxH.', 'error');
                              }
                            }}
                            className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${getRxhBadgeClass(
                              rxhFEst
                            )}`}
                          >
                            {rxhFEst === 'recibido' ? 'Recibido' : 'Pendiente'}
                          </button>
                          {liq.rxhFinMesNumero && (
                            <span className="block text-[11px] text-slate-400 mt-0.5">
                              N° {liq.rxhFinMesNumero}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDownloadPastPdf(liq)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#2A3B5C] bg-[#0B1120] hover:bg-[#1E2D4A] text-white text-xs font-bold cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-400" />
                            PDF
                          </button>
                        </td>
                        <td className="p-3 text-center">
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => confirmDelete(liq.id)}
                                className="px-2 py-1 bg-rose-600 text-white rounded text-xs font-bold cursor-pointer"
                              >
                                Sí
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-[#1E2D4A] text-slate-200 rounded text-xs font-bold cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditing(liq)}
                                className="p-1.5 rounded-lg bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-300 hover:text-sky-300 cursor-pointer"
                                title="Editar registro"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(liq.id)}
                                className="p-1.5 rounded-lg bg-[#0B1120] hover:bg-rose-950/50 border border-[#2A3B5C] text-slate-300 hover:text-rose-300 cursor-pointer"
                                title="Eliminar registro"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal de confirmación para liquidar bonos cerrados */}
      {confirmBonosRow && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 bg-[#0B1120] text-white flex justify-between items-center border-b border-[#1E2D4A]">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Liquidar bonos cerrados
              </h3>
              <button
                type="button"
                onClick={() => setConfirmBonosRow(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-slate-300">
              <p>
                ¿Confirma la liquidación de{' '}
                <strong className="text-white">{confirmBonosRow.closedCitas.length} cita(s)</strong>{' '}
                en estado Cerrado para{' '}
                <strong className="text-white">{confirmBonosRow.asistente.nombreCompleto}</strong> en
                el periodo <strong className="text-white">{selectedMonth}</strong>?
              </p>

              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Bonos por liquidar en este lote:</span>
                  <span className="font-bold text-emerald-400">
                    {formatPEN(confirmBonosRow.bonosPendientes)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total bonos acumulados del periodo:</span>
                  <span className="font-bold text-white">
                    {formatPEN(confirmBonosRow.totalBonos)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Saldo pendiente de planilla:</span>
                  <span className="font-bold text-amber-300">
                    {formatPEN(confirmBonosRow.saldoPendiente)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-400">
                Al confirmar, las citas cerradas pasarán a estado «Liquidado» para evitar duplicidades. El registro del pago de quincena o fin de mes se administra por separado en sus respectivos bloques.
              </p>
            </div>

            <div className="p-4 bg-[#0B1120] border-t border-[#1E2D4A] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmBonosRow(null)}
                className="px-4 py-2 text-xs font-bold text-slate-200 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executeBonosLiquidation}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
              >
                Confirmar liquidación de bonos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de registro de ajuste autorizado (Sección 11) */}
      {ajusteRow && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 bg-[#0B1120] text-white flex justify-between items-center border-b border-[#1E2D4A]">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-sky-400" />
                Registrar ajuste autorizado
              </h3>
              <button
                type="button"
                onClick={() => setAjusteRow(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAjusteAutorizado} className="p-5 space-y-4 text-xs">
              <p className="text-slate-300 leading-relaxed">
                Colaborador: <strong className="text-white">{ajusteRow.asistente.nombreCompleto}</strong> · Periodo{' '}
                <strong className="text-white">{selectedMonth}</strong>. El ajuste quedará auditado sin alterar las fórmulas base de RMV ni los pagos históricos registrados.
              </p>

              {ajusteError && (
                <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{ajusteError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Monto del ajuste en S/ (positivo o negativo) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={ajusteMonto}
                  onChange={(e) => setAjusteMonto(e.target.value)}
                  placeholder="Ej. 150.00 o -80.00"
                  className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Motivo obligatorio (para auditoría) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={ajusteMotivo}
                  onChange={(e) => setAjusteMotivo(e.target.value)}
                  placeholder="Indique el sustento o corrección autorizada..."
                  className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAjusteRow(null)}
                  className="px-4 py-2 font-bold text-slate-300 bg-[#16223B] hover:bg-[#1E2D4A] rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-[#004CE6] hover:bg-[#003EC2] rounded-lg cursor-pointer"
                >
                  Guardar ajuste
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Notificación flotante */}
      {notification && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 p-4 rounded-xl shadow-2xl border bg-[#111A2E] border-[#1E2D4A] max-w-sm text-slate-100">
          <div
            className={`p-1 rounded-full shrink-0 ${
              notification.type === 'success'
                ? 'bg-emerald-950 text-emerald-400'
                : 'bg-rose-950 text-rose-400'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <div className="text-xs font-bold text-slate-100 flex-1">{notification.message}</div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white shrink-0 font-bold text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
