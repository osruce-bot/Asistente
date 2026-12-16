/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Asistente,
  AuditLog,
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
  OperacionComercial,
  TipoCambioRegistro,
  TipoOperacionCita,
} from '../types';
import { cleanFirestoreObject } from '../lib/firebase';
import { getLocalDateString } from './date';
import { normalizeOperacionEstado } from './commercial';

const WORKSPACE_ID = 'remax_expo';

const VALID_ESTADOS_CITA = new Set<string>(Object.values(EstadoCita));
const VALID_ESTADOS_CIERRE = new Set<string>(Object.values(EstadoCierre));
const VALID_ESTADOS_OPERACION = new Set<string>(Object.values(EstadoOperacionComercial));
const VALID_AUDIT_ACTIONS = new Set<string>([
  'LIQUIDAR_CITAS',
  'ENTREGA_RHE',
  'PAGO_PLANILLA',
  'CONFIG_CAMBIO',
  'OPERACION_COMERCIAL',
  'COBRO_COMERCIAL',
  'LIQUIDACION_COMERCIAL',
  'MIGRACION_SEGURIDAD',
  'GESTION_COLABORADOR',
  'PAPELERA_GESTION',
  'BONO_PROSPECCION',
  'HONORARIOS_PROSPECCION',
  'TIPO_CAMBIO',
  'OTRO',
]);

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  return val.slice(0, maxLen);
}

function optStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  return val.slice(0, maxLen);
}

