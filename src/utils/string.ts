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
