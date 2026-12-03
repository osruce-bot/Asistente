/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Settings,
  Coins,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Info,
  Sliders,
  Trash2,
  Plus,
  Users,
  ShieldAlert,
  ShieldCheck,
  Eye,
  EyeOff,
  Calendar,
  Building2,
} from 'lucide-react';
import {
  ConfigGeneral,
  AccesoUsuario,
  RmvHistoryEntry,
  PermisosAsistente,
  DEFAULT_PERMISOS_ASISTENTE,
} from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { capitalizeWords } from '../utils/string';
import { getActiveRmvForDate, getEffectiveRmvHistory } from '../utils/payroll';

interface ConfigManagerProps {
  config: ConfigGeneral;
  onSaveConfig: (newConfig: ConfigGeneral) => void;
  isSyncing: boolean;
  userRole?: 'admin' | 'asistente' | null;
}

export default function ConfigManager({
  config,
  onSaveConfig,
  userRole = 'admin',
}: ConfigManagerProps) {
  if (userRole !== 'admin') {
    return (
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Acceso restringido</h3>
        <p className="text-sm text-slate-400">
          El módulo de Configuración está disponible exclusivamente para el perfil Administrador.
        </p>
      </div>
    );
  }

  const todayStr = getLocalDateString();

  // Sección 1: Historial RMV
  const [historialRmv, setHistorialRmv] = useState<RmvHistoryEntry[]>(() =>
    getEffectiveRmvHistory(config)
  );
  const [newRmvMonto, setNewRmvMonto] = useState<string>('');
  const [newRmvFecha, setNewRmvFecha] = useState<string>(todayStr);
  const [newRmvObs, setNewRmvObs] = useState<string>('');
  const [rmvError, setRmvError] = useState<string>('');

  // Sección 2: Bonos
  const [bonoVenta, setBonoVenta] = useState(config.bonoVentaPredeterminado);
  const [bonoAlquiler, setBonoAlquiler] = useState(config.bonoAlquilerPredeterminado);

  // Sección 3: Usuarios y perfiles
  const [accesos, setAccesos] = useState<AccesoUsuario[]>(() => {
    return (
      config.accesosPermitidos || [
        {
          id: 'acc-1',
          nombre: 'Oscar Russo',
          usuario: 'oscar',
          rol: 'admin',
          clave: config.claveAdmin || 'admin123',
        },
        {
          id: 'acc-2',
          nombre: 'Asistente Principal',
          usuario: 'asistente',
          rol: 'asistente',
          clave: config.claveAsistente || 'asistente123',
        },
      ]
    );
  });
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoUsuario, setNuevoUsuario] = useState('');
  const [nuevoRol, setNuevoRol] = useState<'admin' | 'asistente'>('asistente');
  const [nuevaClave, setNuevaClave] = useState('');
  const [showNewClave, setShowNewClave] = useState(false);
  const [revealedIds, setRevealedIds] = useState<{ [id: string]: boolean }>({});
  const [errorAcceso, setErrorAcceso] = useState('');

  // Sección 4: Permisos operativos de Asistente
  const [permisosAsistente, setPermisosAsistente] = useState<PermisosAsistente>(() => ({
    ...DEFAULT_PERMISOS_ASISTENTE,
    ...(config.permisosAsistente || {}),
  }));

  // Sección 5: Datos generales de empresa
  const [nombreEmpresa, setNombreEmpresa] = useState(
    config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'
  );
  const [rucEmpresa, setRucEmpresa] = useState(config.rucEmpresa || '10077932823');

  // Confirmación antes de guardar y mensajes
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setHistorialRmv(getEffectiveRmvHistory(config));
    setBonoVenta(config.bonoVentaPredeterminado);
    setBonoAlquiler(config.bonoAlquilerPredeterminado);
    if (config.accesosPermitidos) {
      setAccesos(config.accesosPermitidos);
    }
    setPermisosAsistente({
      ...DEFAULT_PERMISOS_ASISTENTE,
      ...(config.permisosAsistente || {}),
    });
    setNombreEmpresa(config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo');
    setRucEmpresa(config.rucEmpresa || '10077932823');
  }, [config]);

  const sortedHistory = useMemo(
    () =>
      [...historialRmv].sort((a, b) => {
        const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
        if (cmp !== 0) return cmp;
        return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
      }),
    [historialRmv]
  );

  const currentEffectiveRmv = useMemo(
    () => getActiveRmvForDate(sortedHistory, todayStr, config.rmvVigente),
    [sortedHistory, todayStr, config.rmvVigente]
  );

  const handleAddRmvEntry = () => {
    setRmvError('');
    const montoNum = parseFloat(newRmvMonto);
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setRmvError('Ingrese un monto de RMV válido mayor a cero.');
      return;
    }
    if (!newRmvFecha) {
      setRmvError('Seleccione la fecha de inicio de vigencia.');
      return;
    }

    const entry: RmvHistoryEntry = {
      id: `rmv-${Date.now()}`,
      monto: Math.round(montoNum * 100) / 100,
      fechaVigencia: newRmvFecha,
      observacion: newRmvObs.trim() || 'Actualización de RMV',
      fechaRegistro: new Date().toISOString(),
    };

    const nextHistory = [...sortedHistory, entry];
    setHistorialRmv(nextHistory);
    setNewRmvMonto('');
    setNewRmvObs('');
  };

  const handleAddAcceso = () => {
    setErrorAcceso('');
    if (!nuevoNombre.trim() || !nuevoUsuario.trim() || !nuevaClave.trim()) {
      setErrorAcceso('Complete nombre, usuario y contraseña para habilitar el acceso.');
      return;
    }

    const usuarioLower = nuevoUsuario.trim().toLowerCase();
    if (accesos.some((acc) => acc.usuario.toLowerCase() === usuarioLower)) {
      setErrorAcceso('Ese nombre de usuario ya existe en el sistema.');
      return;
    }

    const nuevoAcceso: AccesoUsuario = {
      id: 'acc-' + Date.now(),
      nombre: nuevoNombre.trim(),
      usuario: usuarioLower,
      rol: nuevoRol,
      clave: nuevaClave.trim(),
    };

    setAccesos([...accesos, nuevoAcceso]);
    setNuevoNombre('');
    setNuevoUsuario('');
    setNuevoRol('asistente');
    setNuevaClave('');
  };

  const handleDeleteAcceso = (id: string) => {
    const target = accesos.find((a) => a.id === id);
    if (!target) return;

    if (target.usuario === 'oscar') {
      setErrorAcceso('Por seguridad, el usuario principal "oscar" no puede eliminarse.');
      return;
    }

    const adminsCount = accesos.filter((a) => a.rol === 'admin').length;
    if (target.rol === 'admin' && adminsCount <= 1) {
      setErrorAcceso('Debe existir al menos un usuario con perfil Administrador.');
      return;
    }

    setAccesos(accesos.filter((a) => a.id !== id));
  };

  const handlePasswordChange = (id: string, newPassword: string) => {
    setAccesos((prev) =>
      prev.map((acc) => (acc.id === id ? { ...acc, clave: newPassword } : acc))
    );
  };

  const handleSaveConfirmed = () => {
    const oscarProfile = accesos.find((a) => a.usuario === 'oscar');
    const assistantProfile = accesos.find((a) => a.rol === 'asistente');
    const finalClaveAdmin = oscarProfile ? oscarProfile.clave : config.claveAdmin || 'admin123';
    const finalClaveAsistente = assistantProfile
      ? assistantProfile.clave
      : config.claveAsistente || 'asistente123';

    onSaveConfig({
      rmvVigente: currentEffectiveRmv,
      bonoVentaPredeterminado: Number(bonoVenta),
      bonoAlquilerPredeterminado: Number(bonoAlquiler),
      claveAdmin: finalClaveAdmin,
      claveAsistente: finalClaveAsistente,
      accesosPermitidos: accesos,
      historialRmv: sortedHistory,
      permisosAsistente,
      nombreEmpresa: nombreEmpresa.trim() || 'Oscar Russo · RE/MAX Power Expo',
      rucEmpresa: rucEmpresa.trim() || '10077932823',
    });

    setConfirmSaveOpen(false);
    setSuccessMsg('Configuración guardada y sincronizada correctamente.');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const resetToPeruDefaults = () => {
    const defaultHistory: RmvHistoryEntry[] = sortedHistory.some((h) => h.monto === 1130 && h.fechaVigencia === todayStr)
      ? sortedHistory
      : [
          ...sortedHistory,
          {
            id: `rmv-${Date.now()}`,
            monto: 1130,
            fechaVigencia: todayStr,
            observacion: 'RMV de ley Perú (restauración)',
            fechaRegistro: new Date().toISOString(),
          },
        ];

    setHistorialRmv(defaultHistory);
    setBonoVenta(150);
    setBonoAlquiler(80);
    setPermisosAsistente(DEFAULT_PERMISOS_ASISTENTE);

    onSaveConfig({
      ...config,
      rmvVigente: 1130,
      bonoVentaPredeterminado: 150,
      bonoAlquilerPredeterminado: 80,
      historialRmv: defaultHistory,
      permisosAsistente: DEFAULT_PERMISOS_ASISTENTE,
      nombreEmpresa: nombreEmpresa.trim() || 'Oscar Russo · RE/MAX Power Expo',
      rucEmpresa: rucEmpresa.trim() || '10077932823',
      accesosPermitidos: accesos,
    });

    setSuccessMsg('Valores estándar de ley restaurados conservando el historial previo.');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  return (
    <div className="w-full space-y-6 animate-fade-in" id="config_manager_root">
      {successMsg && (
        <div
          className="p-4 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-emerald-200 animate-fade-in"
          id="config_success"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          <div className="text-sm font-bold">{successMsg}</div>
        </div>
      )}

      {/* Cabecera */}
      <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-sky-400" />
            Configuración del sistema
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Administración de historial salarial (RMV), bonos por cierre, usuarios, permisos y datos corporativos.
          </p>
        </div>

        <button
          type="button"
          onClick={resetToPeruDefaults}
          className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
          Restaurar valores de ley
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirmSaveOpen(true);
        }}
        className="space-y-6"
      >
        {/* SECCIÓN 1: Historial de remuneraciones y fechas de vigencia */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Coins className="w-4 h-4 text-sky-400" />
              1. Historial de remuneraciones (RMV) y fechas de vigencia
            </h3>
            <div className="text-xs bg-[#16223B] border border-[#2A3B5C] px-3 py-1 rounded-lg text-slate-200 tabular-nums">
              RMV vigente hoy: <strong className="text-emerald-400">{formatPEN(currentEffectiveRmv)}</strong>
            </div>
          </div>

          <div className="p-5 space-y-5">
            <p className="text-xs sm:text-sm text-slate-400">
              Registre cada variación del sueldo mínimo con su fecha exacta de inicio de vigencia. Los valores anteriores nunca se eliminan ni sobrescriben, permitiendo calcular el sueldo proporcional en meses con cambios.
            </p>

            {rmvError && (
              <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{rmvError}</span>
              </div>
            )}

            {/* Formulario para agregar nueva vigencia RMV */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-[#0B1120] p-4 rounded-xl border border-[#1E2D4A] items-end">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nuevo importe RMV (S/)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={newRmvMonto}
                  onChange={(e) => setNewRmvMonto(e.target.value)}
                  placeholder="Ej. 1200.00"
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Inicio de vigencia
                </label>
                <input
                  type="date"
                  value={newRmvFecha}
                  onChange={(e) => setNewRmvFecha(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Referencia (opcional)
                </label>
                <input
                  type="text"
                  value={newRmvObs}
                  onChange={(e) => setNewRmvObs(e.target.value)}
                  placeholder="Ej. D.S. 006-2024-TR"
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                />
              </div>

              <button
                type="button"
                onClick={handleAddRmvEntry}
                className="py-2 px-4 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1.5 h-[38px]"
              >
                <Plus className="w-4 h-4" />
                Agregar variación
              </button>
            </div>

            {/* Tabla cronológica inmutable de historial */}
            <div className="overflow-x-auto border border-[#1E2D4A] rounded-xl bg-[#0B1120]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#111A2E] border-b border-[#1E2D4A] text-slate-300 text-xs font-bold">
                    <th className="px-4 py-2.5">Fecha de vigencia</th>
                    <th className="px-4 py-2.5">Importe RMV</th>
                    <th className="px-4 py-2.5">Referencia</th>
                    <th className="px-4 py-2.5 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A] text-slate-200">
                  {sortedHistory.map((item, idx) => {
                    const isFuture = item.fechaVigencia > todayStr;
                    const isLatestPastOrToday =
                      !isFuture &&
                      (idx === sortedHistory.length - 1 ||
                        sortedHistory[idx + 1].fechaVigencia > todayStr);

                    return (
                      <tr key={item.id} className="hover:bg-[#1E2D4A]/30">
                        <td className="px-4 py-2.5 font-bold tabular-nums flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formatToDDMMYYYY(item.fechaVigencia)}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-white tabular-nums">
                          {formatPEN(item.monto)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400">
                          {item.observacion || 'Registro histórico'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {isLatestPastOrToday ? (
                            <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                              Vigente actual
                            </span>
                          ) : isFuture ? (
                            <span className="px-2 py-0.5 rounded text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/35">
                              Programado
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-xs bg-slate-500/15 text-slate-400 border border-slate-500/30">
                              Histórico
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* SECCIÓN 2: Bonos por venta y alquiler */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-400" />
              2. Bonos por venta y alquiler
            </h3>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-2">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                Bono predeterminado por cierre de venta (S/)
              </label>
              <p className="text-xs text-slate-400">
                Monto aplicado a los nuevos registros de venta que concreten cierre.
              </p>
              <input
                type="number"
                min="0"
                step="0.01"
                value={bonoVenta || ''}
                onChange={(e) => setBonoVenta(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-2">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-sky-400" />
                Bono predeterminado por cierre de alquiler (S/)
              </label>
              <p className="text-xs text-slate-400">
                Monto aplicado a los nuevos registros de alquiler que concreten cierre.
              </p>
              <input
                type="number"
                min="0"
                step="0.01"
                value={bonoAlquiler || ''}
                onChange={(e) =>
                  setBonoAlquiler(e.target.value === '' ? 0 : Number(e.target.value))
                }
                className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        </section>

        {/* SECCIÓN 3: Usuarios y perfiles */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-400" />
              3. Usuarios y perfiles de acceso
            </h3>
          </div>

          <div className="p-5 space-y-4">
            {errorAcceso && (
              <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorAcceso}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Alta de usuario */}
              <div className="lg:col-span-1 bg-[#0B1120] p-4 border border-[#1E2D4A] rounded-xl space-y-3">
                <h4 className="text-xs font-bold text-slate-200 border-b border-[#1E2D4A] pb-2 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-sky-400" />
                  Nuevo usuario autorizado
                </h4>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre completo</label>
                  <input
                    type="text"
                    value={nuevoNombre}
                    onChange={(e) => setNuevoNombre(capitalizeWords(e.target.value))}
                    placeholder="Ej. Lucía Paredes"
                    className="w-full px-3 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white capitalize"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Usuario</label>
                  <input
                    type="text"
                    value={nuevoUsuario}
                    onChange={(e) => setNuevoUsuario(e.target.value.toLowerCase())}
                    placeholder="Ej. lucia"
                    className="w-full px-3 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white lowercase"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Perfil</label>
                  <select
                    value={nuevoRol}
                    onChange={(e) => setNuevoRol(e.target.value as 'admin' | 'asistente')}
                    className="w-full px-3 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                  >
                    <option value="asistente">Asistente (operativo)</option>
                    <option value="admin">Administrador (acceso total)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Contraseña</label>
                  <div className="relative">
                    <input
                      type={showNewClave ? 'text' : 'password'}
                      value={nuevaClave}
                      onChange={(e) => setNuevaClave(e.target.value)}
                      placeholder="Definir contraseña"
                      className="w-full pl-3 pr-9 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewClave((p) => !p)}
                      className="absolute inset-y-0 right-0 px-2.5 text-slate-400 hover:text-white cursor-pointer"
                      aria-label={showNewClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showNewClave ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddAcceso}
                  className="w-full py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-sky-400" />
                  Agregar usuario
                </button>
              </div>

              {/* Listado de usuarios con contraseñas ocultas por defecto */}
              <div className="lg:col-span-2 border border-[#1E2D4A] rounded-xl overflow-hidden bg-[#0B1120]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead className="bg-[#111A2E] text-slate-300 font-bold border-b border-[#1E2D4A]">
                      <tr>
                        <th className="px-4 py-2.5">Nombre</th>
                        <th className="px-4 py-2.5">Usuario</th>
                        <th className="px-4 py-2.5 text-center">Perfil</th>
                        <th className="px-4 py-2.5">Contraseña</th>
                        <th className="px-4 py-2.5 text-center">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D4A]">
                      {accesos.map((acc) => {
                        const isRevealed = !!revealedIds[acc.id];
                        return (
                          <tr key={acc.id} className="hover:bg-[#1E2D4A]/30">
                            <td className="px-4 py-3 font-bold text-white">{acc.nombre}</td>
                            <td className="px-4 py-3 text-slate-400">{acc.usuario}</td>
                            <td className="px-4 py-3 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-xs font-bold border ${
                                  acc.rol === 'admin'
                                    ? 'bg-blue-500/15 text-blue-300 border-blue-500/35'
                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                }`}
                              >
                                {acc.rol === 'admin' ? 'Administrador' : 'Asistente'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-1 max-w-[170px]">
                                <input
                                  type={isRevealed ? 'text' : 'password'}
                                  value={acc.clave}
                                  onChange={(e) => handlePasswordChange(acc.id, e.target.value)}
                                  className="w-full px-2 py-1 text-xs bg-[#111A2E] border border-[#2A3B5C] focus:border-sky-400 rounded text-white focus:outline-none"
                                  required
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedIds((p) => ({ ...p, [acc.id]: !p[acc.id] }))
                                  }
                                  className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                                  aria-label={isRevealed ? 'Ocultar clave' : 'Mostrar clave'}
                                >
                                  {isRevealed ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center">
                              {acc.usuario === 'oscar' ? (
                                <span className="text-xs text-slate-400 bg-[#111A2E] px-2 py-0.5 rounded border border-[#1E2D4A]">
                                  Principal
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAcceso(acc.id)}
                                  className="p-1.5 hover:bg-rose-950/50 text-slate-400 hover:text-rose-300 rounded cursor-pointer"
                                  title="Eliminar usuario"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECCIÓN 4: Permisos del perfil Asistente */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              4. Permisos operativos del perfil Asistente
            </h3>
          </div>

          <div className="p-5 space-y-4">
            <div className="p-3.5 bg-[#0B1120] border border-sky-500/30 rounded-xl text-xs text-slate-300 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                Los módulos <strong>Recursos Humanos</strong>, <strong>Planilla</strong> y{' '}
                <strong>Configuración</strong> permanecen permanentemente ocultos y bloqueados para el perfil Asistente. Desde aquí puede definir las acciones operativas permitidas en Registros y Calendario.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  key: 'puedeEditarRegistros' as const,
                  title: 'Editar registros en módulo Registros',
                  desc: 'Permite actualizar datos de contacto, inmueble y citas existentes.',
                },
                {
                  key: 'puedeEliminarRegistros' as const,
                  title: 'Eliminar registros de prospectos',
                  desc: 'Habilita la eliminación de registros directamente por la asistente.',
                },
                {
                  key: 'puedeReprogramarCalendario' as const,
                  title: 'Reprogramar citas y llamadas en Calendario',
                  desc: 'Permite arrastrar o cambiar fechas desde las vistas del calendario.',
                },
                {
                  key: 'puedeQuitarDeCalendario' as const,
                  title: 'Quitar compromisos del Calendario',
                  desc: 'Permite retirar fechas agendadas conservando el prospecto en Registros.',
                },
                {
                  key: 'puedeCambiarEstadoCierre' as const,
                  title: 'Modificar estado de cierre comercial',
                  desc: 'Permite cambiar el estado de cierre (incluyendo Cerrado/Liquidado).',
                },
              ].map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-start gap-3 p-3.5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl cursor-pointer hover:border-[#2A3B5C]"
                >
                  <input
                    type="checkbox"
                    checked={permisosAsistente[perm.key]}
                    onChange={(e) =>
                      setPermisosAsistente((prev) => ({
                        ...prev,
                        [perm.key]: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-[#2A3B5C] bg-[#111A2E] text-[#004CE6] cursor-pointer"
                  />
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-white block">
                      {perm.title}
                    </span>
                    <span className="text-xs text-slate-400 block mt-0.5">{perm.desc}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* SECCIÓN 5: Configuración general */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-400" />
              5. Configuración general
            </h3>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Nombre comercial para boletas y encabezados
              </label>
              <input
                type="text"
                value={nombreEmpresa}
                onChange={(e) => setNombreEmpresa(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                R.U.C. de referencia administrativa
              </label>
              <input
                type="text"
                value={rucEmpresa}
                onChange={(e) => setRucEmpresa(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        </section>

        {/* Botón Guardar */}
        <div className="flex justify-end">
          <button
            type="submit"
            id="save_config_btn"
            className="px-6 py-3 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-xl font-bold text-sm cursor-pointer transition-colors"
          >
            Guardar configuración
          </button>
        </div>
      </form>

      {/* Modal de confirmación antes de guardar cambios críticos */}
      {confirmSaveOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 bg-[#0B1120] border-b border-[#1E2D4A] flex justify-between items-center">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-sky-400" />
                Confirmar cambios de configuración
              </h3>
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-3 text-sm text-slate-300">
              <p>
                Los cambios de RMV, bonos, usuarios y permisos se aplicarán de inmediato para las consultas y cálculos activos, conservando intactas las liquidaciones históricas ya cerradas.
              </p>
              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] text-xs space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">RMV vigente actual:</span>
                  <span className="font-bold text-emerald-400">{formatPEN(currentEffectiveRmv)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Entradas en historial RMV:</span>
                  <span className="font-bold text-white">{sortedHistory.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Bono venta / alquiler:</span>
                  <span className="font-bold text-white">
                    {formatPEN(bonoVenta)} / {formatPEN(bonoAlquiler)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Usuarios autorizados:</span>
                  <span className="font-bold text-white">{accesos.length}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#0B1120] border-t border-[#1E2D4A] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-200 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveConfirmed}
                className="px-4 py-2 text-xs font-bold text-white bg-[#004CE6] hover:bg-[#003EC2] rounded-lg cursor-pointer"
              >
                Confirmar y guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
