/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ModalidadColaborador = 'BASICO_BONOS' | 'COMISION_CIERRE';

export interface ModalidadHistorialEntry {
  modalidad: ModalidadColaborador;
  fechaVigencia: string; // YYYY-MM-DD
  observacion?: string;
  fechaRegistro: string; // ISO
}

export interface CondicionComercialVersion {
  id: string;
  participacionOscar: number; // Default 45 (%)
  participacionAsistente: number; // Default 20 (%)
  fechaVigencia: string; // YYYY-MM-DD
  observacion?: string;
  fechaRegistro?: string; // ISO
}

export interface Asistente {
  id: string;
  nombreCompleto: string;
  dni: string;
  celular: string;
  correo: string;
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
  cci: string;
  fechaIngreso: string; // YYYY-MM-DD
  cargo: string;
  sueldoBasico: number;
  activo: boolean;
  llamadasMensuales?: { [mes: string]: number };

  // Extensiones compatibles para modalidad comercial y cuentas individuales
  modalidad?: ModalidadColaborador; // Si no existe (histórico), equivale a 'BASICO_BONOS'
  authUid?: string;
  usuarioAcceso?: string;
  ruc?: string;
  condicionesComerciales?: CondicionComercialVersion;
  historialModalidad?: ModalidadHistorialEntry[];
}

export enum EstadoCita {
  PROSPECTO = 'PROSPECTO',
  AGENDADA = 'AGENDADA',
  REALIZADA = 'REALIZADA',
  CANCELADA = 'CANCELADA',
  REPROGRAMAR = 'REPROGRAMAR',
}

export enum EstadoCierre {
  CAPTACION_EN_TRAMITE = 'CAPTACION_EN_TRAMITE',
  PENDIENTE = 'PENDIENTE',
  EN_SEGUIMIENTO = 'EN_SEGUIMIENTO',
  DESCARTADO = 'DESCARTADO',
  CERRADO = 'CERRADO',      // Cierre concretado -> genera el bono (solo BASICO_BONOS)
  LIQUIDADO = 'LIQUIDADO',  // Bono ya pagado al asistente en planilla
}

export enum TipoOperacionCita {
  VENTA = 'VENTA',
  ALQUILER = 'ALQUILER',
}

export type CitaHistorialAccion =
  | 'CREACION'
  | 'EDICION'
  | 'CAMBIO_ESTADO'
  | 'ELIMINACION'
  | 'RESTAURACION'
  | 'REASIGNACION';

export interface CitaHistorialEntry {
  id: string;
  fecha: string; // ISO
  usuario: string;
  rol: 'ADMIN' | 'ASISTENTE';
  accion: CitaHistorialAccion;
  campo?: string;
  valorAnterior?: string;
  valorNuevo?: string;
  detalle?: string;
}

export interface Cita {
  id: string;
  asistenteId: string;
  asistenteNombre: string;
  fechaCita: string; // YYYY-MM-DD
  horaCita: string; // HH:MM
  clienteNombre: string;
  clienteCelular: string;
  direccionPropiedad: string;
  tipoPropiedad: string;
  tipoOperacion: TipoOperacionCita;
  estadoCita: EstadoCita;
  estadoCierre: EstadoCierre;
  fechaCierre?: string; // YYYY-MM-DD
  montoBono: number;
  notas?: string;
  motivoCancelacion?: string;
  fechaLlamada?: string; // YYYY-MM-DD
  horaLlamada?: string;  // HH:MM
  fechaNuevaLlamada?: string; // YYYY-MM-DD
  distritoPropiedad?: string;

  // Extensiones compatibles de prospección, duplicados, trazabilidad y papelera
  enlaceAnuncio?: string;
  codigoInmueble?: string;
  intentosContacto?: number;
  contactoEfectivo?: boolean;
  ultimaActividad?: string; // ISO
  autorizacionDuplicadoMotivo?: string;
  historialCambios?: CitaHistorialEntry[];
  eliminado?: boolean;
  eliminadoEn?: string; // ISO
  eliminadoPor?: string;
  motivoEliminacion?: string;

