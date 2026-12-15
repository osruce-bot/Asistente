/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Cita,
  Asistente,
  TramoSalarialAplicado,
  OperacionComercial,
  DatosEconomicosOperacion,
  LiquidacionComercial,
  LiquidacionMensual,
  BonoProspeccion,
  TipoCambioRegistro,
  ConfigGeneral,
} from '../types';
import { formatPEN, formatCurrency } from './currency';
import { formatToDDMMYYYY, getLocalDateString } from './date';
import { getEstadoEconomicoLabel, getRepartoLabel } from './commercial';
import {
  getEstadoCaptacionLabel,
  getEstadoCitaLabel,
  getEffectiveMotivoCancelacion,
} from './citaStatus';
import {
  getEstadoBonoProspeccionLabel,
  getEstadoCobroHonorariosLabel,
} from './prospectionBonuses';
import type { MonthlyPayrollRow } from './payroll';

/**
 * Generates and downloads an Excel spreadsheet for the monthly payroll of an assistant
 */
export async function exportCitasToExcel(
  citas: Cita[],
  mes: string,
  asistenteNombre: string,
  totales: {
    sueldoBasico: number;
    totalBonos: number;
    totalPagar: number;
  }
) {
  const XLSX = await import('xlsx');
  const parts = mes.split('-');
  const year = parts[0];
  const monthNum = parseInt(parts[1], 10);
  const nombreMeses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const mesNombre = nombreMeses[monthNum - 1] || 'General';

  const titleRow = [`OSCAR RUSSO (RUC: 10077932823) — REPORTE DE PLANILLA Y CITAS`];
  const subTitleRow = [`Periodo: ${mesNombre} ${year}`];
  const assistantRow = [`Colaborador: ${asistenteNombre}`];
  const dateRow = [`Generado el: ${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`];
  const emptyRow: any[] = [];

  const headers = [
    'ITEM',
    'FECHA CITA',
    'HORA',
    'CLIENTE',
    'DIRECCIÓN PROPIEDAD',
    'TIPO PROPIEDAD',
    'OPERACIÓN',
    'ESTADO CITA',
    'ESTADO CIERRE',
    'MONTO BONO (S/.)'
  ];

  const rows = citas.map((cita, index) => [
    index + 1,
    formatToDDMMYYYY(cita.fechaCita),
    cita.horaCita,
    cita.clienteNombre,
    cita.direccionPropiedad,
    cita.tipoPropiedad,
    cita.tipoOperacion,
    cita.estadoCita,
    cita.estadoCierre,
    cita.montoBono
  ]);

  const totalsHeaderRow = ['', '', '', '', '', '', '', '', 'SUELDO BASE MENSUAL:', totales.sueldoBasico];
  const totalsBonosRow = ['', '', '', '', '', '', '', '', 'TOTAL BONOS LOGRADOS:', totales.totalBonos];
  const totalsPagarRow = ['', '', '', '', '', '', '', '', 'TOTAL MENSUAL S/.', totales.totalPagar];

  const aoaData = [
    titleRow,
    subTitleRow,
    assistantRow,
    dateRow,
    emptyRow,
    headers,
    ...rows,
    emptyRow,
    totalsHeaderRow,
    totalsBonosRow,
    totalsPagarRow
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(aoaData);
  worksheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } }
  ];

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 10 },
    { wch: 25 },
    { wch: 35 },
    { wch: 18 },
    { wch: 12 },
    { wch: 15 },
    { wch: 15 },
    { wch: 18 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Planilla_Citas');

  const cleanName = asistenteNombre.replace(/[^a-zA-Z0-9]/g, '_');
  XLSX.writeFile(workbook, `Planilla_${cleanName}_${mesNombre}_${year}.xlsx`);
}

export interface PdfPayrollTotals {
  sueldoBasico: number;
  totalBonos: number;
  totalPagar: number;
  montoAdelantoQuincena?: number;
  // Campos dinámicos opcionales (retrocompatibles)
  sueldoQ1?: number;
  sueldoQ2?: number;
  tramosAplicados?: TramoSalarialAplicado[];
  bonosVenta?: number;
  bonosAlquiler?: number;
  adelantosAdicionales?: number;
  quincenaProgramada?: number;
  quincenaPagada?: number;
  quincenaFechaPago?: string;
  finMesCalculado?: number;
  finMesPagado?: number;
  finMesFechaPago?: string;
  saldoPendiente?: number;
  rxhQuincena?: string;
  rxhFinMes?: string;
}

/**
 * Generates a PDF Payment Receipt for an assistant's monthly salary, proportional tranches,
 * bonuses, independent fortnight/month-end payments, and balances.
 */
