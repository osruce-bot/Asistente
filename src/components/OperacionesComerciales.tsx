/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Briefcase,
  PlusCircle,
  Search,
  RotateCcw,
  Eye,
  X,
  AlertCircle,
  CheckCircle2,
  Building2,
  Calendar,
  History,
  Lock,
  Calculator,
  Video,
  Globe,
  ArrowRight,
  Info,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Asistente,
  Cita,
  CondicionIgv,
  ConfigGeneral,
  DatosEconomicosOperacion,
  DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  EstadoOperacionComercial,
  InteresadoComercialEntry,
  MetodoComision,
  ModalidadColaborador,
  MonedaComercial,
  OperacionComercial,
  OperacionHistorialEntry,
  PermisosAsistenteComercial,
  TipoOperacionCita,
  TipoRepartoColega,
} from '../types';
import {
  ALL_OP_STATES_ORDERED,
  ASSISTANT_ALLOWED_OP_STATES,
  calculateCommercialWaterfall,
  getEffectiveModalidad,
  getEstadoEconomicoBadge,
  getEstadoEconomicoLabel,
  getOperacionEstadoBadge,
  getOperacionEstadoLabel,
  getRepartoLabel,
  resolveEffectiveCommercialCondition,
} from '../utils/commercial';
import { formatCurrency } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';

interface OperacionesComercialesProps {
  operaciones: OperacionComercial[];
  datosEconomicos: DatosEconomicosOperacion[];
  citas: Cita[];
  asistentes: Asistente[];
  config: ConfigGeneral;
  userRole: 'admin' | 'asistente' | null;
  userModalidad: ModalidadColaborador;
  currentUserName: string;
  currentAsistenteId?: string;
  currentAuthUid?: string;
  permisosComercial?: PermisosAsistenteComercial;
  cloudOnline: boolean;
  preselectedCitaId?: string | null;
  onClearPreselectedCita?: () => void;
  onSaveOperacion: (op: OperacionComercial, auditDetail: string) => Promise<void>;
  onSaveDatosEconomicos: (
    econ: DatosEconomicosOperacion,
    opUpdated: OperacionComercial,
    auditDetail: string
  ) => Promise<void>;
  onDeleteOperacion?: (
    op: OperacionComercial,
    options?: { deleteOriginCita?: boolean }
  ) => Promise<void>;
  onGoToComisiones?: () => void;
}