  // Extensiones compatibles de modalidad comercial
  modalidadOrigen?: ModalidadColaborador;
  asistenteAuthUid?: string;
  operacionComercialId?: string;
}

export interface AccesoUsuario {
  id: string;
  nombre: string;
  usuario: string;
  rol: 'admin' | 'asistente';
  clave: string;
}

export interface PerfilAcceso {
  uid: string;
  ownerId: string;
  email: string;
  usuarioAcceso?: string;
  nombre: string;
  role: 'ADMIN' | 'ASISTENTE';
  modalidad?: ModalidadColaborador;
  asistenteId?: string;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BovedaAcceso {
  id: string; // asistenteId
  ownerId: string;
  asistenteId: string;
  asistenteAuthUid: string;
  usuarioAcceso: string;
  salt: string;
  iv: string;
  ciphertext: string;
  updatedAt: string;
}

export interface TelefonoRegistrado {
  hash: string;
  ownerId: string;
  asistenteOrigenUid: string;
  asistenteOrigenId: string;
  createdAt: string;
}

export interface RmvHistoryEntry {
  id: string;
  monto: number;
  fechaVigencia: string; // YYYY-MM-DD
  observacion?: string;
  fechaRegistro?: string; // ISO
}

export interface PermisosAsistente {
  puedeEditarRegistros: boolean;
  puedeEliminarRegistros: boolean;
  puedeReprogramarCalendario: boolean;
  puedeQuitarDeCalendario: boolean;
  puedeCambiarEstadoCierre: boolean;
}

export const DEFAULT_PERMISOS_ASISTENTE: PermisosAsistente = {
  puedeEditarRegistros: true,
  puedeEliminarRegistros: false,
  puedeReprogramarCalendario: true,
  puedeQuitarDeCalendario: true,
  puedeCambiarEstadoCierre: false,
};

export interface PermisosAsistenteComercial {
  puedeEditarRegistros: boolean;
  puedeReprogramarCalendario: boolean;
  puedeQuitarDeCalendario: boolean;
  puedeRegistrarAudiovisual: boolean;
  puedeSubirRxh: boolean;
}

export const DEFAULT_PERMISOS_ASISTENTE_COMERCIAL: PermisosAsistenteComercial = {
  puedeEditarRegistros: true,
  puedeReprogramarCalendario: true,
  puedeQuitarDeCalendario: true,
  puedeRegistrarAudiovisual: true,
  puedeSubirRxh: true,
};

export const DEFAULT_CONDICION_COMERCIAL: CondicionComercialVersion = {
  id: 'cond-com-inicial',
  participacionOscar: 45,
  participacionAsistente: 20,
  fechaVigencia: '2026-01-01',
  observacion: 'Esquema estándar RE/MAX Power Expo (45% Oscar / 20% Asistente comercial)',
};

export interface ObjetivoAsistente {
  asistenteId: string;
  // Objetivos de prospección (BASICO_BONOS)
  prospectosDiarios?: number;
  contactosDiarios?: number;
  citasSemanales?: number;
  citasMensuales?: number;
  captacionesMensuales?: number;
  cierresMensuales?: number;
  // Objetivos comerciales (COMISION_CIERRE — Sección 6.7)
  interesadosAtendidosMensual?: number;
  contactosEfectivosComercial?: number;
  interesadosCalificadosMensual?: number;
  seguimientosComercialMensual?: number;
  visitasAgendadasMensual?: number;
  visitasRealizadasMensual?: number;
  ofertasGeneradasMensual?: number;
  negociacionesApoyadasMensual?: number;
  cierresComercialesMensual?: number;
  updatedAt?: string;
}

export interface BasicoProspeccionVersion {
  id: string;
  monto: number; // Default S/ 1,500.00 (independiente de la RMV)
  fechaVigencia: string; // YYYY-MM-DD
  usuario: string;
  observacion?: string;
  fechaRegistro: string; // ISO
}

export const DEFAULT_BASICO_PROSPECCION = 1500;
export const BONO_ALQUILER_USD = 50;
export const BONO_VENTA_USD = 100;

export type EstadoCobroHonorariosProspeccion =
  | 'PENDIENTE_COBRO'
  | 'COBRO_PARCIAL'
  | 'COBRADO';

export type EstadoBonoProspeccion =
  | 'PENDIENTE_COBRO_HONORARIOS'
  | 'HABILITADO_PAGO'
  | 'INCLUIDO_LIQUIDACION'
  | 'PAGADO'
  | 'ANULADO';

export type TipoCambioMetodo = 'AUTOMATICO' | 'MANUAL';

export interface TipoCambioRegistro {
  id: string;
  ownerId: string;
  monedaOrigen: 'USD';
  monedaDestino: 'PEN';
  tipoCambio: number;
  fechaCotizacion: string; // YYYY-MM-DD (Lima)
  fechaHoraConsulta: string; // ISO
  fuente: string; // 'Google Finance (USD-PEN)'
  fuenteUrl: string; // 'https://www.google.com/finance/quote/USD-PEN'
  metodo: TipoCambioMetodo;
  usuario: string;
  observacion?: string;
  bonoId?: string;
  operacionUniqueId?: string;
}

export interface BonoHistorialEntry {
  id: string;
  fecha: string; // ISO
  usuario: string;
  accion: string;
  campo?: string;
  valorAnterior?: string;
  valorNuevo?: string;
  motivo?: string;
}

export interface BonoProspeccion {
  id: string; // Determinístico: bono-${operacionUniqueId} (previene duplicados a nivel BD)
  ownerId: string;
  operacionUniqueId: string; // Identificador único persistente de la operación inmobiliaria
  citaId: string;
  asistenteId: string;
  asistenteAuthUid: string;
  asistenteNombre: string;
  tipoOperacion: TipoOperacionCita;
  clienteNombre: string;
  distritoPropiedad: string;
  direccionPropiedad: string;
  tipoPropiedad: string;
  codigoInmueble?: string;
  cerradoPorOtroIntegrante?: boolean;
  responsableCierreNombre?: string;
  fechaCierre: string; // YYYY-MM-DD

