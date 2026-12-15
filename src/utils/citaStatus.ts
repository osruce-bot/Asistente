/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EstadoCita, EstadoCierre } from '../types';

export const MOTIVOS_CANCELACION_OPCIONES = [
  'Agente Inmobiliario',
  'Malas experiencias',
  'No contesta / Reagendar',
  'No desea exclusividad',
  'Solo trato directo',
  'Tiene exclusiva (otra agencia)',
  'Trabaja en abierto (multiagente)',
  'Ya vendido / Alquilado',
  'Otro motivo',
] as const;

export const ESTADO_CITA_OPCIONES: Array<{
  value: EstadoCita;
  label: string;
  shortLabel: string;
}> = [
  {
    value: EstadoCita.PROSPECTO,
    label: 'Prospecto por contactar',
    shortLabel: 'Prospecto por contactar',
  },
  {
    value: EstadoCita.REPROGRAMAR,
    label: 'Reprogramar: llamada pospuesta',
    shortLabel: 'Reprogramar',
  },
  {
    value: EstadoCita.AGENDADA,
    label: 'Agendada: cita confirmada',
    shortLabel: 'Agendada',
  },
  {
    value: EstadoCita.REALIZADA,
    label: 'Exitosa: cita realizada',
    shortLabel: 'Exitosa',
  },
  {
    value: EstadoCita.CANCELADA,
    label: 'Cancelada: Descartado',
    shortLabel: 'Cancelada: Descartado',
  },
];

/**
 * Exclusivamente las 5 etapas autorizadas para «Estado de captación»,
 * en el orden exacto establecido, manteniendo compatibilidad con los
 * valores internos históricos en Firestore.
 */
export const ESTADO_CAPTACION_OPCIONES: Array<{
  value: EstadoCierre;
  label: string;
}> = [
  { value: EstadoCierre.PENDIENTE, label: 'Pendiente' },
  { value: EstadoCierre.CAPTACION_EN_TRAMITE, label: 'Captado (Promoción)' },
  { value: EstadoCierre.EN_SEGUIMIENTO, label: 'Negociación' },
  { value: EstadoCierre.CERRADO, label: 'Cierre' },
  { value: EstadoCierre.DESCARTADO, label: 'Cancelado' },
];

export function getEstadoCitaLabel(status: EstadoCita | string | undefined): string {
  switch (status) {
    case EstadoCita.PROSPECTO:
      return 'Prospecto por contactar';
    case EstadoCita.REPROGRAMAR:
      return 'Reprogramar';
    case EstadoCita.AGENDADA:
      return 'Agendada';
    case EstadoCita.REALIZADA:
      return 'Exitosa';
    case EstadoCita.CANCELADA:
      return 'Cancelada: Descartado';
    default:
      return status || 'Prospecto por contactar';
  }
}

export function getEstadoCitaBadge(status: EstadoCita | string | undefined): string {
  switch (status) {
    case EstadoCita.PROSPECTO:
      return 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/35';
    case EstadoCita.REPROGRAMAR:
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/40 font-bold';
    case EstadoCita.AGENDADA:
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/35';
    case EstadoCita.REALIZADA:
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    case EstadoCita.CANCELADA:
      return 'bg-rose-500/15 text-rose-300 border border-rose-500/35';
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/30';
  }
}

export function getEstadoCaptacionLabel(status: EstadoCierre | string | undefined): string {
  switch (status) {
    case EstadoCierre.PENDIENTE:
      return 'Pendiente';
    case EstadoCierre.CAPTACION_EN_TRAMITE:
      return 'Captado (Promoción)';
    case EstadoCierre.EN_SEGUIMIENTO:
      return 'Negociación';
    case EstadoCierre.CERRADO:
      return 'Cierre';
    case EstadoCierre.LIQUIDADO:
      return 'Cierre (Liquidado)';
    case EstadoCierre.DESCARTADO:
      return 'Cancelado';
    default:
      return status || 'Pendiente';
  }
}

export function getEstadoCaptacionBadge(status: EstadoCierre | string | undefined): string {
  switch (status) {
    case EstadoCierre.PENDIENTE:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/35';
    case EstadoCierre.CAPTACION_EN_TRAMITE:
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/35 font-bold';
    case EstadoCierre.EN_SEGUIMIENTO:
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/35 font-bold';
    case EstadoCierre.CERRADO:
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-bold';
    case EstadoCierre.LIQUIDADO:
      return 'bg-blue-600/25 text-blue-200 border border-blue-400/40 font-bold';
    case EstadoCierre.DESCARTADO:
      return 'bg-rose-500/15 text-rose-300 border border-rose-500/35';
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/30';
  }
}

/**
 * Obtiene el motivo de cancelación efectivo preservando registros históricos
 * donde anteriormente el motivo se guardaba en el campo `notas`.
 */
export function getEffectiveMotivoCancelacion(cita: {
  motivoCancelacion?: string;
  notas?: string;
  estadoCita?: EstadoCita;
}): string {
  if (cita.motivoCancelacion && cita.motivoCancelacion.trim()) {
    return cita.motivoCancelacion.trim();
  }
  if (
    cita.notas &&
    MOTIVOS_CANCELACION_OPCIONES.includes(
      cita.notas.trim() as (typeof MOTIVOS_CANCELACION_OPCIONES)[number]
    )
  ) {
    return cita.notas.trim();
  }
  return '';
}