function safeNonNegNum(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function safeNum(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function optFiniteNum(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function optBool(val: unknown): boolean | undefined {
  return typeof val === 'boolean' ? val : undefined;
}

function normalizeTipoOperacion(val: unknown): TipoOperacionCita {
  const upper = String(val || '').trim().toUpperCase();
  if (upper === 'ALQUILER') return TipoOperacionCita.ALQUILER;
  return TipoOperacionCita.VENTA;
}

function normalizeModalidad(val: unknown): ModalidadColaborador | undefined {
  if (val === 'BASICO_BONOS' || val === 'COMISION_CIERRE') return val;
  return undefined;
}

function normalizeMoneda(val: unknown): 'PEN' | 'USD' {
  return val === 'USD' ? 'USD' : 'PEN';
}

function pickAllowedKeys<T extends Record<string, any>>(
  source: T,
  allowed: readonly string[]
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const key of allowed) {
    if (key in source && source[key] !== undefined && source[key] !== null) {
      out[key] = source[key];
    }
  }
  return out;
}

/**
 * Sanitiza y normaliza una Cita para cumplir estrictamente con isValidCita en firestore.rules
 * (elimina campos heredados fuera de esquema, valores null/undefined y respeta longitudes máximas).
 */
export function sanitizeCitaForFirestore(
  cita: Partial<Cita> & Record<string, any>,
  fallbackId?: string
): Record<string, any> {
  const rawId = clampStr(fallbackId || cita.id || '', 128).trim();
  const rawEstadoCita = String(cita.estadoCita || '').trim();
  const rawEstadoCierre = String(cita.estadoCierre || '').trim();

  const estadoCita: EstadoCita = VALID_ESTADOS_CITA.has(rawEstadoCita)
    ? (rawEstadoCita as EstadoCita)
    : EstadoCita.PROSPECTO;

  const estadoCierre: EstadoCierre = VALID_ESTADOS_CIERRE.has(rawEstadoCierre)
    ? (rawEstadoCierre as EstadoCierre)
    : EstadoCierre.PENDIENTE;

  const sanitized: Record<string, any> = {
    id: rawId,
    ownerId: WORKSPACE_ID,
    asistenteId: clampStr(cita.asistenteId, 128, 'sin_asignar').trim() || 'sin_asignar',
    asistenteNombre: clampStr(cita.asistenteNombre, 160, 'Colaborador').trim() || 'Colaborador',
    asistenteAuthUid: optStr(cita.asistenteAuthUid, 128),
    modalidadOrigen: normalizeModalidad(cita.modalidadOrigen),
    fechaCita: clampStr(cita.fechaCita, 20, ''),
    horaCita: clampStr(cita.horaCita, 20, ''),
    clienteNombre: clampStr(cita.clienteNombre, 160, ''),
    clienteCelular: clampStr(cita.clienteCelular, 30, ''),
    direccionPropiedad: clampStr(cita.direccionPropiedad, 300, ''),
    distritoPropiedad: optStr(cita.distritoPropiedad, 100),
    tipoPropiedad: clampStr(cita.tipoPropiedad, 80, 'Departamento').trim() || 'Departamento',
    tipoOperacion: normalizeTipoOperacion(cita.tipoOperacion),
    estadoCita,
    estadoCierre,
    fechaCierre: optStr(cita.fechaCierre, 20),
    fechaLlamada: optStr(cita.fechaLlamada, 20),
    horaLlamada: optStr(cita.horaLlamada, 20),
    fechaNuevaLlamada: optStr(cita.fechaNuevaLlamada, 20),
    montoBono: safeNonNegNum(cita.montoBono, 0),
    notas: optStr(cita.notas, 2000),
    motivoCancelacion: optStr(cita.motivoCancelacion, 200),
    enlaceAnuncio: optStr(cita.enlaceAnuncio, 600),
    codigoInmueble: optStr(cita.codigoInmueble, 60),
    intentosContacto: optFiniteNum(cita.intentosContacto),
    contactoEfectivo: optBool(cita.contactoEfectivo),
    ultimaActividad: optStr(cita.ultimaActividad, 40),
    autorizacionDuplicadoMotivo: optStr(cita.autorizacionDuplicadoMotivo, 500),
    historialCambios: Array.isArray(cita.historialCambios)
      ? cita.historialCambios.slice(-150)
      : undefined,
    eliminado: optBool(cita.eliminado),
    eliminadoEn: optStr(cita.eliminadoEn, 40),
    eliminadoPor: optStr(cita.eliminadoPor, 160),
    motivoEliminacion: optStr(cita.motivoEliminacion, 400),
    operacionComercialId: optStr(cita.operacionComercialId, 128),
  };

  return cleanFirestoreObject(sanitized);
}

/**
 * Sanitiza un Asistente para cumplir estrictamente con isValidAsistente en firestore.rules.
 */
export function sanitizeAsistenteForFirestore(
  as: Partial<Asistente> & Record<string, any>
): Record<string, any> {
  const sanitized: Record<string, any> = {
    id: clampStr(as.id, 128).trim(),
    ownerId: WORKSPACE_ID,
    nombreCompleto: clampStr(as.nombreCompleto, 160, 'Colaborador').trim() || 'Colaborador',
    dni: clampStr(as.dni, 20, ''),
    ruc: optStr(as.ruc, 20),
    celular: clampStr(as.celular, 30, ''),
    correo: clampStr(as.correo, 200, ''),
    banco: clampStr(as.banco, 80, ''),
    tipoCuenta: clampStr(as.tipoCuenta, 60, 'Ahorros'),
    numeroCuenta: clampStr(as.numeroCuenta, 60, ''),
    cci: clampStr(as.cci, 60, ''),
    fechaIngreso: clampStr(as.fechaIngreso, 20, getLocalDateString()).trim() || getLocalDateString(),
    cargo: clampStr(as.cargo, 120, 'Asistente').trim() || 'Asistente',
    sueldoBasico: safeNonNegNum(as.sueldoBasico, 0),
    activo: typeof as.activo === 'boolean' ? as.activo : true,
    llamadasMensuales:
      as.llamadasMensuales && typeof as.llamadasMensuales === 'object' && !Array.isArray(as.llamadasMensuales)
        ? as.llamadasMensuales
        : undefined,
    modalidad: normalizeModalidad(as.modalidad),
    authUid: optStr(as.authUid, 128),
    usuarioAcceso: optStr(as.usuarioAcceso, 120),
    condicionesComerciales:
      as.condicionesComerciales &&
      typeof as.condicionesComerciales === 'object' &&
      !Array.isArray(as.condicionesComerciales)
        ? as.condicionesComerciales
        : undefined,
    historialModalidad: Array.isArray(as.historialModalidad)
      ? as.historialModalidad.slice(-50)
      : undefined,
  };

  return cleanFirestoreObject(sanitized);
}

const LIQUIDACION_MENSUAL_KEYS = [
  'id', 'asistenteId', 'asistenteNombre', 'mes', 'sueldoBasico', 'totalBonos',
  'montoAdelantoQuincena', 'fechaPagoAdelanto', 'reciboAdelantoEntregado',
  'estadoAdelanto', 'montoTotal', 'fechaPago', 'estado', 'citasLiquidadasIds',
  'banco', 'numeroCuenta', 'cci', 'reciboHonorariosEntregado',
  'cerradaHistorica', 'sueldoQuincena1', 'sueldoQuincena2', 'tramosAplicados',
  'bonosVenta', 'bonosAlquiler', 'adelantosAdicionales',
  'quincenaProgramada', 'quincenaPagada', 'quincenaEstado', 'quincenaFechaPago',
  'finMesCalculado', 'finMesPagado', 'finMesEstado', 'finMesFechaPago',
  'rxhQuincenaEstado', 'rxhQuincenaFecha', 'rxhQuincenaNumero',
  'rxhFinMesEstado', 'rxhFinMesFecha', 'rxhFinMesNumero',
  'estadoRevision', 'validadoPor', 'fechaValidacion', 'referenciaPago', 'ajustesAutorizados',
  'esquemaProspeccionV2', 'bonosProspeccionIds', 'cantidadBonosAlquiler', 'cantidadBonosVenta',
  'asistenteAuthUid',
  'observaciones', 'ownerId',
] as const;

export function sanitizeLiquidacionForFirestore(
  liq: Partial<LiquidacionMensual> & Record<string, any>
): Record<string, any> {
  const base = pickAllowedKeys(liq, LIQUIDACION_MENSUAL_KEYS);
  const sanitized: Record<string, any> = {
    ...base,
    id: clampStr(liq.id, 128).trim(),
    ownerId: WORKSPACE_ID,
    asistenteId: clampStr(liq.asistenteId, 128).trim(),
    asistenteNombre: clampStr(liq.asistenteNombre, 160, 'Colaborador').trim() || 'Colaborador',
    mes: clampStr(liq.mes, 20, getLocalDateString().slice(0, 7)),
    sueldoBasico: safeNonNegNum(liq.sueldoBasico, 0),
    totalBonos: safeNonNegNum(liq.totalBonos, 0),
    montoTotal: safeNum(liq.montoTotal, 0),
    fechaPago: clampStr(liq.fechaPago, 20, getLocalDateString()).trim() || getLocalDateString(),
    estado: liq.estado === 'PAGADO' ? 'PAGADO' : 'PENDIENTE',
    citasLiquidadasIds: Array.isArray(liq.citasLiquidadasIds)
      ? liq.citasLiquidadasIds.filter((x): x is string => typeof x === 'string').slice(0, 200)
      : [],
    banco: clampStr(liq.banco, 80, '--'),
    numeroCuenta: clampStr(liq.numeroCuenta, 60, '--'),
    cci: clampStr(liq.cci, 60, '--'),
    tramosAplicados: Array.isArray(liq.tramosAplicados)
      ? liq.tramosAplicados.slice(0, 31)
      : undefined,
    ajustesAutorizados: Array.isArray(liq.ajustesAutorizados)
      ? liq.ajustesAutorizados.slice(-50)
      : undefined,
    bonosProspeccionIds: Array.isArray(liq.bonosProspeccionIds)
      ? liq.bonosProspeccionIds.slice(0, 200)
      : undefined,
    validadoPor: optStr(liq.validadoPor, 160),
    fechaValidacion: optStr(liq.fechaValidacion, 40),
    referenciaPago: optStr(liq.referenciaPago, 120),
    asistenteAuthUid: optStr(liq.asistenteAuthUid, 128),
    observaciones: optStr(liq.observaciones, 1000),
  };
  return cleanFirestoreObject(sanitized);
}

export function sanitizeOperacionForFirestore(
  op: Partial<OperacionComercial> & Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const rawEstado = String(op.estado || '').trim();
  const estado: EstadoOperacionComercial = VALID_ESTADOS_OPERACION.has(rawEstado)
    ? normalizeOperacionEstado(rawEstado as EstadoOperacionComercial)
    : EstadoOperacionComercial.PROSPECTO;

  const historial =
    Array.isArray(op.historial) && op.historial.length > 0
      ? op.historial.slice(-100)
      : [
          {
            id: `hist-${Date.now().toString(36)}`,
            fecha: nowIso,
            estadoAnterior: estado,
            estadoNuevo: estado,
            usuario: 'Sistema',
            rol: 'ADMIN',
            nota: 'Registro inicial',
          },
        ];

  const sanitized: Record<string, any> = {
    id: clampStr(op.id, 128).trim(),
    ownerId: WORKSPACE_ID,
    citaId: clampStr(op.citaId, 128, ''),
    inmuebleCodigo: clampStr(op.inmuebleCodigo, 60, 'INM-SIN-CODIGO').trim() || 'INM-SIN-CODIGO',
    asistenteOrigenId: clampStr(op.asistenteOrigenId, 128, 'sin_asignar').trim() || 'sin_asignar',
    asistenteOrigenNombre: clampStr(op.asistenteOrigenNombre, 160, 'Colaborador').trim() || 'Colaborador',
    asistenteOrigenUid: clampStr(op.asistenteOrigenUid, 128, ''),
    modalidadOrigen: op.modalidadOrigen === 'BASICO_BONOS' ? 'BASICO_BONOS' : 'COMISION_CIERRE',
    tipoOperacion: normalizeTipoOperacion(op.tipoOperacion),
    distritoPropiedad: clampStr(op.distritoPropiedad, 100, ''),
    direccionPropiedad: clampStr(op.direccionPropiedad, 300, ''),
    tipoPropiedad: clampStr(op.tipoPropiedad, 80, 'Departamento').trim() || 'Departamento',
    clienteNombre: clampStr(op.clienteNombre, 160, 'Propietario').trim() || 'Propietario',
    clienteCelular: clampStr(op.clienteCelular, 30, ''),
    estado,
    fechaCreacion: clampStr(op.fechaCreacion, 40, nowIso).trim() || nowIso,
    fechaUltimaActualizacion: clampStr(op.fechaUltimaActualizacion, 40, nowIso).trim() || nowIso,
    fechaPrimeraRespuesta: optStr(op.fechaPrimeraRespuesta, 40),
    fechaCitaAgendada: optStr(op.fechaCitaAgendada, 20),
    horaCitaAgendada: optStr(op.horaCitaAgendada, 20),
    fechaCaptacion: optStr(op.fechaCaptacion, 20),
    fechaPublicacion: optStr(op.fechaPublicacion, 20),
    fechaCierre: optStr(op.fechaCierre, 20),
    produccionAudiovisualNotas: optStr(op.produccionAudiovisualNotas, 2000),
    portalUrls: optStr(op.portalUrls, 1000),
    autorizacionDuplicadoMotivo: optStr(op.autorizacionDuplicadoMotivo, 500),
    interesadosComerciales: Array.isArray(op.interesadosComerciales)
      ? op.interesadosComerciales.slice(-100)
      : undefined,
    historial,
  };
  return cleanFirestoreObject(sanitized);
}

const DATOS_ECONOMICOS_KEYS = [
  'id', 'operacionId', 'ownerId', 'asistenteOrigenId', 'asistenteOrigenUid',
  'asistenteOrigenNombre', 'codigoInmueble', 'tipoOperacion', 'moneda',
  'precioPublicacion', 'importeCierre', 'metodoComision', 'porcentajePactado',
  'importeFijo', 'condicionIgv', 'tasaIgv', 'repartoTipo', 'repartoOscar',
  'repartoColega', 'colegaNombre', 'colegaOficina', 'participacionOscar',
  'participacionAsistente', 'versionCondiciones', 'comisionBase', 'comisionTotal',
  'partePropia', 'importeColega', 'importeOficina', 'importeOscarInicial',
  'importeAsistente', 'importeOscarFinal', 'congeladoAlCierre', 'estadoEconomico',
  'fechaCierre', 'fechaCobro', 'importeCobrado', 'cobroSustentoUrl',
  'cobroSustentoNombre', 'cobroSustentoPath', 'cobroObservacion',
  'correccionAuditoriaMotivo', 'updatedAt',
] as const;

export function sanitizeDatosEconomicosForFirestore(
  econ: Partial<DatosEconomicosOperacion> & Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const base = pickAllowedKeys(econ, DATOS_ECONOMICOS_KEYS);
  return cleanFirestoreObject({
    ...base,
    id: clampStr(econ.id, 128).trim(),
    operacionId: clampStr(econ.operacionId, 128).trim(),
    ownerId: WORKSPACE_ID,
    asistenteOrigenId: clampStr(econ.asistenteOrigenId, 128).trim(),
    asistenteOrigenUid: clampStr(econ.asistenteOrigenUid, 128, ''),
    asistenteOrigenNombre: clampStr(econ.asistenteOrigenNombre, 160, 'Colaborador').trim() || 'Colaborador',
    codigoInmueble: clampStr(econ.codigoInmueble, 60, 'INM').trim() || 'INM',
    tipoOperacion: normalizeTipoOperacion(econ.tipoOperacion),
    moneda: normalizeMoneda(econ.moneda),
    importeCierre: safeNonNegNum(econ.importeCierre, 0),
    comisionBase: safeNonNegNum(econ.comisionBase, 0),
    comisionTotal: safeNonNegNum(econ.comisionTotal, 0),
    partePropia: safeNonNegNum(econ.partePropia, 0),
    importeOficina: safeNonNegNum(econ.importeOficina, 0),
    importeOscarInicial: safeNonNegNum(econ.importeOscarInicial, 0),
    importeAsistente: safeNonNegNum(econ.importeAsistente, 0),
    importeOscarFinal: safeNonNegNum(econ.importeOscarFinal, 0),
    congeladoAlCierre: Boolean(econ.congeladoAlCierre),
    fechaCierre: clampStr(econ.fechaCierre, 20, ''),
    fechaCobro: optStr(econ.fechaCobro, 20),
    importeCobrado: optFiniteNum(econ.importeCobrado),
    cobroSustentoUrl: optStr(econ.cobroSustentoUrl, 1000),
    cobroSustentoNombre: optStr(econ.cobroSustentoNombre, 250),
    cobroSustentoPath: optStr(econ.cobroSustentoPath, 500),
    cobroObservacion: optStr(econ.cobroObservacion, 1000),
    correccionAuditoriaMotivo: optStr(econ.correccionAuditoriaMotivo, 500),
    updatedAt: clampStr(econ.updatedAt, 40, nowIso).trim() || nowIso,
  });
}

const LIQUIDACION_COMERCIAL_KEYS = [
  'id', 'operacionId', 'ownerId', 'codigoInmueble', 'asistenteId',
  'asistenteAuthUid', 'asistenteNombre', 'asistenteDni', 'asistenteRuc',
  'asistenteActivoAlPagar', 'banco', 'numeroCuenta', 'cci', 'tipoOperacion',
  'moneda', 'importeComisionBruto', 'importeComisionNeto', 'retencionAplicable',
  'estadoEconomico', 'fechaCierre', 'fechaCobro', 'rxhNumero', 'rxhFechaEmision',
  'rxhFechaRecepcion', 'rxhEstado', 'rxhArchivoUrl', 'rxhArchivoNombre',
  'rxhArchivoPath', 'fechaPago', 'referenciaPago', 'pagadoPor', 'observaciones',
  'ajustesCompensatorios', 'createdAt', 'updatedAt',
] as const;

export function sanitizeLiquidacionComercialForFirestore(
  liq: Partial<LiquidacionComercial> & Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const base = pickAllowedKeys(liq, LIQUIDACION_COMERCIAL_KEYS);
  return cleanFirestoreObject({
    ...base,
    id: clampStr(liq.id, 128).trim(),
    operacionId: clampStr(liq.operacionId, 128).trim(),
    ownerId: WORKSPACE_ID,
    codigoInmueble: clampStr(liq.codigoInmueble, 60, 'INM').trim() || 'INM',
    asistenteId: clampStr(liq.asistenteId, 128).trim(),
    asistenteAuthUid: clampStr(liq.asistenteAuthUid, 128, ''),
    asistenteNombre: clampStr(liq.asistenteNombre, 160, 'Colaborador').trim() || 'Colaborador',
    moneda: normalizeMoneda(liq.moneda),
    importeComisionBruto: safeNonNegNum(liq.importeComisionBruto, 0),
    importeComisionNeto: safeNonNegNum(liq.importeComisionNeto, 0),
    retencionAplicable: Boolean(liq.retencionAplicable),
    fechaCierre: clampStr(liq.fechaCierre, 20, ''),
    fechaCobro: clampStr(liq.fechaCobro, 20, ''),
    rxhNumero: optStr(liq.rxhNumero, 60),
    rxhFechaEmision: optStr(liq.rxhFechaEmision, 20),
    rxhFechaRecepcion: optStr(liq.rxhFechaRecepcion, 20),
    rxhArchivoUrl: optStr(liq.rxhArchivoUrl, 1000),
    rxhArchivoNombre: optStr(liq.rxhArchivoNombre, 250),
    rxhArchivoPath: optStr(liq.rxhArchivoPath, 500),
    fechaPago: optStr(liq.fechaPago, 20),
    referenciaPago: optStr(liq.referenciaPago, 120),
    pagadoPor: optStr(liq.pagadoPor, 200),
    observaciones: optStr(liq.observaciones, 1000),
    ajustesCompensatorios: Array.isArray(liq.ajustesCompensatorios)
      ? liq.ajustesCompensatorios.slice(-50)
      : undefined,
    createdAt: clampStr(liq.createdAt, 40, nowIso).trim() || nowIso,
    updatedAt: clampStr(liq.updatedAt, 40, nowIso).trim() || nowIso,
  });
}

const BONO_PROSPECCION_KEYS = [
  'id', 'ownerId', 'operacionUniqueId', 'citaId', 'asistenteId',
  'asistenteAuthUid', 'asistenteNombre', 'tipoOperacion', 'clienteNombre',
  'distritoPropiedad', 'direccionPropiedad', 'tipoPropiedad', 'codigoInmueble',
  'cerradoPorOtroIntegrante', 'responsableCierreNombre', 'fechaCierre',
  'estadoCobroHonorarios', 'fechaCobroHonorarios', 'importeHonorariosCobrado',
  'monedaHonorarios', 'referenciaCobroHonorarios', 'honorariosValidadoPor',
  'honorariosFechaValidacion', 'estadoBono', 'montoUsd', 'liquidacionId',
  'liquidacionMes', 'tipoCambioAplicado', 'tipoCambioFechaCotizacion',
  'tipoCambioFechaConsulta', 'tipoCambioFuente', 'tipoCambioMetodo',
  'tipoCambioUsuario', 'tipoCambioObservacion', 'montoSolesDefinitivo',
  'fechaPago', 'pagadoPor', 'referenciaPago', 'observaciones',
  'motivoAnulacion', 'anuladoPor', 'fechaAnulacion', 'historial',
  'createdAt', 'updatedAt',
] as const;

export function sanitizeBonoProspeccionForFirestore(
  bono: Partial<BonoProspeccion> & Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const base = pickAllowedKeys(bono, BONO_PROSPECCION_KEYS);
  const historial =
    Array.isArray(bono.historial) && bono.historial.length > 0
      ? bono.historial.slice(-100)
      : [
          {
            id: `bh-${Date.now().toString(36)}`,
            fecha: nowIso,
            usuario: 'Sistema',
            accion: 'REGISTRO_INICIAL',
            valorNuevo: String(bono.estadoBono || 'PENDIENTE_COBRO_HONORARIOS'),
          },
        ];

  return cleanFirestoreObject({
    ...base,
    id: clampStr(bono.id, 128).trim(),
    ownerId: WORKSPACE_ID,
    operacionUniqueId: clampStr(bono.operacionUniqueId, 128).trim(),
    citaId: clampStr(bono.citaId, 128).trim(),
    asistenteId: clampStr(bono.asistenteId, 128).trim(),
    asistenteAuthUid: optStr(bono.asistenteAuthUid, 128),
    asistenteNombre: clampStr(bono.asistenteNombre, 160, 'Colaborador').trim() || 'Colaborador',
    tipoOperacion: normalizeTipoOperacion(bono.tipoOperacion),
    clienteNombre: optStr(bono.clienteNombre, 160),
    distritoPropiedad: optStr(bono.distritoPropiedad, 100),
    direccionPropiedad: optStr(bono.direccionPropiedad, 300),
    tipoPropiedad: optStr(bono.tipoPropiedad, 80),
    codigoInmueble: optStr(bono.codigoInmueble, 60),
    responsableCierreNombre: optStr(bono.responsableCierreNombre, 160),
    fechaCierre: clampStr(bono.fechaCierre, 20, getLocalDateString()).trim() || getLocalDateString(),
    fechaCobroHonorarios: optStr(bono.fechaCobroHonorarios, 20),
    importeHonorariosCobrado: optFiniteNum(bono.importeHonorariosCobrado),
    referenciaCobroHonorarios: optStr(bono.referenciaCobroHonorarios, 160),
    honorariosValidadoPor: optStr(bono.honorariosValidadoPor, 200),
    honorariosFechaValidacion: optStr(bono.honorariosFechaValidacion, 40),
    montoUsd: Math.max(1, safeNonNegNum(bono.montoUsd, 50)),
    liquidacionId: optStr(bono.liquidacionId, 128),
    liquidacionMes: optStr(bono.liquidacionMes, 20),
    tipoCambioAplicado: optFiniteNum(bono.tipoCambioAplicado),
    tipoCambioFechaCotizacion: optStr(bono.tipoCambioFechaCotizacion, 20),
    tipoCambioFechaConsulta: optStr(bono.tipoCambioFechaConsulta, 40),
    tipoCambioFuente: optStr(bono.tipoCambioFuente, 120),
    tipoCambioUsuario: optStr(bono.tipoCambioUsuario, 200),
    tipoCambioObservacion: optStr(bono.tipoCambioObservacion, 500),
    montoSolesDefinitivo: optFiniteNum(bono.montoSolesDefinitivo),
    fechaPago: optStr(bono.fechaPago, 20),
    pagadoPor: optStr(bono.pagadoPor, 200),
    referenciaPago: optStr(bono.referenciaPago, 160),
    observaciones: optStr(bono.observaciones, 1000),
    motivoAnulacion: optStr(bono.motivoAnulacion, 500),
    anuladoPor: optStr(bono.anuladoPor, 200),
    fechaAnulacion: optStr(bono.fechaAnulacion, 40),
    historial,
    createdAt: clampStr(bono.createdAt, 40, nowIso).trim() || nowIso,
    updatedAt: clampStr(bono.updatedAt, 40, nowIso).trim() || nowIso,
  });
}

const CONFIG_GENERAL_KEYS = [
  'rmvVigente', 'bonoVentaPredeterminado', 'bonoAlquilerPredeterminado',
  'historialRmv', 'basicoProspeccionVigente', 'fechaVigenciaNuevoEsquemaProspeccion',
  'historialBasicoProspeccion', 'bonoAlquilerUsd', 'bonoVentaUsd',
  'permisosAsistente', 'permisosAsistenteComercial',
  'historialCondicionesComerciales', 'objetivosAsistentes', 'alertasConfig',
  'nombreEmpresa', 'rucEmpresa',
  'faseMigracion', 'claveAdmin', 'claveAsistente', 'accesosPermitidos', 'ownerId',
] as const;

export function sanitizeConfigGeneralForFirestore(
  cfg: Partial<ConfigGeneral> & Record<string, any>
): Record<string, any> {
  const base = pickAllowedKeys(cfg, CONFIG_GENERAL_KEYS);
  return cleanFirestoreObject({
    ...base,
    ownerId: WORKSPACE_ID,
    rmvVigente: Math.max(1, safeNonNegNum(cfg.rmvVigente, 1130)),
    bonoVentaPredeterminado: safeNonNegNum(cfg.bonoVentaPredeterminado, 150),
    bonoAlquilerPredeterminado: safeNonNegNum(cfg.bonoAlquilerPredeterminado, 80),
    historialRmv: Array.isArray(cfg.historialRmv) ? cfg.historialRmv.slice(-100) : undefined,
    historialBasicoProspeccion: Array.isArray(cfg.historialBasicoProspeccion)
      ? cfg.historialBasicoProspeccion.slice(-100)
      : undefined,
    historialCondicionesComerciales: Array.isArray(cfg.historialCondicionesComerciales)
      ? cfg.historialCondicionesComerciales.slice(-100)
      : undefined,
    accesosPermitidos: Array.isArray(cfg.accesosPermitidos)
      ? cfg.accesosPermitidos.slice(0, 50)
      : undefined,
    nombreEmpresa: optStr(cfg.nombreEmpresa, 160),
    rucEmpresa: optStr(cfg.rucEmpresa, 20),
    fechaVigenciaNuevoEsquemaProspeccion: optStr(cfg.fechaVigenciaNuevoEsquemaProspeccion, 20),
    claveAdmin: optStr(cfg.claveAdmin, 120),
    claveAsistente: optStr(cfg.claveAsistente, 120),
  });
}

export function sanitizeAuditLogForFirestore(
  audit: Partial<AuditLog> & Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const action = VALID_AUDIT_ACTIONS.has(String(audit.action || ''))
    ? audit.action
    : 'OTRO';
  return cleanFirestoreObject({
    id: clampStr(audit.id, 128, `audit-${Date.now()}`).trim(),
    ownerId: WORKSPACE_ID,
    action,
    timestamp: clampStr(audit.timestamp, 40, nowIso).trim() || nowIso,
    details: clampStr(audit.details, 2000, 'Movimiento registrado').trim() || 'Movimiento registrado',
    usuario: clampStr(audit.usuario, 200, 'Usuario').trim() || 'Usuario',
    asistenteNombre: optStr(audit.asistenteNombre, 160),
    mes: optStr(audit.mes, 20),
    monto: optFiniteNum(audit.monto),
    moneda: audit.moneda === 'USD' || audit.moneda === 'PEN' ? audit.moneda : undefined,
  });
}

export function sanitizeTipoCambioForFirestore(
  tc: Partial<TipoCambioRegistro> & Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  return cleanFirestoreObject({
    id: clampStr(tc.id, 128).trim(),
    ownerId: WORKSPACE_ID,
    monedaOrigen: 'USD',
    monedaDestino: 'PEN',
    tipoCambio: Math.max(0.01, safeNonNegNum(tc.tipoCambio, 3.7)),
    fechaCotizacion: clampStr(tc.fechaCotizacion, 20, getLocalDateString()),
    fechaHoraConsulta: clampStr(tc.fechaHoraConsulta, 40, nowIso),
    fuente: clampStr(tc.fuente, 120, 'Google Finance (USD-PEN)'),
    fuenteUrl: clampStr(tc.fuenteUrl, 200, 'https://www.google.com/finance/quote/USD-PEN'),
    metodo: tc.metodo === 'AUTOMATICO' ? 'AUTOMATICO' : 'MANUAL',
    usuario: clampStr(tc.usuario, 200, 'Administrador'),
    observacion: optStr(tc.observacion, 500),
    bonoId: optStr(tc.bonoId, 128),
    operacionUniqueId: optStr(tc.operacionUniqueId, 128),
  });
}