  // Control de honorarios inmobiliarios (Sección 10)
  estadoCobroHonorarios: EstadoCobroHonorariosProspeccion;
  fechaCobroHonorarios?: string; // YYYY-MM-DD
  importeHonorariosCobrado?: number;
  monedaHonorarios?: MonedaComercial;
  referenciaCobroHonorarios?: string;
  honorariosValidadoPor?: string;
  honorariosFechaValidacion?: string; // ISO

  // Estado y cálculo económico del bono (Secciones 11-13)
  estadoBono: EstadoBonoProspeccion;
  montoUsd: number; // US$ 50 (ALQUILER) | US$ 100 (VENTA)
  liquidacionId?: string;
  liquidacionMes?: string; // YYYY-MM

  // Tipo de cambio USD/PEN (Sección 12 — Google Finance)
  tipoCambioAplicado?: number;
  tipoCambioFechaCotizacion?: string; // YYYY-MM-DD
  tipoCambioFechaConsulta?: string; // ISO
  tipoCambioFuente?: string; // 'Google Finance (USD-PEN)'
  tipoCambioMetodo?: TipoCambioMetodo;
  tipoCambioUsuario?: string;
  tipoCambioObservacion?: string;

  // Pago definitivo en soles (bloqueado e inmutable una vez PAGADO)
  montoSolesDefinitivo?: number;
  fechaPago?: string; // YYYY-MM-DD
  pagadoPor?: string;
  referenciaPago?: string;
  observaciones?: string;

  // Anulación controlada (solo si no está PAGADO)
  motivoAnulacion?: string;
  anuladoPor?: string;
  fechaAnulacion?: string; // ISO

