/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Capitalizes the first letter of each word in a string, preserving spacing.
 * Handles Spanish accented letters (á, é, í, ó, ú, ñ) correctly.
 */
export function capitalizeWords(str?: string | null): string {
  if (typeof str !== 'string' || !str) return str || '';
  return str
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join('');
}

/**
 * Enmascara parcialmente números de cuenta bancaria o CCI en listados generales,
 * conservando visibles únicamente los últimos dígitos.
 */
export function maskSensitiveNumber(value?: string | null, visibleSuffix = 4): string {
  if (!value || !value.trim()) return 'No registrado';
  const clean = value.trim();
  if (clean.length <= visibleSuffix) return '••••';
  const suffix = clean.slice(-visibleSuffix);
  return `•••• •••• ${suffix}`;
}

/**
 * Valida y normaliza un enlace externo permitiendo únicamente esquemas http: y https:.
 * Bloquea javascript:, data:, vbscript: y cualquier esquema potencialmente peligroso.
 */
export function getSafeHttpUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  // Si trae un esquema explícito distinto de http:// o https://, rechazar de inmediato
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  if (trimmed.startsWith('//')) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.includes('.')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

