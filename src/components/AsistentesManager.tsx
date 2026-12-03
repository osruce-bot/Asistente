/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Edit,
  Trash2,
  CheckCircle2,
  CreditCard,
  Briefcase,
  Mail,
  Phone,
  AlertCircle,
  Info,
  Eye,
  EyeOff,
  UserCheck,
  X,
} from 'lucide-react';
import { Asistente, ConfigGeneral, Cita } from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY } from '../utils/date';
import { capitalizeWords, maskSensitiveNumber } from '../utils/string';

interface AsistentesManagerProps {
  asistentes: Asistente[];
  citas: Cita[];
  config: ConfigGeneral;
  onSaveAsistente: (asistente: Asistente) => void;
  onDeleteAsistente: (id: string) => void;
  isSyncing: boolean;
  userRole?: 'admin' | 'asistente' | null;
}

export default function AsistentesManager({
  asistentes,
  citas,
  config,
  onSaveAsistente,
  onDeleteAsistente,
  userRole = 'admin',
}: AsistentesManagerProps) {
  // Defensa adicional de acceso
  if (userRole !== 'admin') {
    return (
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-8 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Acceso restringido</h3>
        <p className="text-sm text-slate-400">
          El módulo de Recursos Humanos está disponible únicamente para el perfil Administrador.
        </p>
      </div>
    );
  }

  // Estados del formulario
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [dni, setDni] = useState('');
  const [celular, setCelular] = useState('');
  const [correo, setCorreo] = useState('');
  const [banco, setBanco] = useState('BCP');
  const [tipoCuenta, setTipoCuenta] = useState('Ahorros Sueldo');
  const [numeroCuenta, setNumeroCuenta] = useState('');
  const [cci, setCci] = useState('');
  const [fechaIngreso, setFechaIngreso] = useState('');
  const [cargo, setCargo] = useState('Asistente de Captaciones');
  const [sueldoBasico, setSueldoBasico] = useState<number>(config.rmvVigente);
  const [activo, setActivo] = useState(true);

  // Filtros y consulta de datos bancarios
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'ACTIVOS' | 'INACTIVOS'>('TODOS');
  const [revealedBankIds, setRevealedBankIds] = useState<Record<string, boolean>>({});
  const [detailAsistente, setDetailAsistente] = useState<Asistente | null>(null);

  // Mensajes y confirmaciones
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!editingId) {
      setSueldoBasico(config.rmvVigente);
    }
  }, [config.rmvVigente, editingId]);

  const resetForm = () => {
    setEditingId(null);
    setNombreCompleto('');
    setDni('');
    setCelular('');
    setCorreo('');
    setBanco('BCP');
    setTipoCuenta('Ahorros Sueldo');
    setNumeroCuenta('');
    setCci('');
    setFechaIngreso('');
    setCargo('Asistente de Captaciones');
    setSueldoBasico(config.rmvVigente);
    setActivo(true);
    setErrorMsg('');
  };

  const handleNewCollaborator = () => {
    resetForm();
    setSuccessMsg('');
    const formElement = document.getElementById('asistente_form_container');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTimeout(() => {
      const input = document.getElementById('input_nombre');
      input?.focus();
    }, 200);
  };

  const handleEdit = (as: Asistente) => {
    if (!as) return;
    setEditingId(as.id);
    setNombreCompleto(as.nombreCompleto || '');
    setDni(as.dni || '');
    setCelular(as.celular || '');
    setCorreo(as.correo || '');
    setBanco(as.banco || 'BCP');
    setTipoCuenta(as.tipoCuenta || 'Ahorros Sueldo');
    setNumeroCuenta(as.numeroCuenta || '');
    setCci(as.cci || '');
    setFechaIngreso(as.fechaIngreso || '');
    setCargo(as.cargo || 'Asistente de Captaciones');
    setSueldoBasico(as.sueldoBasico ?? (config?.rmvVigente || 1130));
    setActivo(as.activo ?? true);
    setErrorMsg('');
    setSuccessMsg('');
    const formElement = document.getElementById('asistente_form_container');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!nombreCompleto.trim()) {
      setErrorMsg('Ingrese el nombre completo del colaborador.');
      return;
    }
    if (!dni.trim() || dni.length < 8) {
      setErrorMsg('Ingrese un DNI válido de 8 dígitos.');
      return;
    }
    if (!celular.trim()) {
      setErrorMsg('Ingrese el número de celular del colaborador.');
      return;
    }
    if (!numeroCuenta.trim()) {
      setErrorMsg('Ingrese el número de cuenta bancaria para abonos.');
      return;
    }

    const existingAs = editingId ? asistentes.find((as) => as.id === editingId) : null;
    const compiledAsistente: Asistente = {
      id: editingId || `as-${Date.now().toString(36)}`,
      nombreCompleto: nombreCompleto.trim(),
      dni: dni.trim(),
      celular: celular.trim(),
      correo: correo.trim(),
      banco,
      tipoCuenta: tipoCuenta.trim() || 'Ahorros',
      numeroCuenta: numeroCuenta.trim(),
      cci: cci.trim(),
      fechaIngreso: fechaIngreso || new Date().toISOString().split('T')[0],
      cargo: cargo.trim() || 'Asistente de Captaciones',
      sueldoBasico: Number(sueldoBasico),
      activo,
      llamadasMensuales: existingAs?.llamadasMensuales || {},
    };

    onSaveAsistente(compiledAsistente);
    setSuccessMsg(
      editingId
        ? 'Datos del colaborador actualizados correctamente.'
        : 'Nuevo colaborador registrado con éxito.'
    );
    resetForm();

    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleDelete = (id: string) => {
    onDeleteAsistente(id);
    setDeleteConfirmId(null);
    setSuccessMsg('Colaborador eliminado correctamente.');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const toggleRevealBank = (id: string) => {
    setRevealedBankIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredAsistentes = (asistentes || []).filter((as) => {
    if (!as) return false;
    if (statusFilter === 'ACTIVOS' && !as.activo) return false;
    if (statusFilter === 'INACTIVOS' && as.activo) return false;
    const q = (searchTerm || '').trim().toLowerCase();
    return (
      !q ||
      (as.nombreCompleto || '').toLowerCase().includes(q) ||
      (as.dni || '').includes(q) ||
      (as.cargo || '').toLowerCase().includes(q) ||
      (as.banco || '').toLowerCase().includes(q)
    );
  });

  const totalActivos = asistentes.filter((a) => a.activo).length;
  const totalInactivos = asistentes.length - totalActivos;

  return (
    <div className="space-y-6 animate-fade-in" id="asistentes_manager_root">
      {/* Cabecera del módulo con botón destacado Nuevo colaborador */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-sky-400" />
            Recursos Humanos y Colaboradores
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Gestión de datos personales, información laboral y cuentas bancarias del equipo de captación.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewCollaborator}
          className="px-4 py-2.5 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-xl font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 shrink-0"
          id="btn_nuevo_colaborador"
        >
          <UserPlus className="w-4 h-4" />
          Nuevo colaborador
        </button>
      </div>

      {/* Alertas */}
      {errorMsg && (
        <div
          className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start gap-2.5 text-rose-200 animate-fade-in"
          id="error_alert_hr"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
          <div className="text-xs sm:text-sm">{errorMsg}</div>
        </div>
      )}

      {successMsg && (
        <div
          className="p-4 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-emerald-200 animate-fade-in"
          id="success_alert_hr"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          <div className="text-xs sm:text-sm">{successMsg}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna izquierda: Formulario organizado por secciones */}
        <div className="lg:col-span-5">
          <div
            className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden"
            id="asistente_form_container"
          >
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex justify-between items-center">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-400" />
                {editingId ? 'Editar colaborador' : 'Nuevo colaborador'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 font-bold px-3 py-1 rounded-lg border border-[#2A3B5C] cursor-pointer"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-6">
              {/* Sección A: Datos personales */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-2">
                  <UserCheck className="w-4 h-4 text-sky-400" />
                  <h4 className="text-xs font-bold text-sky-300">Datos personales</h4>
                </div>

                <div>
                  <label
                    htmlFor="input_nombre"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    id="input_nombre"
                    placeholder="Ej. Kenia Olivera"
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(capitalizeWords(e.target.value))}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="input_dni"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      DNI (8 dígitos) *
                    </label>
                    <input
                      type="text"
                      id="input_dni"
                      maxLength={8}
                      placeholder="45678912"
                      value={dni}
                      onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="input_celular"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Celular *
                    </label>
                    <input
                      type="tel"
                      id="input_celular"
                      placeholder="987654321"
                      value={celular}
                      onChange={(e) => setCelular(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="input_correo"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Correo electrónico (opcional)
                  </label>
                  <input
                    type="email"
                    id="input_correo"
                    placeholder="colaborador@remaxpower.pe"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                </div>
              </div>

              {/* Sección B: Información laboral */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-bold text-emerald-300">Información laboral</h4>
                </div>

                <div>
                  <label
                    htmlFor="input_cargo"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Cargo o rol
                  </label>
                  <input
                    type="text"
                    id="input_cargo"
                    placeholder="Ej. Asistente de Captaciones"
                    value={cargo}
                    onChange={(e) => setCargo(capitalizeWords(e.target.value))}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="input_sueldo"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Sueldo base mensual (S/)
                    </label>
                    <input
                      type="number"
                      id="input_sueldo"
                      min={0}
                      step="any"
                      value={sueldoBasico || ''}
                      onChange={(e) =>
                        setSueldoBasico(e.target.value === '' ? 0 : Number(e.target.value))
                      }
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-sky-400 font-bold tabular-nums"
                    />
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      RMV vigente: {formatPEN(config.rmvVigente)} · Prorrateo automático por ingreso y variación RMV
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="input_fecha_ingreso"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Fecha de ingreso
                    </label>
                    <input
                      type="date"
                      id="input_fecha_ingreso"
                      value={fechaIngreso}
                      onChange={(e) => setFechaIngreso(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">Estado laboral</span>
                    <span className="text-xs text-slate-400">
                      Solo colaboradores activos aparecen para nuevas asignaciones
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivo(!activo)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors border shrink-0 ${
                      activo
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {activo ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              </div>

              {/* Sección C: Información bancaria */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-2">
                  <CreditCard className="w-4 h-4 text-amber-400" />
                  <h4 className="text-xs font-bold text-amber-300">Información bancaria</h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="select_banco"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Banco
                    </label>
                    <select
                      id="select_banco"
                      value={banco}
                      onChange={(e) => setBanco(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    >
                      <option value="BCP">BCP</option>
                      <option value="Interbank">Interbank</option>
                      <option value="BBVA">BBVA</option>
                      <option value="Scotiabank">Scotiabank</option>
                      <option value="Banco de la Nación">Banco de la Nación</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="input_tipo_cuenta"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Tipo de cuenta
                    </label>
                    <input
                      type="text"
                      id="input_tipo_cuenta"
                      placeholder="Ahorros Sueldo"
                      value={tipoCuenta}
                      onChange={(e) => setTipoCuenta(capitalizeWords(e.target.value))}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="input_cuenta"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Número de cuenta *
                  </label>
                  <input
                    type="text"
                    id="input_cuenta"
                    placeholder="191-xxxxxx-x-xx"
                    value={numeroCuenta}
                    onChange={(e) => setNumeroCuenta(e.target.value)}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="input_cci"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    CCI (interbancario)
                  </label>
                  <input
                    type="text"
                    id="input_cci"
                    placeholder="002-xxxxxxxxxxxxxx"
                    value={cci}
                    onChange={(e) => setCci(e.target.value)}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 bg-[#004CE6] hover:bg-[#003EC2] text-white py-2.5 px-4 rounded-xl font-bold text-sm transition-colors cursor-pointer"
                id="submit_asistente_btn"
              >
                <Users className="w-4 h-4" />
                {editingId ? 'Guardar cambios' : 'Registrar colaborador'}
              </button>
            </form>
          </div>
        </div>

        {/* Columna derecha: Listado de colaboradores */}
        <div className="lg:col-span-7 space-y-4">
          {/* Buscador y filtros */}
          <div className="bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] space-y-3" id="search_panel_hr">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Buscar por nombre, DNI, cargo o banco..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-3 py-2 w-full text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 placeholder-slate-400 text-white"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#0B1120] rounded-lg border border-[#1E2D4A] shrink-0">
                {(['TODOS', 'ACTIVOS', 'INACTIVOS'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#004CE6] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st === 'TODOS' ? 'Todos' : st === 'ACTIVOS' ? 'Activos' : 'Inactivos'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 tabular-nums">
              <span>
                Total: <strong className="text-white">{asistentes.length}</strong>
              </span>
              <span>·</span>
              <span>
                Activos: <strong className="text-emerald-400">{totalActivos}</strong>
              </span>
              <span>·</span>
              <span>
                Inactivos: <strong className="text-slate-300">{totalInactivos}</strong>
              </span>
            </div>
          </div>

          {/* Tabla (escritorio) y tarjetas (móvil) */}
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden" id="asistentes_table_wrapper">
            {filteredAsistentes.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Info className="w-8 h-8 text-slate-500 mx-auto" />
                <h4 className="text-sm font-bold text-slate-200">
                  No se encontraron colaboradores
                </h4>
                <p className="text-xs text-slate-400">
                  {searchTerm || statusFilter !== 'TODOS'
                    ? 'Ajuste los filtros de búsqueda o estado para ver resultados.'
                    : 'Utilice el botón «Nuevo colaborador» para registrar al primer integrante.'}
                </p>
              </div>
            ) : (
              <>
                {/* Vista escritorio */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 text-xs font-bold">
                        <th className="py-3.5 px-4">Colaborador</th>
                        <th className="py-3.5 px-4">Contacto</th>
                        <th className="py-3.5 px-4">Información bancaria</th>
                        <th className="py-3.5 px-4">Sueldo base</th>
                        <th className="py-3.5 px-4">Estado</th>
                        <th className="py-3.5 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D4A] text-sm text-slate-200">
                      {filteredAsistentes.map((as) => {
                        const isBankRevealed = !!revealedBankIds[as.id];
                        return (
                          <tr
                            key={as.id}
                            className={`transition-colors ${
                              as.activo ? 'hover:bg-[#16223B]' : 'bg-[#0B1120]/40 opacity-75'
                            }`}
                            id={`colab_row_${as.id}`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-white">{as.nombreCompleto}</div>
                              <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                                DNI: {as.dni} · {as.cargo}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 text-xs tabular-nums">
                              <div className="flex items-center gap-1.5 text-slate-200">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{as.celular}</span>
                              </div>
                              {as.correo && (
                                <div className="flex items-center gap-1.5 text-slate-400 mt-1">
                                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate max-w-[140px]">{as.correo}</span>
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-xs tabular-nums">
                              <div className="font-bold text-white">
                                {as.banco} ({as.tipoCuenta})
                              </div>
                              <div className="text-slate-300 mt-0.5">
                                Cta:{' '}
                                {isBankRevealed
                                  ? as.numeroCuenta
                                  : maskSensitiveNumber(as.numeroCuenta)}
                              </div>
                              {as.cci && (
                                <div className="text-slate-400">
                                  CCI: {isBankRevealed ? as.cci : maskSensitiveNumber(as.cci)}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleRevealBank(as.id)}
                                className="mt-1 text-xs text-sky-400 hover:text-sky-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {isBankRevealed ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    Ocultar datos
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    Consultar completo
                                  </>
                                )}
                              </button>
                            </td>

                            <td className="py-3.5 px-4 font-bold text-sky-400 tabular-nums whitespace-nowrap">
                              {formatPEN(as.sueldoBasico)}
                            </td>

                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${
                                  as.activo
                                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                    : 'bg-slate-800 text-slate-400 border-slate-700'
                                }`}
                              >
                                {as.activo ? 'Activo' : 'Inactivo'}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDetailAsistente(as)}
                                  className="p-2 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                                  title="Consultar ficha completa"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEdit(as)}
                                  className="p-2 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-400 rounded-lg transition-colors cursor-pointer"
                                  title="Editar colaborador"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>

                                {deleteConfirmId === as.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(as.id)}
                                      className="px-2 py-1 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-lg cursor-pointer"
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmId(null)}
                                      className="px-2 py-1 text-xs font-bold bg-[#16223B] text-slate-300 rounded-lg cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(as.id)}
                                    className="p-2 bg-[#0B1120] hover:bg-rose-950/50 border border-[#2A3B5C] hover:border-rose-500/40 text-slate-400 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                                    title="Eliminar colaborador"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Vista móvil */}
                <div className="md:hidden divide-y divide-[#1E2D4A]">
                  {filteredAsistentes.map((as) => {
                    const isBankRevealed = !!revealedBankIds[as.id];
                    return (
                      <div
                        key={as.id}
                        className={`p-4 space-y-3 ${as.activo ? '' : 'opacity-75 bg-[#0B1120]/40'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-white">{as.nombreCompleto}</h4>
                            <p className="text-xs text-slate-400 tabular-nums">
                              DNI: {as.dni} · {as.cargo}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-bold border shrink-0 ${
                              as.activo
                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            {as.activo ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-[#0B1120] p-3 rounded-xl border border-[#1E2D4A] tabular-nums">
                          <div>
                            <span className="text-slate-400 block">Celular</span>
                            <span className="text-slate-200 font-bold">{as.celular}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Sueldo base</span>
                            <span className="text-sky-400 font-bold">{formatPEN(as.sueldoBasico)}</span>
                          </div>
                          <div className="col-span-2 pt-1 border-t border-[#1E2D4A]">
                            <span className="text-slate-400 block">
                              {as.banco} ({as.tipoCuenta})
                            </span>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <span className="text-slate-200">
                                {isBankRevealed
                                  ? as.numeroCuenta
                                  : maskSensitiveNumber(as.numeroCuenta)}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleRevealBank(as.id)}
                                className="text-sky-400 font-bold text-xs cursor-pointer"
                              >
                                {isBankRevealed ? 'Ocultar' : 'Ver cuenta'}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailAsistente(as)}
                            className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Consultar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEdit(as)}
                            className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-sky-400 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Editar
                          </button>
                          {deleteConfirmId === as.id ? (
                            <button
                              type="button"
                              onClick={() => handleDelete(as.id)}
                              className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Confirmar eliminar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(as.id)}
                              className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-rose-400 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Nota operativa */}
          <div className="p-4 bg-[#111A2E] border border-[#1E2D4A] rounded-2xl flex gap-3 text-xs text-slate-300">
            <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Política de compensación vigente</p>
              <p className="mt-1 text-slate-400 leading-relaxed tabular-nums">
                El esquema permanente contempla el sueldo fijo mensual equivalente a la RMV vigente ({formatPEN(config.rmvVigente)}) más bonos variables por cada cierre de venta o alquiler concretado a partir de citas agendadas.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Visor completo de colaborador para Administrador */}
      {detailAsistente && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Ficha completa del colaborador</h3>
              <button
                type="button"
                onClick={() => setDetailAsistente(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Cerrar ficha"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-300 tabular-nums">
              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5">
                <p className="font-bold text-sky-300 mb-1">Datos personales</p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nombre:</span>
                  <strong className="text-white">{detailAsistente.nombreCompleto}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">DNI:</span>
                  <strong className="text-white">{detailAsistente.dni}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Celular:</span>
                  <strong className="text-white">{detailAsistente.celular}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Correo:</span>
                  <strong className="text-white">{detailAsistente.correo || 'No registrado'}</strong>
                </div>
              </div>

              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5">
                <p className="font-bold text-emerald-300 mb-1">Información laboral</p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cargo:</span>
                  <strong className="text-white">{detailAsistente.cargo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Fecha de ingreso:</span>
                  <strong className="text-white">{formatToDDMMYYYY(detailAsistente.fechaIngreso)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Sueldo base:</span>
                  <strong className="text-sky-400">{formatPEN(detailAsistente.sueldoBasico)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Estado:</span>
                  <strong className={detailAsistente.activo ? 'text-emerald-400' : 'text-slate-400'}>
                    {detailAsistente.activo ? 'Activo' : 'Inactivo'}
                  </strong>
                </div>
              </div>

              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5">
                <p className="font-bold text-amber-300 mb-1">Información bancaria completa</p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Banco / Tipo:</span>
                  <strong className="text-white">
                    {detailAsistente.banco} ({detailAsistente.tipoCuenta})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Número de cuenta:</span>
                  <strong className="text-white">{detailAsistente.numeroCuenta}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">CCI:</span>
                  <strong className="text-white">{detailAsistente.cci || 'No registrado'}</strong>
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[#0B1120] border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailAsistente;
                  setDetailAsistente(null);
                  handleEdit(target);
                }}
                className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-400 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
              >
                Editar colaborador
              </button>
              <button
                type="button"
                onClick={() => setDetailAsistente(null)}
                className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer"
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
