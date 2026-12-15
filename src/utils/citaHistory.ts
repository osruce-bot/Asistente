/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Cita, CitaHistorialEntry } from '../types';
import { getEstadoCaptacionLabel, getEstadoCitaLabel } from './citaStatus';
import { normalizePhoneNumber } from './commercial';

function normalizeText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUrl(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

export interface DuplicateAnalysisResult {
  kind: 'NONE' | 'EXACT_DUPLICATE' | 'SAME_OWNER_OTHER_PROPERTY' | 'POSSIBLE_DUPLICATE';
  matches: Cita[];
  summary: string;
}

/**
 * Analiza posibles duplicados diferenciando:
 * - EXACT_DUPLICATE: mismo propietario/teléfono + mismo inmueble (dirección/distrito/enlace/código) o mismo enlace de anuncio.
 * - SAME_OWNER_OTHER_PROPERTY: mismo teléfono pero inmueble claramente distinto (permite registrar segunda propiedad).
 * - POSSIBLE_DUPLICATE: coincidencia parcial (mismo nombre + distrito o teléfono sin dirección diferenciada).
 */
export function analyzeCitaDuplicates(
  candidate: {
    id?: string | null;
    clienteCelular: string;
    clienteNombre: string;
    distritoPropiedad: string;
    direccionPropiedad: string;
    enlaceAnuncio?: string;
    codigoInmueble?: string;
    tipoPropiedad?: string;
    tipoOperacion?: string;
  },
  existingActiveCitas: Cita[]
): DuplicateAnalysisResult {
  const normPhone = normalizePhoneNumber(candidate.clienteCelular);
  const normName = normalizeText(candidate.clienteNombre);
  const normDistrito = normalizeText(candidate.distritoPropiedad);
  const normDir = normalizeText(candidate.direccionPropiedad);
  const normUrl = normalizeUrl(candidate.enlaceAnuncio);
  const normCode = normalizeText(candidate.codigoInmueble);

  const others = (existingActiveCitas || []).filter(
    (c) => c && !c.eliminado && c.id !== candidate.id
  );

  // 1. Mismo enlace de anuncio o mismo código de inmueble (duplicado exacto de inmueble)
  if (normUrl.length >= 8) {
    const urlMatches = others.filter((c) => normalizeUrl(c.enlaceAnuncio) === normUrl);
    if (urlMatches.length > 0) {
      return {
        kind: 'EXACT_DUPLICATE',
        matches: urlMatches,
        summary: 'Ya existe un registro activo con el mismo enlace de anuncio.',
      };
    }
  }
  if (normCode.length >= 3) {
    const codeMatches = others.filter((c) => normalizeText(c.codigoInmueble) === normCode);
    if (codeMatches.length > 0) {
      return {
        kind: 'EXACT_DUPLICATE',
        matches: codeMatches,
        summary: 'Ya existe un registro activo con el mismo código de inmueble.',
      };
    }
  }

  // 2. Coincidencia por teléfono normalizado
  if (normPhone.length >= 7) {
    const phoneMatches = others.filter(
      (c) => normalizePhoneNumber(c.clienteCelular) === normPhone
    );

    if (phoneMatches.length > 0) {
      // ¿Algún registro coincide también en inmueble?
      const exactMatches = phoneMatches.filter((m) => {
        const mDir = normalizeText(m.direccionPropiedad);
        const mDist = normalizeText(m.distritoPropiedad);
        // Si ambos tienen dirección y coinciden (o una contiene a la otra) -> mismo inmueble
        if (normDir.length >= 5 && mDir.length >= 5) {
          if (mDir === normDir || mDir.includes(normDir) || normDir.includes(mDir)) {
            return true;
          }
          return false; // Direcciones explícitamente diferentes
        }
        // Si no tienen direcciones diferenciadas pero comparten distrito + tipo inmueble + operación -> duplicado exacto
        if (
          normDistrito &&
          mDist === normDistrito &&
          (!normDir || !mDir) &&
          (!candidate.tipoPropiedad ||
            !m.tipoPropiedad ||
            normalizeText(candidate.tipoPropiedad) === normalizeText(m.tipoPropiedad)) &&
          (!candidate.tipoOperacion || m.tipoOperacion === candidate.tipoOperacion)
        ) {
          return true;
        }
        // Si ambos carecen de dirección y distrito -> duplicado
        if (!normDir && !mDir && (!normDistrito || normDistrito === mDist)) {
          return true;
        }
        return false;
      });

      if (exactMatches.length > 0) {
        return {
          kind: 'EXACT_DUPLICATE',
          matches: exactMatches,
          summary:
            'Este teléfono ya está registrado para un inmueble con la misma ubicación o sin dirección diferenciada.',
        };
      }

      // Mismo teléfono, pero dirección o distrito claramente distinto -> Múltiples inmuebles del mismo propietario
      return {
        kind: 'SAME_OWNER_OTHER_PROPERTY',
        matches: phoneMatches,
        summary:
          'Este propietario ya existe en el sistema con otro inmueble distinto. Puede guardarlo confirmando que se trata de una propiedad diferente.',
      };
    }
  }

  // 3. Misma dirección exacta + mismo distrito (aunque cambie el teléfono)
  if (normDir.length >= 8 && normDistrito.length >= 3) {
    const addressMatches = others.filter((c) => {
      const mDir = normalizeText(c.direccionPropiedad);
      const mDist = normalizeText(c.distritoPropiedad);
      return mDist === normDistrito && mDir === normDir;
    });
    if (addressMatches.length > 0) {
      return {
        kind: 'POSSIBLE_DUPLICATE',
        matches: addressMatches,
        summary: 'Ya existe un registro con la misma dirección y distrito.',
      };
    }
  }

  // 4. Mismo nombre completo + mismo distrito (advertencia informativa)
  if (normName.length >= 6 && normName.includes(' ') && normDistrito.length >= 3) {
    const nameMatches = others.filter((c) => {
      const mName = normalizeText(c.clienteNombre);
      const mDist = normalizeText(c.distritoPropiedad);
      return mName === normName && mDist === normDistrito;
    });
    if (nameMatches.length > 0) {
      return {
        kind: 'POSSIBLE_DUPLICATE',
        matches: nameMatches,
        summary: 'Existe un registro previo con el mismo propietario y distrito.',
      };
    }
  }

  return { kind: 'NONE', matches: [], summary: '' };
}

/**
 * Calcula automáticamente las entradas de historial de cambios entre la versión anterior
 * y la nueva de un registro Cita. Nunca inventa eventos pasados.
 */
export function buildCitaChangeEntries(
  previous: Cita | undefined,
  next: Cita,
  actor: { usuario: string; rol: 'ADMIN' | 'ASISTENTE' }
): CitaHistorialEntry[] {
  const nowIso = new Date().toISOString();
  const makeId = (suffix: string) =>
    `hc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${suffix}`;

  if (!previous) {
    return [
      {
        id: makeId('create'),
        fecha: nowIso,
        usuario: actor.usuario,
        rol: actor.rol,
        accion: 'CREACION',
        detalle: `Registro creado (${getEstadoCitaLabel(next.estadoCita)} · ${getEstadoCaptacionLabel(next.estadoCierre)})${
          next.autorizacionDuplicadoMotivo ? ` · Nota: ${next.autorizacionDuplicadoMotivo}` : ''
        }`,
      },
    ];
  }

  const entries: CitaHistorialEntry[] = [];

  if (previous.asistenteId !== next.asistenteId) {
    entries.push({
      id: makeId('asist'),
      fecha: nowIso,
      usuario: actor.usuario,
      rol: actor.rol,
      accion: 'REASIGNACION',
      campo: 'Asistente asignado',
      valorAnterior: previous.asistenteNombre || '--',
      valorNuevo: next.asistenteNombre || '--',
    });
  }

  if (previous.estadoCita !== next.estadoCita) {
    entries.push({
      id: makeId('ecita'),
      fecha: nowIso,
      usuario: actor.usuario,
      rol: actor.rol,
      accion: 'CAMBIO_ESTADO',
      campo: 'Estado para la cita',
      valorAnterior: getEstadoCitaLabel(previous.estadoCita),
      valorNuevo: getEstadoCitaLabel(next.estadoCita),
    });
  }

  if (previous.estadoCierre !== next.estadoCierre) {
    entries.push({
      id: makeId('ecap'),
      fecha: nowIso,
      usuario: actor.usuario,
      rol: actor.rol,
      accion: 'CAMBIO_ESTADO',
      campo: 'Estado de captación',
      valorAnterior: getEstadoCaptacionLabel(previous.estadoCierre),
      valorNuevo: getEstadoCaptacionLabel(next.estadoCierre),
    });
  }

  const trackedFields: Array<{
    key: keyof Cita;
    label: string;
    format?: (v: any) => string;
  }> = [
    { key: 'clienteNombre', label: 'Propietario' },
    { key: 'clienteCelular', label: 'Teléfono' },
    { key: 'distritoPropiedad', label: 'Distrito' },
    { key: 'direccionPropiedad', label: 'Dirección' },
    { key: 'tipoPropiedad', label: 'Tipo de inmueble' },
    { key: 'tipoOperacion', label: 'Tipo de operación' },
    { key: 'codigoInmueble', label: 'Código inmueble' },
    { key: 'enlaceAnuncio', label: 'Enlace anuncio' },
    { key: 'fechaCita', label: 'Fecha de cita' },
    { key: 'horaCita', label: 'Hora de cita' },
    { key: 'fechaNuevaLlamada', label: 'Próximo seguimiento' },
    { key: 'fechaCierre', label: 'Fecha de cierre' },
    { key: 'motivoCancelacion', label: 'Motivo de cancelación' },
    { key: 'notas', label: 'Observaciones' },
    {
      key: 'intentosContacto',
      label: 'Intentos de contacto',
      format: (v) => (typeof v === 'number' ? String(v) : '--'),
    },
    {
      key: 'contactoEfectivo',
      label: 'Contacto efectivo',
      format: (v) => (v === true ? 'Sí' : v === false ? 'No' : '--'),
    },
  ];

  for (const field of trackedFields) {
    const prevRaw = previous[field.key];
    const nextRaw = next[field.key];
    const prevStr = field.format ? field.format(prevRaw) : String(prevRaw ?? '').trim() || '--';
    const nextStr = field.format ? field.format(nextRaw) : String(nextRaw ?? '').trim() || '--';
    if (prevStr !== nextStr) {
      entries.push({
        id: makeId(String(field.key)),
        fecha: nowIso,
        usuario: actor.usuario,
        rol: actor.rol,
        accion: 'EDICION',
        campo: field.label,
        valorAnterior: prevStr,
        valorNuevo: nextStr,
      });
    }
  }

  return entries;
}
