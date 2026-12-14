/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const CACHE_PREFIX = 'remax_uid_cache_v2:';

const LEGACY_KEYS = [
  'remax_hr_asistentes',
  'remax_hr_citas',
  'remax_hr_config',
  'remax_hr_liquidaciones',
  'remax_hr_audit_logs',
];

/**
 * Elimina las claves globales heredadas del navegador para impedir cualquier filtración
 * entre distintos usuarios que compartan el mismo dispositivo.
 */
export function purgeLegacyGlobalCache(): void {
  try {
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem('remax_user_role');
    sessionStorage.removeItem('remax_profile_name');
  } catch {
    // ignore storage restrictions
  }
}

/**
 * Limpia la caché local perteneciente a un UID específico o a todos los UIDs al cerrar sesión.
 */
export function clearScopedCache(uid?: string): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (uid) {
        if (key.startsWith(`${CACHE_PREFIX}${uid}:`)) {
          keysToRemove.push(key);
        }
      } else if (key.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function readScopedCache<T>(uid: string | null | undefined, slot: string, fallback: T): T {
  if (!uid) return fallback;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${uid}:${slot}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeScopedCache<T>(uid: string | null | undefined, slot: string, value: T): void {
  if (!uid) return;
  try {
    localStorage.setItem(`${CACHE_PREFIX}${uid}:${slot}`, JSON.stringify(value));
  } catch {
    // ignore quota error
  }
}