  historial: BonoHistorialEntry[];
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface AlertasConfig {
  diasSinActividad: number;
  diasCitaProxima: number;
  diasSeguimientoProximo: number;
}

export const DEFAULT_ALERTAS_CONFIG: AlertasConfig = {
  diasSinActividad: 5,
  diasCitaProxima: 2,
  diasSeguimientoProximo: 1,
};

export interface ConfigGeneral {
  rmvVigente: number;
  bonoVentaPredeterminado: number;
  bonoAlquilerPredeterminado: number;
  claveAdmin?: string;
  claveAsistente?: string;
  accesosPermitidos?: AccesoUsuario[];
  // Extensiones compatibles
  historialRmv?: RmvHistoryEntry[];
  // Nuevo sistema de remuneraciones de prospección (independiente de RMV — Sección 9)
  basicoProspeccionVigente?: number; // Default 1500
  fechaVigenciaNuevoEsquemaProspeccion?: string; // YYYY-MM-DD
  historialBasicoProspeccion?: BasicoProspeccionVersion[];
  bonoAlquilerUsd?: number; // Default 50
  bonoVentaUsd?: number; // Default 100
  permisosAsistente?: PermisosAsistente;
  permisosAsistenteComercial?: PermisosAsistenteComercial;
  historialCondicionesComerciales?: CondicionComercialVersion[];
  objetivosAsistentes?: Record<string, ObjetivoAsistente>;
  alertasConfig?: AlertasConfig;
  nombreEmpresa?: string;
  rucEmpresa?: string;
  faseMigracion?: 'FASE_A' | 'FASE_B';
}

export type PagoBloqueEstado = 'pendiente' | 'parcial' | 'pagado';
export type RxhEstado = 'pendiente' | 'recibido';

export interface TramoSalarialAplicado {
  rmv: number;
  desdeDia: number;
  hastaDia: number;
  dias: number;
  quincena: 1 | 2;
  monto: number;
  fechaVigencia: string;
}

export interface LiquidacionMensual {
  id: string;
  asistenteId: string;
  asistenteNombre: string;
  mes: string; // YYYY-MM
  sueldoBasico: number;
  totalBonos: number;
  montoTotal: number;
  fechaPago: string; // YYYY-MM-DD
  estado: 'PENDIENTE' | 'PAGADO';
  citasLiquidadasIds: string[];
  banco: string;
  numeroCuenta: string;
  cci: string;
  reciboHonorariosEntregado?: boolean;
  montoAdelantoQuincena?: number;
  reciboAdelantoEntregado?: boolean;
  fechaPagoAdelanto?: string;
  estadoAdelanto?: 'PENDIENTE' | 'PAGADO';

  // Extensiones compatibles para planilla dinámica
  cerradaHistorica?: boolean;
  sueldoQuincena1?: number;
  sueldoQuincena2?: number;
  tramosAplicados?: TramoSalarialAplicado[];
  bonosVenta?: number;
  bonosAlquiler?: number;
  adelantosAdicionales?: number;

  // Pago de quincena independiente
  quincenaProgramada?: number;
  quincenaPagada?: number;
  quincenaEstado?: PagoBloqueEstado;
  quincenaFechaPago?: string;

  // Pago de fin de mes independiente
  finMesCalculado?: number;
  finMesPagado?: number;
  finMesEstado?: PagoBloqueEstado;
  finMesFechaPago?: string;

  // Control RxH independiente
  rxhQuincenaEstado?: RxhEstado;
  rxhQuincenaFecha?: string;
  rxhQuincenaNumero?: string;
  rxhFinMesEstado?: RxhEstado;
  rxhFinMesFecha?: string;
  rxhFinMesNumero?: string;

  // Control administrativo de revisión, validación y ajustes autorizados
  estadoRevision?: 'PENDIENTE_REVISION' | 'VALIDADA' | 'PARCIALMENTE_PAGADA' | 'PAGADA';
  validadoPor?: string;
  fechaValidacion?: string;
  referenciaPago?: string;
  ajustesAutorizados?: AjusteLiquidacionMensual[];

  // Extensiones del nuevo esquema de remuneraciones de prospección (S/ 1,500 + bonos USD/PEN)
  esquemaProspeccionV2?: boolean;
  bonosProspeccionIds?: string[];
  cantidadBonosAlquiler?: number;
  cantidadBonosVenta?: number;
  asistenteAuthUid?: string;

