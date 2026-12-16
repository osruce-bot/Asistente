/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Phone,
  ExternalLink,
  Eye,
  X,
  PhoneCall,
  Calendar as CalendarIcon,
  Search,
  CheckCircle2,
  CalendarDays,
  CalendarX,
  RotateCcw,
} from 'lucide-react';
import {
  Cita,
  Asistente,
  EstadoCita,
  PermisosAsistente,
  DEFAULT_PERMISOS_ASISTENTE,
} from '../types';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { capitalizeWords } from '../utils/string';

interface CalendarViewProps {
  citas: Cita[];
  asistentes: Asistente[];
  onSaveCita?: (cita: Cita) => void | Promise<void>;
  userRole?: 'admin' | 'asistente' | null;
  permisosAsistente?: PermisosAsistente;
}

export type CalendarScale = 'mes' | 'semana' | 'dia' | 'lista';

export interface CalendarEventItem {
  id: string;
  citaId: string;
  eventType: 'cita' | 'rellamada';
  dateStr: string;
  timeStr: string;
  clienteNombre: string;
  clienteCelular: string;
  direccionPropiedad: string;
  distritoPropiedad: string;
  tipoPropiedad: string;
  tipoOperacion: string;
  asistenteNombre: string;
  asistenteId: string;
  estadoCita: EstadoCita;
  notas?: string;
  rawCita: Cita;
}

