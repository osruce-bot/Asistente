import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Ban,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Asistente,
  BonoProspeccion,
  ConfigGeneral,
  EstadoBonoProspeccion,
  EstadoCobroHonorariosProspeccion,
  LiquidacionComercial,
  LiquidacionMensual,
  TipoCambioMetodo,
  TipoCambioRegistro,
} from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import {
  convertUsdBonusToPen,
  getEstadoBonoProspeccionBadge,
  getEstadoBonoProspeccionLabel,
  getEstadoCobroHonorariosLabel,
  roundMoney2,
} from '../utils/prospectionBonuses';
import {
  ExchangeRateLookupResult,
  fetchGoogleFinanceUsdPenRate,
  GOOGLE_FINANCE_SOURCE_LABEL,
  GOOGLE_FINANCE_USD_PEN_URL,
  validateManualExchangeRate,
} from '../utils/exchangeRate';
import {
  exportBonosProspeccionToExcel,
  exportHistorialPagosToExcel,
  exportTiposCambioToExcel,
} from '../utils/export';

interface ProspectionBonusesPanelProps {
  bonos: BonoProspeccion[];
  tiposCambio: TipoCambioRegistro[];
  asistentes: Asistente[];
  liquidaciones: LiquidacionMensual[];
  liquidacionesComerciales: LiquidacionComercial[];
  config: ConfigGeneral;
  selectedMonth: string;
  cloudOnline: boolean;
  onSyncBonos?: () => Promise<number>;
  onUpdateHonorarios?: (
    bono: BonoProspeccion,
    nuevoEstado: EstadoCobroHonorariosProspeccion,
    fechaCobro?: string,
    observacion?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onIncludeInLiquidacion?: (
    bono: BonoProspeccion,
    liquidacionId: string,
    liquidacionMes: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPayBono?: (params: {
    bono: BonoProspeccion;
    fechaPagoBono: string;
    tipoCambio: number;
    tipoCambioMetodo: TipoCambioMetodo;
    tipoCambioFuente: string;
    tipoCambioFechaCotizacion?: string;
    referenciaPago?: string;
    observacion?: string;
  }) => Promise<{ ok: boolean; error?: string; bono?: BonoProspeccion }>;
  onAnnulBono?: (bono: BonoProspeccion, motivo: string) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function formatUsd(val: number): string {
  return `US$ ${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ProspectionBonusesPanel({
  bonos,
  tiposCambio,
  asistentes,
  liquidaciones,
  liquidacionesComerciales,
  config,
  selectedMonth,
  cloudOnline,
  onSyncBonos,
  onUpdateHonorarios,
  onIncludeInLiquidacion,
  onPayBono,
  onAnnulBono,
  onNotify,
}: ProspectionBonusesPanelProps) {
  const todayStr = getLocalDateString();
  const [filterEstado, setFilterEstado] = useState<'TODOS' | EstadoBonoProspeccion>('TODOS');
  const [filterAsistente, setFilterAsistente] = useState<string>('TODOS');
  const [syncingCitas, setSyncingCitas] = useState(false);

  // Modal: Actualizar estado de cobro de honorarios
  const [honModalBono, setHonModalBono] = useState<BonoProspeccion | null>(null);
  const [honEstado, setHonEstado] = useState<EstadoCobroHonorariosProspeccion>('COBRADO');
  const [honFecha, setHonFecha] = useState<string>(todayStr);
  const [honObs, setHonObs] = useState<string>('');
  const [honBusy, setHonBusy] = useState(false);
  const [honError, setHonError] = useState('');

  // Modal: Pagar bono USD -> PEN con Google Finance
  const [payModalBono, setPayModalBono] = useState<BonoProspeccion | null>(null);
  const [payFecha, setPayFecha] = useState<string>(todayStr);
  const [payRateInput, setPayRateInput] = useState<string>('');
  const [payMetodo, setPayMetodo] = useState<TipoCambioMetodo>('AUTOMATICO');
  const [payQuoteInfo, setPayQuoteInfo] = useState<ExchangeRateLookupResult | null>(null);
  const [payFetchingRate, setPayFetchingRate] = useState(false);
  const [payReferencia, setPayReferencia] = useState<string>('');
  const [payObs, setPayObs] = useState<string>('');
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');

  // Modal: Anular bono no pagado
  const [annulModalBono, setAnnulModalBono] = useState<BonoProspeccion | null>(null);
  const [annulMotivo, setAnnulMotivo] = useState('');
  const [annulBusy, setAnnulBusy] = useState(false);
  const [annulError, setAnnulError] = useState('');

  const [showTcHistory, setShowTcHistory] = useState(false);

  const activeAsistentes = useMemo(
    () => asistentes.filter((a) => a.activo),
    [asistentes]
  );

  const activeAsistentesIds = useMemo(
    () => new Set(activeAsistentes.map((a) => a.id)),
    [activeAsistentes]
  );

  const activeBonos = useMemo(
    () => bonos.filter((b) => activeAsistentesIds.has(b.asistenteId)),
    [bonos, activeAsistentesIds]
  );

  const filteredBonos = useMemo(() => {
    return [...activeBonos]
      .filter((b) => {
        if (filterEstado !== 'TODOS' && b.estadoBono !== filterEstado) return false;
        if (filterAsistente !== 'TODOS' && b.asistenteId !== filterAsistente) return false;
        return true;
      })
      .sort((a, b) => (b.fechaCierre || '').localeCompare(a.fechaCierre || ''));
  }, [activeBonos, filterEstado, filterAsistente]);

  const summary = useMemo(() => {
    const active = activeBonos.filter((b) => b.estadoBono !== 'ANULADO');
    const pendHon = active.filter((b) => b.estadoBono === 'PENDIENTE_COBRO_HONORARIOS');
    const hab = active.filter((b) => b.estadoBono === 'HABILITADO_PAGO');
    const inc = active.filter((b) => b.estadoBono === 'INCLUIDO_LIQUIDACION');
    const pag = active.filter((b) => b.estadoBono === 'PAGADO');
    return {
      pendHonCount: pendHon.length,
      pendHonUsd: roundMoney2(pendHon.reduce((s, b) => s + b.montoUsd, 0)),
      habCount: hab.length + inc.length,
      habUsd: roundMoney2([...hab, ...inc].reduce((s, b) => s + b.montoUsd, 0)),
      pagCount: pag.length,
      pagUsd: roundMoney2(pag.reduce((s, b) => s + b.montoUsd, 0)),
      pagPen: roundMoney2(pag.reduce((s, b) => s + (b.montoSolesDefinitivo || 0), 0)),
    };
  }, [activeBonos]);

  const handleSync = async () => {
    if (!onSyncBonos) return;
    setSyncingCitas(true);
    try {
      const created = await onSyncBonos();
      if (created > 0) {
        onNotify(`Se registraron ${created} bono(s) nuevos desde operaciones cerradas de prospección.`, 'success');
      } else {
        onNotify('Todos los cierres vigentes de prospección ya se encuentran sincronizados.', 'success');
      }
    } catch {
      onNotify('No fue posible sincronizar los bonos en este momento.', 'error');
    } finally {
      setSyncingCitas(false);
    }
  };

  const openHonorariosModal = (b: BonoProspeccion) => {
    setHonModalBono(b);
    setHonEstado(b.estadoCobroHonorarios === 'COBRADO' ? 'COBRADO' : 'COBRADO');
    setHonFecha(b.fechaCobroHonorarios || todayStr);
    setHonObs(b.observaciones || '');
    setHonError('');
  };

  const handleSaveHonorarios = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!honModalBono || !onUpdateHonorarios) return;
    setHonError('');
    setHonBusy(true);
    try {
      const res = await onUpdateHonorarios(honModalBono, honEstado, honFecha, honObs);
      if (!res.ok) {
        setHonError(res.error || 'No se pudo actualizar el estado de honorarios.');
      } else {
        setHonModalBono(null);
        onNotify(
          honEstado === 'COBRADO'
            ? 'Honorarios validados como cobrados. El bono quedó habilitado para pago.'
            : 'Estado de cobro de honorarios actualizado. El bono permanece retenido hasta el cobro íntegro.',
          'success'
        );
      }
    } finally {
      setHonBusy(false);
    }
  };

  const handleIncludeInMonth = async (b: BonoProspeccion) => {
    if (!onIncludeInLiquidacion) return;
    const liqId = `${b.asistenteId}_${selectedMonth}`;
    const res = await onIncludeInLiquidacion(b, liqId, selectedMonth);
    if (!res.ok) {
      onNotify(res.error || 'No se pudo incluir el bono en la liquidación.', 'error');
    } else {
      onNotify(`Bono incluido en la liquidación del periodo ${selectedMonth}.`, 'success');
    }
  };

  const triggerGoogleFinanceLookup = async () => {
    setPayFetchingRate(true);
    setPayError('');
    try {
      const quote = await fetchGoogleFinanceUsdPenRate();
      setPayQuoteInfo(quote);
      if (quote.ok && typeof quote.rate === 'number') {
        setPayRateInput(String(quote.rate));
        if (quote.isTodayQuote) {
          setPayMetodo('AUTOMATICO');
        } else {
          setPayMetodo('MANUAL');
        }
      } else {
        setPayMetodo('MANUAL');
      }
    } finally {
      setPayFetchingRate(false);
    }
  };

  const openPayModal = (b: BonoProspeccion) => {
    setPayModalBono(b);
    setPayFecha(todayStr);
    setPayRateInput('');
    setPayMetodo('AUTOMATICO');
    setPayQuoteInfo(null);
    setPayReferencia('');
    setPayObs('');
    setPayError('');
    void triggerGoogleFinanceLookup();
  };

  const previewPen = useMemo(() => {
    if (!payModalBono) return null;
    const check = validateManualExchangeRate(payRateInput);
    if (!check.valid) return null;
    return convertUsdBonusToPen(payModalBono.montoUsd, check.value);
  }, [payModalBono, payRateInput]);

  const handleConfirmPayBono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBono || !onPayBono) return;
    setPayError('');

    if (!cloudOnline) {
      setPayError('Conexión con la nube interrumpida. Los pagos definitivos requieren conexión activa.');
      return;
    }

    const rateCheck = validateManualExchangeRate(payRateInput);
    if (!rateCheck.valid) {
      setPayError(rateCheck.error || 'Tipo de cambio inválido.');
      return;
    }

    if (payMetodo === 'MANUAL' && !payObs.trim()) {
      setPayError(
        'Para registro manual (o fecha de cotización distinta a hoy), ingrese una observación verificable indicando la referencia consultada en Google Finance.'
      );
      return;
    }

    setPayBusy(true);
    try {
      const res = await onPayBono({
        bono: payModalBono,
        fechaPagoBono: payFecha || todayStr,
        tipoCambio: rateCheck.value,
        tipoCambioMetodo: payMetodo,
        tipoCambioFuente: GOOGLE_FINANCE_SOURCE_LABEL,
        tipoCambioFechaCotizacion: payQuoteInfo?.quoteDateLima || payFecha || todayStr,
        referenciaPago: payReferencia.trim() || undefined,
        observacion: payObs.trim() || undefined,
      });

      if (!res.ok) {
        setPayError(res.error || 'No se pudo registrar el pago del bono.');
      } else {
        setPayModalBono(null);
        onNotify(
          `Bono pagado definitivamente: ${formatUsd(payModalBono.montoUsd)} × TC ${rateCheck.value} = ${formatPEN(
            res.bono?.montoSolesDefinitivo || 0
          )}.`,
          'success'
        );
      }
    } finally {
      setPayBusy(false);
    }
  };

  const handleConfirmAnnul = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annulModalBono || !onAnnulBono) return;
    if (!annulMotivo.trim()) {
      setAnnulError('Ingrese el motivo de anulación.');
      return;
    }
    setAnnulBusy(true);
    setAnnulError('');
    try {
      const res = await onAnnulBono(annulModalBono, annulMotivo.trim());
      if (!res.ok) {
        setAnnulError(res.error || 'No se pudo anular el bono.');
      } else {
        setAnnulModalBono(null);
        setAnnulMotivo('');
        onNotify('Bono anulado con registro en historial.', 'success');
      }
    } finally {
      setAnnulBusy(false);
    }
  };

  return (
    <section
      className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl overflow-hidden"
      id="prospection_bonuses_panel"
    >
      {/* Header */}
      <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-sky-400" />
            Control de honorarios y bonos de prospección (US$ 50 alquiler · US$ 100 venta)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Sin tope mensual. El bono solo se habilita tras validar el cobro íntegro de honorarios y se paga en Soles al tipo de cambio USD/PEN de Google Finance del día de pago.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSyncBonos && (
            <button
              type="button"
              onClick={handleSync}
              disabled={syncingCitas}
              className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingCitas ? 'animate-spin' : ''}`} />
              Sincronizar cierres
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              exportBonosProspeccionToExcel(filteredBonos, {
                scopeLabel: `Estado: ${filterEstado}`,
                config,
              })
            }
            className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Bonos (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => exportTiposCambioToExcel(tiposCambio, config)}
            className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Tipos de cambio (.xlsx)
          </button>
          <button
            type="button"
            onClick={() =>
              exportHistorialPagosToExcel({
                liquidacionesMensuales: liquidaciones,
                bonosProspeccion: activeBonos,
                liquidacionesComerciales,
                asistentes: activeAsistentes,
                config,
              })
            }
            className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Historial pagos (.xlsx)
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-400">
              Pendientes cobro honorarios
            </p>
            <p className="text-lg font-bold text-amber-400 mt-1">
              {formatUsd(summary.pendHonUsd)}
            </p>
            <p className="text-[11px] text-slate-400">{summary.pendHonCount} operación(es) retenidas</p>
          </div>
          <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-400">
              Habilitados / en liquidación
            </p>
            <p className="text-lg font-bold text-sky-400 mt-1">{formatUsd(summary.habUsd)}</p>
            <p className="text-[11px] text-slate-400">
              {summary.habCount} bono(s) listos para pago con TC Google Finance
            </p>
          </div>
          <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-400">
              Bonos pagados (inmutables)
            </p>
            <p className="text-lg font-bold text-emerald-400 mt-1">
              {formatPEN(summary.pagPen)}
            </p>
            <p className="text-[11px] text-slate-400">
              {summary.pagCount} bono(s) · {formatUsd(summary.pagUsd)} desembolsados
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterEstado}
              onChange={(e) => setFilterEstado(e.target.value as 'TODOS' | EstadoBonoProspeccion)}
              className="py-1.5 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white cursor-pointer"
            >
              <option value="TODOS">Todos los estados de bono</option>
              <option value="PENDIENTE_COBRO_HONORARIOS">Pendiente cobro honorarios</option>
              <option value="HABILITADO_PAGO">Habilitado para pago</option>
              <option value="INCLUIDO_LIQUIDACION">Incluido en liquidación</option>
              <option value="PAGADO">Pagado</option>
              <option value="ANULADO">Anulado</option>
            </select>