export default function OperacionesComerciales({
  operaciones,
  datosEconomicos,
  citas,
  asistentes,
  config,
  userRole,
  userModalidad,
  currentUserName,
  currentAsistenteId,
  currentAuthUid,
  permisosComercial = DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  cloudOnline,
  preselectedCitaId,
  onClearPreselectedCita,
  onSaveOperacion,
  onSaveDatosEconomicos,
  onDeleteOperacion,
  onGoToComisiones,
}: OperacionesComercialesProps) {
  const isAdmin = userRole === 'admin';
  const hasAccess = isAdmin || (userRole === 'asistente' && userModalidad === 'COMISION_CIERRE');

  if (!hasAccess) {
    return (
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-8 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Acceso restringido</h3>
        <p className="text-sm text-slate-400">
          El módulo de Operaciones inmobiliarias corresponde exclusivamente a la modalidad Comisión sobre cierre y al perfil Administrador.
        </p>
      </div>
    );
  }

  const todayStr = getLocalDateString();

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [filterEstado, setFilterEstado] = useState<string>('TODOS');
  const [filterTipo, setFilterTipo] = useState<string>('TODOS');
  const [filterAsistente, setFilterAsistente] = useState<string>('TODOS');

  // Mensajes
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Modal crear operación desde cita comercial
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedCitaId, setSelectedCitaId] = useState('');
  const [inmuebleCodigo, setInmuebleCodigo] = useState('');
  const [initialEstado, setInitialEstado] = useState<EstadoOperacionComercial>(
    EstadoOperacionComercial.CITA_AGENDADA
  );
  const [initialNota, setInitialNota] = useState('');
  const [duplicateOverrideMotivo, setDuplicateOverrideMotivo] = useState('');

  // Panel detalle / cambio de estado
  const [activeOpId, setActiveOpId] = useState<string | null>(null);
  const [nextEstado, setNextEstado] = useState<EstadoOperacionComercial>(
    EstadoOperacionComercial.CONTACTADO
  );
  const [estadoNota, setEstadoNota] = useState('');
  const [isReprogramacion, setIsReprogramacion] = useState(false);
  const [reprogFecha, setReprogFecha] = useState('');
  const [reprogHora, setReprogHora] = useState('');
  const [audiovisualNotas, setAudiovisualNotas] = useState('');
  const [portalUrls, setPortalUrls] = useState('');

  // Registro de interesados, visitas a inmuebles y ofertas (métricas comerciales reales)
  const [leadNombre, setLeadNombre] = useState('');
  const [leadCelular, setLeadCelular] = useState('');
  const [leadEstadoAtencion, setLeadEstadoAtencion] =
    useState<InteresadoComercialEntry['estadoAtencion']>('CONTACTADO');
  const [leadVisitaEstado, setLeadVisitaEstado] =
    useState<InteresadoComercialEntry['visitaEstado']>('NINGUNA');
  const [leadFechaVisita, setLeadFechaVisita] = useState('');
  const [leadOfertaEstado, setLeadOfertaEstado] =
    useState<InteresadoComercialEntry['ofertaEstado']>('NINGUNA');
  const [leadFechaSeguimiento, setLeadFechaSeguimiento] = useState('');
  const [leadNotas, setLeadNotas] = useState('');
  const [savingLead, setSavingLead] = useState(false);

  // Modal cierre comercial / motor económico (solo Admin)
  const [econModalOp, setEconModalOp] = useState<OperacionComercial | null>(null);
  const [econMoneda, setEconMoneda] = useState<MonedaComercial>('USD');
  const [econPrecioPublicacion, setEconPrecioPublicacion] = useState<number>(0);
  const [econImporteCierre, setEconImporteCierre] = useState<number>(0);
  const [econFechaCierre, setEconFechaCierre] = useState<string>(todayStr);
  const [econMetodo, setEconMetodo] = useState<MetodoComision>('PORCENTAJE');
  const [econPorcentaje, setEconPorcentaje] = useState<number>(5);
  const [econImporteFijo, setEconImporteFijo] = useState<number>(0);
  const [econCondicionIgv, setEconCondicionIgv] = useState<CondicionIgv>('INCLUIDO');
  const [econTasaIgv, setEconTasaIgv] = useState<number>(18);
  const [econReparto, setEconReparto] = useState<TipoRepartoColega>('INDIVIDUAL');
  const [econColegaNombre, setEconColegaNombre] = useState('');
  const [econColegaOficina, setEconColegaOficina] = useState('');
  const [econPartOscar, setEconPartOscar] = useState<number>(45);
  const [econPartAsistente, setEconPartAsistente] = useState<number>(20);
  const [econCorreccionMotivo, setEconCorreccionMotivo] = useState('');

  // Modal eliminar operación completa (solo Admin)
  const [deleteTargetOp, setDeleteTargetOp] = useState<OperacionComercial | null>(null);
  const [deleteAlsoOriginCita, setDeleteAlsoOriginCita] = useState(true);
  const [isDeletingOp, setIsDeletingOp] = useState(false);

  const economicByOpId = useMemo(() => {
    const map = new Map<string, DatosEconomicosOperacion>();
    datosEconomicos.forEach((d) => map.set(d.operacionId, d));
    return map;
  }, [datosEconomicos]);

  const activeAsistentesIds = useMemo(
    () => new Set(asistentes.filter((a) => a.activo).map((a) => a.id)),
    [asistentes]
  );

  const activeOperaciones = useMemo(
    () => operaciones.filter((op) => activeAsistentesIds.has(op.asistenteOrigenId)),
    [operaciones, activeAsistentesIds]
  );

  const commercialCitas = useMemo(() => {
    return citas.filter((c) => {
      if (!activeAsistentesIds.has(c.asistenteId)) return false;
      if (c.modalidadOrigen === 'COMISION_CIERRE') return true;
      const as = asistentes.find((a) => a.id === c.asistenteId);
      return getEffectiveModalidad(as) === 'COMISION_CIERRE';
    });
  }, [citas, asistentes, activeAsistentesIds]);

  const generateInmuebleCode = () => {
    const year = new Date().getFullYear();
    const seq = String(operaciones.length + 1).padStart(4, '0');
    const rand = Math.random().toString(36).substring(2, 4).toUpperCase();
    return `INM-${year}-${seq}${rand}`;
  };

  // Manejar apertura directa desde Registros ("Crear / Ver operación")
  useEffect(() => {
    if (!preselectedCitaId) return;
    const existing = operaciones.find((o) => o.citaId === preselectedCitaId);
    if (existing) {
      setActiveOpId(existing.id);
    } else {
      setSelectedCitaId(preselectedCitaId);
      setInmuebleCodigo(generateInmuebleCode());
      setInitialEstado(
        isAdmin ? EstadoOperacionComercial.CAPTADO : EstadoOperacionComercial.CITA_AGENDADA
      );
      setInitialNota('');
      setDuplicateOverrideMotivo('');
      setShowCreateModal(true);
    }
    onClearPreselectedCita?.();
  }, [preselectedCitaId]);

  const activeOp = useMemo(
    () => (activeOpId ? activeOperaciones.find((o) => o.id === activeOpId) || null : null),
    [activeOpId, activeOperaciones]
  );

  useEffect(() => {
    if (!activeOp) return;
    setNextEstado(activeOp.estado);
    setEstadoNota('');
    setIsReprogramacion(false);
    setReprogFecha(activeOp.fechaCitaAgendada || '');
    setReprogHora(activeOp.horaCitaAgendada || '');
    setAudiovisualNotas(activeOp.produccionAudiovisualNotas || '');
    setPortalUrls(activeOp.portalUrls || '');
  }, [activeOp?.id]);

  const selectedCitaForCreate = useMemo(
    () => commercialCitas.find((c) => c.id === selectedCitaId) || null,
    [commercialCitas, selectedCitaId]
  );

  const existingActiveOpForSelectedCita = useMemo(() => {
    if (!selectedCitaId) return null;
    return (
      operaciones.find(
        (o) =>
          o.citaId === selectedCitaId &&
          o.estado !== EstadoOperacionComercial.CANCELADO &&
          o.estado !== EstadoOperacionComercial.NO_CAPTADO
      ) || null
    );
  }, [operaciones, selectedCitaId]);

  const openEconModal = (op: OperacionComercial) => {
    if (!isAdmin) return;
    const existing = economicByOpId.get(op.id);
    const origenAsistente = asistentes.find((a) => a.id === op.asistenteOrigenId);
    const defaultCond = resolveEffectiveCommercialCondition(
      origenAsistente,
      config,
      existing?.fechaCierre || op.fechaCierre || todayStr
    );

    setEconModalOp(op);
    setEconMoneda(existing?.moneda || (op.tipoOperacion === TipoOperacionCita.VENTA ? 'USD' : 'PEN'));
    setEconPrecioPublicacion(existing?.precioPublicacion ?? 0);
    setEconImporteCierre(existing?.importeCierre ?? 0);
    setEconFechaCierre(existing?.fechaCierre || op.fechaCierre || todayStr);
    setEconMetodo(existing?.metodoComision || 'PORCENTAJE');
    setEconPorcentaje(existing?.porcentajePactado ?? (op.tipoOperacion === TipoOperacionCita.VENTA ? 5 : 100));
    setEconImporteFijo(existing?.importeFijo ?? 0);
    setEconCondicionIgv(existing?.condicionIgv || 'INCLUIDO');
    setEconTasaIgv(existing?.tasaIgv ?? 18);
    setEconReparto(existing?.repartoTipo || 'INDIVIDUAL');
    setEconColegaNombre(existing?.colegaNombre || '');
    setEconColegaOficina(existing?.colegaOficina || '');
    setEconPartOscar(existing?.participacionOscar ?? defaultCond.participacionOscar ?? 45);
    setEconPartAsistente(
      existing?.participacionAsistente ?? defaultCond.participacionAsistente ?? 20
    );
    setEconCorreccionMotivo('');
    setErrorMsg('');
  };

  const waterfallPreview = useMemo(() => {
    return calculateCommercialWaterfall({
      importeCierre: econImporteCierre,
      metodoComision: econMetodo,
      porcentajePactado: econPorcentaje,
      importeFijo: econImporteFijo,
      condicionIgv: econCondicionIgv,
      tasaIgv: econTasaIgv,
      repartoTipo: econReparto,
      participacionOscar: econPartOscar,
      participacionAsistente: econPartAsistente,
    });
  }, [
    econImporteCierre,
    econMetodo,
    econPorcentaje,
    econImporteFijo,
    econCondicionIgv,
    econTasaIgv,
    econReparto,
    econPartOscar,
    econPartAsistente,
  ]);

  const handleCreateOperacion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para registrar operaciones comerciales.');
      return;
    }
    if (!selectedCitaForCreate) {
      setErrorMsg('Seleccione un registro de prospección de modalidad comercial.');
      return;
    }
    if (!inmuebleCodigo.trim()) {
      setErrorMsg('Ingrese el código de inmueble de la operación.');
      return;
    }

    if (existingActiveOpForSelectedCita) {
      if (!isAdmin) {
        setErrorMsg(
          `Este prospecto ya tiene una operación activa (${existingActiveOpForSelectedCita.inmuebleCodigo}). No se permiten operaciones duplicadas.`
        );
        return;
      }
      if (duplicateOverrideMotivo.trim().length < 8) {
        setErrorMsg(
          'Ya existe una operación activa para este prospecto. Para autorizar una segunda operación, ingrese una justificación administrativa detallada (mínimo 8 caracteres).'
        );
        return;
      }
    }

    const allowedStates = isAdmin ? ALL_OP_STATES_ORDERED : ASSISTANT_ALLOWED_OP_STATES;
    const safeInitialState = allowedStates.includes(initialEstado)
      ? initialEstado
      : EstadoOperacionComercial.CITA_AGENDADA;

    const origenAsistente = asistentes.find((a) => a.id === selectedCitaForCreate.asistenteId);
    const nowIso = new Date().toISOString();
    const newId = `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const firstHistory: OperacionHistorialEntry = {
      fecha: nowIso,
      estadoAnterior: 'INICIO',
      estadoNuevo: safeInitialState,
      usuario: currentUserName,
      rol: isAdmin ? 'ADMIN' : 'ASISTENTE',
      nota:
        initialNota.trim() ||
        `Operación creada desde registro #${selectedCitaForCreate.id.slice(0, 8)}`,
    };

    const newOp: OperacionComercial = {
      id: newId,
      ownerId: 'remax_expo',
      citaId: selectedCitaForCreate.id,
      inmuebleCodigo: inmuebleCodigo.trim().toUpperCase(),
      asistenteOrigenId: selectedCitaForCreate.asistenteId,
      asistenteOrigenNombre:
        origenAsistente?.nombreCompleto || selectedCitaForCreate.asistenteNombre,
      asistenteOrigenUid:
        origenAsistente?.authUid ||
        selectedCitaForCreate.asistenteAuthUid ||
        currentAuthUid ||
        '',
      modalidadOrigen: 'COMISION_CIERRE',
      tipoOperacion: selectedCitaForCreate.tipoOperacion,
      distritoPropiedad: selectedCitaForCreate.distritoPropiedad || '',
      direccionPropiedad: selectedCitaForCreate.direccionPropiedad || '',
      tipoPropiedad: selectedCitaForCreate.tipoPropiedad || 'Departamento',
      clienteNombre: selectedCitaForCreate.clienteNombre || 'Propietario por confirmar',
      clienteCelular: selectedCitaForCreate.clienteCelular || '',
      estado: safeInitialState,
      fechaCreacion: nowIso,
      fechaUltimaActualizacion: nowIso,
      fechaCitaAgendada: selectedCitaForCreate.fechaCita || '',
      horaCitaAgendada: selectedCitaForCreate.horaCita || '',
      fechaCaptacion:
        safeInitialState === EstadoOperacionComercial.CAPTADO ? todayStr : undefined,
      autorizacionDuplicadoMotivo: existingActiveOpForSelectedCita
        ? duplicateOverrideMotivo.trim()
        : undefined,
      historial: [firstHistory],
    };

    setIsSaving(true);
    try {
      await onSaveOperacion(
        newOp,
        `Creación de operación comercial ${newOp.inmuebleCodigo} (${newOp.tipoOperacion} · ${newOp.distritoPropiedad}) vinculada al colaborador ${newOp.asistenteOrigenNombre}${
          newOp.autorizacionDuplicadoMotivo
            ? ` [Autorización duplicado: ${newOp.autorizacionDuplicadoMotivo}]`
            : ''
        }`
      );
      setShowCreateModal(false);
      setActiveOpId(newOp.id);
      setSuccessMsg(`Operación ${newOp.inmuebleCodigo} creada y vinculada correctamente.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo guardar la operación comercial.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateOperacionState = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOp) return;
    setErrorMsg('');
    setSuccessMsg('');

    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para actualizar la operación.');
      return;
    }

    const allowedStates = isAdmin ? ALL_OP_STATES_ORDERED : ASSISTANT_ALLOWED_OP_STATES;
    if (!isAdmin && !allowedStates.includes(nextEstado)) {
      setErrorMsg('El estado seleccionado corresponde exclusivamente al administrador.');
      return;
    }

    if (!isAdmin && !ASSISTANT_ALLOWED_OP_STATES.includes(activeOp.estado)) {
      setErrorMsg(
        'Esta operación ya avanzó a una etapa administrada por Oscar Russo. Solo puede consultar su seguimiento.'
      );
      return;
    }

    if (
      nextEstado === EstadoOperacionComercial.PRODUCCION_AUDIOVISUAL &&
      !isAdmin &&
      !permisosComercial.puedeRegistrarAudiovisual
    ) {
      setErrorMsg('No tiene permiso habilitado para registrar producción audiovisual.');
      return;
    }

    const existingEcon = economicByOpId.get(activeOp.id);
    if (existingEcon?.estadoEconomico === 'PAGADA' && nextEstado !== activeOp.estado) {
      setErrorMsg(
        'Esta operación ya tiene comisión liquidada y pagada; su estado comercial no puede revertirse.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const noteText =
      estadoNota.trim() ||
      (isReprogramacion
        ? `Reprogramación de cita a ${formatToDDMMYYYY(reprogFecha)} ${reprogHora}`
        : `Actualización a estado ${getOperacionEstadoLabel(nextEstado)}`);

    const newEntry: OperacionHistorialEntry = {
      fecha: nowIso,
      estadoAnterior: activeOp.estado,
      estadoNuevo: nextEstado,
      usuario: currentUserName,
      rol: isAdmin ? 'ADMIN' : 'ASISTENTE',
      nota: noteText,
      ...(isReprogramacion ? { reprogramacion: true } : {}),
    };

    const updatedOp: OperacionComercial = {
      ...activeOp,
      estado: nextEstado,
      fechaUltimaActualizacion: nowIso,
      fechaPrimeraRespuesta:
        !activeOp.fechaPrimeraRespuesta &&
        activeOp.estado === EstadoOperacionComercial.PROSPECTO &&
        nextEstado !== EstadoOperacionComercial.PROSPECTO
          ? nowIso
          : activeOp.fechaPrimeraRespuesta,
      fechaCitaAgendada: isReprogramacion ? reprogFecha : activeOp.fechaCitaAgendada,
      horaCitaAgendada: isReprogramacion ? reprogHora : activeOp.horaCitaAgendada,
      fechaCaptacion:
        nextEstado === EstadoOperacionComercial.CAPTADO && !activeOp.fechaCaptacion
          ? todayStr
          : activeOp.fechaCaptacion,
      fechaPublicacion:
        nextEstado === EstadoOperacionComercial.PUBLICADO && !activeOp.fechaPublicacion
          ? todayStr
          : activeOp.fechaPublicacion,
      fechaCierre:
        nextEstado === EstadoOperacionComercial.CERRADO && !activeOp.fechaCierre
          ? todayStr
          : activeOp.fechaCierre,
      produccionAudiovisualNotas: audiovisualNotas.trim(),
      portalUrls: isAdmin ? portalUrls.trim() : activeOp.portalUrls,
      historial: [...(activeOp.historial || []), newEntry],
    };

    setIsSaving(true);
    try {
      await onSaveOperacion(
        updatedOp,
        `Operación ${updatedOp.inmuebleCodigo}: ${getOperacionEstadoLabel(activeOp.estado)} → ${getOperacionEstadoLabel(nextEstado)} (${noteText})`
      );
      setEstadoNota('');
      setIsReprogramacion(false);
      setSuccessMsg('Operación actualizada con registro en historial.');
      setTimeout(() => setSuccessMsg(''), 3500);

      // Si el administrador marca CERRADO y no tiene cierre económico congelado, abrir motor económico
      if (isAdmin && nextEstado === EstadoOperacionComercial.CERRADO && !existingEcon) {
        openEconModal(updatedOp);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al actualizar la operación.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddInteresadoComercial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOp) return;
    setErrorMsg('');
    if (!cloudOnline) {
      setErrorMsg('Se requiere conexión activa a Firebase para registrar interesados comerciales.');
      return;
    }
    if (!leadNombre.trim()) {
      setErrorMsg('Ingrese el nombre del interesado o comprador/inquilino.');
      return;
    }
    const nowIso = new Date().toISOString();
    const entry: InteresadoComercialEntry = {
      id: `lead-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      nombre: leadNombre.trim(),
      celular: leadCelular.trim() || undefined,
      fechaRegistro: nowIso,
      fechaPrimeraRespuesta: leadEstadoAtencion !== 'PENDIENTE' ? nowIso : undefined,
      estadoAtencion: leadEstadoAtencion,
      consultaAtendida: leadEstadoAtencion !== 'PENDIENTE',
      visitaEstado: leadVisitaEstado,
      fechaVisita: leadFechaVisita || undefined,
      ofertaEstado: leadOfertaEstado,
      fechaOferta: leadOfertaEstado !== 'NINGUNA' ? todayStr : undefined,
      fechaSeguimiento: leadFechaSeguimiento || undefined,
      seguimientoCompletado: false,
      notas: leadNotas.trim() || undefined,
    };

    const updatedOp: OperacionComercial = {
      ...activeOp,
      fechaUltimaActualizacion: nowIso,
      fechaPrimeraRespuesta: activeOp.fechaPrimeraRespuesta || nowIso,
      interesadosComerciales: [...(activeOp.interesadosComerciales || []), entry],
    };

    setSavingLead(true);
    try {
      await onSaveOperacion(
        updatedOp,
        `Operación ${updatedOp.inmuebleCodigo}: registro de interesado comercial "${entry.nombre}" (Atención: ${entry.estadoAtencion}, Visita: ${entry.visitaEstado}, Oferta: ${entry.ofertaEstado}).`
      );
      setLeadNombre('');
      setLeadCelular('');
      setLeadEstadoAtencion('CONTACTADO');
      setLeadVisitaEstado('NINGUNA');
      setLeadFechaVisita('');
      setLeadOfertaEstado('NINGUNA');
      setLeadFechaSeguimiento('');
      setLeadNotas('');
      setSuccessMsg('Interesado comercial registrado.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo registrar el interesado comercial.');
    } finally {
      setSavingLead(false);
    }
  };

  const handleQuickUpdateInteresado = async (
    leadId: string,
    patch: Partial<InteresadoComercialEntry>,
    summaryLabel: string
  ) => {
    if (!activeOp || !cloudOnline) return;
    const nowIso = new Date().toISOString();
    const list = (activeOp.interesadosComerciales || []).map((item) => {
      if (item.id !== leadId) return item;
      const nextEstadoAtencion = patch.estadoAtencion || item.estadoAtencion;
      const nextOferta = patch.ofertaEstado || item.ofertaEstado;
      return {
        ...item,
        ...patch,
        consultaAtendida: nextEstadoAtencion !== 'PENDIENTE' ? true : item.consultaAtendida,
        fechaPrimeraRespuesta:
          item.fechaPrimeraRespuesta || (nextEstadoAtencion !== 'PENDIENTE' ? nowIso : undefined),
        fechaOferta:
          item.fechaOferta || (nextOferta !== 'NINGUNA' ? todayStr : undefined),
        fechaSeguimientoCompletado:
          patch.seguimientoCompletado ? nowIso : item.fechaSeguimientoCompletado,
      };
    });
    const updatedOp: OperacionComercial = {
      ...activeOp,
      fechaUltimaActualizacion: nowIso,
      interesadosComerciales: list,
    };
    setSavingLead(true);
    try {
      await onSaveOperacion(
        updatedOp,
        `Operación ${updatedOp.inmuebleCodigo}: actualización comercial (${summaryLabel}).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al actualizar el interesado comercial.');
    } finally {
      setSavingLead(false);
    }
  };

  const handleSaveEconomicClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!econModalOp || !isAdmin) return;
    setErrorMsg('');

    if (!cloudOnline) {
      setErrorMsg('No se permite registrar ni congelar cierres económicos sin conexión a Firebase.');
      return;
    }

    const existingEcon = economicByOpId.get(econModalOp.id);
    if (existingEcon?.estadoEconomico === 'PAGADA') {
      setErrorMsg(
        'Esta operación ya se encuentra PAGADA. Use un ajuste compensatorio auditado en Liquidación de comisiones.'
      );
      return;
    }
    if (existingEcon?.congeladoAlCierre && econCorreccionMotivo.trim().length < 8) {
      setErrorMsg(
        'Esta operación ya fue congelada al cierre. Para corregir parámetros económicos debe indicar un motivo de auditoría (mínimo 8 caracteres).'
      );
      return;
    }
    if (econImporteCierre <= 0) {
      setErrorMsg('Ingrese un importe de cierre mayor a cero.');
      return;
    }
    if (econMetodo === 'PORCENTAJE' && econPorcentaje <= 0) {
      setErrorMsg('Ingrese un porcentaje de comisión válido mayor a cero.');
      return;
    }
    if (econMetodo === 'FIJA' && econImporteFijo <= 0) {
      setErrorMsg('Ingrese un importe fijo de comisión mayor a cero.');
      return;
    }
    if (econReparto !== 'INDIVIDUAL' && !econColegaNombre.trim()) {
      setErrorMsg('Indique el nombre del colega para operaciones con comisión compartida.');
      return;
    }
    if (!econFechaCierre) {
      setErrorMsg('Indique la fecha formal de cierre comercial.');
      return;
    }

    const nowIso = new Date().toISOString();
    const origenAsistente = asistentes.find((a) => a.id === econModalOp.asistenteOrigenId);
    const cond = resolveEffectiveCommercialCondition(origenAsistente, config, econFechaCierre);

    const compiledEcon: DatosEconomicosOperacion = {
      id: econModalOp.id,
      operacionId: econModalOp.id,
      ownerId: 'remax_expo',
      asistenteOrigenId: econModalOp.asistenteOrigenId,
      asistenteOrigenUid: econModalOp.asistenteOrigenUid,
      asistenteOrigenNombre: econModalOp.asistenteOrigenNombre,
      codigoInmueble: econModalOp.inmuebleCodigo,
      tipoOperacion: econModalOp.tipoOperacion,
      moneda: econMoneda,
      precioPublicacion: Number(econPrecioPublicacion) || 0,
      importeCierre: Number(econImporteCierre),
      metodoComision: econMetodo,
      porcentajePactado: econMetodo === 'PORCENTAJE' ? Number(econPorcentaje) : 0,
      importeFijo: econMetodo === 'FIJA' ? Number(econImporteFijo) : 0,
      condicionIgv: econCondicionIgv,
      tasaIgv: Number(econTasaIgv) || 18,
      repartoTipo: econReparto,
      repartoOscar: waterfallPreview.repartoOscar,
      repartoColega: waterfallPreview.repartoColega,
      colegaNombre: econReparto === 'INDIVIDUAL' ? '' : econColegaNombre.trim(),
      colegaOficina: econReparto === 'INDIVIDUAL' ? '' : econColegaOficina.trim(),
      participacionOscar: waterfallPreview.participacionOscar,
      participacionAsistente: waterfallPreview.participacionAsistente,
      versionCondiciones: cond.id,

      comisionBase: waterfallPreview.comisionBase,
      comisionTotal: waterfallPreview.comisionTotal,
      partePropia: waterfallPreview.partePropia,
      importeColega: waterfallPreview.importeColega,
      importeOficina: waterfallPreview.importeOficina,
      importeOscarInicial: waterfallPreview.importeOscarInicial,
      importeAsistente: waterfallPreview.importeAsistente,
      importeOscarFinal: waterfallPreview.importeOscarFinal,

      congeladoAlCierre: true,
      estadoEconomico: existingEcon?.fechaCobro
        ? existingEcon.estadoEconomico
        : 'CERRADA_PENDIENTE_COBRO',
      fechaCierre: econFechaCierre,
      fechaCobro: existingEcon?.fechaCobro,
      importeCobrado: existingEcon?.importeCobrado,
      cobroSustentoUrl: existingEcon?.cobroSustentoUrl,
      cobroSustentoNombre: existingEcon?.cobroSustentoNombre,
      cobroSustentoPath: existingEcon?.cobroSustentoPath,
      cobroObservacion: existingEcon?.cobroObservacion,
      correccionAuditoriaMotivo: existingEcon?.congeladoAlCierre
        ? econCorreccionMotivo.trim()
        : undefined,
      updatedAt: nowIso,
    };

    const opHistorialEntry: OperacionHistorialEntry = {
      fecha: nowIso,
      estadoAnterior: econModalOp.estado,
      estadoNuevo: EstadoOperacionComercial.CERRADO,
      usuario: currentUserName,
      rol: 'ADMIN',
      nota: existingEcon?.congeladoAlCierre
        ? `Corrección económica auditada: ${econCorreccionMotivo.trim()}`
        : `Cierre comercial congelado (${formatCurrency(compiledEcon.importeCierre, compiledEcon.moneda)} · Comisión asistente: ${formatCurrency(compiledEcon.importeAsistente, compiledEcon.moneda)})`,
    };

    const updatedOp: OperacionComercial = {
      ...econModalOp,
      estado: EstadoOperacionComercial.CERRADO,
      fechaCierre: econFechaCierre,
      fechaUltimaActualizacion: nowIso,
      historial: [...(econModalOp.historial || []), opHistorialEntry],
    };

    setIsSaving(true);
    try {
      await onSaveDatosEconomicos(
        compiledEcon,
        updatedOp,
        `${existingEcon?.congeladoAlCierre ? 'Corrección auditada' : 'Cierre congelado'} operación ${updatedOp.inmuebleCodigo} (${compiledEcon.moneda} · Parte propia: ${compiledEcon.partePropia.toFixed(2)} · Asistente: ${compiledEcon.importeAsistente.toFixed(2)})`
      );
      setEconModalOp(null);
      setSuccessMsg(
        `Cierre económico congelado para ${updatedOp.inmuebleCodigo}. Continúe el cobro y RxH en Liquidación de comisiones.`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al guardar el cierre económico.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteOperacion = async () => {
    if (!deleteTargetOp || !onDeleteOperacion || !isAdmin) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsDeletingOp(true);
    try {
      await onDeleteOperacion(deleteTargetOp, { deleteOriginCita: deleteAlsoOriginCita });
      if (activeOpId === deleteTargetOp.id) setActiveOpId(null);
      if (econModalOp?.id === deleteTargetOp.id) setEconModalOp(null);
      setSuccessMsg(
        `Operación ${deleteTargetOp.inmuebleCodigo} eliminada definitivamente junto con sus registros vinculados.`
      );
      setDeleteTargetOp(null);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo eliminar la operación comercial.');
    } finally {
      setIsDeletingOp(false);
    }
  };

  // Filtrado de operaciones (solo asistentes activos)
  const filteredOps = useMemo(() => {
    return activeOperaciones
      .filter((op) => {
        if (filterEstado !== 'TODOS' && op.estado !== filterEstado) return false;
        if (filterTipo !== 'TODOS' && op.tipoOperacion !== filterTipo) return false;
        if (isAdmin && filterAsistente !== 'TODOS' && op.asistenteOrigenId !== filterAsistente) {
          return false;
        }
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
          op.inmuebleCodigo.toLowerCase().includes(q) ||
          op.clienteNombre.toLowerCase().includes(q) ||
          op.distritoPropiedad.toLowerCase().includes(q) ||
          op.direccionPropiedad.toLowerCase().includes(q) ||
          op.asistenteOrigenNombre.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.fechaUltimaActualizacion.localeCompare(a.fechaUltimaActualizacion));
  }, [activeOperaciones, filterEstado, filterTipo, filterAsistente, searchTerm, isAdmin]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    filterEstado !== 'TODOS' ||
    filterTipo !== 'TODOS' ||
    filterAsistente !== 'TODOS';

  const commercialAsistentes = useMemo(
    () => asistentes.filter((a) => a.activo && getEffectiveModalidad(a) === 'COMISION_CIERRE'),
    [asistentes]
  );

  const stageSummary = useMemo(() => {
    const captadas = activeOperaciones.filter((o) =>
      [
        EstadoOperacionComercial.CAPTADO,
        EstadoOperacionComercial.PRODUCCION_AUDIOVISUAL,
        EstadoOperacionComercial.PUBLICADO,
        EstadoOperacionComercial.GESTION_COMERCIAL,
        EstadoOperacionComercial.NEGOCIACION,
      ].includes(o.estado)
    ).length;
    const cerradas = activeOperaciones.filter(
      (o) => o.estado === EstadoOperacionComercial.CERRADO
    ).length;
    const enProspeccion = activeOperaciones.filter((o) =>
      [
        EstadoOperacionComercial.PROSPECTO,
        EstadoOperacionComercial.CONTACTADO,
        EstadoOperacionComercial.INTERESADO,
        EstadoOperacionComercial.CITA_AGENDADA,
        EstadoOperacionComercial.CITA_CONFIRMADA,
        EstadoOperacionComercial.CITA_REALIZADA,
      ].includes(o.estado)
    ).length;
    return { total: activeOperaciones.length, enProspeccion, captadas, cerradas };
  }, [activeOperaciones]);

  return (
    <div className="space-y-6 animate-fade-in" id="operaciones_comerciales_root">
      {/* Cabecera */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-400" />
            Operaciones inmobiliarias
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Flujo de 15 estados con vinculación permanente al asistente comercial origen, trazabilidad histórica y cierre económico congelado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onGoToComisiones && (
            <button
              type="button"
              onClick={onGoToComisiones}
              className="px-3.5 py-2.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-xl font-bold text-xs cursor-pointer flex items-center gap-1.5"
            >
              {isAdmin ? 'Liquidación de comisiones' : 'Mis comisiones'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedCitaId('');
              setInmuebleCodigo(generateInmuebleCode());
              setInitialEstado(
                isAdmin ? EstadoOperacionComercial.CAPTADO : EstadoOperacionComercial.CITA_AGENDADA
              );
              setInitialNota('');
              setDuplicateOverrideMotivo('');
              setShowCreateModal(true);
            }}
            className="px-4 py-2.5 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-xl font-bold text-sm transition-colors cursor-pointer flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            Nueva operación
          </button>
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

      {/* Indicadores de cartera comercial */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Total operaciones</span>
          <span className="text-2xl font-bold text-white tabular-nums mt-1 block">
            {stageSummary.total}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">En prospección / citas</span>
          <span className="text-2xl font-bold text-amber-300 tabular-nums mt-1 block">
            {stageSummary.enProspeccion}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-4">
          <span className="text-xs text-slate-400 block">Captadas / en gestión</span>
          <span className="text-2xl font-bold text-sky-400 tabular-nums mt-1 block">
            {stageSummary.captadas}
          </span>
        </div>
        <div className="bg-[#111A2E] border border-emerald-500/30 rounded-xl p-4">
          <span className="text-xs text-emerald-300 block">Cerradas</span>
          <span className="text-2xl font-bold text-emerald-400 tabular-nums mt-1 block">
            {stageSummary.cerradas}
          </span>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar código, distrito, propietario..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>

          <select
            value={filterEstado}
            onChange={(e) => setFilterEstado(e.target.value)}
            className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
          >
            <option value="TODOS">Todos los estados (15)</option>
            {ALL_OP_STATES_ORDERED.map((st) => (
              <option key={st} value={st}>
                {getOperacionEstadoLabel(st)}
              </option>
            ))}
          </select>

          <select
            value={filterTipo}
            onChange={(e) => setFilterTipo(e.target.value)}
            className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
          >
            <option value="TODOS">Venta y Alquiler</option>
            <option value={TipoOperacionCita.VENTA}>Solo Venta</option>
            <option value={TipoOperacionCita.ALQUILER}>Solo Alquiler</option>
          </select>

          {isAdmin ? (
            <select
              value={filterAsistente}
              onChange={(e) => setFilterAsistente(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
            >
              <option value="TODOS">Todos los asistentes comerciales</option>
              {commercialAsistentes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombreCompleto}
                </option>
              ))}
            </select>
          ) : (
            hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setFilterEstado('TODOS');
                  setFilterTipo('TODOS');
                }}
                className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar filtros
              </button>
            )
          )}
        </div>
        {isAdmin && hasActiveFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setFilterEstado('TODOS');
                setFilterTipo('TODOS');
                setFilterAsistente('TODOS');
              }}
              className="px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {/* Listado de operaciones */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl overflow-hidden">
        {filteredOps.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Building2 className="w-8 h-8 text-slate-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-200">Sin operaciones comerciales</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {hasActiveFilters
                ? 'Ajuste los filtros aplicados para consultar otras operaciones.'
                : 'Promueva un prospecto de modalidad Comisión sobre cierre desde Registros o utilice el botón «Nueva operación».'}
            </p>
          </div>
        ) : (
          <>
            {/* Escritorio */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 text-xs font-bold">
                    <th className="py-3.5 px-4">Código / Inmueble</th>
                    <th className="py-3.5 px-4">Propietario</th>
                    <th className="py-3.5 px-4">Asistente origen</th>
                    <th className="py-3.5 px-4">Estado comercial</th>
                    <th className="py-3.5 px-4">Estado económico</th>
                    <th className="py-3.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A] text-sm text-slate-200">
                  {filteredOps.map((op) => {
                    const econ = economicByOpId.get(op.id);
                    const origenAs = asistentes.find((a) => a.id === op.asistenteOrigenId);
                    return (
                      <tr key={op.id} className="hover:bg-[#16223B]/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-white tabular-nums">{op.inmuebleCodigo}</div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {op.distritoPropiedad || 'Sin distrito'} · {op.tipoPropiedad} ·{' '}
                            <span className="text-sky-300 font-bold">{op.tipoOperacion}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-100">{op.clienteNombre}</div>
                          <div className="text-xs text-slate-400 tabular-nums">
                            {op.clienteCelular}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-white text-xs">{op.asistenteOrigenNombre}</div>
                          {origenAs && !origenAs.activo && (
                            <span className="inline-flex mt-1 px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-600">
                              Inactivo · Vínculo preservado
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded text-xs ${getOperacionEstadoBadge(
                              op.estado
                            )}`}
                          >
                            {getOperacionEstadoLabel(op.estado)}
                          </span>
                          {op.fechaCierre && (
                            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                              Cierre: {formatToDDMMYYYY(op.fechaCierre)}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {econ ? (
                            <div className="space-y-1">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[11px] ${getEstadoEconomicoBadge(
                                  econ.estadoEconomico
                                )}`}
                              >
                                {getEstadoEconomicoLabel(econ.estadoEconomico)}
                              </span>
                              <div className="text-xs font-bold text-emerald-400 tabular-nums">
                                Asistente: {formatCurrency(econ.importeAsistente, econ.moneda)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500">Pendiente de cierre</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActiveOpId(op.id)}
                              className="px-3 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Gestionar
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openEconModal(op)}
                                className="px-3 py-1.5 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Calculator className="w-3.5 h-3.5" />
                                {econ ? 'Cierre / Motor' : 'Registrar cierre'}
                              </button>
                            )}
                            {isAdmin && onDeleteOperacion && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTargetOp(op);
                                  setDeleteAlsoOriginCita(true);
                                }}
                                title="Eliminar operación y registros vinculados"
                                className="p-1.5 bg-[#0B1120] hover:bg-rose-950/60 border border-[#2A3B5C] hover:border-rose-500/40 text-slate-400 hover:text-rose-300 rounded-lg cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Móvil */}
            <div className="lg:hidden divide-y divide-[#1E2D4A]">
              {filteredOps.map((op) => {
                const econ = economicByOpId.get(op.id);
                return (
                  <div key={op.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-sm font-bold text-white tabular-nums block">
                          {op.inmuebleCodigo}
                        </span>
                        <span className="text-xs text-slate-400">
                          {op.distritoPropiedad} · {op.tipoPropiedad} · {op.tipoOperacion}
                        </span>
                      </div>
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-xs shrink-0 ${getOperacionEstadoBadge(
                          op.estado
                        )}`}
                      >
                        {getOperacionEstadoLabel(op.estado)}
                      </span>
                    </div>

                    <div className="bg-[#0B1120] p-3 rounded-xl border border-[#1E2D4A] text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Propietario:</span>
                        <strong className="text-white">{op.clienteNombre}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Origen:</span>
                        <strong className="text-slate-200">{op.asistenteOrigenNombre}</strong>
                      </div>
                      {econ && (
                        <div className="flex justify-between pt-1 border-t border-[#1E2D4A]">
                          <span className="text-slate-400">Comisión asistente:</span>
                          <strong className="text-emerald-400 tabular-nums">
                            {formatCurrency(econ.importeAsistente, econ.moneda)}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveOpId(op.id)}
                        className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Gestionar
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openEconModal(op)}
                          className="px-3 py-1.5 bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          {econ ? 'Ver motor económico' : 'Registrar cierre'}
                        </button>
                      )}
                      {isAdmin && onDeleteOperacion && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTargetOp(op);
                            setDeleteAlsoOriginCita(true);
                          }}
                          className="px-3 py-1.5 bg-rose-950/40 border border-rose-500/40 text-rose-300 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal: Nueva Operación Comercial */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-emerald-400" />
                Crear operación inmobiliaria comercial
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOperacion} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1.5">
                  Prospecto / cita comercial de origen *
                </label>
                <select
                  value={selectedCitaId}
                  onChange={(e) => setSelectedCitaId(e.target.value)}
                  required
                  className="w-full py-2.5 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                >
                  <option value="">Seleccione un registro comercial...</option>
                  {commercialCitas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.clienteNombre || c.clienteCelular} · {c.distritoPropiedad} ({c.tipoOperacion}) — {c.asistenteNombre}
                    </option>
                  ))}
                </select>
                {commercialCitas.length === 0 && (
                  <p className="text-amber-300 mt-1.5">
                    Aún no existen prospectos registrados bajo modalidad Comisión sobre cierre.
                  </p>
                )}
              </div>

              {existingActiveOpForSelectedCita && (
                <div className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-xl space-y-2 text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p>
                      Este prospecto ya está vinculado a la operación activa{' '}
                      <strong>{existingActiveOpForSelectedCita.inmuebleCodigo}</strong>.
                      {!isAdmin && ' No se permiten operaciones duplicadas.'}
                    </p>
                  </div>
                  {isAdmin && (
                    <div>
                      <label className="block font-bold text-amber-200 mb-1">
                        Autorización administrativa auditada (obligatoria para duplicado) *
                      </label>
                      <input
                        type="text"
                        value={duplicateOverrideMotivo}
                        onChange={(e) => setDuplicateOverrideMotivo(e.target.value)}
                        placeholder="Ej. Segundo inmueble del mismo propietario"
                        className="w-full py-2 px-3 bg-[#0B1120] border border-amber-500/40 rounded-lg text-white text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1.5">
                    Código del inmueble *
                  </label>
                  <input
                    type="text"
                    value={inmuebleCodigo}
                    onChange={(e) => setInmuebleCodigo(e.target.value.toUpperCase())}
                    required
                    className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1.5">Estado inicial</label>
                  <select
                    value={initialEstado}
                    onChange={(e) => setInitialEstado(e.target.value as EstadoOperacionComercial)}
                    className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  >
                    {(isAdmin ? ALL_OP_STATES_ORDERED : ASSISTANT_ALLOWED_OP_STATES).map((st) => (
                      <option key={st} value={st}>
                        {getOperacionEstadoLabel(st)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1.5">Nota inicial</label>
                <input
                  type="text"
                  value={initialNota}
                  onChange={(e) => setInitialNota(e.target.value)}
                  placeholder="Observación inicial de la captación..."
                  className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    isSaving ||
                    !selectedCitaId ||
                    Boolean(existingActiveOpForSelectedCita && !isAdmin)
                  }
                  className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Guardando...' : 'Crear operación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Detalle, Transición de Estado e Historial */}
      {activeOp && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  Operación {activeOp.inmuebleCodigo}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeOp.distritoPropiedad} · {activeOp.tipoPropiedad} · {activeOp.tipoOperacion} · Origen: {activeOp.asistenteOrigenNombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveOpId(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto text-xs">
              {/* Resumen inmueble y estado */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4">
                <div>
                  <span className="text-slate-400 block">Estado actual</span>
                  <span
                    className={`inline-flex mt-1 px-2.5 py-1 rounded text-xs ${getOperacionEstadoBadge(
                      activeOp.estado
                    )}`}
                  >
                    {getOperacionEstadoLabel(activeOp.estado)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Propietario</span>
                  <strong className="text-white block mt-1">{activeOp.clienteNombre}</strong>
                  <span className="text-slate-400 tabular-nums">{activeOp.clienteCelular}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Vínculo permanente</span>
                  <strong className="text-emerald-300 block mt-1">
                    {activeOp.asistenteOrigenNombre}
                  </strong>
                  <span className="text-slate-400 tabular-nums">
                    Registro #{activeOp.citaId.slice(0, 8)}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div
                  className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start gap-2 text-rose-200 text-xs"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Formulario de avance de estado */}
              <form
                onSubmit={handleUpdateOperacionState}
                className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-sky-400" />
                    Actualizar estado o seguimiento
                  </span>
                  {!isAdmin && (
                    <span className="text-[11px] text-slate-400">
                      Etapas habilitadas para Asistente comercial
                    </span>
                  )}
                </div>

                {!isAdmin && !ASSISTANT_ALLOWED_OP_STATES.includes(activeOp.estado) ? (
                  <div className="p-3 bg-sky-950/30 border border-sky-500/30 rounded-lg text-sky-200 flex items-start gap-2">
                    <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <p>
                      Esta operación se encuentra en etapa de gestión de cierre a cargo de Oscar Russo. Puede consultar el avance y el historial completo aquí.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-300 mb-1">Nuevo estado</label>
                        <select
                          value={nextEstado}
                          onChange={(e) =>
                            setNextEstado(e.target.value as EstadoOperacionComercial)
                          }
                          className="w-full py-2 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        >
                          {(isAdmin ? ALL_OP_STATES_ORDERED : ASSISTANT_ALLOWED_OP_STATES).map(
                            (st) => (
                              <option key={st} value={st}>
                                {getOperacionEstadoLabel(st)}
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-300 mb-1">
                          Nota de trazabilidad
                        </label>
                        <input
                          type="text"
                          value={estadoNota}
                          onChange={(e) => setEstadoNota(e.target.value)}
                          placeholder="Detalle del avance o gestión..."
                          className="w-full py-2 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-300 mb-1 flex items-center gap-1">
                          <Video className="w-3.5 h-3.5 text-indigo-400" />
                          Producción audiovisual (fotos/video)
                        </label>
                        <input
                          type="text"
                          value={audiovisualNotas}
                          onChange={(e) => setAudiovisualNotas(e.target.value)}
                          placeholder="Ej. Sesión fotográfica y video vertical listos"
                          className="w-full py-2 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        />
                      </div>

                      {isAdmin && (
                        <div>
                          <label className="block font-bold text-slate-300 mb-1 flex items-center gap-1">
                            <Globe className="w-3.5 h-3.5 text-sky-400" />
                            Portales / enlace de publicación
                          </label>
                          <input
                            type="text"
                            value={portalUrls}
                            onChange={(e) => setPortalUrls(e.target.value)}
                            placeholder="URLs de Urbania, Adondevivir, RE/MAX..."
                            className="w-full py-2 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isReprogramacion}
                          onChange={(e) => setIsReprogramacion(e.target.checked)}
                          className="rounded border-[#2A3B5C]"
                        />
                        <span>Registrar como reprogramación de cita</span>
                      </label>

                      {isReprogramacion && (
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={reprogFecha}
                            onChange={(e) => setReprogFecha(e.target.value)}
                            className="py-1.5 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded text-white tabular-nums"
                          />
                          <input
                            type="time"
                            value={reprogHora}
                            onChange={(e) => setReprogHora(e.target.value)}
                            className="py-1.5 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded text-white tabular-nums"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E2D4A]">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openEconModal(activeOp)}
                          className="px-3.5 py-2 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          {economicByOpId.has(activeOp.id)
                            ? 'Ver / corregir cierre económico'
                            : 'Registrar cierre económico'}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={isSaving || !cloudOnline}
                        className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50 ml-auto"
                      >
                        {isSaving ? 'Guardando...' : 'Guardar actualización'}
                      </button>
                    </div>
                  </>
                )}
              </form>

              {/* Seguimiento comercial: Interesados, visitas a inmuebles y ofertas */}
              <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-400" />
                    Interesados, visitas a inmuebles y ofertas ({activeOp.interesadosComerciales?.length || 0})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Alimenta los KPI comerciales del panel «Inicio»
                  </span>
                </div>

                <form
                  onSubmit={handleAddInteresadoComercial}
                  className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 bg-[#111A2E] p-3 rounded-xl border border-[#1E2D4A]"
                >
                  <input
                    type="text"
                    value={leadNombre}
                    onChange={(e) => setLeadNombre(e.target.value)}
                    placeholder="Nombre interesado *"
                    className="sm:col-span-2 py-1.5 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs"
                  />
                  <input
                    type="text"
                    value={leadCelular}
                    onChange={(e) => setLeadCelular(e.target.value)}
                    placeholder="Celular"
                    className="py-1.5 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs tabular-nums"
                  />
                  <select
                    value={leadEstadoAtencion}
                    onChange={(e) =>
                      setLeadEstadoAtencion(
                        e.target.value as InteresadoComercialEntry['estadoAtencion']
                      )
                    }
                    className="py-1.5 px-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs"
                  >
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="CONTACTADO">Contactado</option>
                    <option value="CALIFICADO">Calificado</option>
                    <option value="DESCARTADO">Descartado</option>
                  </select>
                  <select
                    value={leadVisitaEstado}
                    onChange={(e) =>
                      setLeadVisitaEstado(
                        e.target.value as InteresadoComercialEntry['visitaEstado']
                      )
                    }
                    className="py-1.5 px-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs"
                  >
                    <option value="NINGUNA">Sin visita</option>
                    <option value="AGENDADA">Visita agendada</option>
                    <option value="CONFIRMADA">Visita confirmada</option>
                    <option value="REALIZADA">Visita realizada</option>
                    <option value="REPROGRAMADA">Reprogramada</option>
                    <option value="CANCELADA">Cancelada</option>
                  </select>
                  <select
                    value={leadOfertaEstado}
                    onChange={(e) =>
                      setLeadOfertaEstado(
                        e.target.value as InteresadoComercialEntry['ofertaEstado']
                      )
                    }
                    className="py-1.5 px-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs"
                  >
                    <option value="NINGUNA">Sin oferta</option>
                    <option value="RECIBIDA">Oferta recibida</option>
                    <option value="PENDIENTE_EVALUACION">En evaluación</option>
                    <option value="ACEPTADA">Oferta aceptada</option>
                    <option value="RECHAZADA">Rechazada</option>
                  </select>
                  <input
                    type="date"
                    value={leadFechaVisita}
                    onChange={(e) => setLeadFechaVisita(e.target.value)}
                    title="Fecha de visita"
                    className="sm:col-span-2 py-1.5 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs tabular-nums"
                  />
                  <input
                    type="date"
                    value={leadFechaSeguimiento}
                    onChange={(e) => setLeadFechaSeguimiento(e.target.value)}
                    title="Próximo seguimiento"
                    className="sm:col-span-2 py-1.5 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={leadNotas}
                    onChange={(e) => setLeadNotas(e.target.value)}
                    placeholder="Nota breve"
                    className="py-1.5 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-xs"
                  />
                  <button
                    type="submit"
                    disabled={savingLead || !cloudOnline || !leadNombre.trim()}
                    className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg font-bold text-xs cursor-pointer"
                  >
                    {savingLead ? '...' : '+ Registrar'}
                  </button>
                </form>

                {(activeOp.interesadosComerciales || []).length > 0 && (
                  <div className="divide-y divide-[#1E2D4A] border border-[#1E2D4A] rounded-xl max-h-52 overflow-y-auto">
                    {(activeOp.interesadosComerciales || []).map((lead) => (
                      <div
                        key={lead.id}
                        className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-white">{lead.nombre}</span>
                          {lead.celular && (
                            <span className="text-slate-400 ml-2 tabular-nums">{lead.celular}</span>
                          )}
                          <p className="text-[11px] text-slate-400">
                            {lead.fechaVisita ? `Visita: ${formatToDDMMYYYY(lead.fechaVisita)}` : 'Sin fecha visita'}
                            {lead.fechaSeguimiento
                              ? ` · Seg: ${formatToDDMMYYYY(lead.fechaSeguimiento)}`
                              : ''}
                            {lead.notas ? ` · ${lead.notas}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={lead.estadoAtencion}
                            disabled={savingLead || !cloudOnline}
                            onChange={(e) =>
                              handleQuickUpdateInteresado(
                                lead.id,
                                {
                                  estadoAtencion: e.target
                                    .value as InteresadoComercialEntry['estadoAtencion'],
                                },
                                `${lead.nombre}: atención → ${e.target.value}`
                              )
                            }
                            className="py-1 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded text-[11px] text-white"
                          >
                            <option value="PENDIENTE">Pendiente</option>
                            <option value="CONTACTADO">Contactado</option>
                            <option value="CALIFICADO">Calificado</option>
                            <option value="DESCARTADO">Descartado</option>
                          </select>
                          <select
                            value={lead.visitaEstado}
                            disabled={savingLead || !cloudOnline}
                            onChange={(e) =>
                              handleQuickUpdateInteresado(
                                lead.id,
                                {
                                  visitaEstado: e.target
                                    .value as InteresadoComercialEntry['visitaEstado'],
                                },
                                `${lead.nombre}: visita → ${e.target.value}`
                              )
                            }
                            className="py-1 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded text-[11px] text-sky-300"
                          >
                            <option value="NINGUNA">Sin visita</option>
                            <option value="AGENDADA">Agendada</option>
                            <option value="CONFIRMADA">Confirmada</option>
                            <option value="REALIZADA">Realizada</option>
                            <option value="REPROGRAMADA">Reprogramada</option>
                            <option value="CANCELADA">Cancelada</option>
                          </select>
                          <select
                            value={lead.ofertaEstado}
                            disabled={savingLead || !cloudOnline}
                            onChange={(e) =>
                              handleQuickUpdateInteresado(
                                lead.id,
                                {
                                  ofertaEstado: e.target
                                    .value as InteresadoComercialEntry['ofertaEstado'],
                                },
                                `${lead.nombre}: oferta → ${e.target.value}`
                              )
                            }
                            className="py-1 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded text-[11px] text-amber-300"
                          >
                            <option value="NINGUNA">Sin oferta</option>
                            <option value="RECIBIDA">Recibida</option>
                            <option value="PENDIENTE_EVALUACION">En evaluación</option>
                            <option value="ACEPTADA">Aceptada</option>
                            <option value="RECHAZADA">Rechazada</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Historial append-only */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-300 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-sky-400" />
                  Historial de estados ({activeOp.historial?.length || 0})
                </h4>
                <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl divide-y divide-[#1E2D4A] max-h-56 overflow-y-auto">
                  {[...(activeOp.historial || [])].reverse().map((h, idx) => (
                    <div key={`${h.fecha}-${idx}`} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-400">
                            {h.estadoAnterior === 'INICIO'
                              ? 'Inicio'
                              : getOperacionEstadoLabel(h.estadoAnterior)}
                          </span>
                          <span className="text-slate-500">→</span>
                          <span className="font-bold text-white">
                            {getOperacionEstadoLabel(h.estadoNuevo)}
                          </span>
                          {h.reprogramacion && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-950/50 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                              Reprogramación
                            </span>
                          )}
                        </div>
                        <p className="text-slate-300">{h.nota}</p>
                      </div>
                      <div className="text-right text-[11px] text-slate-400 tabular-nums shrink-0">
                        <div>{h.usuario}</div>
                        <div>{new Date(h.fecha).toLocaleString('es-PE')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Motor Económico y Cierre Comercial (exclusivo Admin) */}
      {econModalOp && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-emerald-400" />
                  Motor Económico Comercial · {econModalOp.inmuebleCodigo}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Asistente origen: {econModalOp.asistenteOrigenNombre} · Cascada exacta a 2 decimales · Congelado al cierre
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEconModalOp(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEconomicClosure}
              className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs"
            >
              {/* Columna de parámetros */}
              <div className="lg:col-span-7 space-y-4">
                {economicByOpId.get(econModalOp.id)?.estadoEconomico === 'PAGADA' && (
                  <div className="p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-xl text-emerald-200 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <p>
                      Operación ya <strong>PAGADA</strong>. El cálculo está bloqueado permanentemente. Cualquier variación debe gestionarse como ajuste compensatorio auditado en Liquidación de comisiones.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">Moneda *</label>
                    <select
                      value={econMoneda}
                      onChange={(e) => setEconMoneda(e.target.value as MonedaComercial)}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold"
                    >
                      <option value="USD">USD (US$)</option>
                      <option value="PEN">PEN (S/)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">Fecha de cierre *</label>
                    <input
                      type="date"
                      value={econFechaCierre}
                      onChange={(e) => setEconFechaCierre(e.target.value)}
                      required
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      Precio publicación
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={econPrecioPublicacion || ''}
                      onChange={(e) => setEconPrecioPublicacion(Number(e.target.value) || 0)}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      Importe de cierre ({econMoneda}) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={econImporteCierre || ''}
                      onChange={(e) => setEconImporteCierre(Number(e.target.value) || 0)}
                      required
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-sky-400 font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      Método de comisión *
                    </label>
                    <select
                      value={econMetodo}
                      onChange={(e) => setEconMetodo(e.target.value as MetodoComision)}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="PORCENTAJE">Porcentaje sobre cierre</option>
                      <option value="FIJA">Importe fijo pactado</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {econMetodo === 'PORCENTAJE' ? (
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">% Pactado *</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econPorcentaje || ''}
                        onChange={(e) => setEconPorcentaje(Number(e.target.value) || 0)}
                        className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">
                        Comisión fija ({econMoneda}) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econImporteFijo || ''}
                        onChange={(e) => setEconImporteFijo(Number(e.target.value) || 0)}
                        className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">Tratamiento IGV</label>
                    <select
                      value={econCondicionIgv}
                      onChange={(e) => setEconCondicionIgv(e.target.value as CondicionIgv)}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="INCLUIDO">Incluido</option>
                      <option value="ADICIONAL">Adicional (+ IGV)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-300 mb-1">Tasa IGV (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={econTasaIgv}
                      onChange={(e) => setEconTasaIgv(Number(e.target.value) || 0)}
                      disabled={econCondicionIgv === 'INCLUIDO'}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Reparto con colega */}
                <div className="p-3.5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-3">
                  <label className="block font-bold text-slate-300">
                    Tipo de reparto con colega
                  </label>
                  <select
                    value={econReparto}
                    onChange={(e) => setEconReparto(e.target.value as TipoRepartoColega)}
                    className="w-full py-2 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                  >
                    <option value="INDIVIDUAL">Individual (100% Oscar)</option>
                    <option value="50_50">Compartida 50% Oscar / 50% Colega</option>
                    <option value="60_40">Compartida 60% Oscar / 40% Colega</option>
                    <option value="40_60">Compartida 40% Oscar / 60% Colega</option>
                  </select>

                  {econReparto !== 'INDIVIDUAL' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Nombre del colega *
                        </label>
                        <input
                          type="text"
                          value={econColegaNombre}
                          onChange={(e) => setEconColegaNombre(e.target.value)}
                          placeholder="Agente contraparte"
                          className="w-full py-2 px-3 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Oficina / agencia del colega
                        </label>
                        <input
                          type="text"
                          value={econColegaOficina}
                          onChange={(e) => setEconColegaOficina(e.target.value)}
                          placeholder="Ej. RE/MAX Vision"
                          className="w-full py-2 px-3 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Participaciones internas */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      Participación Oscar (% s/ parte propia)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      step="0.5"
                      value={econPartOscar}
                      onChange={(e) => setEconPartOscar(Number(e.target.value) || 0)}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      Participación Asistente (% s/ Oscar)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      step="0.5"
                      value={econPartAsistente}
                      onChange={(e) => setEconPartAsistente(Number(e.target.value) || 0)}
                      className="w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-emerald-400 font-bold tabular-nums"
                    />
                  </div>
                </div>

                {economicByOpId.get(econModalOp.id)?.congeladoAlCierre &&
                  economicByOpId.get(econModalOp.id)?.estadoEconomico !== 'PAGADA' && (
                    <div className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-xl space-y-1.5">
                      <label className="block font-bold text-amber-200">
                        Motivo de corrección auditada (obligatorio) *
                      </label>
                      <input
                        type="text"
                        value={econCorreccionMotivo}
                        onChange={(e) => setEconCorreccionMotivo(e.target.value)}
                        placeholder="Indique el motivo de la corrección sobre el cierre congelado"
                        className="w-full py-2 px-3 text-xs bg-[#0B1120] border border-amber-500/40 rounded-lg text-white"
                      />
                    </div>
                  )}
              </div>

              {/* Columna de vista previa en cascada exacta */}
              <div className="lg:col-span-5 flex flex-col justify-between bg-[#0B1120] border border-[#1E2D4A] rounded-2xl p-4 space-y-4">
                <div className="space-y-3 tabular-nums">
                  <div className="border-b border-[#1E2D4A] pb-2">
                    <h4 className="text-sm font-bold text-white">Cascada exacta ({econMoneda})</h4>
                    <p className="text-[11px] text-slate-400">{getRepartoLabel(econReparto)}</p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">1. Comisión base:</span>
                      <strong className="text-white">
                        {formatCurrency(waterfallPreview.comisionBase, econMoneda)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">
                        2. Comisión total ({econCondicionIgv === 'ADICIONAL' ? `+${econTasaIgv}% IGV` : 'IGV incluido'}):
                      </span>
                      <strong className="text-white">
                        {formatCurrency(waterfallPreview.comisionTotal, econMoneda)}
                      </strong>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-[#1E2D4A]">
                      <span className="text-slate-400">
                        3a. Parte colega ({waterfallPreview.repartoColega}%):
                      </span>
                      <strong className="text-slate-300">
                        {formatCurrency(waterfallPreview.importeColega, econMoneda)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sky-300 font-bold">
                        3b. Parte propia ({waterfallPreview.repartoOscar}% · base de cobro):
                      </span>
                      <strong className="text-sky-300">
                        {formatCurrency(waterfallPreview.partePropia, econMoneda)}
                      </strong>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-[#1E2D4A]">
                      <span className="text-slate-400">
                        4a. Oficina RE/MAX ({100 - waterfallPreview.participacionOscar}%):
                      </span>
                      <strong className="text-slate-300">
                        {formatCurrency(waterfallPreview.importeOficina, econMoneda)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-300">
                        4b. Oscar inicial ({waterfallPreview.participacionOscar}%):
                      </span>
                      <strong className="text-white">
                        {formatCurrency(waterfallPreview.importeOscarInicial, econMoneda)}
                      </strong>
                    </div>
                  </div>

                  <div className="p-3 bg-emerald-950/35 border border-emerald-500/40 rounded-xl space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-emerald-200 font-bold">
                        5a. Comisión Asistente ({waterfallPreview.participacionAsistente}%):
                      </span>
                      <strong className="text-emerald-400 text-sm">
                        {formatCurrency(waterfallPreview.importeAsistente, econMoneda)}
                      </strong>
                    </div>
                    <div className="flex justify-between text-xs pt-1 border-t border-emerald-500/20">
                      <span className="text-slate-300">5b. Neto final Oscar:</span>
                      <strong className="text-white">
                        {formatCurrency(waterfallPreview.importeOscarFinal, econMoneda)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-[#1E2D4A]">
                  <button
                    type="submit"
                    disabled={
                      isSaving ||
                      !cloudOnline ||
                      economicByOpId.get(econModalOp.id)?.estadoEconomico === 'PAGADA'
                    }
                    className="w-full py-2.5 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-xl font-bold text-sm cursor-pointer disabled:opacity-50"
                  >
                    {isSaving
                      ? 'Congelando cierre...'
                      : economicByOpId.get(econModalOp.id)?.congeladoAlCierre
                      ? 'Guardar corrección auditada'
                      : 'Confirmar y congelar cierre'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEconModalOp(null)}
                    className="w-full py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-300 rounded-xl font-bold text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal confirmar eliminación definitiva de operación (solo Admin) */}
      {deleteTargetOp && isAdmin && onDeleteOperacion && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-rose-500/40 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Eliminar operación definitiva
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
                <strong className="text-white">{deleteTargetOp.inmuebleCodigo}</strong> ({deleteTargetOp.asistenteOrigenNombre}) junto con:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li>Su historial en <strong>Operaciones inmobiliarias</strong></li>
                <li>Su cierre económico y estado de cobro (si existiera)</li>
                <li>Su liquidación y RxH en <strong>Liquidación de comisiones</strong> (si existiera)</li>
              </ul>

              {deleteTargetOp.citaId && citas.some((c) => c.id === deleteTargetOp.citaId) && (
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
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetOp(null)}
                  className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-300 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingOp}
                  onClick={handleConfirmDeleteOperacion}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {isDeletingOp ? 'Eliminando...' : 'Eliminar de todos lados'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