  observaciones?: string;
}

export interface AjusteLiquidacionMensual {
  id: string;
  fecha: string; // ISO
  monto: number;
  motivo: string;
  usuario: string;
}

// =========================================================================
// MÓDULO COMERCIAL EXCLUSIVO (MODALIDAD COMISION_CIERRE)
// =========================================================================

export enum EstadoOperacionComercial {
  PROSPECTO = 'PROSPECTO',
  CONTACTADO = 'CONTACTADO',
  INTERESADO = 'INTERESADO',
  CITA_AGENDADA = 'CITA_AGENDADA',
  CITA_CONFIRMADA = 'CITA_CONFIRMADA',
  CITA_REALIZADA = 'CITA_REALIZADA',
  CAPTADO = 'CAPTADO',
  PRODUCCION_AUDIOVISUAL = 'PRODUCCION_AUDIOVISUAL',
  PUBLICADO = 'PUBLICADO',
  GESTION_COMERCIAL = 'GESTION_COMERCIAL',
  NEGOCIACION = 'NEGOCIACION',
  CERRADO = 'CERRADO',
  SUSPENDIDO = 'SUSPENDIDO',
  CANCELADO = 'CANCELADO',
  NO_CAPTADO = 'NO_CAPTADO',
}

export interface OperacionHistorialEntry {
  fecha: string; // ISO
  estadoAnterior: EstadoOperacionComercial | 'INICIO';
  estadoNuevo: EstadoOperacionComercial;
  usuario: string;
  rol: 'ADMIN' | 'ASISTENTE';
  nota: string;
  reprogramacion?: boolean;
}

export interface InteresadoComercialEntry {
  id: string;
  nombre: string;
  celular?: string;
  fechaRegistro: string; // ISO
  fechaPrimeraRespuesta?: string; // ISO
  estadoAtencion: 'PENDIENTE' | 'CONTACTADO' | 'CALIFICADO' | 'DESCARTADO';
  consultaAtendida?: boolean;
  visitaEstado: 'NINGUNA' | 'AGENDADA' | 'PENDIENTE_CONFIRMACION' | 'CONFIRMADA' | 'REALIZADA' | 'REPROGRAMADA' | 'CANCELADA';
  fechaVisita?: string; // YYYY-MM-DD
  ofertaEstado: 'NINGUNA' | 'RECIBIDA' | 'PENDIENTE_EVALUACION' | 'ACEPTADA' | 'RECHAZADA';
  fechaOferta?: string; // YYYY-MM-DD
  fechaSeguimiento?: string; // YYYY-MM-DD
  seguimientoCompletado?: boolean;
  fechaSeguimientoCompletado?: string; // ISO
  reactivado?: boolean;
  perdido?: boolean;
  notas?: string;
}

export interface OperacionComercial {
  id: string;
  ownerId: string;
  citaId: string;
  inmuebleCodigo: string;
  asistenteOrigenId: string;
  asistenteOrigenNombre: string;
  asistenteOrigenUid: string;
  modalidadOrigen: ModalidadColaborador;
  tipoOperacion: TipoOperacionCita;
  distritoPropiedad: string;
  direccionPropiedad: string;
  tipoPropiedad: string;
  clienteNombre: string;
  clienteCelular: string;
  estado: EstadoOperacionComercial;
  fechaCreacion: string; // ISO
  fechaUltimaActualizacion: string; // ISO
  fechaPrimeraRespuesta?: string; // ISO (real al primer contacto/avance)
  fechaCitaAgendada?: string; // YYYY-MM-DD
  horaCitaAgendada?: string; // HH:MM
  fechaCaptacion?: string; // YYYY-MM-DD
  fechaPublicacion?: string; // YYYY-MM-DD
  fechaCierre?: string; // YYYY-MM-DD
  produccionAudiovisualNotas?: string;
  portalUrls?: string;
  autorizacionDuplicadoMotivo?: string;
  interesadosComerciales?: InteresadoComercialEntry[];
  historial: OperacionHistorialEntry[];
}

export type MonedaComercial = 'PEN' | 'USD';
export type MetodoComision = 'PORCENTAJE' | 'FIJA';
export type CondicionIgv = 'INCLUIDO' | 'ADICIONAL';
export type TipoRepartoColega = 'INDIVIDUAL' | '50_50' | '60_40' | '40_60';

export type EstadoEconomicoOperacion =
  | 'PENDIENTE_CIERRE'
  | 'CERRADA_PENDIENTE_COBRO'
  | 'COBRADA_INTEGRA'
  | 'RXH_PENDIENTE'
  | 'PENDIENTE_PAGO'
  | 'PAGADA';

export interface DatosEconomicosOperacion {
  id: string; // igual a operacionId
  operacionId: string;
  ownerId: string;
  asistenteOrigenId: string;
  asistenteOrigenUid: string;
  asistenteOrigenNombre: string;
  codigoInmueble: string;
  tipoOperacion: TipoOperacionCita;
  moneda: MonedaComercial;
  precioPublicacion: number;
  importeCierre: number;
  metodoComision: MetodoComision;
  porcentajePactado: number;
  importeFijo: number;
  condicionIgv: CondicionIgv;
  tasaIgv: number; // default 18
  repartoTipo: TipoRepartoColega;
  repartoOscar: number; // 100 | 50 | 60 | 40
  repartoColega: number; // 0 | 50 | 40 | 60
  colegaNombre: string;
  colegaOficina: string;
  participacionOscar: number; // default 45
  participacionAsistente: number; // default 20
  versionCondiciones: string;

