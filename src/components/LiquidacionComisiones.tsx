/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Coins,
  Search,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  FileText,
  Download,
  Upload,
  ShieldCheck,
  Receipt,
  CreditCard,
  X,
  PlusCircle,
  ExternalLink,
  Info,
  Lock,
  Trash2,
} from 'lucide-react';
import {
  AjusteCompensatorioComision,
  Asistente,
  ConfigGeneral,
  DatosEconomicosOperacion,
  DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  EstadoEconomicoOperacion,
  LiquidacionComercial,
  ModalidadColaborador,
  MonedaComercial,
  OperacionComercial,
  PermisosAsistenteComercial,
} from '../types';
import {
  formatMonedaTag,
  getEffectiveModalidad,
  getEstadoEconomicoBadge,
  getEstadoEconomicoLabel,
  getRepartoLabel,
  groupCommercialTotalsByCurrency,
  validateFullCollectionMatch,
  validateSinglePayoutEligibility,
} from '../utils/commercial';
import { formatCurrency } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { getSafeHttpUrl } from '../utils/string';
import {
  exportCommercialSettlementToPDF,
  exportCommercialSettlementToTXT,
  exportComisionesConsolidadasToExcel,
} from '../utils/export';
import { uploadCommercialDocument } from '../lib/firebase';

interface LiquidacionComisionesProps {
  operaciones: OperacionComercial[];
  datosEconomicos: DatosEconomicosOperacion[];
  liquidacionesComerciales: LiquidacionComercial[];
  asistentes: Asistente[];
  config: ConfigGeneral;
  userRole: 'admin' | 'asistente' | null;
  userModalidad: ModalidadColaborador;
  currentUserName: string;
  permisosComercial?: PermisosAsistenteComercial;
  cloudOnline: boolean;
  onRegisterFullCollection: (
    econ: DatosEconomicosOperacion,
    payload: {
      fechaCobro: string;
      importeCobrado: number;
      cobroObservacion: string;
      cobroSustentoUrl?: string;
      cobroSustentoNombre?: string;
      cobroSustentoPath?: string;
    }
  ) => Promise<void>;
  onSaveRxhComercial: (
    econ: DatosEconomicosOperacion,
    liq: LiquidacionComercial,
    validateNow: boolean
  ) => Promise<void>;
  onConfirmSingleCommissionPayment: (
    econ: DatosEconomicosOperacion,
    liq: LiquidacionComercial,
    paymentData: {
      fechaPago: string;
      referenciaPago: string;
      observaciones: string;
    }
  ) => Promise<void>;
  onAddCompensatoryAdjustment: (
    liq: LiquidacionComercial,
    ajuste: AjusteCompensatorioComision
  ) => Promise<void>;
  onDeleteOperacion?: (
    op: OperacionComercial,
    options?: { deleteOriginCita?: boolean }
  ) => Promise<void>;
}

