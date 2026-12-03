/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Building2,
  Lock,
  Shield,
  AlertCircle,
  LockOpen,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { ConfigGeneral, AccesoUsuario } from '../types';

interface LockScreenProps {
  config: ConfigGeneral;
  onUnlock: (role: 'admin' | 'asistente', profileName?: string) => void;
  user: any;
  isSyncing: boolean;
  cloudOnline?: boolean;
  cloudSyncError?: string | null;
  googleLoginError?: string | null;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  onRetrySync?: () => void;
}

export default function LockScreen({
  config,
  onUnlock,
  isSyncing,
  cloudOnline = true,
  cloudSyncError,
  onRetrySync,
}: LockScreenProps) {
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const defaultProfiles: AccesoUsuario[] = [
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
  ];

  const profiles =
    config.accesosPermitidos && config.accesosPermitidos.length > 0
      ? config.accesosPermitidos
      : defaultProfiles;

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedProfileId) {
      setErrorMsg('Seleccione un usuario autorizado antes de ingresar.');
      return;
    }

    const selectedProfile = profiles.find((p) => p.id === selectedProfileId);
    if (!selectedProfile) {
      setErrorMsg('El perfil seleccionado no se encuentra disponible.');
      return;
    }

    if (!passwordInput.trim()) {
      setErrorMsg('Ingrese su contraseña para continuar.');
      return;
    }

    if (passwordInput === selectedProfile.clave) {
      onUnlock(selectedProfile.rol, selectedProfile.nombre);
    } else {
      setErrorMsg('La contraseña ingresada es incorrecta. Verifique e intente nuevamente.');
      setPasswordInput('');
    }
  };

  const activeProfile = profiles.find((p) => p.id === selectedProfileId);

  return (
    <div
      className="min-h-screen bg-[#080D1A] flex items-center justify-center p-4 sm:p-6 md:p-8"
      id="lock_screen_root"
    >
      <div className="max-w-md w-full bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl overflow-hidden animate-fade-in">
        {/* Cabecera de marca */}
        <div className="px-6 py-6 bg-[#0B1120] border-b border-[#1E2D4A] text-center space-y-3">
          <div className="mx-auto w-12 h-12 bg-[#004CE6] rounded-xl flex items-center justify-center shadow-lg shadow-blue-900/30">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">
              RE/MAX Power Expo <span className="text-sky-400">· RRHH y Citas</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Portal de acceso operativo y administrativo
            </p>
          </div>
        </div>

        {/* Estado discreto de conexión y sincronización */}
        <div className="px-6 py-2.5 bg-[#0B1120]/70 border-b border-[#1E2D4A] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            {cloudOnline && !cloudSyncError ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>
                  {isSyncing ? 'Sincronizando datos con la nube...' : 'Conexión y respaldo en la nube activos'}
                </span>
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-amber-300">
                  {isSyncing ? 'Reconectando...' : 'Trabajando con copia local (sin conexión a la nube)'}
                </span>
              </>
            )}
          </div>
          {onRetrySync && (cloudSyncError || !cloudOnline) && !isSyncing && (
            <button
              type="button"
              onClick={onRetrySync}
              className="text-xs text-sky-400 hover:text-sky-300 font-bold flex items-center gap-1 cursor-pointer shrink-0"
              title="Reintentar sincronización"
            >
              <RefreshCw className="w-3 h-3" />
              Reintentar
            </button>
          )}
        </div>

        <div className="p-6 space-y-6">
          {errorMsg && (
            <div
              className="p-3.5 bg-rose-950/40 border border-rose-500/40 rounded-xl text-rose-200 flex items-start gap-2.5 text-xs animate-fade-in"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Bloque 1: Acceso mediante usuario y contraseña */}
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Acceso con contraseña</h2>
              <span className="text-xs text-slate-400">Sesión protegida</span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login_profile_select"
                className="block text-xs font-bold text-slate-300"
              >
                Usuario autorizado
              </label>
              <select
                id="login_profile_select"
                value={selectedProfileId}
                onChange={(e) => {
                  setSelectedProfileId(e.target.value);
                  setErrorMsg('');
                  setPasswordInput('');
                }}
                required
                className="block w-full px-3 py-2.5 bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white text-sm focus:outline-none focus:border-sky-400 cursor-pointer"
              >
                <option value="">Seleccione su perfil...</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} — {p.rol === 'admin' ? 'Administrador' : 'Asistente'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login_password_input"
                  className="block text-xs font-bold text-slate-300"
                >
                  Contraseña
                </label>
                {activeProfile && (
                  <span className="text-xs text-sky-400">
                    Perfil: {activeProfile.rol === 'admin' ? 'Administrador' : 'Asistente'}
                  </span>
                )}
              </div>

              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="login_password_input"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={selectedProfileId ? 'Ingrese su contraseña' : 'Primero seleccione un usuario'}
                  disabled={!selectedProfileId}
                  required
                  autoComplete="current-password"
                  className="block w-full pl-9 pr-11 py-2.5 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={!selectedProfileId}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!selectedProfileId}
              className="w-full py-2.5 px-4 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LockOpen className="w-4 h-4" />
              Ingresar al sistema
            </button>
          </form>

          {/* Nota discreta de bloqueo automático */}
          <div className="flex items-start gap-2 text-xs text-slate-400 pt-1">
            <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Por seguridad de la información, al cerrar la pestaña o navegador la sesión se bloquea automáticamente.
            </p>
          </div>
        </div>

        <div className="bg-[#0B1120] px-6 py-3 text-center border-t border-[#1E2D4A]">
          <p className="text-xs text-slate-400">
            RE/MAX Power Expo · Lima, Perú
          </p>
        </div>
      </div>
    </div>
  );
}
