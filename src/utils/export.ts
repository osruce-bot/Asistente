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
  ConfigGeneral,
} from '../types';
import { formatPEN, formatCurrency } from './currency';
import { formatToDDMMYYYY } from './date';
import { getEstadoEconomicoLabel, getRepartoLabel } from './commercial';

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