export default function LiquidacionComisiones({
  operaciones,
  datosEconomicos,
  liquidacionesComerciales,
  asistentes,
  config,
  userRole,
  userModalidad,
  currentUserName,
  permisosComercial = DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  cloudOnline,
  onRegisterFullCollection,
  onSaveRxhComercial,
  onConfirmSingleCommissionPayment,
  onAddCompensatoryAdjustment,
  onDeleteOperacion,
}: LiquidacionComisionesProps) {
  const isAdmin = userRole === 'admin';
  const hasAccess = isAdmin || (userRole === 'asistente' && userModalidad === 'COMISION_CIERRE');

  if (!hasAccess) {
    return (
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-8 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Acceso restringido</h3>
        <p className="text-sm text-slate-400">
          Este módulo corresponde exclusivamente a la modalidad Comisión sobre cierre y al perfil Administrador.
        </p>
      </div>
    );
  }

  const todayStr = getLocalDateString();

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAsistente, setFilterAsistente] = useState('TODOS');
  const [filterMoneda, setFilterMoneda] = useState<'TODAS' | MonedaComercial>('TODAS');
  const [filterEstado, setFilterEstado] = useState<'TODOS' | EstadoEconomicoOperacion>('TODOS');
  const [filterPeriodo, setFilterPeriodo] = useState('');

  // Estados operativos y modales
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Modal cobro íntegro (Admin)
  const [cobroTarget, setCobroTarget] = useState<DatosEconomicosOperacion | null>(null);
  const [cobroFecha, setCobroFecha] = useState(todayStr);
  const [cobroImporte, setCobroImporte] = useState<number>(0);
  const [cobroObs, setCobroObs] = useState('');
  const [cobroFile, setCobroFile] = useState<File | null>(null);

  // Modal RxH (Admin o Asistente comercial)
  const [rxhTarget, setRxhTarget] = useState<DatosEconomicosOperacion | null>(null);
  const [rxhNumero, setRxhNumero] = useState('');
  const [rxhFechaEmision, setRxhFechaEmision] = useState(todayStr);
  const [rxhFechaRecepcion, setRxhFechaRecepcion] = useState(todayStr);
  const [rxhRetencion, setRxhRetencion] = useState(false);
  const [rxhFile, setRxhFile] = useState<File | null>(null);

  // Modal pago único (Admin)
  const [pagoTarget, setPagoTarget] = useState<DatosEconomicosOperacion | null>(null);
  const [pagoFecha, setPagoFecha] = useState(todayStr);
  const [pagoReferencia, setPagoReferencia] = useState('');
  const [pagoObs, setPagoObs] = useState('');

  // Modal ajuste compensatorio (Admin cuando PAGADA)
  const [ajusteTarget, setAjusteTarget] = useState<LiquidacionComercial | null>(null);
  const [ajusteMonto, setAjusteMonto] = useState<number>(0);
  const [ajusteMotivo, setAjusteMotivo] = useState('');
  const [ajusteRef, setAjusteRef] = useState('');
  const [deleteTargetOp, setDeleteTargetOp] = useState<OperacionComercial | null>(null);
  const [deleteAlsoOriginCita, setDeleteAlsoOriginCita] = useState(true);

  const liqByOpId = useMemo(() => {
    const map = new Map<string, LiquidacionComercial>();
    liquidacionesComerciales.forEach((l) => map.set(l.operacionId, l));
    return map;
  }, [liquidacionesComerciales]);

  const opById = useMemo(() => {
    const map = new Map<string, OperacionComercial>();
    operaciones.forEach((o) => map.set(o.id, o));
    return map;
  }, [operaciones]);

  const filteredEconomicos = useMemo(() => {
    return datosEconomicos
      .filter((econ) => {
        if (isAdmin && filterAsistente !== 'TODOS' && econ.asistenteOrigenId !== filterAsistente) {
          return false;
        }
        if (filterMoneda !== 'TODAS' && econ.moneda !== filterMoneda) return false;
        if (filterEstado !== 'TODOS' && econ.estadoEconomico !== filterEstado) return false;
        if (filterPeriodo && !econ.fechaCierre.startsWith(filterPeriodo)) return false;
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
          econ.codigoInmueble.toLowerCase().includes(q) ||
          econ.asistenteOrigenNombre.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.fechaCierre.localeCompare(a.fechaCierre));
  }, [datosEconomicos, filterAsistente, filterMoneda, filterEstado, filterPeriodo, searchTerm, isAdmin]);

  // Resumen estrictamente separado por moneda (PEN vs USD)
  const currencySummary = useMemo(
    () => groupCommercialTotalsByCurrency(filteredEconomicos),
    [filteredEconomicos]
  );

  const commercialAsistentes = useMemo(
    () => asistentes.filter((a) => getEffectiveModalidad(a) === 'COMISION_CIERRE'),
    [asistentes]
  );

  const hasFilters =
    searchTerm.trim() !== '' ||
    filterAsistente !== 'TODOS' ||
    filterMoneda !== 'TODAS' ||
    filterEstado !== 'TODOS' ||
    filterPeriodo !== '';

  const openCobroModal = (econ: DatosEconomicosOperacion) => {
    setCobroTarget(econ);
    setCobroFecha(econ.fechaCobro || todayStr);
    setCobroImporte(econ.partePropia);
    setCobroObs(econ.cobroObservacion || '');
    setCobroFile(null);
    setErrorMsg('');
  };

  const openRxhModal = (econ: DatosEconomicosOperacion) => {
    const existingLiq = liqByOpId.get(econ.operacionId);
    setRxhTarget(econ);
    setRxhNumero(existingLiq?.rxhNumero || '');
    setRxhFechaEmision(existingLiq?.rxhFechaEmision || todayStr);
    setRxhFechaRecepcion(existingLiq?.rxhFechaRecepcion || todayStr);
    setRxhRetencion(existingLiq?.retencionAplicable ?? false);
    setRxhFile(null);
    setErrorMsg('');
  };

  const openPagoModal = (econ: DatosEconomicosOperacion) => {
    setPagoTarget(econ);
    setPagoFecha(todayStr);
    setPagoReferencia('');
    setPagoObs('');
    setErrorMsg('');
  };

  const handleConfirmCobro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cobroTarget || !isAdmin) return;
    setErrorMsg('');
    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para confirmar cobros.');
      return;
    }

    const validation = validateFullCollectionMatch(cobroImporte, cobroTarget.partePropia);
    if (!validation.ok) {
      setErrorMsg(validation.error || 'El monto cobrado no coincide con la parte propia esperada.');
      return;
    }
    if (!cobroFecha) {
      setErrorMsg('Ingrese la fecha de cobro.');
      return;
    }

    setIsProcessing(true);
    try {
      let sustento: { url: string; path: string; name: string } | undefined;
      if (cobroFile) {
        const path = `comercial/remax_expo/${cobroTarget.operacionId}/cobro/${Date.now()}_${cobroFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        sustento = await uploadCommercialDocument(path, cobroFile);
      }

      await onRegisterFullCollection(cobroTarget, {
        fechaCobro: cobroFecha,
        importeCobrado: Number(cobroImporte),
        cobroObservacion: cobroObs.trim(),
        cobroSustentoUrl: sustento?.url || cobroTarget.cobroSustentoUrl,
        cobroSustentoNombre: sustento?.name || cobroTarget.cobroSustentoNombre,
        cobroSustentoPath: sustento?.path || cobroTarget.cobroSustentoPath,
      });

      setCobroTarget(null);
      setSuccessMsg(
        `Cobro íntegro confirmado para ${cobroTarget.codigoInmueble}. La operación pasó a RxH pendiente.`
      );
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al registrar el cobro íntegro.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveRxh = async (validateNow: boolean) => {
    if (!rxhTarget) return;
    setErrorMsg('');
    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para registrar el RxH.');
      return;
    }
    if (!rxhNumero.trim()) {
      setErrorMsg('Ingrese el número de Recibo por Honorarios (ej. E001-000123).');
      return;
    }
    if (!rxhFechaEmision) {
      setErrorMsg('Ingrese la fecha de emisión del RxH.');
      return;
    }

    const existingLiq = liqByOpId.get(rxhTarget.operacionId);
    const asObj = asistentes.find((a) => a.id === rxhTarget.asistenteOrigenId);
    const nowIso = new Date().toISOString();

    setIsProcessing(true);
    try {
      let uploaded: { url: string; path: string; name: string } | undefined;
      if (rxhFile) {
        const path = `comercial/remax_expo/${rxhTarget.operacionId}/rxh/${Date.now()}_${rxhFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        uploaded = await uploadCommercialDocument(path, rxhFile);
      }

      const nextRxhEstado = isAdmin && validateNow ? 'VALIDADO' : 'CARGADO';
      const nextEconEstado: EstadoEconomicoOperacion =
        nextRxhEstado === 'VALIDADO' && !rxhRetencion ? 'PENDIENTE_PAGO' : 'RXH_PENDIENTE';

      const compiledLiq: LiquidacionComercial = {
        id: `liqcom-${rxhTarget.operacionId}`,
        operacionId: rxhTarget.operacionId,
        ownerId: 'remax_expo',
        codigoInmueble: rxhTarget.codigoInmueble,
        asistenteId: rxhTarget.asistenteOrigenId,
        asistenteAuthUid: rxhTarget.asistenteOrigenUid,
        asistenteNombre: asObj?.nombreCompleto || rxhTarget.asistenteOrigenNombre,
        asistenteDni: asObj?.dni || existingLiq?.asistenteDni || '',
        asistenteRuc: asObj?.ruc || existingLiq?.asistenteRuc || '',
        asistenteActivoAlPagar: asObj?.activo ?? existingLiq?.asistenteActivoAlPagar ?? true,
        banco: asObj?.banco || existingLiq?.banco || '',
        numeroCuenta: asObj?.numeroCuenta || existingLiq?.numeroCuenta || '',
        cci: asObj?.cci || existingLiq?.cci || '',
        tipoOperacion: rxhTarget.tipoOperacion,
        moneda: rxhTarget.moneda,
        importeComisionBruto: rxhTarget.importeAsistente,
        importeComisionNeto: rxhTarget.importeAsistente,
        retencionAplicable: rxhRetencion,
        estadoEconomico: nextEconEstado,
        fechaCierre: rxhTarget.fechaCierre,
        fechaCobro: rxhTarget.fechaCobro || '',
        rxhNumero: rxhNumero.trim().toUpperCase(),
        rxhFechaEmision,
        rxhFechaRecepcion: isAdmin ? rxhFechaRecepcion || todayStr : existingLiq?.rxhFechaRecepcion || '',
        rxhEstado: nextRxhEstado,
        rxhArchivoUrl: uploaded?.url || existingLiq?.rxhArchivoUrl,
        rxhArchivoNombre: uploaded?.name || existingLiq?.rxhArchivoNombre,
        rxhArchivoPath: uploaded?.path || existingLiq?.rxhArchivoPath,
        ajustesCompensatorios: existingLiq?.ajustesCompensatorios || [],
        createdAt: existingLiq?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await onSaveRxhComercial(rxhTarget, compiledLiq, isAdmin && validateNow);
      setRxhTarget(null);
      setSuccessMsg(
        nextRxhEstado === 'VALIDADO'
          ? rxhRetencion
            ? 'RxH guardado con alerta de retención legal. Regularice antes de emitir pago.'
            : `RxH ${compiledLiq.rxhNumero} validado. Operación lista para pago único.`
          : `RxH ${compiledLiq.rxhNumero} cargado correctamente para validación administrativa.`
      );
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al guardar el Recibo por Honorarios.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagoTarget || !isAdmin) return;
    setErrorMsg('');
    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para ejecutar el pago único.');
      return;
    }

    const liq = liqByOpId.get(pagoTarget.operacionId);
    const check = validateSinglePayoutEligibility(pagoTarget, liq, pagoTarget.importeAsistente);
    if (!check.ok || !liq) {
      setErrorMsg(check.error || 'No se cumplen las condiciones para ejecutar el pago único.');
      return;
    }
    if (!pagoFecha) {
      setErrorMsg('Ingrese la fecha efectiva de pago.');
      return;
    }

    setIsProcessing(true);
    try {
      await onConfirmSingleCommissionPayment(pagoTarget, liq, {
        fechaPago: pagoFecha,
        referenciaPago: pagoReferencia.trim(),
        observaciones: pagoObs.trim(),
      });
      setPagoTarget(null);
      setSuccessMsg(
        `Pago único confirmado (${formatCurrency(pagoTarget.importeAsistente, pagoTarget.moneda)}) para ${pagoTarget.codigoInmueble}.`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al confirmar el pago único de comisión.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveAjuste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ajusteTarget || !isAdmin) return;
    setErrorMsg('');
    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para registrar un ajuste compensatorio.');
      return;
    }
    if (!ajusteMonto || ajusteMonto === 0) {
      setErrorMsg('Ingrese un monto de ajuste distinto de cero (positivo o negativo).');
      return;
    }
    if (ajusteMotivo.trim().length < 8) {
      setErrorMsg('Ingrese un motivo detallado del ajuste compensatorio (mínimo 8 caracteres).');
      return;
    }

    const nuevoAjuste: AjusteCompensatorioComision = {
      id: `aj-${Date.now().toString(36)}`,
      fecha: new Date().toISOString(),
      monto: Number(ajusteMonto),
      moneda: ajusteTarget.moneda,
      motivo: ajusteMotivo.trim(),
      usuario: currentUserName,
      referencia: ajusteRef.trim() || undefined,
    };

    setIsProcessing(true);
    try {
      await onAddCompensatoryAdjustment(ajusteTarget, nuevoAjuste);
      setAjusteTarget(null);
      setAjusteMonto(0);
      setAjusteMotivo('');
      setAjusteRef('');
      setSuccessMsg('Ajuste compensatorio auditado registrado sin alterar el pago original.');
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al registrar el ajuste compensatorio.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in" id="liquidacion_comisiones_root">
      {/* Cabecera */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-emerald-400" />
            {isAdmin ? 'Liquidación de comisiones comerciales' : 'Mis comisiones'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {isAdmin
              ? 'Control por operación cerrada: cobro íntegro, validación de RxH y pago único en PEN o USD (nunca mezclados).'
              : 'Detalle de sus comisiones comerciales por operación cerrada, carga de Recibo por Honorarios y estado de pago.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filteredEconomicos.length === 0}
            onClick={() =>
              exportComisionesConsolidadasToExcel(filteredEconomicos, liquidacionesComerciales, {
                includeAdminColumns: isAdmin,
                scopeLabel: hasFilters
                  ? `Filtrado (${filteredEconomicos.length} registros)`
                  : `Consolidado (${filteredEconomicos.length} registros)`,
                config,
              })
            }
            className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            id="comisiones_export_excel_btn"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel (.xlsx)
          </button>
          <span className="px-3 py-1.5 bg-[#0B1120] border border-emerald-500/35 rounded-xl text-xs font-bold text-emerald-300">
            Modalidad: Comisión sobre cierre
          </span>
        </div>
      </div>

      {/* Alertas */}
      {errorMsg && (
        <div
          className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start gap-2.5 text-rose-200 text-xs sm:text-sm"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-emerald-200 text-xs sm:text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Resumen estrictamente separado por moneda (PEN y USD nunca sumados) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {(['USD', 'PEN'] as MonedaComercial[]).map((moneda) => {
          const bucket = moneda === 'USD' ? currencySummary.USD : currencySummary.PEN;
          return (
            <div
              key={moneda}
              className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-4 sm:p-5 space-y-3 tabular-nums"
            >
              <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                <h3 className="text-sm font-bold text-white">
                  Resumen en {formatMonedaTag(moneda)}
                </h3>
                <span className="text-xs text-slate-400">
                  {bucket.operaciones} {bucket.operaciones === 1 ? 'operación' : 'operaciones'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-2.5">
                  <span className="text-slate-400 block">Pendiente cobro</span>
                  <strong className="text-indigo-300 text-sm block mt-0.5">
                    {formatCurrency(bucket.asistentePorCobrar, moneda)}
                  </strong>
                </div>
                <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-2.5">
                  <span className="text-slate-400 block">Por pagar / RxH</span>
                  <strong className="text-amber-300 text-sm block mt-0.5">
                    {formatCurrency(bucket.asistentePendientePago, moneda)}
                  </strong>
                </div>
                <div className="bg-[#0B1120] border border-emerald-500/30 rounded-lg p-2.5">
                  <span className="text-emerald-300 block">Pagadas</span>
                  <strong className="text-emerald-400 text-sm block mt-0.5">
                    {formatCurrency(bucket.asistentePagada, moneda)}
                  </strong>
                </div>

                {isAdmin && (
                  <>
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-2.5">
                      <span className="text-slate-400 block">Parte propia</span>
                      <strong className="text-sky-300 block mt-0.5">
                        {formatCurrency(bucket.partePropia, moneda)}
                      </strong>
                    </div>
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-2.5">
                      <span className="text-slate-400 block">Oficina RE/MAX</span>
                      <strong className="text-slate-200 block mt-0.5">
                        {formatCurrency(bucket.oficina, moneda)}
                      </strong>
                    </div>
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-2.5">
                      <span className="text-slate-400 block">Neto final Oscar</span>
                      <strong className="text-white block mt-0.5">
                        {formatCurrency(bucket.oscarFinal, moneda)}
                      </strong>
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filtros */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Código inmueble o colaborador..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>

          {isAdmin && (
            <select
              value={filterAsistente}
              onChange={(e) => setFilterAsistente(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
            >
              <option value="TODOS">Todos los asistentes</option>
              {commercialAsistentes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombreCompleto} {!a.activo ? '(Inactivo)' : ''}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterMoneda}
            onChange={(e) => setFilterMoneda(e.target.value as 'TODAS' | MonedaComercial)}
            className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
          >
            <option value="TODAS">PEN y USD (separados)</option>
            <option value="USD">Solo USD (US$)</option>
            <option value="PEN">Solo PEN (S/)</option>
          </select>

          <select
            value={filterEstado}
            onChange={(e) =>
              setFilterEstado(e.target.value as 'TODOS' | EstadoEconomicoOperacion)
            }
            className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
          >
            <option value="TODOS">Todos los estados económicos</option>
            <option value="CERRADA_PENDIENTE_COBRO">Cerrada · Pendiente de cobro</option>
            <option value="RXH_PENDIENTE">RxH pendiente</option>
            <option value="PENDIENTE_PAGO">Pendiente de pago</option>
            <option value="PAGADA">Pagada (pago único)</option>
          </select>

          <input
            type="month"
            value={filterPeriodo}
            onChange={(e) => setFilterPeriodo(e.target.value)}
            className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
          />
        </div>

        {hasFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setFilterAsistente('TODOS');
                setFilterMoneda('TODAS');
                setFilterEstado('TODOS');
                setFilterPeriodo('');
              }}
              className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {/* Listado de operaciones liquidadas / por liquidar */}
      {filteredEconomicos.length === 0 ? (
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-10 text-center space-y-2">
          <Info className="w-8 h-8 text-slate-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-200">
            No hay operaciones comerciales cerradas en esta vista
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {isAdmin
              ? 'Cuando registre y congele un cierre en Operaciones inmobiliarias aparecerá aquí para cobro íntegro, RxH y pago único.'
              : 'Cuando se cierre formalmente una operación originada por usted aparecerá aquí su liquidación y seguimiento de pago.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEconomicos.map((econ) => {
            const liq = liqByOpId.get(econ.operacionId);
            const op = opById.get(econ.operacionId);
            const asObj = asistentes.find((a) => a.id === econ.asistenteOrigenId);
            const isAssistantInactive = asObj ? !asObj.activo : false;
            const canAssistantUploadRxh =
              !isAdmin &&
              permisosComercial.puedeSubirRxh &&
              (econ.estadoEconomico === 'RXH_PENDIENTE' ||
                econ.estadoEconomico === 'COBRADA_INTEGRA');

            return (
              <div
                key={econ.id}
                className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl overflow-hidden"
              >
                {/* Encabezado de tarjeta */}
                <div className="px-5 py-3.5 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-bold text-white tabular-nums">
                      {econ.codigoInmueble}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#16223B] border border-[#2A3B5C] text-[11px] font-bold text-sky-300">
                      {econ.tipoOperacion} · {econ.moneda}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded text-xs ${getEstadoEconomicoBadge(
                        econ.estadoEconomico
                      )}`}
                    >
                      {getEstadoEconomicoLabel(econ.estadoEconomico)}
                    </span>
                    {isAssistantInactive && (
                      <span className="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-500/40 text-amber-200 text-[11px] font-bold">
                        Colaborador inactivo · Derecho económico preservado
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-400 tabular-nums">
                    Cierre: <strong className="text-slate-200">{formatToDDMMYYYY(econ.fechaCierre)}</strong>
                    {econ.fechaCobro && (
                      <>
                        {' '}
                        · Cobro:{' '}
                        <strong className="text-emerald-300">
                          {formatToDDMMYYYY(econ.fechaCobro)}
                        </strong>
                      </>
                    )}
                  </div>
                </div>

                {/* Cuerpo: desglose en cascada */}
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3 space-y-1">
                      <span className="text-slate-400 block">Colaborador origen</span>
                      <strong className="text-white text-sm block">
                        {econ.asistenteOrigenNombre}
                      </strong>
                      <span className="text-slate-400 block">
                        {op?.distritoPropiedad || 'Lima'} · {getRepartoLabel(econ.repartoTipo)}
                      </span>
                    </div>

                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3 space-y-1">
                      <span className="text-slate-400 block">Cierre y comisión total</span>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Cierre:</span>
                        <strong className="text-white">
                          {formatCurrency(econ.importeCierre, econ.moneda)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Comisión total:</span>
                        <strong className="text-slate-200">
                          {formatCurrency(econ.comisionTotal, econ.moneda)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Parte propia ({econ.repartoOscar}%):</span>
                        <strong className="text-sky-300">
                          {formatCurrency(econ.partePropia, econ.moneda)}
                        </strong>
                      </div>
                    </div>

                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-3 space-y-1">
                      <span className="text-slate-400 block">Distribución interna</span>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Oficina RE/MAX:</span>
                        <strong className="text-slate-200">
                          {formatCurrency(econ.importeOficina, econ.moneda)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          Oscar inicial ({econ.participacionOscar}%):
                        </span>
                        <strong className="text-slate-200">
                          {formatCurrency(econ.importeOscarInicial, econ.moneda)}
                        </strong>
                      </div>
                      {isAdmin && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">Neto final Oscar:</span>
                          <strong className="text-white">
                            {formatCurrency(econ.importeOscarFinal, econ.moneda)}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="bg-emerald-950/25 border border-emerald-500/35 rounded-xl p-3 space-y-1">
                      <span className="text-emerald-300 font-bold block">
                        Comisión asistente ({econ.participacionAsistente}%)
                      </span>
                      <strong className="text-emerald-400 text-lg block">
                        {formatCurrency(econ.importeAsistente, econ.moneda)}
                      </strong>
                      {liq?.rxhNumero ? (
                        <div className="text-[11px] text-slate-300">
                          RxH: <strong>{liq.rxhNumero}</strong> ({liq.rxhEstado})
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400">RxH aún no registrado</div>
                      )}
                      {liq?.fechaPago && (
                        <div className="text-[11px] text-emerald-300">
                          Pagado el {formatToDDMMYYYY(liq.fechaPago)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Alerta retención legal si fue marcada */}
                  {liq?.retencionAplicable && (
                    <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Pago bloqueado por retención legal aplicable:</strong> el RxH señala retención de 4ta categoría (importe neto distinto al bruto). Regularice la constancia de suspensión o el tratamiento tributario antes de emitir el pago único.
                      </span>
                    </div>
                  )}

                  {/* Ajustes compensatorios auditados (si existen) */}
                  {liq?.ajustesCompensatorios && liq.ajustesCompensatorios.length > 0 && (
                    <div className="p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl text-xs space-y-1.5">
                      <span className="font-bold text-amber-300 block">
                        Ajustes compensatorios auditados ({liq.ajustesCompensatorios.length})
                      </span>
                      {liq.ajustesCompensatorios.map((aj) => (
                        <div
                          key={aj.id}
                          className="flex flex-wrap justify-between gap-2 text-slate-300 border-t border-[#1E2D4A] pt-1.5 tabular-nums"
                        >
                          <span>
                            {formatToDDMMYYYY(aj.fecha.slice(0, 10))} · {aj.motivo} ({aj.usuario})
                          </span>
                          <strong
                            className={aj.monto >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                          >
                            {aj.monto >= 0 ? '+' : ''}
                            {formatCurrency(aj.monto, aj.moneda)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Barra de acciones */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E2D4A]">
                    <div className="flex flex-wrap items-center gap-2">
                      {getSafeHttpUrl(econ.cobroSustentoUrl) && (
                        <a
                          href={getSafeHttpUrl(econ.cobroSustentoUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-sky-300 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                        >
                          Sustento cobro
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {getSafeHttpUrl(liq?.rxhArchivoUrl) && (
                        <a
                          href={getSafeHttpUrl(liq?.rxhArchivoUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-emerald-300 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                        >
                          Ver RxH adjunto
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {liq && op && (
                        <>
                          <button
                            type="button"
                            onClick={() => exportCommercialSettlementToPDF(op, econ, liq, config)}
                            className="px-2.5 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-sky-400" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => exportCommercialSettlementToTXT(op, econ, liq, config)}
                            className="px-2.5 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-400" />
                            TXT
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Paso 1: Cobro íntegro (Admin) */}
                      {isAdmin && econ.estadoEconomico === 'CERRADA_PENDIENTE_COBRO' && (
                        <button
                          type="button"
                          onClick={() => openCobroModal(econ)}
                          className="px-3.5 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Confirmar cobro íntegro
                        </button>
                      )}

                      {/* Paso 2: RxH (Asistente carga / Admin registra y valida) */}
                      {((isAdmin &&
                        (econ.estadoEconomico === 'RXH_PENDIENTE' ||
                          econ.estadoEconomico === 'COBRADA_INTEGRA' ||
                          econ.estadoEconomico === 'PENDIENTE_PAGO')) ||
                        canAssistantUploadRxh) && (
                        <button
                          type="button"
                          onClick={() => openRxhModal(econ)}
                          className="px-3.5 py-2 bg-amber-950/50 hover:bg-amber-900/50 border border-amber-500/40 text-amber-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          {isAdmin
                            ? liq?.rxhEstado === 'VALIDADO'
                              ? 'Revisar RxH'
                              : 'Registrar / Validar RxH'
                            : liq?.rxhNumero
                            ? 'Actualizar mi RxH'
                            : 'Cargar mi RxH'}
                        </button>
                      )}

                      {/* Paso 3: Pago único (Admin) */}
                      {isAdmin && econ.estadoEconomico === 'PENDIENTE_PAGO' && (
                        <button
                          type="button"
                          onClick={() => openPagoModal(econ)}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Confirmar pago único
                        </button>
                      )}

                      {/* Paso 4: Ajuste compensatorio auditado si PAGADA */}
                      {isAdmin && econ.estadoEconomico === 'PAGADA' && liq && (
                        <button
                          type="button"
                          onClick={() => {
                            setAjusteTarget(liq);
                            setAjusteMonto(0);
                            setAjusteMotivo('');
                            setAjusteRef('');
                          }}
                          className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-amber-300 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          Ajuste compensatorio
                        </button>
                      )}

                      {isAdmin && onDeleteOperacion && op && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTargetOp(op);
                            setDeleteAlsoOriginCita(true);
                          }}
                          className="px-3 py-1.5 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/40 text-rose-300 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal 1: Confirmar Cobro Íntegro */}
      {cobroTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Confirmar cobro íntegro · {cobroTarget.codigoInmueble}
              </h3>
              <button
                type="button"
                onClick={() => setCobroTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmCobro} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Parte propia esperada (100%):</span>
                  <strong className="text-sky-300">
                    {formatCurrency(cobroTarget.partePropia, cobroTarget.moneda)}
                  </strong>
                </div>
                <p className="text-[11px] text-slate-400">
                  No se permiten cobros parciales. El importe cobrado debe coincidir exactamente con la parte propia.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Fecha de cobro *</label>
                  <input
                    type="date"
                    value={cobroFecha}
                    onChange={(e) => setCobroFecha(e.target.value)}
                    required
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    Importe cobrado ({cobroTarget.moneda}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={cobroImporte}
                    onChange={(e) => setCobroImporte(Number(e.target.value) || 0)}
                    required
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-sky-300 font-bold tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Sustento de cobro (PDF / imagen máx. 5 MB, opcional)
                </label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setCobroFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#16223B] file:text-sky-300 file:font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Observación</label>
                <input
                  type="text"
                  value={cobroObs}
                  onChange={(e) => setCobroObs(e.target.value)}
                  placeholder="Nro. de operación bancaria o voucher"
                  className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCobroTarget(null)}
                  className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessing || !cloudOnline}
                  className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? 'Guardando...' : 'Confirmar cobro íntegro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Recibo por Honorarios (RxH) */}
      {rxhTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-amber-400" />
                Recibo por Honorarios · {rxhTarget.codigoInmueble}
              </h3>
              <button
                type="button"
                onClick={() => setRxhTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Importe exacto a emitir:</span>
                  <strong className="text-emerald-400 text-sm">
                    {formatCurrency(rxhTarget.importeAsistente, rxhTarget.moneda)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Receptor:</span>
                  <strong className="text-white">
                    {config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">R.U.C.:</span>
                  <strong className="text-white">{config.rucEmpresa || '10077932823'}</strong>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Número de RxH (serie y correlativo) *
                </label>
                <input
                  type="text"
                  value={rxhNumero}
                  onChange={(e) => setRxhNumero(e.target.value.toUpperCase())}
                  placeholder="Ej. E001-000045"
                  className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Fecha de emisión *</label>
                  <input
                    type="date"
                    value={rxhFechaEmision}
                    onChange={(e) => setRxhFechaEmision(e.target.value)}
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </div>
                {isAdmin && (
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      Fecha de recepción
                    </label>
                    <input
                      type="date"
                      value={rxhFechaRecepcion}
                      onChange={(e) => setRxhFechaRecepcion(e.target.value)}
                      className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1 flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  Adjuntar archivo RxH (PDF / imagen máx. 5 MB)
                </label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setRxhFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#16223B] file:text-sky-300 file:font-bold"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={rxhRetencion}
                  onChange={(e) => setRxhRetencion(e.target.checked)}
                  className="mt-0.5 rounded border-[#2A3B5C]"
                />
                <span className="text-slate-300 leading-relaxed">
                  Aplica retención legal de 4ta categoría (si se marca, el sistema bloqueará el pago automático hasta regularizar la constancia de suspensión o el tratamiento tributario).
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRxhTarget(null)}
                  className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isProcessing || !cloudOnline}
                  onClick={() => handleSaveRxh(false)}
                  className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg font-bold cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? 'Guardando...' : 'Guardar RxH'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={isProcessing || !cloudOnline}
                    onClick={() => handleSaveRxh(true)}
                    className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Validando...' : 'Guardar y validar RxH'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Confirmar Pago Único */}
      {pagoTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                Confirmar pago único · {pagoTarget.codigoInmueble}
              </h3>
              <button
                type="button"
                onClick={() => setPagoTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPago} className="p-5 space-y-4 text-xs">
              <div className="p-3.5 bg-emerald-950/30 border border-emerald-500/40 rounded-xl space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-300">Beneficiario:</span>
                  <strong className="text-white">{pagoTarget.asistenteOrigenNombre}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Importe pago único (100%):</span>
                  <strong className="text-emerald-400 text-base">
                    {formatCurrency(pagoTarget.importeAsistente, pagoTarget.moneda)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">RxH validado:</span>
                  <strong className="text-white">
                    {liqByOpId.get(pagoTarget.operacionId)?.rxhNumero}
                  </strong>
                </div>
                <p className="text-[11px] text-slate-400 pt-1 border-t border-emerald-500/20">
                  Esta acción ejecuta una transacción atómica idempotente en Firebase. Una vez pagada, la liquidación quedará bloqueada contra pagos duplicados.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Fecha de pago *</label>
                  <input
                    type="date"
                    value={pagoFecha}
                    onChange={(e) => setPagoFecha(e.target.value)}
                    required
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    Nro. operación / referencia
                  </label>
                  <input
                    type="text"
                    value={pagoReferencia}
                    onChange={(e) => setPagoReferencia(e.target.value)}
                    placeholder="Ej. TRF-998812"
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">Observaciones</label>
                <input
                  type="text"
                  value={pagoObs}
                  onChange={(e) => setPagoObs(e.target.value)}
                  placeholder="Detalle del abono bancario"
                  className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPagoTarget(null)}
                  className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessing || !cloudOnline}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? 'Ejecutando pago...' : 'Confirmar pago único'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Ajuste Compensatorio Auditado */}
      {ajusteTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                Ajuste compensatorio auditado · {ajusteTarget.codigoInmueble}
              </h3>
              <button
                type="button"
                onClick={() => setAjusteTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAjuste} className="p-5 space-y-4 text-xs">
              <p className="text-slate-300 leading-relaxed">
                El pago original ({formatCurrency(ajusteTarget.importeComisionNeto, ajusteTarget.moneda)}) permanece inmutable. Este registro añade un ajuste compensatorio en el historial auditado.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    Monto ajuste ({ajusteTarget.moneda}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={ajusteMonto || ''}
                    onChange={(e) => setAjusteMonto(Number(e.target.value) || 0)}
                    placeholder="Ej. 50 o -50"
                    required
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Referencia</label>
                  <input
                    type="text"
                    value={ajusteRef}
                    onChange={(e) => setAjusteRef(e.target.value)}
                    placeholder="Nota de crédito / ref."
                    className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Motivo de auditoría *
                </label>
                <input
                  type="text"
                  value={ajusteMotivo}
                  onChange={(e) => setAjusteMotivo(e.target.value)}
                  placeholder="Explique la causa del ajuste compensatorio"
                  required
                  className="w-full py-2 px-3 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAjusteTarget(null)}
                  className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessing || !cloudOnline}
                  className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? 'Registrando...' : 'Registrar ajuste'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal confirmar eliminación definitiva de operación y liquidación (solo Admin) */}
      {deleteTargetOp && isAdmin && onDeleteOperacion && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-rose-500/40 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Eliminar operación y liquidación
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetOp(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-300">
              <p className="leading-relaxed">
                Se eliminará permanentemente la operación{' '}
                <strong className="text-white">{deleteTargetOp.inmuebleCodigo}</strong> ({deleteTargetOp.asistenteOrigenNombre}) en <strong>Operaciones inmobiliarias</strong>, su cierre económico y esta entrada en <strong>Liquidación de comisiones</strong>.
              </p>
              <label className="flex items-start gap-2.5 p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteAlsoOriginCita}
                  onChange={(e) => setDeleteAlsoOriginCita(e.target.checked)}
                  className="mt-0.5 rounded border-[#2A3B5C]"
                />
                <span className="text-slate-200 leading-relaxed">
                  También eliminar el registro de prospección / cita de origen en <strong>Registros</strong> y liberar el número de teléfono.
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetOp(null)}
                  className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={async () => {
                    setErrorMsg('');
                    setSuccessMsg('');
                    setIsProcessing(true);
                    try {
                      await onDeleteOperacion(deleteTargetOp, {
                        deleteOriginCita: deleteAlsoOriginCita,
                      });
                      setSuccessMsg(
                        `Operación ${deleteTargetOp.inmuebleCodigo} y sus registros vinculados eliminados definitivamente.`
                      );
                      setDeleteTargetOp(null);
                      setTimeout(() => setSuccessMsg(''), 5000);
                    } catch (err: any) {
                      setErrorMsg(err?.message || 'No se pudo eliminar la operación.');
                    } finally {
                      setIsProcessing(false);
                    }
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isProcessing ? 'Eliminando...' : 'Eliminar de todos lados'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
