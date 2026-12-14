/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MonedaComercial } from '../types';

/**
 * Formats a number as Peruvian Soles (S/.)
 */
export function formatPEN(amount?: number | null): string {
  const safeAmount = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

/**
 * Formats a number as US Dollars (US$)
 */
export function formatUSD(amount?: number | null): string {
  const safeAmount = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(safeAmount)
    .replace('$', 'US$ ');
}

/**
 * Formats an amount explicitly in its original currency (PEN or USD) without implicit conversion.
 */
export function formatCurrency(amount: number | null | undefined, moneda: MonedaComercial): string {
  return moneda === 'USD' ? formatUSD(amount) : formatPEN(amount);
}

/**
 * Converts YYYY-MM-DD string to DD/MM/YYYY
 */
export function formatToDDMMYYYY(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}