  // Resultados calculados en cascada exacta
  comisionBase: number;
  comisionTotal: number;
  partePropia: number;
  importeColega: number;
  importeOficina: number;
  importeOscarInicial: number;
  importeAsistente: number;
  importeOscarFinal: number;

  // Congelamiento, cobro y estado económico independiente
  congeladoAlCierre: boolean;
  estadoEconomico: EstadoEconomicoOperacion;
  fechaCierre: string; // YYYY-MM-DD
  fechaCobro?: string; // YYYY-MM-DD
  importeCobrado?: number;
  cobroSustentoUrl?: string;
  cobroSustentoNombre?: string;
  cobroSustentoPath?: string;
  cobroObservacion?: string;
  correccionAuditoriaMotivo?: string;
  updatedAt: string; // ISO
}

export interface AjusteCompensatorioComision {
  id: string;
  fecha: string; // ISO
  monto: number;
  moneda: MonedaComercial;
  motivo: string;
  usuario: string;
  referencia?: string;
}

export type RxhComercialEstado = 'PENDIENTE' | 'CARGADO' | 'VALIDADO';

export interface LiquidacionComercial {
  id: string; // liqcom-${operacionId}
  operacionId: string;
  ownerId: string;
  codigoInmueble: string;
  asistenteId: string;
  asistenteAuthUid: string;
  asistenteNombre: string;
  asistenteDni: string;
  asistenteRuc: string;
  asistenteActivoAlPagar: boolean;
  banco: string;
  numeroCuenta: string;
  cci: string;
  tipoOperacion: TipoOperacionCita;
  moneda: MonedaComercial;
  importeComisionBruto: number;
  importeComisionNeto: number;
  retencionAplicable: boolean;
  estadoEconomico: EstadoEconomicoOperacion;
  fechaCierre: string;
  fechaCobro: string;
  rxhNumero: string;
  rxhFechaEmision: string;
  rxhFechaRecepcion: string;
  rxhEstado: RxhComercialEstado;
  rxhArchivoUrl?: string;
  rxhArchivoNombre?: string;
  rxhArchivoPath?: string;
  fechaPago?: string;
  referenciaPago?: string;
  pagadoPor?: string;
  observaciones?: string;
  ajustesCompensatorios?: AjusteCompensatorioComision[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  action:
    | 'LIQUIDAR_CITAS'
    | 'ENTREGA_RHE'
    | 'PAGO_PLANILLA'
    | 'CONFIG_CAMBIO'
    | 'OPERACION_COMERCIAL'
    | 'COBRO_COMERCIAL'
    | 'LIQUIDACION_COMERCIAL'
    | 'MIGRACION_SEGURIDAD'
    | 'GESTION_COLABORADOR'
    | 'PAPELERA_GESTION'
    | 'BONO_PROSPECCION'
    | 'HONORARIOS_PROSPECCION'
    | 'TIPO_CAMBIO'
    | 'OTRO';
  timestamp: string; // ISO String
  details: string;
  usuario: string;
  asistenteNombre?: string;
  mes?: string;
  monto?: number;
  moneda?: MonedaComercial;
}