export default function CalendarView({
  citas,
  asistentes,
  onSaveCita,
  userRole = 'admin',
  permisosAsistente = DEFAULT_PERMISOS_ASISTENTE,
}: CalendarViewProps) {
  const canReschedule = userRole === 'admin' || permisosAsistente.puedeReprogramarCalendario;
  const canRemoveFromCalendar = userRole === 'admin' || permisosAsistente.puedeQuitarDeCalendario;

  const todayStr = getLocalDateString();
  const parseYmdLocalNoon = (ymd: string): Date => {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0);
  };
  const [scale, setScale] = useState<CalendarScale>('semana');
  const [currentDate, setCurrentDate] = useState<Date>(() => parseYmdLocalNoon(todayStr));
  const [selectedAsistenteId, setSelectedAsistenteId] = useState<string>('TODOS');
  const [filterType, setFilterType] = useState<'TODOS' | 'CITAS' | 'RELLAMADAS'>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [rescheduleDateInput, setRescheduleDateInput] = useState<string>('');
  const [rescheduleTimeInput, setRescheduleTimeInput] = useState<string>('');

  // Drag and drop state
  const [draggedEvent, setDraggedEvent] = useState<CalendarEventItem | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  const openEventModal = (evt: CalendarEventItem) => {
    setSelectedEvent(evt);
    setRescheduleDateInput(evt.dateStr);
    setRescheduleTimeInput(evt.eventType === 'cita' ? evt.timeStr : '');
  };

  const handleDragStart = (e: React.DragEvent, evt: CalendarEventItem) => {
    if (!canReschedule) return;
    e.dataTransfer.setData(
      'text/plain',
      JSON.stringify({ citaId: evt.citaId, eventType: evt.eventType })
    );
    e.dataTransfer.effectAllowed = 'move';
    setDraggedEvent(evt);
  };

  const handleDragOver = (e: React.DragEvent, dateStr: string) => {
    if (!canReschedule) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDate !== dateStr) {
      setDragOverDate(dateStr);
    }
  };

  const handleDragLeave = (e: React.DragEvent, dateStr: string) => {
    e.preventDefault();
    if (dragOverDate === dateStr) {
      setDragOverDate(null);
    }
  };

  const handleDragEnd = () => {
    setDraggedEvent(null);
    setDragOverDate(null);
  };

  const applyReschedule = async (
    evt: CalendarEventItem,
    targetDateStr: string,
    newTimeStr?: string
  ) => {
    if (!canReschedule || !onSaveCita) return;
    const citaToUpdate = citas.find((c) => c.id === evt.citaId);
    if (!citaToUpdate) return;

    const updatedCita: Cita = { ...citaToUpdate };

    if (evt.eventType === 'cita') {
      updatedCita.fechaCita = targetDateStr;
      if (newTimeStr !== undefined && newTimeStr !== '') {
        updatedCita.horaCita = newTimeStr;
      }
      if (updatedCita.estadoCita === EstadoCita.PROSPECTO) {
        updatedCita.estadoCita = EstadoCita.AGENDADA;
      }
    } else {
      updatedCita.fechaNuevaLlamada = targetDateStr;
    }

    try {
      await onSaveCita(updatedCita);
      const formattedDate = formatToDDMMYYYY(targetDateStr);
      const tipo = evt.eventType === 'cita' ? 'Cita' : 'Re-llamada';
      setToastType('success');
      setToastMessage(`${tipo} de ${evt.clienteNombre} reprogramada para el ${formattedDate}.`);
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      setToastType('error');
      setToastMessage(err?.message || 'No se pudo reprogramar el compromiso en la nube.');
      setTimeout(() => setToastMessage(null), 6000);
    }
  };

  const handleDrop = (e: React.DragEvent, targetDateStr: string) => {
    e.preventDefault();
    setDragOverDate(null);
    if (!canReschedule || !draggedEvent) {
      setDraggedEvent(null);
      return;
    }
    if (draggedEvent.dateStr !== targetDateStr) {
      void applyReschedule(draggedEvent, targetDateStr);
    }
    setDraggedEvent(null);
  };

  const handleRemoveFromCalendar = async (evt: CalendarEventItem) => {
    if (!canRemoveFromCalendar || !onSaveCita) return;
    const citaToUpdate = citas.find((c) => c.id === evt.citaId);
    if (!citaToUpdate) return;

    const updatedCita: Cita = { ...citaToUpdate };

    if (evt.eventType === 'cita') {
      updatedCita.fechaCita = '';
      updatedCita.horaCita = '';
      updatedCita.estadoCita = EstadoCita.PROSPECTO;
    } else {
      updatedCita.fechaNuevaLlamada = '';
    }

    try {
      await onSaveCita(updatedCita);
      setToastType('success');
      setToastMessage(
        `Compromiso de ${evt.clienteNombre} quitado del calendario. El registro se conserva en Registros.`
      );
      setTimeout(() => setToastMessage(null), 5000);
      setSelectedEvent(null);
    } catch (err: any) {
      setToastType('error');
      setToastMessage(err?.message || 'No se pudo quitar el compromiso del calendario.');
      setTimeout(() => setToastMessage(null), 6000);
    }
  };

  const currentYear = currentDate.getFullYear();
  const currentMonthNum = currentDate.getMonth() + 1;
  const currentMonthStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;

  const monthNamesSpanish = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  const allEvents = useMemo<CalendarEventItem[]>(() => {
    const events: CalendarEventItem[] = [];

    citas.forEach((c) => {
      if (selectedAsistenteId !== 'TODOS' && c.asistenteId !== selectedAsistenteId) {
        return;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (c.clienteNombre || '').toLowerCase().includes(q);
        const matchAddress = (c.direccionPropiedad || '').toLowerCase().includes(q);
        const matchDistrict = (c.distritoPropiedad || '').toLowerCase().includes(q);
        const matchPhone = (c.clienteCelular || '').includes(q);
        if (!matchName && !matchAddress && !matchDistrict && !matchPhone) {
          return;
        }
      }

      if (c.fechaCita && (filterType === 'TODOS' || filterType === 'CITAS')) {
        events.push({
          id: `cita_${c.id}_${c.fechaCita}`,
          citaId: c.id,
          eventType: 'cita',
          dateStr: c.fechaCita,
          timeStr: c.horaCita || '09:00',
          clienteNombre: c.clienteNombre || 'Sin nombre',
          clienteCelular: c.clienteCelular || '',
          direccionPropiedad: c.direccionPropiedad || 'Sin dirección',
          distritoPropiedad: c.distritoPropiedad || '',
          tipoPropiedad: c.tipoPropiedad,
          tipoOperacion: c.tipoOperacion,
          asistenteNombre: c.asistenteNombre || 'Sin asignar',
          asistenteId: c.asistenteId,
          estadoCita: c.estadoCita,
          notas: c.notas,
          rawCita: c,
        });
      }

      if (
        (c.fechaNuevaLlamada || c.estadoCita === EstadoCita.REPROGRAMAR) &&
        (filterType === 'TODOS' || filterType === 'RELLAMADAS')
      ) {
        const targetDate =
          c.fechaNuevaLlamada && c.fechaNuevaLlamada >= todayStr ? c.fechaNuevaLlamada : todayStr;

        events.push({
          id: `rellamada_${c.id}_${targetDate}`,
          citaId: c.id,
          eventType: 'rellamada',
          dateStr: targetDate,
          timeStr: '10:00',
          clienteNombre: c.clienteNombre || 'Sin nombre',
          clienteCelular: c.clienteCelular || '',
          direccionPropiedad: c.direccionPropiedad || 'Sin dirección',
          distritoPropiedad: c.distritoPropiedad || '',
          tipoPropiedad: c.tipoPropiedad,
          tipoOperacion: c.tipoOperacion,
          asistenteNombre: c.asistenteNombre || 'Sin asignar',
          asistenteId: c.asistenteId,
          estadoCita: c.estadoCita,
          notas: c.notas ? `Re-llamada: ${c.notas}` : 'Seguimiento telefónico',
          rawCita: c,
        });
      }
    });

    return events;
  }, [citas, selectedAsistenteId, filterType, searchQuery, todayStr]);

  const eventsByDate = useMemo(() => {
    const map: { [dateStr: string]: CalendarEventItem[] } = {};
    allEvents.forEach((evt) => {
      if (!map[evt.dateStr]) {
        map[evt.dateStr] = [];
      }
      map[evt.dateStr].push(evt);
    });
    Object.keys(map).forEach((d) => {
      map[d].sort((a, b) => (a.timeStr || '').localeCompare(b.timeStr || ''));
    });
    return map;
  }, [allEvents]);

  const handlePrev = () => {
    const newDate = new Date(currentDate);
    if (scale === 'mes' || scale === 'lista') {
      newDate.setMonth(newDate.getMonth() - 1);
    } else if (scale === 'semana') {
      newDate.setDate(newDate.getDate() - 7);
    } else {
      newDate.setDate(newDate.getDate() - 1);
    }
    setCurrentDate(newDate);
  };

  const handleNext = () => {
    const newDate = new Date(currentDate);
    if (scale === 'mes' || scale === 'lista') {
      newDate.setMonth(newDate.getMonth() + 1);
    } else if (scale === 'semana') {
      newDate.setDate(newDate.getDate() + 7);
    } else {
      newDate.setDate(newDate.getDate() + 1);
    }
    setCurrentDate(newDate);
  };

  const handleToday = () => {
    setCurrentDate(parseYmdLocalNoon(getLocalDateString()));
  };

  const toYYYYMMDD = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const weekDays = useMemo(() => {
    const d = new Date(currentDate);
    let day = d.getDay() - 1;
    if (day === -1) day = 6;

    const startOfWeek = new Date(d);
    startOfWeek.setDate(d.getDate() - day);

    const days: Array<{
      date: Date;
      dateStr: string;
      dayName: string;
      dayFull: string;
      dayNum: number;
      isToday: boolean;
    }> = [];
    const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const dayFullNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

    for (let i = 0; i < 7; i++) {
      const cur = new Date(startOfWeek);
      cur.setDate(startOfWeek.getDate() + i);
      const dateStr = toYYYYMMDD(cur);
      days.push({
        date: cur,
        dateStr,
        dayName: dayNames[i],
        dayFull: dayFullNames[i],
        dayNum: cur.getDate(),
        isToday: dateStr === todayStr,
      });
    }
    return days;
  }, [currentDate, todayStr]);

  const monthGridDays = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonthNum - 1, 1);
    const lastDay = new Date(currentYear, currentMonthNum, 0);
    const daysInMonth = lastDay.getDate();

    let startDayOfWeek = firstDay.getDay() - 1;
    if (startDayOfWeek === -1) startDayOfWeek = 6;

    const days: Array<{
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      dateObj: Date;
    }> = [];

    const prevMonthLastDay = new Date(currentYear, currentMonthNum - 1, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      let pMonth = currentMonthNum - 1;
      let pYear = currentYear;
      if (pMonth < 1) {
        pMonth = 12;
        pYear -= 1;
      }
      const dateStr = `${pYear}-${String(pMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        dateObj: new Date(pYear, pMonth - 1, dayNum),
      });
    }

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const dateStr = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        dateObj: new Date(currentYear, currentMonthNum - 1, dayNum),
      });
    }

    const totalCells = days.length > 35 ? 42 : 35;
    const remaining = totalCells - days.length;
    for (let i = 1; i <= remaining; i++) {
      let nMonth = currentMonthNum + 1;
      let nYear = currentYear;
      if (nMonth > 12) {
        nMonth = 1;
        nYear += 1;
      }
      const dateStr = `${nYear}-${String(nMonth).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({
        dateStr,
        dayNumber: i,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        dateObj: new Date(nYear, nMonth - 1, i),
      });
    }

    return days;
  }, [currentYear, currentMonthNum, todayStr]);

  const headerTitle = useMemo(() => {
    if (scale === 'mes' || scale === 'lista') {
      return `${monthNamesSpanish[currentMonthNum - 1]} ${currentYear}`;
    }
    if (scale === 'semana') {
      const first = weekDays[0].date;
      const last = weekDays[6].date;
      return `${first.getDate()} ${monthNamesSpanish[first.getMonth()].slice(0, 3)} — ${last.getDate()} ${monthNamesSpanish[last.getMonth()].slice(0, 3)} ${last.getFullYear()}`;
    }
    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return `${dayNames[currentDate.getDay()]}, ${currentDate.getDate()} de ${monthNamesSpanish[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  }, [scale, currentMonthNum, currentYear, weekDays, currentDate]);

  const hasFilters =
    selectedAsistenteId !== 'TODOS' || filterType !== 'TODOS' || searchQuery.trim() !== '';

  const clearFilters = () => {
    setSelectedAsistenteId('TODOS');
    setFilterType('TODOS');
    setSearchQuery('');
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-160px)] w-full bg-[#0B1120] rounded-2xl border border-[#1E2D4A] shadow-xl overflow-hidden text-slate-200">
      {/* Barra superior de calendario */}
      <div className="bg-[#111A2E] px-4 sm:px-6 py-4 border-b border-[#1E2D4A] flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4 shrink-0">
        {/* Navegación de fechas */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleToday}
            className="px-3.5 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <CalendarDays className="w-4 h-4" />
            Hoy
          </button>

          <div className="flex items-center bg-[#0B1120] rounded-lg p-0.5 border border-[#2A3B5C]">
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 hover:bg-[#1E2D4A] text-slate-300 hover:text-white rounded-md transition-colors cursor-pointer"
              aria-label="Periodo anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 hover:bg-[#1E2D4A] text-slate-300 hover:text-white rounded-md transition-colors cursor-pointer"
              aria-label="Periodo siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
            {headerTitle}
          </h2>
        </div>

        {/* Selector de vistas y filtros */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between xl:justify-end gap-3">
          {/* Vistas: Día | Semana | Mes | Lista */}
          <div className="bg-[#0B1120] p-1 rounded-xl flex items-center gap-1 text-xs border border-[#1E2D4A] self-start sm:self-auto">
            {(['dia', 'semana', 'mes', 'lista'] as CalendarScale[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setScale(mode)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  scale === mode
                    ? 'bg-[#004CE6] text-white font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-[#16223B]'
                }`}
              >
                {mode === 'dia'
                  ? 'Día'
                  : mode === 'semana'
                  ? 'Semana'
                  : mode === 'mes'
                  ? 'Mes'
                  : 'Lista'}
              </button>
            ))}
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(capitalizeWords(e.target.value))}
                placeholder="Buscar cliente o dirección..."
                className="pl-8 pr-7 py-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-400 w-full sm:w-44"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {userRole === 'admin' && (
              <select
                value={selectedAsistenteId}
                onChange={(e) => setSelectedAsistenteId(e.target.value)}
                className="py-2 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-400"
              >
                <option value="TODOS">Todos los colaboradores</option>
                {asistentes.map((as) => (
                  <option key={as.id} value={as.id}>
                    {as.nombreCompleto}
                  </option>
                ))}
              </select>
            )}

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'TODOS' | 'CITAS' | 'RELLAMADAS')}
              className="py-2 px-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-400"
            >
              <option value="TODOS">Citas y seguimientos</option>
              <option value="CITAS">Solo citas en campo</option>
              <option value="RELLAMADAS">Solo llamadas de seguimiento</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-2.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Leyenda visual e indicación de reprogramación */}
      <div className="bg-[#0B1120] px-4 sm:px-6 py-2.5 border-b border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-sky-300 font-bold">
            <CalendarIcon className="w-3.5 h-3.5 text-sky-400" />
            Cita en campo
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
            <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
            Llamada de seguimiento
          </span>
          {canReschedule && (scale === 'mes' || scale === 'semana') && (
            <span className="hidden md:inline text-slate-400">
              · Arrastre un compromiso a otro día para reprogramarlo o ábralo para editar fecha.
            </span>
          )}
        </div>
        {draggedEvent && (
          <span className="text-xs bg-sky-500 text-slate-950 font-bold px-2.5 py-0.5 rounded">
            Reprogramando: {draggedEvent.clienteNombre}
          </span>
        )}
      </div>

      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 bg-[#111A2E] text-white px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-3 max-w-md ${
            toastType === 'error' ? 'border-rose-500/60' : 'border-sky-500/40'
          }`}
        >
          {toastType === 'error' ? (
            <CalendarX className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <p className="text-xs font-bold leading-snug">{toastMessage}</p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* CUERPO DEL CALENDARIO */}
      <div className="flex-1 flex flex-col min-h-0 bg-[#0B1120]">
        {/* VISTA 1: MES */}
        {scale === 'mes' && (
          <div className="flex-1 flex flex-col min-h-0 w-full">
            <div className="grid grid-cols-7 border-b border-[#1E2D4A] bg-[#111A2E] text-center font-bold text-xs text-slate-400 py-2.5">
              <div>Lun</div>
              <div>Mar</div>
              <div>Mié</div>
              <div>Jue</div>
              <div>Vie</div>
              <div className="text-slate-500">Sáb</div>
              <div className="text-slate-500">Dom</div>
            </div>

            <div className="flex-1 grid grid-cols-7 divide-x divide-y divide-[#1E2D4A] bg-[#0B1120] overflow-y-auto">
              {monthGridDays.map((cell) => {
                const dayEvents = eventsByDate[cell.dateStr] || [];
                const isHovered = dragOverDate === cell.dateStr;
                const citasCount = dayEvents.filter((e) => e.eventType === 'cita').length;
                const callsCount = dayEvents.filter((e) => e.eventType === 'rellamada').length;

                return (
                  <div
                    key={cell.dateStr}
                    onDragOver={(e) => handleDragOver(e, cell.dateStr)}
                    onDragLeave={(e) => handleDragLeave(e, cell.dateStr)}
                    onDrop={(e) => handleDrop(e, cell.dateStr)}
                    onClick={() => {
                      setCurrentDate(cell.dateObj);
                      setScale('dia');
                    }}
                    className={`min-h-[78px] sm:min-h-[120px] p-1.5 sm:p-2 transition-colors flex flex-col justify-start gap-1 cursor-pointer ${
                      isHovered
                        ? 'bg-sky-950/60 ring-2 ring-sky-400 ring-inset z-10'
                        : cell.isToday
                        ? 'bg-sky-500/10 ring-1 ring-inset ring-sky-400/50'
                        : cell.isCurrentMonth
                        ? 'bg-[#111A2E]'
                        : 'bg-[#080D1A] text-slate-600'
                    } hover:bg-[#1E2D4A]/50`}
                  >
                    <div className="flex items-center justify-between shrink-0">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          cell.isToday
                            ? 'bg-[#004CE6] text-white w-6 h-6 rounded-full flex items-center justify-center'
                            : cell.isCurrentMonth
                            ? 'text-slate-200'
                            : 'text-slate-600'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      {dayEvents.length > 0 && (
                        <span className="text-[11px] font-bold px-1.5 py-0.2 bg-[#0B1120] text-sky-300 rounded border border-[#1E2D4A] tabular-nums">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    {/* Resumen compacto en móviles (< sm) */}
                    {dayEvents.length > 0 && (
                      <div className="sm:hidden flex flex-col gap-0.5 mt-0.5">
                        {citasCount > 0 && (
                          <span className="text-[10px] font-bold px-1 py-0.5 rounded bg-sky-500/20 text-sky-300 truncate">
                            {citasCount} cita{citasCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {callsCount > 0 && (
                          <span className="text-[10px] font-bold px-1 py-0.5 rounded bg-amber-500/20 text-amber-300 truncate">
                            {callsCount} seg.
                          </span>
                        )}
                      </div>
                    )}

                    {/* Tarjetas completas en >= sm */}
                    <div className="hidden sm:block space-y-1 overflow-y-auto flex-1 w-full no-scrollbar">
                      {dayEvents.map((evt) => {
                        const isCita = evt.eventType === 'cita';
                        const isBeingDragged = draggedEvent?.id === evt.id;

                        return (
                          <div
                            key={evt.id}
                            draggable={canReschedule}
                            onDragStart={(e) => handleDragStart(e, evt)}
                            onDragEnd={handleDragEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEventModal(evt);
                            }}
                            className={`p-1.5 rounded-lg border text-xs leading-tight transition-all ${
                              canReschedule ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                            } ${isBeingDragged ? 'opacity-30 border-dashed border-sky-400' : ''} ${
                              isCita
                                ? 'bg-sky-950/70 border-sky-500/40 text-sky-100 hover:bg-sky-900/70'
                                : 'bg-amber-950/70 border-amber-500/40 text-amber-100 hover:bg-amber-900/70'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-bold mb-0.5">
                              <span className="flex items-center gap-1 tabular-nums">
                                {isCita ? (
                                  <CalendarIcon className="w-3 h-3 text-sky-400 shrink-0" />
                                ) : (
                                  <PhoneCall className="w-3 h-3 text-amber-400 shrink-0" />
                                )}
                                {isCita ? evt.timeStr : 'Seg.'}
                              </span>
                              <span className="text-[10px] opacity-80">
                                {isCita ? evt.tipoOperacion : 'Llamada'}
                              </span>
                            </div>
                            <div className="font-bold truncate text-white">{evt.clienteNombre}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VISTA 2: SEMANA */}
        {scale === 'semana' && (
          <div className="flex-1 flex flex-col min-h-0 w-full">
            {/* Móvil (< md): Agenda semanal vertical legible sin columnas aplastadas */}
            <div className="md:hidden divide-y divide-[#1E2D4A]">
              {weekDays.map((wd) => {
                const dayEvents = eventsByDate[wd.dateStr] || [];
                return (
                  <div
                    key={wd.dateStr}
                    className={`p-4 space-y-2.5 ${wd.isToday ? 'bg-sky-500/5' : 'bg-[#0B1120]'}`}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentDate(wd.date);
                          setScale('dia');
                        }}
                        className="flex items-center gap-2 text-left cursor-pointer"
                      >
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg tabular-nums ${
                            wd.isToday
                              ? 'bg-[#004CE6] text-white'
                              : 'bg-[#111A2E] text-slate-200 border border-[#1E2D4A]'
                          }`}
                        >
                          {wd.dayFull} {wd.dayNum}
                        </span>
                        {wd.isToday && (
                          <span className="text-xs font-bold text-sky-400">Hoy</span>
                        )}
                      </button>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {dayEvents.length === 0
                          ? 'Sin compromisos'
                          : `${dayEvents.length} compromiso${dayEvents.length > 1 ? 's' : ''}`}
                      </span>
                    </div>

                    {dayEvents.length > 0 && (
                      <div className="space-y-2">
                        {dayEvents.map((evt) => {
                          const isCita = evt.eventType === 'cita';
                          return (
                            <button
                              key={evt.id}
                              type="button"
                              onClick={() => openEventModal(evt)}
                              className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                                isCita
                                  ? 'bg-sky-950/50 border-sky-500/40 text-sky-100'
                                  : 'bg-amber-950/50 border-amber-500/40 text-amber-100'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  {isCita ? (
                                    <CalendarIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                  ) : (
                                    <PhoneCall className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  )}
                                  <span className="tabular-nums">
                                    {isCita ? `Cita · ${evt.timeStr}` : 'Seguimiento telefónico'}
                                  </span>
                                </div>
                                <p className="text-sm font-bold text-white truncate mt-0.5">
                                  {evt.clienteNombre}
                                </p>
                                <p className="text-xs text-slate-300 truncate">
                                  {evt.distritoPropiedad || evt.direccionPropiedad} · {evt.asistenteNombre}
                                </p>
                              </div>
                              <Eye className="w-4 h-4 text-sky-400 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Escritorio (>= md): 7 columnas */}
            <div className="hidden md:flex flex-1 flex-col min-h-0 overflow-hidden">
              <div className="grid grid-cols-7 border-b border-[#1E2D4A] bg-[#111A2E] text-center py-3">
                {weekDays.map((wd) => (
                  <div key={wd.dateStr} className="flex flex-col items-center">
                    <span className="text-xs font-bold text-slate-400">{wd.dayName}</span>
                    <span
                      className={`text-base font-bold tabular-nums mt-1 ${
                        wd.isToday
                          ? 'bg-[#004CE6] text-white w-8 h-8 rounded-full flex items-center justify-center'
                          : 'text-white'
                      }`}
                    >
                      {wd.dayNum}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex-1 grid grid-cols-7 divide-x divide-[#1E2D4A] bg-[#0B1120] overflow-y-auto">
                {weekDays.map((wd) => {
                  const dayEvents = eventsByDate[wd.dateStr] || [];
                  const isHovered = dragOverDate === wd.dateStr;

                  return (
                    <div
                      key={wd.dateStr}
                      onDragOver={(e) => handleDragOver(e, wd.dateStr)}
                      onDragLeave={(e) => handleDragLeave(e, wd.dateStr)}
                      onDrop={(e) => handleDrop(e, wd.dateStr)}
                      className={`p-2.5 flex flex-col gap-2 min-h-[460px] transition-colors ${
                        isHovered
                          ? 'bg-sky-950/60 ring-2 ring-sky-400 ring-inset z-10'
                          : wd.isToday
                          ? 'bg-sky-500/5'
                          : 'bg-[#111A2E]/40'
                      }`}
                    >
                      {dayEvents.length === 0 ? (
                        <div className="text-center py-10 text-xs text-slate-500">
                          {isHovered ? 'Soltar aquí' : 'Sin compromisos'}
                        </div>
                      ) : (
                        dayEvents.map((evt) => {
                          const isCita = evt.eventType === 'cita';
                          const isBeingDragged = draggedEvent?.id === evt.id;

                          return (
                            <div
                              key={evt.id}
                              draggable={canReschedule}
                              onDragStart={(e) => handleDragStart(e, evt)}
                              onDragEnd={handleDragEnd}
                              onClick={() => openEventModal(evt)}
                              className={`p-2.5 rounded-xl border text-xs transition-all ${
                                canReschedule
                                  ? 'cursor-grab active:cursor-grabbing'
                                  : 'cursor-pointer'
                              } ${isBeingDragged ? 'opacity-30 border-dashed border-sky-400' : ''} ${
                                isCita
                                  ? 'bg-sky-950/75 border-sky-500/40 text-sky-100 hover:bg-sky-900/75'
                                  : 'bg-amber-950/75 border-amber-500/40 text-amber-100 hover:bg-amber-900/75'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold mb-1">
                                <span className="flex items-center gap-1 text-xs tabular-nums">
                                  {isCita ? (
                                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
                                  )}
                                  {isCita ? evt.timeStr : 'Seg.'}
                                </span>
                                <span className="text-[10px] opacity-80">{evt.tipoOperacion}</span>
                              </div>

                              <div className="font-bold text-white text-xs truncate">
                                {evt.clienteNombre}
                              </div>

                              <div className="text-[11px] text-slate-300 flex items-center gap-1 mt-1 truncate">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">
                                  {evt.distritoPropiedad || evt.direccionPropiedad}
                                </span>
                              </div>

                              <div className="text-[11px] text-slate-400 mt-2 pt-1.5 border-t border-[#1E2D4A] flex justify-between items-center">
                                <span className="truncate">{evt.asistenteNombre.split(' ')[0]}</span>
                                <span className="text-sky-300 font-bold">Detalle</span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* VISTA 3: DÍA */}
        {scale === 'dia' && (
          <div className="flex-1 flex flex-col min-h-0 w-full overflow-y-auto p-4 sm:p-6 bg-[#0B1120]">
            <div className="max-w-4xl mx-auto w-full space-y-4">
              <div className="bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white tabular-nums">
                      Agenda del {formatToDDMMYYYY(toYYYYMMDD(currentDate))}
                    </h3>
                    {toYYYYMMDD(currentDate) === todayStr && (
                      <span className="px-2 py-0.5 bg-[#004CE6] text-white text-xs font-bold rounded">
                        Hoy
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {eventsByDate[toYYYYMMDD(currentDate)]?.length || 0} compromiso(s) programado(s)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setScale('mes')}
                  className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Ver calendario mensual
                </button>
              </div>

              {(() => {
                const dateStr = toYYYYMMDD(currentDate);
                const dayEvents = eventsByDate[dateStr] || [];

                if (dayEvents.length === 0) {
                  return (
                    <div className="text-center py-14 px-4 bg-[#111A2E] rounded-2xl border border-[#1E2D4A] space-y-2">
                      <CalendarIcon className="w-10 h-10 text-slate-500 mx-auto" />
                      <p className="text-sm font-bold text-slate-200">
                        {hasFilters
                          ? 'No hay compromisos para este día con los filtros aplicados.'
                          : 'No hay citas ni seguimientos programados para esta fecha.'}
                      </p>
                      <p className="text-xs text-slate-400">
                        Puede navegar a otra fecha o cambiar a la vista semanal o mensual.
                      </p>
                      {hasFilters && (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#16223B] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Limpiar filtros
                        </button>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {dayEvents.map((evt) => {
                      const isCita = evt.eventType === 'cita';

                      return (
                        <div
                          key={evt.id}
                          onClick={() => openEventModal(evt)}
                          className={`p-4 rounded-2xl border transition-colors cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#111A2E] hover:border-sky-500/40 ${
                            isCita
                              ? 'border-l-4 border-l-sky-400 border-[#1E2D4A]'
                              : 'border-l-4 border-l-amber-400 border-[#1E2D4A]'
                          }`}
                        >
                          <div className="flex items-start gap-3.5">
                            <div
                              className={`p-3 rounded-xl text-white text-center shrink-0 tabular-nums ${
                                isCita ? 'bg-[#004CE6]' : 'bg-amber-600'
                              }`}
                            >
                              <span className="text-[11px] font-bold block">
                                {isCita ? 'Cita' : 'Seguimiento'}
                              </span>
                              <span className="text-sm font-bold block mt-0.5">
                                {isCita ? evt.timeStr : 'Llamar'}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="font-bold text-white text-sm">{evt.clienteNombre}</h4>
                                <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#16223B] text-slate-200 border border-[#2A3B5C]">
                                  {evt.tipoOperacion}
                                </span>
                              </div>

                              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                                <span className="flex items-center gap-1 tabular-nums text-slate-200">
                                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                                  {evt.clienteCelular || 'Sin teléfono'}
                                </span>

                                <span className="flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                  <strong className="text-white">{evt.direccionPropiedad}</strong>
                                  {evt.distritoPropiedad ? ` (${evt.distritoPropiedad})` : ''}
                                </span>
                              </div>

                              <p className="text-xs text-slate-400">
                                {evt.tipoPropiedad} · Responsable:{' '}
                                <strong className="text-slate-200">{evt.asistenteNombre}</strong>
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEventModal(evt);
                            }}
                            className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0 self-end sm:self-center flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5 text-sky-400" />
                            Ver detalle
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* VISTA 4: LISTA CRONOLÓGICA */}
        {scale === 'lista' && (
          <div className="flex-1 flex flex-col min-h-0 w-full overflow-y-auto p-4 sm:p-6 bg-[#0B1120]">
            <div className="max-w-5xl mx-auto w-full space-y-3">
              {allEvents.filter((e) => e.dateStr.startsWith(currentMonthStr)).length === 0 ? (
                <div className="text-center py-14 px-4 bg-[#111A2E] rounded-2xl border border-[#1E2D4A] space-y-2">
                  <CalendarIcon className="w-10 h-10 text-slate-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-200">
                    {hasFilters
                      ? 'No se encontraron compromisos en este mes con los filtros actuales.'
                      : 'No hay citas ni llamadas de seguimiento programadas para este mes.'}
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#16223B] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Limpiar filtros
                    </button>
                  )}
                </div>
              ) : (
                allEvents
                  .filter((e) => e.dateStr.startsWith(currentMonthStr))
                  .sort((a, b) => a.dateStr.localeCompare(b.dateStr))
                  .map((evt) => {
                    const isCita = evt.eventType === 'cita';
                    const isTodayItem = evt.dateStr === todayStr;

                    return (
                      <div
                        key={evt.id}
                        onClick={() => openEventModal(evt)}
                        className={`p-4 rounded-2xl border bg-[#111A2E] transition-colors cursor-pointer flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-[#1E2D4A] hover:border-sky-500/40 ${
                          isCita ? 'border-l-4 border-l-sky-400' : 'border-l-4 border-l-amber-400'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`px-3 py-2 rounded-xl text-center shrink-0 text-white tabular-nums ${
                              isCita ? 'bg-[#004CE6]' : 'bg-amber-600'
                            }`}
                          >
                            <span className="text-xs font-bold block">
                              {formatToDDMMYYYY(evt.dateStr)}
                            </span>
                            <span className="text-xs font-bold block mt-0.5">
                              {isCita ? evt.timeStr : 'Seguimiento'}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-bold text-white text-sm">{evt.clienteNombre}</h4>
                              <span
                                className={`px-2 py-0.5 rounded text-xs font-bold ${
                                  isCita
                                    ? 'bg-sky-950 text-sky-300 border border-sky-500/30'
                                    : 'bg-amber-950 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {isCita ? `Cita en campo` : 'Seguimiento'}
                              </span>
                              {isTodayItem && (
                                <span className="px-2 py-0.5 rounded text-xs font-bold bg-[#004CE6] text-white">
                                  Hoy
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                              <span className="flex items-center gap-1 tabular-nums text-slate-200">
                                <Phone className="w-3.5 h-3.5 text-slate-400" />
                                {evt.clienteCelular || 'Sin celular'}
                              </span>

                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                <strong className="text-white">{evt.direccionPropiedad}</strong>
                                {evt.distritoPropiedad ? ` (${evt.distritoPropiedad})` : ''}
                              </span>
                            </div>

                            <div className="text-xs text-slate-400">
                              {evt.tipoPropiedad} ·{' '}
                              <strong className="text-sky-400">{evt.tipoOperacion}</strong> ·
                              Responsable: <strong className="text-slate-200">{evt.asistenteNombre}</strong>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEventModal(evt);
                          }}
                          className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0 self-end md:self-center flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-400" />
                          Ver detalle
                        </button>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODAL DE DETALLE Y REPROGRAMACIÓN */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#111A2E] w-full max-w-md rounded-2xl shadow-2xl border border-[#1E2D4A] overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 bg-[#0B1120] text-white flex justify-between items-center shrink-0 border-b border-[#1E2D4A]">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl ${
                    selectedEvent.eventType === 'cita'
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}
                >
                  {selectedEvent.eventType === 'cita' ? (
                    <Clock className="w-5 h-5" />
                  ) : (
                    <PhoneCall className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {selectedEvent.eventType === 'cita'
                      ? 'Cita en campo programada'
                      : 'Llamada de seguimiento'}
                  </h3>
                  <p className="text-xs text-slate-400">Detalle y reprogramación rápida</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 hover:bg-[#1E2D4A] rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Cerrar detalle"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-sm text-slate-300">
              <div className="bg-[#0B1120] border border-[#1E2D4A] p-3.5 rounded-xl flex justify-between items-center">
                <div>
                  <span className="text-xs text-slate-400 block">Fecha agendada</span>
                  <span className="text-sm font-bold tabular-nums text-white block mt-0.5">
                    {formatToDDMMYYYY(selectedEvent.dateStr)}
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-400 block">Tipo / Hora</span>
                  <span className="text-sm font-bold tabular-nums text-sky-400 block mt-0.5">
                    {selectedEvent.eventType === 'cita' ? selectedEvent.timeStr : 'Seguimiento'}
                  </span>
                </div>
              </div>

              {/* Reprogramación directa (adaptado para móvil y escritorio) */}
              {canReschedule && (
                <div className="bg-[#0B1120] border border-[#1E2D4A] p-3.5 rounded-xl space-y-2.5">
                  <span className="text-xs font-bold text-white block">Reprogramar fecha</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={rescheduleDateInput}
                      onChange={(e) => setRescheduleDateInput(e.target.value)}
                      className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />
                    {selectedEvent.eventType === 'cita' && (
                      <input
                        type="time"
                        value={rescheduleTimeInput}
                        onChange={(e) => setRescheduleTimeInput(e.target.value)}
                        className="w-28 px-2.5 py-1.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                      />
                    )}
                    <button
                      type="button"
                      disabled={!rescheduleDateInput}
                      onClick={() => {
                        applyReschedule(selectedEvent, rescheduleDateInput, rescheduleTimeInput);
                        setSelectedEvent(null);
                      }}
                      className="px-3 py-1.5 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2 bg-[#0B1120]/70 p-3.5 rounded-xl border border-[#1E2D4A]">
                <span className="text-xs font-bold text-slate-400 block">Cliente contacto</span>
                <div className="flex justify-between items-center gap-2">
                  <div>
                    <span className="text-sm font-bold text-white block">
                      {selectedEvent.clienteNombre}
                    </span>
                    <span className="text-xs tabular-nums text-slate-300 block mt-0.5">
                      {selectedEvent.clienteCelular || 'Sin teléfono'}
                    </span>
                  </div>

                  {selectedEvent.clienteCelular && (
                    <a
                      href={`https://wa.me/51${selectedEvent.clienteCelular.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs transition-colors flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      WhatsApp
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="space-y-2 bg-[#0B1120]/70 p-3.5 rounded-xl border border-[#1E2D4A]">
                <span className="text-xs font-bold text-slate-400 block">Inmueble</span>
                <div className="space-y-1 text-xs">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-white block">
                        {selectedEvent.direccionPropiedad}
                      </span>
                      {selectedEvent.distritoPropiedad && (
                        <span className="text-xs text-slate-400 block">
                          Distrito:{' '}
                          <strong className="text-slate-200">{selectedEvent.distritoPropiedad}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#1E2D4A] flex justify-between items-center text-slate-300">
                    <span>
                      Tipo: <strong className="text-white">{selectedEvent.tipoPropiedad}</strong>
                    </span>
                    <span>
                      Operación: <strong className="text-sky-400">{selectedEvent.tipoOperacion}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0B1120]/70 p-3 rounded-xl border border-[#1E2D4A]">
                  <span className="text-xs font-bold text-slate-400 block mb-1">Responsable</span>
                  <span className="text-xs font-bold text-slate-200 block">
                    {selectedEvent.asistenteNombre}
                  </span>
                </div>

                <div className="bg-[#0B1120]/70 p-3 rounded-xl border border-[#1E2D4A]">
                  <span className="text-xs font-bold text-slate-400 block mb-1">Motivo / Notas</span>
                  <span className="text-xs text-slate-300 block">
                    {selectedEvent.notas || 'Sin observaciones'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#0B1120] border-t border-[#1E2D4A] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              {canRemoveFromCalendar ? (
                <button
                  type="button"
                  onClick={() => handleRemoveFromCalendar(selectedEvent)}
                  className="px-3.5 py-2 bg-amber-950/60 hover:bg-amber-900/80 text-amber-200 border border-amber-500/40 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Quita esta fecha del calendario conservando el prospecto en Registros"
                >
                  <CalendarX className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Quitar del calendario</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