            <select
              value={filterAsistente}
              onChange={(e) => setFilterAsistente(e.target.value)}
              className="py-1.5 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white cursor-pointer"
            >
              <option value="TODOS">Todas las asistentes</option>
              {activeAsistentes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombreCompleto}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowTcHistory((v) => !v)}
            className="text-xs font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            {showTcHistory ? 'Ocultar' : 'Ver'} historial de tipos de cambio ({tiposCambio.length})
          </button>
        </div>

        {/* Bonos Table */}
        <div className="overflow-x-auto border border-[#1E2D4A] rounded-xl bg-[#0B1120]">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-[#111A2E] border-b border-[#1E2D4A] text-slate-400 uppercase text-[10px]">
              <tr>
                <th className="px-3.5 py-2.5">Operación / Propietario</th>
                <th className="px-3.5 py-2.5">Asistente</th>
                <th className="px-3.5 py-2.5">Tipo / Cierre</th>
                <th className="px-3.5 py-2.5">Honorarios</th>
                <th className="px-3.5 py-2.5">Estado bono</th>
                <th className="px-3.5 py-2.5 text-right">Bono USD</th>
                <th className="px-3.5 py-2.5 text-right">TC / Pagado PEN</th>
                <th className="px-3.5 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D4A]/70 tabular-nums">
              {filteredBonos.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No hay bonos registrados bajo los filtros seleccionados. Cuando una operación de prospección pase a estado Cerrado bajo el nuevo esquema, aparecerá aquí automáticamente.
                  </td>
                </tr>
              ) : (
                filteredBonos.map((b) => {
                  const isLocked = b.estadoBono === 'PAGADO';
                  const canPay =
                    !isLocked &&
                    (b.estadoBono === 'HABILITADO_PAGO' ||
                      b.estadoBono === 'INCLUIDO_LIQUIDACION') &&
                    b.estadoCobroHonorarios === 'COBRADO';
                  return (
                    <tr key={b.id} className="hover:bg-[#16223B]/40">
                      <td className="px-3.5 py-3">
                        <p className="font-bold text-white">
                          {b.clienteNombre || b.codigoInmueble || b.operacionUniqueId}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {b.codigoInmueble ? `Cód: ${b.codigoInmueble}` : b.operacionUniqueId}
                          {b.liquidacionMes ? ` · Planilla ${b.liquidacionMes}` : ''}
                        </p>
                      </td>
                      <td className="px-3.5 py-3 text-slate-200 font-medium">{b.asistenteNombre}</td>
                      <td className="px-3.5 py-3">
                        <span className="font-bold text-white">{b.tipoOperacion}</span>
                        <p className="text-[11px] text-slate-400">
                          {formatToDDMMYYYY(b.fechaCierre)}
                        </p>
                      </td>
                      <td className="px-3.5 py-3">
                        <p
                          className={`font-semibold ${
                            b.estadoCobroHonorarios === 'COBRADO'
                              ? 'text-emerald-400'
                              : b.estadoCobroHonorarios === 'COBRO_PARCIAL'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {getEstadoCobroHonorariosLabel(b.estadoCobroHonorarios)}
                        </p>
                        {b.fechaCobroHonorarios && (
                          <p className="text-[10px] text-slate-500">
                            {formatToDDMMYYYY(b.fechaCobroHonorarios)}
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${getEstadoBonoProspeccionBadge(
                            b.estadoBono
                          )}`}
                        >
                          {isLocked && <Lock className="w-3 h-3" />}
                          {getEstadoBonoProspeccionLabel(b.estadoBono)}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-right font-bold text-white">
                        {formatUsd(b.montoUsd)}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        {b.estadoBono === 'PAGADO' && typeof b.montoSolesDefinitivo === 'number' ? (
                          <div>
                            <p className="font-bold text-emerald-400">
                              {formatPEN(b.montoSolesDefinitivo)}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              TC {b.tipoCambioAplicado} · {formatToDDMMYYYY(b.fechaPago)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-500">Al pagar</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        {isLocked ? (
                          <span className="text-[11px] text-emerald-400 font-semibold">
                            Inmutable
                          </span>
                        ) : b.estadoBono === 'ANULADO' ? (
                          <span className="text-[11px] text-rose-400">Anulado</span>
                        ) : (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {b.estadoCobroHonorarios !== 'COBRADO' && onUpdateHonorarios && (
                              <button
                                type="button"
                                onClick={() => openHonorariosModal(b)}
                                className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Validar honorarios
                              </button>
                            )}
                            {b.estadoBono === 'HABILITADO_PAGO' && onIncludeInLiquidacion && (
                              <button
                                type="button"
                                onClick={() => handleIncludeInMonth(b)}
                                className="px-2.5 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Incluir {selectedMonth}
                              </button>
                            )}
                            {canPay && onPayBono && (
                              <button
                                type="button"
                                onClick={() => openPayModal(b)}
                                disabled={!cloudOnline}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Banknote className="w-3 h-3" />
                                Pagar
                              </button>
                            )}
                            {onAnnulBono && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAnnulModalBono(b);
                                  setAnnulMotivo('');
                                  setAnnulError('');
                                }}
                                className="p-1 text-slate-400 hover:text-rose-400 rounded cursor-pointer"
                                title="Anular bono no pagado"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Historial de tipos de cambio aplicados */}
        {showTcHistory && (
          <div className="border border-[#1E2D4A] rounded-xl bg-[#0B1120] p-4 space-y-3">
            <h4 className="text-xs font-bold text-white flex items-center gap-2">
              <History className="w-3.5 h-3.5 text-sky-400" />
              Historial auditable de tipos de cambio USD/PEN aplicados
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="border-b border-[#1E2D4A] text-slate-400 text-[10px] uppercase">
                  <tr>
                    <th className="py-2 pr-2">Fecha pago</th>
                    <th className="py-2 px-2">TC USD/PEN</th>
                    <th className="py-2 px-2">Método</th>
                    <th className="py-2 px-2">Fuente</th>
                    <th className="py-2 px-2">Usuario</th>
                    <th className="py-2 pl-2">Observación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A]/60 tabular-nums">
                  {tiposCambio.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-500">
                        Aún no se han registrado pagos con tipo de cambio USD/PEN.
                      </td>
                    </tr>
                  ) : (
                    tiposCambio.slice(0, 20).map((tc) => (
                      <tr key={tc.id}>
                        <td className="py-2 pr-2 font-semibold text-white">
                          {formatToDDMMYYYY(tc.fechaCotizacion)}
                        </td>
                        <td className="py-2 px-2 font-bold text-emerald-400">{tc.tipoCambio}</td>
                        <td className="py-2 px-2">
                          {tc.metodo === 'AUTOMATICO'
                            ? 'Automático'
                            : 'Manual (ref. GF)'}
                        </td>
                        <td className="py-2 px-2 text-slate-400">{tc.fuente}</td>
                        <td className="py-2 px-2">{tc.usuario}</td>
                        <td className="py-2 pl-2 text-slate-400">{tc.observacion || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: VALIDAR COBRO DE HONORARIOS */}
      {honModalBono && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveHonorarios}
            className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-4 border-b border-[#1E2D4A] flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Validar cobro de honorarios inmobiliarios
              </h4>
              <button
                type="button"
                onClick={() => setHonModalBono(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className="text-slate-300">
                Operación:{' '}
                <strong className="text-white">
                  {honModalBono.clienteNombre || honModalBono.operacionUniqueId}
                </strong>{' '}
                ({honModalBono.tipoOperacion} · Bono {formatUsd(honModalBono.montoUsd)})
              </p>

              {honError && (
                <div className="p-2.5 bg-rose-950/50 border border-rose-500/40 rounded-lg text-rose-200">
                  {honError}
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-slate-400 font-semibold">Estado de cobro de honorarios</span>
                <select
                  value={honEstado}
                  onChange={(e) =>
                    setHonEstado(e.target.value as EstadoCobroHonorariosProspeccion)
                  }
                  className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-semibold"
                >
                  <option value="COBRADO">Honorarios cobrados íntegramente (habilita bono)</option>
                  <option value="COBRO_PARCIAL">Cobro parcial (mantiene bono retenido)</option>
                  <option value="PENDIENTE_COBRO">Pendiente de cobro (mantiene bono retenido)</option>
                </select>
              </label>

              {honEstado === 'COBRADO' && (
                <label className="block space-y-1">
                  <span className="text-slate-400 font-semibold">Fecha de cobro de honorarios</span>
                  <input
                    type="date"
                    required
                    value={honFecha}
                    onChange={(e) => setHonFecha(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-slate-400 font-semibold">Observación / comprobante</span>
                <input
                  type="text"
                  value={honObs}
                  onChange={(e) => setHonObs(e.target.value)}
                  placeholder="Ej. Transferencia verificada en cuenta"
                  className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                />
              </label>
            </div>
            <div className="p-4 border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHonModalBono(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-300 bg-[#0B1120] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={honBusy}
                className="px-3.5 py-2 text-xs font-bold text-white bg-[#004CE6] hover:bg-[#003EC2] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {honBusy ? 'Guardando...' : 'Guardar validación'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: PAGAR BONO USD -> PEN (GOOGLE FINANCE) */}
      {payModalBono && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPayBono}
            className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="p-4 border-b border-[#1E2D4A] flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-400" />
                  Registrar pago definitivo de bono (USD → PEN)
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Una vez pagado, el bono y su tipo de cambio quedan inmutables permanentemente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalBono(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <p className="font-bold text-white">
                    {payModalBono.clienteNombre || payModalBono.operacionUniqueId}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {payModalBono.asistenteNombre} · {payModalBono.tipoOperacion}
                  </p>
                </div>
                <span className="text-base font-bold text-sky-400 tabular-nums">
                  {formatUsd(payModalBono.montoUsd)}
                </span>
              </div>

              {/* Google Finance lookup box */}
              <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={GOOGLE_FINANCE_USD_PEN_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
                  >
                    Google Finance (USD-PEN)
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={triggerGoogleFinanceLookup}
                    disabled={payFetchingRate}
                    className="px-2.5 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${payFetchingRate ? 'animate-spin' : ''}`} />
                    {payFetchingRate ? 'Consultando...' : 'Consultar ahora'}
                  </button>
                </div>

                {payQuoteInfo?.ok && payQuoteInfo.isTodayQuote && (
                  <div className="p-2.5 bg-emerald-950/40 border border-emerald-500/35 rounded-lg text-emerald-200 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      Cotización vigente de hoy ({payQuoteInfo.todayLima}) obtenida desde Google Finance:{' '}
                      <strong className="tabular-nums">{payQuoteInfo.rate}</strong>.
                    </span>
                  </div>
                )}

                {payQuoteInfo?.ok && !payQuoteInfo.isTodayQuote && (
                  <div className="p-2.5 bg-amber-950/40 border border-amber-500/40 rounded-lg text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      La última cotización devuelta por Google Finance ({payQuoteInfo.rate}) corresponde a{' '}
                      <strong>{payQuoteInfo.quoteDateLima || 'fecha no confirmada'}</strong> (hoy Lima:{' '}
                      {payQuoteInfo.todayLima}). Se registró como <strong>ingreso manual con referencia Google Finance</strong>; confirme el valor e ingrese una observación.
                    </span>
                  </div>
                )}

                {payQuoteInfo && !payQuoteInfo.ok && (
                  <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{payQuoteInfo.error}</span>
                  </div>
                )}
              </div>

              {payError && (
                <div className="p-2.5 bg-rose-950/50 border border-rose-500/40 rounded-lg text-rose-200">
                  {payError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-400 font-semibold">Fecha efectiva de pago</span>
                  <input
                    type="date"
                    required
                    value={payFecha}
                    onChange={(e) => setPayFecha(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 font-semibold">Tipo de cambio USD/PEN</span>
                  <input
                    type="number"
                    step="0.0001"
                    min="1.5"
                    max="8.0"
                    required
                    value={payRateInput}
                    onChange={(e) => {
                      setPayRateInput(e.target.value);
                      if (
                        !payQuoteInfo?.ok ||
                        !payQuoteInfo.isTodayQuote ||
                        String(payQuoteInfo.rate) !== e.target.value
                      ) {
                        setPayMetodo('MANUAL');
                      }
                    }}
                    placeholder="Ej. 3.7425"
                    className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-400 font-semibold">Referencia de abono / transferencia</span>
                  <input
                    type="text"
                    value={payReferencia}
                    onChange={(e) => setPayReferencia(e.target.value)}
                    placeholder="N° operación bancaria"
                    className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 font-semibold">
                    Observación{' '}
                    {payMetodo === 'MANUAL' ? '(obligatoria)' : '(opcional)'}
                  </span>
                  <input
                    type="text"
                    value={payObs}
                    onChange={(e) => setPayObs(e.target.value)}
                    placeholder="Verificado en Google Finance USD-PEN"
                    className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </label>
              </div>

              <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3.5 flex items-center justify-between tabular-nums">
                <div>
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    Monto definitivo a desembolsar (S/)
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Método:{' '}
                    {payMetodo === 'AUTOMATICO'
                      ? 'Automático (Google Finance)'
                      : 'Manual con referencia Google Finance'}
                  </p>
                </div>
                <span className="text-xl font-bold text-emerald-400">
                  {previewPen !== null ? formatPEN(previewPen) : 'S/ --'}
                </span>
              </div>
            </div>

            <div className="p-4 border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModalBono(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-300 bg-[#0B1120] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={payBusy || previewPen === null || !cloudOnline}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {payBusy ? 'Registrando pago...' : 'Confirmar pago definitivo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: ANULAR BONO NO PAGADO */}
      {annulModalBono && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAnnul}
            className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-4 border-b border-[#1E2D4A] flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Anular bono no pagado</h4>
              <button
                type="button"
                onClick={() => setAnnulModalBono(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className="text-slate-300">
                Se anulará el bono de{' '}
                <strong className="text-white">{formatUsd(annulModalBono.montoUsd)}</strong>{' '}
                asociado a{' '}
                <strong className="text-white">
                  {annulModalBono.clienteNombre || annulModalBono.operacionUniqueId}
                </strong>
                . Esta acción queda registrada en auditoría.
              </p>
              {annulError && (
                <div className="p-2 bg-rose-950/50 border border-rose-500/40 rounded-lg text-rose-200">
                  {annulError}
                </div>
              )}
              <label className="block space-y-1">
                <span className="text-slate-400 font-semibold">Motivo de anulación</span>
                <input
                  type="text"
                  required
                  value={annulMotivo}
                  onChange={(e) => setAnnulMotivo(e.target.value)}
                  placeholder="Ej. Operación rescindida antes del cobro de honorarios"
                  className="w-full px-3 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                />
              </label>
            </div>
            <div className="p-4 border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAnnulModalBono(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-300 bg-[#0B1120] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={annulBusy}
                className="px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {annulBusy ? 'Anulando...' : 'Confirmar anulación'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
