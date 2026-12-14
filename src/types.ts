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
  fechaLlamada?: string; // YYYY-MM-DD
  horaLlamada?: string;  // HH:MM
  fechaNuevaLlamada?: string; // YYYY-MM-DD
  distritoPropiedad?: string;

  // Extensiones compatibles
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

export interface ConfigGeneral {
  rmvVigente: number;
  bonoVentaPredeterminado: number;
  bonoAlquilerPredeterminado: number;
  claveAdmin?: string;
  claveAsistente?: string;
  accesosPermitidos?: AccesoUsuario[];
  // Extensiones compatibles
  historialRmv?: RmvHistoryEntry[];
  permisosAsistente?: PermisosAsistente;
  permisosAsistenteComercial?: PermisosAsistenteComercial;
  historialCondicionesComerciales?: CondicionComercialVersion[];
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

  observaciones?: string;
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
  fechaCitaAgendada?: string; // YYYY-MM-DD
  horaCitaAgendada?: string; // HH:MM
  fechaCaptacion?: string; // YYYY-MM-DD
  fechaPublicacion?: string; // YYYY-MM-DD
  fechaCierre?: string; // YYYY-MM-DD
  produccionAudiovisualNotas?: string;
  portalUrls?: string;
  autorizacionDuplicadoMotivo?: string;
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
    | 'OTRO';
  timestamp: string; // ISO String
  details: string;
  usuario: string;
  asistenteNombre?: string;
  mes?: string;
  monto?: number;
  moneda?: MonedaComercial;
}
