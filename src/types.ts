/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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
  CERRADO = 'CERRADO',      // Cierre concretado -> genera el bono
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
}

export interface AccesoUsuario {
  id: string;
  nombre: string;
  usuario: string;
  rol: 'admin' | 'asistente';
  clave: string;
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
  nombreEmpresa?: string;
  rucEmpresa?: string;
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

export interface AuditLog {
  id: string;
  action: 'LIQUIDAR_CITAS' | 'ENTREGA_RHE' | 'PAGO_PLANILLA' | 'CONFIG_CAMBIO' | 'OTRO';
  timestamp: string; // ISO String
  details: string;
  usuario: string;
  asistenteNombre?: string;
  mes?: string;
  monto?: number;
}
