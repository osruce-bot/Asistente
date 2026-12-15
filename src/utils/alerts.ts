/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AlertasConfig,
  Cita,
  DEFAULT_ALERTAS_CONFIG,
  EstadoCita,
  EstadoCierre,
} from '../types';
import { formatToDDMMYYYY, getLocalDateString } from './date';

export type AlertaTipo =
  | 'SEGUIMIENTO_VENCIDO'
  | 'SEGUIMIENTO_PROGRAMADO'
  | 'CITA_PROXIMA'
  | 'CITA_POR_CONFIRMAR'
  | 'PROSPECTO_POR_CONTACTAR'
  | 'SIN_ACTIVIDAD';

export type AlertaSeveridad = 'vencida' | 'proxima' | 'pendiente';

export interface AlertaSeguimiento {
  id: string;
  citaId: string;
  tipo: AlertaTipo;
  severidad: AlertaSeveridad;
  titulo: string;
  detalle: string;
  fechaReferencia: string;
  clienteNombre: string;
  clienteCelular: string;
  distritoPropiedad: string;
  asistenteId: string;
  asistenteNombre: string;
}

function diffDays(fromYmd: string, toYmd: string): number {
  if (!fromYmd || !toYmd) return 0;
  const [fy, fm, fd] = fromYmd.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = toYmd.slice(0, 10).split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function isClosedOrFinalized(cita: Cita): boolean {
  return (
    cita.estadoCita === EstadoCita.CANCELADA ||
    cita.estadoCierre === EstadoCierre.DESCARTADO ||
    cita.estadoCierre === EstadoCierre.CERRADO ||
    cita.estadoCierre === EstadoCierre.LIQUIDADO
  );
}

/**
 * Construye la lista consolidada de alertas internas a partir de registros activos.
 * Respeta automáticamente el alcance de los registros recibidos (Asistente o Administrador).
 */
export function buildSeguimientoAlerts(
  citasActivas: Cita[],
  configAlertas?: AlertasConfig
): AlertaSeguimiento[] {
  const cfg: AlertasConfig = {
    ...DEFAULT_ALERTAS_CONFIG,
    ...(configAlertas || {}),
  };
  const todayStr = getLocalDateString();
  const alerts: AlertaSeguimiento[] = [];

  for (const cita of citasActivas || []) {
    if (!cita || cita.eliminado) continue;
    const base = {
      citaId: cita.id,
      clienteNombre: cita.clienteNombre || 'Propietario sin nombre',
      clienteCelular: cita.clienteCelular || '--',
      distritoPropiedad: cita.distritoPropiedad || 'Sin distrito',
      asistenteId: cita.asistenteId,
      asistenteNombre: cita.asistenteNombre,
    };

    // 1. Seguimientos vencidos o programados (estado REPROGRAMAR)
    if (cita.estadoCita === EstadoCita.REPROGRAMAR) {
      if (!cita.fechaNuevaLlamada || cita.fechaNuevaLlamada < todayStr) {
        const overdueDays = cita.fechaNuevaLlamada
          ? diffDays(cita.fechaNuevaLlamada, todayStr)
          : 0;
        alerts.push({
          ...base,
          id: `${cita.id}__SEGUIMIENTO_VENCIDO`,
          tipo: 'SEGUIMIENTO_VENCIDO',
          severidad: 'vencida',
          titulo: 'Seguimiento vencido',
          detalle: cita.fechaNuevaLlamada
            ? `Programado para ${formatToDDMMYYYY(cita.fechaNuevaLlamada)} (hace ${overdueDays} día${overdueDays === 1 ? '' : 's'})`
            : 'Reprogramación sin fecha definida',
          fechaReferencia: cita.fechaNuevaLlamada || todayStr,
        });
      } else {
        const daysUntil = diffDays(todayStr, cita.fechaNuevaLlamada);
        if (daysUntil <= cfg.diasSeguimientoProximo) {
          alerts.push({
            ...base,
            id: `${cita.id}__SEGUIMIENTO_PROGRAMADO`,
            tipo: 'SEGUIMIENTO_PROGRAMADO',
            severidad: daysUntil === 0 ? 'proxima' : 'pendiente',
            titulo: daysUntil === 0 ? 'Seguimiento para hoy' : 'Seguimiento próximo',
            detalle: `Llamar el ${formatToDDMMYYYY(cita.fechaNuevaLlamada)}`,
            fechaReferencia: cita.fechaNuevaLlamada,
          });
        }
      }
    }

    // 2. Citas próximas o vencidas sin actualizar resultado
    if (cita.estadoCita === EstadoCita.AGENDADA) {
      if (cita.fechaCita) {
        const daysUntil = diffDays(todayStr, cita.fechaCita);
        if (daysUntil < 0) {
          alerts.push({
            ...base,
            id: `${cita.id}__CITA_POR_CONFIRMAR`,
            tipo: 'CITA_POR_CONFIRMAR',
            severidad: 'vencida',
            titulo: 'Cita pasada pendiente de actualizar',
            detalle: `Cita del ${formatToDDMMYYYY(cita.fechaCita)} ${cita.horaCita || ''} sin registrar resultado`,
            fechaReferencia: cita.fechaCita,
          });
        } else if (daysUntil <= cfg.diasCitaProxima) {
          alerts.push({
            ...base,
            id: `${cita.id}__CITA_PROXIMA`,
            tipo: 'CITA_PROXIMA',
            severidad: 'proxima',
            titulo:
              daysUntil === 0
                ? 'Cita programada para hoy'
                : daysUntil === 1
                ? 'Cita programada para mañana'
                : `Cita próxima (en ${daysUntil} días)`,
            detalle: `${formatToDDMMYYYY(cita.fechaCita)}${cita.horaCita ? ` a las ${cita.horaCita}` : ''}`,
            fechaReferencia: cita.fechaCita,
          });
        }
      } else {
        alerts.push({
          ...base,
          id: `${cita.id}__CITA_POR_CONFIRMAR`,
          tipo: 'CITA_POR_CONFIRMAR',
          severidad: 'pendiente',
          titulo: 'Cita por confirmar fecha',
          detalle: 'Marcada como agendada sin fecha definida',
          fechaReferencia: cita.fechaLlamada || todayStr,
        });
      }
    }

    // 3. Cita con fecha ingresada pero aún en estado Prospecto por contactar
    if (
      cita.estadoCita === EstadoCita.PROSPECTO &&
      cita.fechaCita &&
      cita.fechaCita >= todayStr
    ) {
      alerts.push({
        ...base,
        id: `${cita.id}__CITA_POR_CONFIRMAR`,
        tipo: 'CITA_POR_CONFIRMAR',
        severidad: 'proxima',
        titulo: 'Cita pendiente de confirmación',
        detalle: `Tiene fecha tentativa ${formatToDDMMYYYY(cita.fechaCita)}${cita.horaCita ? ` ${cita.horaCita}` : ''}`,
        fechaReferencia: cita.fechaCita,
      });
    }

    // 4. Prospectos pendientes de contactar
    if (
      cita.estadoCita === EstadoCita.PROSPECTO &&
      !isClosedOrFinalized(cita) &&
      !cita.fechaCita
    ) {
      const refDate = cita.fechaLlamada || todayStr;
      const daysOpen = diffDays(refDate, todayStr);
      alerts.push({
        ...base,
        id: `${cita.id}__PROSPECTO_POR_CONTACTAR`,
        tipo: 'PROSPECTO_POR_CONTACTAR',
        severidad: daysOpen >= cfg.diasSinActividad ? 'vencida' : 'pendiente',
        titulo: 'Prospecto pendiente de contactar',
        detalle:
          daysOpen > 0
            ? `Registrado el ${formatToDDMMYYYY(refDate)} (hace ${daysOpen} día${daysOpen === 1 ? '' : 's'})`
            : `Registrado hoy (${formatToDDMMYYYY(refDate)})`,
        fechaReferencia: refDate,
      });
    }

    // 5. Prospectos activos sin actividad reciente (solo si no generó ya alerta vencida de contacto)
    if (!isClosedOrFinalized(cita) && cita.estadoCita !== EstadoCita.PROSPECTO) {
      const lastActYmd =
        (cita.ultimaActividad ? cita.ultimaActividad.slice(0, 10) : '') ||
        cita.fechaNuevaLlamada ||
        cita.fechaCita ||
        cita.fechaLlamada ||
        '';
      if (lastActYmd) {
        const inactiveDays = diffDays(lastActYmd, todayStr);
        if (inactiveDays >= cfg.diasSinActividad) {
          alerts.push({
            ...base,
            id: `${cita.id}__SIN_ACTIVIDAD`,
            tipo: 'SIN_ACTIVIDAD',
            severidad: 'vencida',
            titulo: 'Sin actividad reciente',
            detalle: `${inactiveDays} días sin actualización (última gestión: ${formatToDDMMYYYY(lastActYmd)})`,
            fechaReferencia: lastActYmd,
          });
        }
      }
    }
  }

  const severityRank: Record<AlertaSeveridad, number> = {
    vencida: 0,
    proxima: 1,
    pendiente: 2,
  };

  return alerts.sort((a, b) => {
    const rankDiff = severityRank[a.severidad] - severityRank[b.severidad];
    if (rankDiff !== 0) return rankDiff;
    return a.fechaReferencia.localeCompare(b.fechaReferencia);
  });
}

export function getAlertaTipoLabel(tipo: AlertaTipo): string {
  switch (tipo) {
    case 'SEGUIMIENTO_VENCIDO':
      return 'Seguimiento vencido';
    case 'SEGUIMIENTO_PROGRAMADO':
      return 'Seguimiento programado';
    case 'CITA_PROXIMA':
      return 'Cita próxima';
    case 'CITA_POR_CONFIRMAR':
      return 'Cita por confirmar';
    case 'PROSPECTO_POR_CONTACTAR':
      return 'Pendiente de contactar';
    case 'SIN_ACTIVIDAD':
      return 'Sin actividad reciente';
  }
}