export async function exportCitasToPDF(
  citas: Cita[],
  mes: string,
  asistente: Asistente,
  totales: PdfPayrollTotals
) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const parts = mes.split('-');
  const year = parts[0];
  const monthNum = parseInt(parts[1], 10);
  const nombreMeses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const mesNombre = nombreMeses[monthNum - 1] || 'General';

  const doc = new jsPDF('portrait', 'pt', 'a4');

  const navyColor = [11, 17, 32];       // #0B1120
  const blueColor = [0, 76, 230];       // #004CE6
  const textDark = [15, 23, 42];        // #0F172A
  const bgLight = [248, 250, 252];      // #F8FAFC

  // 1. Header Box
  doc.setFillColor(navyColor[0], navyColor[1], navyColor[2]);
  doc.rect(40, 36, 515, 58, 'F');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('OSCAR RUSSO — BOLETA DE LIQUIDACIÓN DE PLANILLA', 56, 62);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text('RE/MAX Power Expo  |  R.U.C. 10077932823  |  Lima, Perú', 56, 79);

  // 2. Colaborador Metadata
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(navyColor[0], navyColor[1], navyColor[2]);
  doc.text('DATOS DEL COLABORADOR Y PERIODO', 40, 118);

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(40, 123, 555, 123);

  doc.setFontSize(8.5);
  doc.setFont('Helvetica', 'bold');
  doc.setTextColor(textDark[0], textDark[1], textDark[2]);
  doc.text('Nombre Completo:', 40, 140);
  doc.text('D.N.I.:', 40, 155);
  doc.text('Cargo / Rol:', 40, 170);
  doc.text('Fecha Ingreso:', 40, 185);

  doc.setFont('Helvetica', 'normal');
  doc.text(asistente.nombreCompleto || '--', 140, 140);
  doc.text(asistente.dni || '--', 140, 155);
  doc.text(asistente.cargo || 'Asistente de Captaciones', 140, 170);
  doc.text(formatToDDMMYYYY(asistente.fechaIngreso) || '--', 140, 185);

  doc.setFont('Helvetica', 'bold');
  doc.text('Periodo Mensual:', 320, 140);
  doc.text('Banco Depósito:', 320, 155);
  doc.text('N° de Cuenta:', 320, 170);
  doc.text('CCI:', 320, 185);

  doc.setFont('Helvetica', 'normal');
  doc.text(`${mesNombre} de ${year}`, 425, 140);
  doc.text(asistente.banco || 'No especificado', 425, 155);
  doc.text(asistente.numeroCuenta || '--', 425, 170);
  doc.text(asistente.cci || '--', 425, 185);

  let currentY = 210;

  // 3. Tramos proporcionales (si existen)
  const tramos = totales.tramosAplicados;
  if (tramos && tramos.length > 0) {
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(navyColor[0], navyColor[1], navyColor[2]);
    doc.text('DETALLE PROPORCIONAL DE SUELDO BASE (MES COMERCIAL 30 DÍAS)', 40, currentY);
    doc.line(40, currentY + 5, 555, currentY + 5);

    autoTable(doc, {
      startY: currentY + 12,
      head: [['Quincena', 'Tramo (Días)', 'Días Com.', 'RMV Vigente', 'Subtotal']],
      body: tramos.map((t) => [
        t.quincena === 1 ? '1ra Quincena' : '2da Quincena',
        `Día ${t.desdeDia} al ${t.hastaDia}`,
        `${t.dias} d.`,
        formatPEN(t.rmv),
        formatPEN(t.monto),
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: navyColor as [number, number, number],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: textDark as [number, number, number],
      },
      columnStyles: {
        2: { halign: 'center' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: 40, right: 40 },
    });

    currentY = (doc as any).lastAutoTable.finalY + 18;
  }

  // 4. Resumen de Conceptos y Pagos
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(navyColor[0], navyColor[1], navyColor[2]);
  doc.text('RESUMEN DE COMPENSACIÓN, PAGOS Y SALDOS', 40, currentY);
  doc.line(40, currentY + 5, 555, currentY + 5);

  const summaryRows: Array<[string, string]> = [
    ['Sueldo Base Mensual Calculado (RMV)', formatPEN(totales.sueldoBasico)],
  ];

  if (typeof totales.sueldoQ1 === 'number' && typeof totales.sueldoQ2 === 'number') {
    summaryRows.push([
      `   • Desglose Q1 / Q2`,
      `Q1: ${formatPEN(totales.sueldoQ1)}  |  Q2: ${formatPEN(totales.sueldoQ2)}`,
    ]);
  }

  if (typeof totales.bonosVenta === 'number' || typeof totales.bonosAlquiler === 'number') {
    summaryRows.push(['Bonos por Cierres de Venta', formatPEN(totales.bonosVenta || 0)]);
    summaryRows.push(['Bonos por Cierres de Alquiler', formatPEN(totales.bonosAlquiler || 0)]);
  } else {
    summaryRows.push(['Comisión Variable (Bonos por Citas Cerradas)', formatPEN(totales.totalBonos)]);
  }

  if (typeof totales.adelantosAdicionales === 'number' && totales.adelantosAdicionales > 0) {
    summaryRows.push(['Adelantos Adicionales Descontados', `-${formatPEN(totales.adelantosAdicionales)}`]);
  } else if (typeof totales.montoAdelantoQuincena === 'number' && totales.montoAdelantoQuincena > 0 && typeof totales.quincenaPagada !== 'number') {
    summaryRows.push(['Adelanto en Quincena', `-${formatPEN(totales.montoAdelantoQuincena)}`]);
  }

  if (typeof totales.quincenaProgramada === 'number') {
    const qPag = totales.quincenaPagada ?? 0;
    const qInfo = totales.quincenaFechaPago ? ` (${formatToDDMMYYYY(totales.quincenaFechaPago)})` : '';
    summaryRows.push([
      `Quincena — Calc: ${formatPEN(totales.quincenaProgramada)} | Pagado${qInfo}`,
      formatPEN(qPag),
    ]);
  }

  if (typeof totales.finMesCalculado === 'number') {
    const fPag = totales.finMesPagado ?? 0;
    const fInfo = totales.finMesFechaPago ? ` (${formatToDDMMYYYY(totales.finMesFechaPago)})` : '';
    summaryRows.push([
      `Fin de Mes — Calc: ${formatPEN(totales.finMesCalculado)} | Pagado${fInfo}`,
      formatPEN(fPag),
    ]);
  }

  if (totales.rxhQuincena || totales.rxhFinMes) {
    summaryRows.push([
      'Control Recibos por Honorarios (RxH)',
      `Quincena: ${totales.rxhQuincena || 'Pendiente'}  |  Fin de Mes: ${totales.rxhFinMes || 'Pendiente'}`,
    ]);
  }

  autoTable(doc, {
    startY: currentY + 12,
    body: summaryRows,
    theme: 'plain',
    styles: {
      fontSize: 8.5,
      cellPadding: 4,
      textColor: textDark as [number, number, number],
      fillColor: bgLight as [number, number, number],
    },
    columnStyles: {
      0: { cellWidth: 345 },
      1: { cellWidth: 170, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 40, right: 40 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // Callout Net / Saldo
  doc.setFillColor(239, 246, 255);
  doc.rect(40, currentY, 515, 34, 'F');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(blueColor[0], blueColor[1], blueColor[2]);

  if (typeof totales.saldoPendiente === 'number') {
    const totalMensual = totales.sueldoBasico + totales.totalBonos;
    doc.text(`TOTAL MENSUAL: ${formatPEN(totalMensual)}`, 56, currentY + 21);
    doc.text(`SALDO PENDIENTE: ${formatPEN(totales.saldoPendiente)}`, 540, currentY + 21, { align: 'right' });
  } else {
    doc.text('TOTAL NETO LIQUIDADO A TRANSFERIR:', 56, currentY + 21);
    doc.text(formatPEN(totales.totalPagar), 540, currentY + 21, { align: 'right' });
  }

  currentY += 54;

  // 5. Detalle de citas efectivas
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(navyColor[0], navyColor[1], navyColor[2]);
  doc.text('CITAS LOGRADAS EFECTIVAS EN ESTE PERIODO', 40, currentY);
  doc.line(40, currentY + 5, 555, currentY + 5);

  const tableHeaders = [['Fecha', 'Cliente', 'Propiedad', 'Operación', 'Estado Cierre', 'Bono']];
  const closedCitas = citas.filter((c) => c.estadoCierre === 'CERRADO' || c.estadoCierre === 'LIQUIDADO');
  const tableRows = closedCitas.map((c) => {
    const safeFecha = formatToDDMMYYYY(c.fechaCita || c.fechaCierre);
    const safeNombre = c.clienteNombre || 'Sin nombre';
    const safeDireccion = c.direccionPropiedad || 'Sin dirección';
    return [
      safeFecha,
      safeNombre.length > 20 ? safeNombre.substring(0, 18) + '...' : safeNombre,
      safeDireccion.length > 22 ? safeDireccion.substring(0, 20) + '...' : safeDireccion,
      c.tipoOperacion,
      c.estadoCierre,
      `S/. ${c.montoBono.toFixed(2)}`
    ];
  });

  if (tableRows.length === 0) {
    tableRows.push(['--', 'Sin citas cerradas en este mes', '--', '--', '--', 'S/. 0.00']);
  }

  autoTable(doc, {
    startY: currentY + 12,
    head: tableHeaders,
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: navyColor as [number, number, number],
      textColor: [255, 255, 255] as [number, number, number],
      fontSize: 8,
      fontStyle: 'bold'
    },
    bodyStyles: {
      fontSize: 8,
      textColor: textDark as [number, number, number]
    },
    columnStyles: {
      0: { cellWidth: 60 },
      1: { cellWidth: 100 },
      2: { cellWidth: 140 },
      3: { cellWidth: 65, halign: 'center' },
      4: { cellWidth: 70, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 80, halign: 'right', fontStyle: 'bold' }
    },
    margin: { left: 40, right: 40 }
  });

  const finalY = Math.min(735, (doc as any).lastAutoTable.finalY + 50);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);

  doc.line(80, finalY, 220, finalY);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(textDark[0], textDark[1], textDark[2]);
  doc.text('FIRMA DE CONFORMIDAD', 150, finalY + 12, { align: 'center' });
  doc.setFont('Helvetica', 'normal');
  doc.text(asistente.nombreCompleto, 150, finalY + 24, { align: 'center' });
  doc.text(`D.N.I.: ${asistente.dni}`, 150, finalY + 36, { align: 'center' });

  doc.line(375, finalY, 515, finalY);
  doc.setFont('Helvetica', 'bold');
  doc.text('OSCAR RUSSO', 445, finalY + 12, { align: 'center' });
  doc.setFont('Helvetica', 'normal');
  doc.text('R.U.C. 10077932823', 445, finalY + 24, { align: 'center' });
  doc.text('Coordinador & Agente Inmobiliario Top', 445, finalY + 36, { align: 'center' });

  const cleanName = asistente.nombreCompleto.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Recibo_Pago_${cleanName}_${mesNombre}_${year}.pdf`);
}

/**
 * Genera el comprobante PDF de liquidación individual de comisión comercial (Modalidad COMISION_CIERRE).
 * Conserva la moneda original de la operación (PEN o USD) sin conversiones implícitas.
 */
export async function exportCommercialSettlementToPDF(
  operacion: OperacionComercial,
  econ: DatosEconomicosOperacion,
  liq: LiquidacionComercial | undefined,
  config: ConfigGeneral
) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const doc = new jsPDF('portrait', 'pt', 'a4');
  const navyColor: [number, number, number] = [11, 17, 32];
  const blueColor: [number, number, number] = [0, 76, 230];
  const textDark: [number, number, number] = [15, 23, 42];
  const bgLight: [number, number, number] = [248, 250, 252];
  const empresa = config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = config.rucEmpresa || '10077932823';

  doc.setFillColor(...navyColor);
  doc.rect(40, 36, 515, 58, 'F');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(255, 255, 255);
  doc.text('LIQUIDACIÓN DE COMISIÓN COMERCIAL — PAGO ÚNICO', 56, 61);
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`${empresa}  |  R.U.C. ${ruc}  |  Lima, Perú`, 56, 78);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...navyColor);
  doc.text('1. IDENTIFICACIÓN DE LA OPERACIÓN Y COLABORADOR', 40, 118);
  doc.setDrawColor(226, 232, 240);
  doc.line(40, 123, 555, 123);

  autoTable(doc, {
    startY: 130,
    body: [
      ['Código de inmueble', econ.codigoInmueble || operacion.inmuebleCodigo, 'Tipo de operación', econ.tipoOperacion],
      ['Moneda original', econ.moneda, 'Estado económico', getEstadoEconomicoLabel(econ.estadoEconomico)],
      ['Asistente comercial', econ.asistenteOrigenNombre, 'RUC / DNI', `${liq?.asistenteRuc || '--'} / ${liq?.asistenteDni || '--'}`],
      ['Fecha de cierre', formatToDDMMYYYY(econ.fechaCierre), 'Fecha de cobro íntegro', formatToDDMMYYYY(econ.fechaCobro)],
      ['Distrito / Dirección', `${operacion.distritoPropiedad || '--'} · ${operacion.direccionPropiedad || '--'}`, 'Banco / Cuenta', `${liq?.banco || '--'} · ${liq?.numeroCuenta || '--'}`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 4.5, textColor: textDark },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: bgLight, cellWidth: 110 },
      1: { cellWidth: 155 },
      2: { fontStyle: 'bold', fillColor: bgLight, cellWidth: 115 },
      3: { cellWidth: 135 },
    },
    margin: { left: 40, right: 40 },
  });

  let y = (doc as any).lastAutoTable.finalY + 20;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...navyColor);
  doc.text(`2. DESGLOSE EN CASCADA DE COMISIÓN (${econ.moneda})`, 40, y);
  doc.line(40, y + 5, 555, y + 5);

  const waterfallRows: Array<[string, string]> = [
    ['Importe de cierre pactado', formatCurrency(econ.importeCierre, econ.moneda)],
    [
      econ.metodoComision === 'PORCENTAJE'
        ? `Comisión base (${econ.porcentajePactado}%)`
        : 'Comisión base (importe fijo pactado)',
      formatCurrency(econ.comisionBase, econ.moneda),
    ],
    [
      econ.condicionIgv === 'INCLUIDO'
        ? 'Comisión total (IGV incluido)'
        : `Comisión total (+ IGV ${econ.tasaIgv}%)`,
      formatCurrency(econ.comisionTotal, econ.moneda),
    ],
    [
      `Reparto (${getRepartoLabel(econ.repartoTipo)}) — Parte propia (${econ.repartoOscar}%)`,
      formatCurrency(econ.partePropia, econ.moneda),
    ],
    [
      `Reparto colega (${econ.repartoColega}%)${econ.colegaNombre ? ` · ${econ.colegaNombre}` : ''}`,
      formatCurrency(econ.importeColega, econ.moneda),
    ],
    [
      `Participación oficina (${100 - econ.participacionOscar}%)`,
      formatCurrency(econ.importeOficina, econ.moneda),
    ],
    [
      `Participación inicial Oscar Russo (${econ.participacionOscar}%)`,
      formatCurrency(econ.importeOscarInicial, econ.moneda),
    ],
    [
      `Comisión Asistente Comercial (${econ.participacionAsistente}% sobre Oscar inicial)`,
      formatCurrency(econ.importeAsistente, econ.moneda),
    ],
    ['Participación final neta Oscar Russo', formatCurrency(econ.importeOscarFinal, econ.moneda)],
  ];

  autoTable(doc, {
    startY: y + 12,
    head: [['Concepto de cálculo', `Importe (${econ.moneda})`]],
    body: waterfallRows,
    theme: 'striped',
    headStyles: { fillColor: navyColor, textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8.5, textColor: textDark },
    columnStyles: { 0: { cellWidth: 365 }, 1: { cellWidth: 150, halign: 'right', fontStyle: 'bold' } },
    margin: { left: 40, right: 40 },
  });

  y = (doc as any).lastAutoTable.finalY + 14;
  doc.setFillColor(239, 246, 255);
  doc.rect(40, y, 515, 34, 'F');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...blueColor);
  doc.text('COMISIÓN ÚNICA A PAGAR AL ASISTENTE COMERCIAL:', 54, y + 21);
  doc.text(formatCurrency(econ.importeAsistente, econ.moneda), 540, y + 21, { align: 'right' });

  y += 52;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...navyColor);
  doc.text('3. CONTROL DE RECIBO POR HONORARIOS (RxH) Y PAGO ÚNICO', 40, y);
  doc.line(40, y + 5, 555, y + 5);

  autoTable(doc, {
    startY: y + 12,
    body: [
      ['N° RxH', liq?.rxhNumero || 'Pendiente', 'Estado RxH', liq?.rxhEstado || 'PENDIENTE'],
      ['Emisión / Recepción RxH', `${formatToDDMMYYYY(liq?.rxhFechaEmision)} / ${formatToDDMMYYYY(liq?.rxhFechaRecepcion)}`, 'Retención aplicable', liq?.retencionAplicable ? 'Sí (bloqueado)' : 'No (bruto = neto)'],
      ['Fecha de pago único', formatToDDMMYYYY(liq?.fechaPago), 'Referencia de abono', liq?.referenciaPago || '--'],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 4.5, textColor: textDark },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: bgLight, cellWidth: 115 },
      1: { cellWidth: 150 },
      2: { fontStyle: 'bold', fillColor: bgLight, cellWidth: 115 },
      3: { cellWidth: 135 },
    },
    margin: { left: 40, right: 40 },
  });

  const cleanCode = (econ.codigoInmueble || operacion.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Liquidacion_Comision_${cleanCode}_${econ.moneda}.pdf`);
}

/**
 * Descarga el detalle en texto plano de una liquidación comercial.
 */
export function exportCommercialSettlementToTXT(
  operacion: OperacionComercial,
  econ: DatosEconomicosOperacion,
  liq: LiquidacionComercial | undefined,
  config: ConfigGeneral
) {
  const empresa = config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = config.rucEmpresa || '10077932823';
  const content = `================================================================
LIQUIDACIÓN DE COMISIÓN COMERCIAL — MODALIDAD COMISIÓN SOBRE CIERRE
${empresa} (RUC: ${ruc})
================================================================
OPERACIÓN / INMUEBLE:   ${econ.codigoInmueble || operacion.inmuebleCodigo}
TIPO OPERACIÓN:         ${econ.tipoOperacion}
MONEDA ORIGINAL:        ${econ.moneda}
ESTADO ECONÓMICO:       ${getEstadoEconomicoLabel(econ.estadoEconomico)}
ASISTENTE COMERCIAL:    ${econ.asistenteOrigenNombre}
CONDICIONES APLICADAS:  Oscar ${econ.participacionOscar}% / Asistente ${econ.participacionAsistente}% (${econ.versionCondiciones})
----------------------------------------------------------------
CASCADA DE CÁLCULO (${econ.moneda}):
Importe de cierre:          ${formatCurrency(econ.importeCierre, econ.moneda)}
Comisión base:              ${formatCurrency(econ.comisionBase, econ.moneda)}
Comisión total:             ${formatCurrency(econ.comisionTotal, econ.moneda)} (${econ.condicionIgv})
Reparto (${getRepartoLabel(econ.repartoTipo)}):
  - Parte propia (${econ.repartoOscar}%):     ${formatCurrency(econ.partePropia, econ.moneda)}
  - Colega (${econ.repartoColega}%):           ${formatCurrency(econ.importeColega, econ.moneda)}
Reparto interno:
  - Oficina (${100 - econ.participacionOscar}%):          ${formatCurrency(econ.importeOficina, econ.moneda)}
  - Oscar inicial (${econ.participacionOscar}%):    ${formatCurrency(econ.importeOscarInicial, econ.moneda)}
  - Asistente (${econ.participacionAsistente}%):        ${formatCurrency(econ.importeAsistente, econ.moneda)}
  - Oscar final:            ${formatCurrency(econ.importeOscarFinal, econ.moneda)}
----------------------------------------------------------------
COBRO Y PAGO ÚNICO:
Fecha cierre:               ${formatToDDMMYYYY(econ.fechaCierre)}
Fecha cobro íntegro:        ${formatToDDMMYYYY(econ.fechaCobro)}
Importe cobrado:            ${formatCurrency(econ.importeCobrado || 0, econ.moneda)}
RxH N°:                     ${liq?.rxhNumero || 'Pendiente'} (${liq?.rxhEstado || 'PENDIENTE'})
Fecha pago único:           ${formatToDDMMYYYY(liq?.fechaPago)}
Referencia pago:            ${liq?.referenciaPago || '--'}
================================================================
`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const cleanCode = (econ.codigoInmueble || operacion.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  link.href = url;
  link.download = `comision_${cleanCode}_${econ.moneda}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporta registros de prospección, citas y captaciones a Excel (.xlsx).
 * Respeta filtros activos y permisos del usuario (montos de bono solo para Administrador).
 */
export async function exportProspectosToExcel(
  citas: Cita[],
  options: {
    scopeLabel: string;
    includeFinancials: boolean;
    userLabel: string;
    empresa?: string;
    ruc?: string;
  }
) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = options.empresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = options.ruc || '10077932823';

  const headers = [
    'N°',
    'Fecha de registro',
    'Hora registro',
    'Asistente',
    'Propietario',
    'Teléfono',
    'Distrito',
    'Dirección / Referencia',
    'Tipo de inmueble',
    'Código inmueble',
    'Operación',
    'Estado para la cita',
    'Fecha de cita',
    'Hora cita',
    'Próximo seguimiento',
    'Intentos contacto',
    'Contacto efectivo',
    'Estado de captación',
    'Fecha de cierre',
    'Motivo de cancelación',
    'Observaciones',
    'Enlace anuncio',
    ...(options.includeFinancials ? ['Bono estimado/generado (S/)'] : []),
  ];

  const rows = citas.map((c, idx) => {
    const motivo = getEffectiveMotivoCancelacion(c);
    const obs = c.notas && c.notas.trim() !== motivo ? c.notas.trim() : '';
    const baseRow: Array<string | number> = [
      idx + 1,
      c.fechaLlamada ? formatToDDMMYYYY(c.fechaLlamada) : '',
      c.horaLlamada || '',
      c.asistenteNombre || '',
      c.clienteNombre || '',
      c.clienteCelular || '',
      c.distritoPropiedad || '',
      c.direccionPropiedad || '',
      c.tipoPropiedad || '',
      c.codigoInmueble || '',
      c.tipoOperacion || '',
      getEstadoCitaLabel(c.estadoCita),
      c.fechaCita ? formatToDDMMYYYY(c.fechaCita) : '',
      c.horaCita || '',
      c.fechaNuevaLlamada ? formatToDDMMYYYY(c.fechaNuevaLlamada) : '',
      typeof c.intentosContacto === 'number' ? c.intentosContacto : '',
      c.contactoEfectivo === true ? 'Sí' : c.contactoEfectivo === false ? 'No' : '',
      getEstadoCaptacionLabel(c.estadoCierre),
      c.fechaCierre ? formatToDDMMYYYY(c.fechaCierre) : '',
      motivo,
      obs,
      c.enlaceAnuncio || '',
    ];
    if (options.includeFinancials) {
      baseRow.push(c.modalidadOrigen === 'COMISION_CIERRE' ? 0 : Number(c.montoBono || 0));
    }
    return baseRow;
  });

  const aoa = [
    [`${empresa} (RUC: ${ruc}) — REPORTE DE REGISTROS DE PROSPECCIÓN`],
    [`Alcance / Filtros: ${options.scopeLabel}`],
    [`Generado por: ${options.userLabel}  |  Fecha de generación: ${nowStr}  |  Total registros: ${citas.length}`],
    [],
    headers,
    ...rows,
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 11 },
    { wch: 24 },
    { wch: 24 },
    { wch: 15 },
    { wch: 18 },
    { wch: 30 },
    { wch: 16 },
    { wch: 15 },
    { wch: 11 },
    { wch: 22 },
    { wch: 14 },
    { wch: 10 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 14 },
    { wch: 26 },
    { wch: 30 },
    { wch: 28 },
    ...(options.includeFinancials ? [{ wch: 20 }] : []),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Registros');
  XLSX.writeFile(wb, `Registros_Prospeccion_${getLocalDateString()}.xlsx`);
}

/**
 * Exporta el historial de cambios trazable de un registro individual a Excel (.xlsx).
 */
export async function exportHistorialCitaToExcel(cita: Cita) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const entries = [...(cita.historialCambios || [])].sort((a, b) =>
    b.fecha.localeCompare(a.fecha)
  );

  const headers = [
    'Fecha y hora',
    'Usuario',
    'Rol',
    'Acción',
    'Campo modificado',
    'Valor anterior',
    'Valor nuevo',
    'Detalle',
  ];

  const rows = entries.map((e) => [
    e.fecha ? new Date(e.fecha).toLocaleString('es-PE') : '',
    e.usuario || '',
    e.rol || '',
    e.accion || '',
    e.campo || '',
    e.valorAnterior || '',
    e.valorNuevo || '',
    e.detalle || '',
  ]);

  const aoa = [
    ['OSCAR RUSSO · RE/MAX POWER EXPO — HISTORIAL DE CAMBIOS DE REGISTRO'],
    [
      `Propietario: ${cita.clienteNombre || 'Sin nombre'} | Teléfono: ${cita.clienteCelular} | Distrito: ${cita.distritoPropiedad || '--'} | ID: ${cita.id}`,
    ],
    [`Generado el: ${nowStr} | Eventos registrados: ${entries.length}`],
    [],
    headers,
    ...(rows.length > 0
      ? rows
      : [['Sin eventos posteriores registrados en historial automático', '', '', '', '', '', '', '']]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 24 },
    { wch: 12 },
    { wch: 16 },
    { wch: 22 },
    { wch: 24 },
    { wch: 24 },
    { wch: 36 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Historial_Cambios');
  const cleanClient = (cita.clienteNombre || cita.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Historial_${cleanClient}_${getLocalDateString()}.xlsx`);
}

export interface ProductividadExportRow {
  asistente: string;
  modalidad: string;
  prospectosUnicos: number;
  porContactar: number;
  intentosContacto: number;
  contactosEfectivos: number;
  seguimientosPendientes: number;
  citasAgendadas: number;
  citasRealizadas: number;
  citasCanceladas: number;
  captados: number;
  negociacion: number;
  cierres: number;
  canceladosCaptacion: number;
  pctCitaSobreProspecto: number;
  pctCierreSobreCita: number;
  objetivoCitasMes?: number;
  pctCumplimientoCitas?: number;
}

export interface EmbudoStageExportRow {
  orden: number;
  etapa: string;
  cantidad: number;
  conversionEtapaAnterior: string;
  conversionDesdeInicio: string;
  nota?: string;
}

/**
 * Exporta productividad por asistente y embudo de conversión comercial a Excel (.xlsx).
 */
export async function exportProductividadToExcel(
  rows: ProductividadExportRow[],
  funnel: EmbudoStageExportRow[],
  options: {
    periodLabel: string;
    funnelModeLabel: string;
    userLabel: string;
    empresa?: string;
    ruc?: string;
  }
) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = options.empresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = options.ruc || '10077932823';

  const prodHeaders = [
    'Asistente',
    'Modalidad',
    'Prospectos únicos',
    'Por contactar',
    'Intentos contacto',
    'Contactos efectivos',
    'Seguimientos pendientes',
    'Citas agendadas',
    'Citas realizadas',
    'Citas canceladas',
    'Captados (Promoción)',
    'En negociación',
    'Cierres',
    'Captaciones canceladas',
    '% Citas / Prospectos',
    '% Cierres / Citas',
    'Objetivo citas mes',
    '% Cumplimiento citas',
  ];

  const prodRows = rows.map((r) => [
    r.asistente,
    r.modalidad,
    r.prospectosUnicos,
    r.porContactar,
    r.intentosContacto,
    r.contactosEfectivos,
    r.seguimientosPendientes,
    r.citasAgendadas,
    r.citasRealizadas,
    r.citasCanceladas,
    r.captados,
    r.negociacion,
    r.cierres,
    r.canceladosCaptacion,
    `${r.pctCitaSobreProspecto.toFixed(1)}%`,
    `${r.pctCierreSobreCita.toFixed(1)}%`,
    r.objetivoCitasMes ?? 'No configurado',
    typeof r.pctCumplimientoCitas === 'number' ? `${r.pctCumplimientoCitas.toFixed(1)}%` : '--',
  ]);

  const prodSheet = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — PRODUCTIVIDAD DE ASISTENTES`],
    [`Periodo / Filtros: ${options.periodLabel}`],
    [`Generado por: ${options.userLabel}  |  Fecha: ${nowStr}`],
    [],
    prodHeaders,
    ...prodRows,
  ]);
  prodSheet['!cols'] = prodHeaders.map((_, i) => ({ wch: i === 0 ? 26 : 16 }));

  const funnelHeaders = [
    'N°',
    'Etapa del embudo',
    'Cantidad',
    'Conversión vs etapa anterior',
    'Conversión acumulada',
    'Observación / Fuente',
  ];
  const funnelRows = funnel.map((f) => [
    f.orden,
    f.etapa,
    f.cantidad,
    f.conversionEtapaAnterior,
    f.conversionDesdeInicio,
    f.nota || '',
  ]);

  const funnelSheet = XLSX.utils.aoa_to_sheet([
    [`${empresa} — EMBUDO DE CONVERSIÓN COMERCIAL`],
    [`Periodo / Filtros: ${options.periodLabel}  |  Modo: ${options.funnelModeLabel}`],
    [`Generado el: ${nowStr}`],
    [],
    funnelHeaders,
    ...funnelRows,
  ]);
  funnelSheet['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 12 },
    { wch: 24 },
    { wch: 22 },
    { wch: 36 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, prodSheet, 'Productividad');
  XLSX.utils.book_append_sheet(wb, funnelSheet, 'Embudo_Conversion');
  XLSX.writeFile(wb, `Productividad_Embudo_${getLocalDateString()}.xlsx`);
}

/**
 * Exporta planilla consolidada mensual (Básico + bonos) a Excel (.xlsx).
 */
export async function exportPlanillaConsolidadaToExcel(
  rows: MonthlyPayrollRow[],
  selectedMonth: string,
  config?: ConfigGeneral
) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = config?.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = config?.rucEmpresa || '10077932823';

  const headers = [
    'Colaborador',
    'DNI',
    'Días computados',
    'Sueldo base (S/)',
    'Bonos venta (S/)',
    'Bonos alquiler (S/)',
    'Total bonos (S/)',
    'Ajustes autorizados (S/)',
    'Adelantos adic. (S/)',
    'Total mensual (S/)',
    'Quincena prog. (S/)',
    'Quincena pagada (S/)',
    'Estado quincena',
    'Fin mes calc. (S/)',
    'Fin mes pagado (S/)',
    'Estado fin mes',
    'Saldo pendiente (S/)',
    'RxH Quincena',
    'RxH Fin de mes',
    'Revisión administrativa',
    'Banco',
    'Cuenta',
    'CCI',
  ];

  const dataRows = rows.map((r) => {
    const ajustesSum = (r.existingLiq?.ajustesAutorizados || []).reduce(
      (s, a) => s + Number(a.monto || 0),
      0
    );
    return [
      r.asistente.nombreCompleto,
      r.asistente.dni,
      r.diasComputados,
      r.sueldoBase,
      r.bonosVenta,
      r.bonosAlquiler,
      r.totalBonos,
      ajustesSum,
      r.adelantosAdicionales,
      r.totalMensual + ajustesSum,
      r.quincenaProgramada,
      r.quincenaPagada,
      r.quincenaEstado,
      r.finMesCalculado,
      r.finMesPagado,
      r.finMesEstado,
      r.saldoPendiente,
      r.rxhQuincenaEstado === 'recibido'
        ? `Recibido${r.rxhQuincenaNumero ? ` (${r.rxhQuincenaNumero})` : ''}`
        : 'Pendiente',
      r.rxhFinMesEstado === 'recibido'
        ? `Recibido${r.rxhFinMesNumero ? ` (${r.rxhFinMesNumero})` : ''}`
        : 'Pendiente',
      r.existingLiq?.estadoRevision ||
        (r.saldoPendiente <= 0 && r.totalPagado > 0 ? 'PAGADA' : 'PENDIENTE_REVISION'),
      r.asistente.banco || '',
      r.asistente.numeroCuenta || '',
      r.asistente.cci || '',
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — PLANILLA CONSOLIDADA MENSUAL (BÁSICO + BONOS)`],
    [`Periodo: ${selectedMonth}  |  Generado el: ${nowStr}`],
    [],
    headers,
    ...dataRows,
  ]);
  ws['!cols'] = headers.map((_, idx) => ({ wch: idx === 0 ? 26 : 16 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Planilla_Consolidada');
  XLSX.writeFile(wb, `Planilla_Consolidada_${selectedMonth}.xlsx`);
}

/**
 * Exporta liquidaciones comerciales consolidadas (Comisión sobre cierre) a Excel (.xlsx),
 * respetando rol y separando moneda original (PEN / USD) sin conversiones implícitas.
 */
export async function exportComisionesConsolidadasToExcel(
  datosEconomicos: DatosEconomicosOperacion[],
  liquidaciones: LiquidacionComercial[],
  options: {
    includeAdminColumns: boolean;
    scopeLabel: string;
    config?: ConfigGeneral;
  }
) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = options.config?.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = options.config?.rucEmpresa || '10077932823';
  const liqMap = new Map(liquidaciones.map((l) => [l.operacionId, l]));

  const headers = [
    'Código inmueble',
    'Asistente comercial',
    'Operación',
    'Fecha cierre',
    'Moneda',
    ...(options.includeAdminColumns
      ? [
          'Importe cierre',
          'Comisión total',
          'Parte propia',
          'Oficina RE/MAX',
          'Oscar inicial',
          'Oscar final neto',
        ]
      : []),
    'Comisión asistente',
    'Fecha cobro',
    'Estado económico',
    'N° RxH',
    'Estado RxH',
    'Fecha pago único',
    'Referencia pago',
  ];

  const rows = datosEconomicos.map((d) => {
    const liq = liqMap.get(d.operacionId);
    return [
      d.codigoInmueble,
      d.asistenteOrigenNombre,
      d.tipoOperacion,
      formatToDDMMYYYY(d.fechaCierre),
      d.moneda,
      ...(options.includeAdminColumns
        ? [
            d.importeCierre,
            d.comisionTotal,
            d.partePropia,
            d.importeOficina,
            d.importeOscarInicial,
            d.importeOscarFinal,
          ]
        : []),
      d.importeAsistente,
      d.fechaCobro ? formatToDDMMYYYY(d.fechaCobro) : '',
      getEstadoEconomicoLabel(d.estadoEconomico),
      liq?.rxhNumero || '',
      liq?.rxhEstado || 'PENDIENTE',
      liq?.fechaPago ? formatToDDMMYYYY(liq.fechaPago) : '',
      liq?.referenciaPago || '',
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — LIQUIDACIONES COMERCIALES (COMISIÓN SOBRE CIERRE)`],
    [`Alcance / Filtros: ${options.scopeLabel}  |  Generado el: ${nowStr}`],
    [],
    headers,
    ...rows,
  ]);
  ws['!cols'] = headers.map((_, idx) => ({ wch: idx <= 1 ? 22 : 16 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Comisiones_Cierre');
  XLSX.writeFile(wb, `Liquidaciones_Comisiones_${getLocalDateString()}.xlsx`);
}

export interface DashboardKpiExportRow {
  seccion: string;
  indicador: string;
  valor: string | number;
  detalle?: string;
}

/**
 * Exporta el Dashboard de Prospección o Comercial a Excel (.xlsx) con KPIs y embudo.
 */
export async function exportDashboardViewToExcel(params: {
  viewTitle: string;
  filePrefix: string;
  periodLabel: string;
  filtersLabel: string;
  userLabel: string;
  kpiRows: DashboardKpiExportRow[];
  funnelRows: Array<{
    orden: number;
    etapa: string;
    unidad: string;
    cantidad: number;
    pctAnterior: string;
    pctInicial: string;
    nota: string;
  }>;
  config?: ConfigGeneral;
}) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = params.config?.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = params.config?.rucEmpresa || '10077932823';

  const kpiSheet = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — ${params.viewTitle.toUpperCase()}`],
    [`Periodo: ${params.periodLabel}  |  Filtros: ${params.filtersLabel}`],
    [`Generado por: ${params.userLabel}  |  Fecha: ${nowStr}`],
    [],
    ['Sección', 'Indicador', 'Valor', 'Detalle / Nota'],
    ...params.kpiRows.map((r) => [r.seccion, r.indicador, r.valor, r.detalle || '']),
  ]);
  kpiSheet['!cols'] = [{ wch: 24 }, { wch: 36 }, { wch: 22 }, { wch: 42 }];

  const funnelSheet = XLSX.utils.aoa_to_sheet([
    [`${empresa} — EMBUDO (${params.viewTitle})`],
    [`Periodo: ${params.periodLabel}`],
    [],
    ['N°', 'Etapa', 'Unidad de medida', 'Cantidad', '% vs anterior', '% acumulado', 'Nota'],
    ...params.funnelRows.map((f) => [
      f.orden,
      f.etapa,
      f.unidad,
      f.cantidad,
      f.pctAnterior,
      f.pctInicial,
      f.nota,
    ]),
  ]);
  funnelSheet['!cols'] = [
    { wch: 5 },
    { wch: 34 },
    { wch: 24 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 40 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, kpiSheet, 'Indicadores_KPI');
  XLSX.utils.book_append_sheet(wb, funnelSheet, 'Embudo');
  XLSX.writeFile(wb, `${params.filePrefix}_${getLocalDateString()}.xlsx`);
}

/**
 * Exporta todos los bonos de prospección (USD / PEN) con estado de honorarios y tipo de cambio aplicado.
 */
export async function exportBonosProspeccionToExcel(
  bonos: BonoProspeccion[],
  options: { scopeLabel: string; config?: ConfigGeneral }
) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = options.config?.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = options.config?.rucEmpresa || '10077932823';

  const headers = [
    'ID Bono',
    'Operación / Código',
    'Asistente de prospección',
    'Propietario / Cliente',
    'Tipo operación',
    'Fecha cierre',
    'Estado honorarios',
    'Fecha cobro honorarios',
    'Estado del bono',
    'Monto bono (USD)',
    'Fecha pago bono',
    'Tipo cambio USD/PEN',
    'Método TC',
    'Fuente TC',
    'Monto pagado (PEN)',
    'Liquidación mensual',
    'Referencia pago',
    'Motivo anulación / Observación',
  ];

  const rows = bonos.map((b) => [
    b.id,
    b.codigoInmueble || b.operacionUniqueId,
    b.asistenteNombre,
    b.clienteNombre || '',
    b.tipoOperacion,
    formatToDDMMYYYY(b.fechaCierre),
    getEstadoCobroHonorariosLabel(b.estadoCobroHonorarios),
    b.fechaCobroHonorarios ? formatToDDMMYYYY(b.fechaCobroHonorarios) : '',
    getEstadoBonoProspeccionLabel(b.estadoBono),
    b.montoUsd,
    b.fechaPago ? formatToDDMMYYYY(b.fechaPago) : '',
    typeof b.tipoCambioAplicado === 'number' ? b.tipoCambioAplicado : '',
    b.tipoCambioMetodo || '',
    b.tipoCambioFuente || '',
    typeof b.montoSolesDefinitivo === 'number' ? b.montoSolesDefinitivo : '',
    b.liquidacionMes || '',
    b.referenciaPago || '',
    b.motivoAnulacion || b.observaciones || '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — REPORTE DE BONOS DE PROSPECCIÓN (USD / PEN)`],
    [`Alcance: ${options.scopeLabel}  |  Generado el: ${nowStr}`],
    [],
    headers,
    ...rows,
  ]);
  ws['!cols'] = headers.map((_, idx) => ({ wch: idx <= 3 ? 22 : 17 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Bonos_Prospeccion');
  XLSX.writeFile(wb, `Bonos_Prospeccion_${getLocalDateString()}.xlsx`);
}

/**
 * Exporta el historial auditable de tipos de cambio USD/PEN aplicados (Google Finance / Manual).
 */
export async function exportTiposCambioToExcel(
  registros: TipoCambioRegistro[],
  config?: ConfigGeneral
) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = config?.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = config?.rucEmpresa || '10077932823';

  const headers = [
    'Fecha aplicación',
    'Fecha y hora registro',
    'Tipo cambio USD/PEN',
    'Método',
    'Fuente',
    'Fecha cotización fuente',
    'Bono asociado',
    'Operación asociada',
    'Liquidación asociada',
    'Usuario responsable',
    'Observación',
  ];

  const sorted = [...registros].sort((a, b) =>
    (b.fechaHoraConsulta || '').localeCompare(a.fechaHoraConsulta || '')
  );
  const rows = sorted.map((r) => [
    formatToDDMMYYYY(r.fechaCotizacion),
    r.fechaHoraConsulta ? new Date(r.fechaHoraConsulta).toLocaleString('es-PE') : '',
    r.tipoCambio,
    r.metodo,
    r.fuente,
    r.fechaCotizacion || '',
    r.bonoId || '',
    r.operacionUniqueId || '',
    '',
    r.usuario || '',
    r.observacion || '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — HISTORIAL DE TIPOS DE CAMBIO USD/PEN APLICADOS`],
    [`Generado el: ${nowStr}  |  Total registros: ${rows.length}`],
    [],
    headers,
    ...rows,
  ]);
  ws['!cols'] = headers.map((_, idx) => ({ wch: idx === 4 || idx === 10 ? 30 : 18 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tipos_Cambio_USD_PEN');
  XLSX.writeFile(wb, `Historial_Tipo_Cambio_USD_PEN_${getLocalDateString()}.xlsx`);
}

/**
 * Exporta historial consolidado de pagos realizados (Sueldos fijos, Bonos Prospección USD/PEN y Comisiones Comerciales).
 */
export async function exportHistorialPagosToExcel(params: {
  liquidacionesMensuales: LiquidacionMensual[];
  bonosProspeccion: BonoProspeccion[];
  liquidacionesComerciales: LiquidacionComercial[];
  asistentes: Asistente[];
  config?: ConfigGeneral;
}) {
  const XLSX = await import('xlsx');
  const nowStr = `${new Date().toLocaleDateString('es-PE')} ${new Date().toLocaleTimeString('es-PE')}`;
  const empresa = params.config?.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo';
  const ruc = params.config?.rucEmpresa || '10077932823';
  const asMap = new Map(params.asistentes.map((a) => [a.id, a.nombreCompleto]));

  const headers = [
    'Fecha de pago',
    'Tipo de pago',
    'Colaborador',
    'Periodo / Operación',
    'Moneda',
    'Importe pagado',
    'Detalle USD / TC aplicado',
    'Referencia / RxH',
  ];

  const rows: Array<Array<string | number>> = [];

  params.liquidacionesMensuales.forEach((l) => {
    const name = asMap.get(l.asistenteId) || l.asistenteId;
    if ((l.quincenaPagada || 0) > 0) {
      rows.push([
        formatToDDMMYYYY(l.quincenaFechaPago),
        'Planilla - Quincena',
        name,
        l.mes,
        'PEN',
        l.quincenaPagada || 0,
        l.esquemaProspeccionV2 ? 'Básico fijo S/ 1,500' : 'Planilla histórica',
        l.rxhQuincenaNumero || '',
      ]);
    }
    if ((l.finMesPagado || 0) > 0) {
      rows.push([
        formatToDDMMYYYY(l.finMesFechaPago),
        'Planilla - Fin de mes',
        name,
        l.mes,
        'PEN',
        l.finMesPagado || 0,
        l.esquemaProspeccionV2 ? 'Básico fijo S/ 1,500' : 'Planilla histórica',
        l.rxhFinMesNumero || '',
      ]);
    }
  });

  params.bonosProspeccion
    .filter((b) => b.estadoBono === 'PAGADO')
    .forEach((b) => {
      rows.push([
        formatToDDMMYYYY(b.fechaPago),
        `Bono Prospección (${b.tipoOperacion})`,
        b.asistenteNombre,
        b.codigoInmueble || b.operacionUniqueId,
        'PEN',
        b.montoSolesDefinitivo || 0,
        `US$ ${b.montoUsd.toFixed(2)} × TC ${b.tipoCambioAplicado ?? '--'} (${b.tipoCambioMetodo || ''})`,
        b.referenciaPago || '',
      ]);
    });

  params.liquidacionesComerciales
    .filter((lc) => lc.estadoEconomico === 'PAGADA')
    .forEach((lc) => {
      rows.push([
        formatToDDMMYYYY(lc.fechaPago),
        'Comisión Comercial (Pago único)',
        lc.asistenteNombre,
        lc.codigoInmueble,
        lc.moneda,
        lc.importeComisionNeto,
        'Comisión sobre cierre (sin conversión)',
        [lc.rxhNumero, lc.referenciaPago].filter(Boolean).join(' · '),
      ]);
    });

  const ws = XLSX.utils.aoa_to_sheet([
    [`${empresa} (RUC: ${ruc}) — HISTORIAL CONSOLIDADO DE PAGOS REALIZADOS`],
    [`Generado el: ${nowStr}  |  Total pagos registrados: ${rows.length}`],
    [],
    headers,
    ...rows,
  ]);
  ws['!cols'] = [
    { wch: 15 },
    { wch: 28 },
    { wch: 24 },
    { wch: 18 },
    { wch: 10 },
    { wch: 16 },
    { wch: 36 },
    { wch: 22 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Historial_Pagos');
  XLSX.writeFile(wb, `Historial_Pagos_${getLocalDateString()}.xlsx`);
}



