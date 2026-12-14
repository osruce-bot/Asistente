/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Building2,
  Lock,
  Mail,
  Shield,
  AlertCircle,
  LockOpen,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  CheckCircle2,
  KeyRound,
  Info,
} from 'lucide-react';

export const ADMIN_BOOTSTRAP_EMAIL = 'osruce@gmail.com';

interface LockScreenProps {
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onBootstrapAdminAccount: (email: string, password: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  isSubmitting: boolean;
  authError: string | null;
  authNotice: string | null;
  cloudOnline: boolean;
  isSyncing: boolean;
  emailProviderDisabled?: boolean;
}

export default function LockScreen({
  onEmailLogin,
  onBootstrapAdminAccount,
  onSendPasswordReset,
  isSubmitting,
  authError,
  authNotice,
  cloudOnline,
  isSyncing,
  emailProviderDisabled = false,
}: LockScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [mode, setMode] = useState<'login' | 'bootstrap_admin' | 'reset'>('login');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const cleanInput = email.trim().toLowerCase();
    if (!cleanInput || cleanInput.length < 3) {
      setLocalError(
        mode === 'login'
          ? 'Ingrese su usuario o correo electrónico.'
          : 'Ingrese un correo electrónico válido.'
      );
      return;
    }

    if (mode === 'reset') {
      if (!cleanInput.includes('@')) {
        setLocalError(
          'Para restablecer por correo ingrese un correo válido, o solicite al administrador un nuevo usuario y contraseña.'
        );
        return;
      }
      await onSendPasswordReset(cleanInput);
      return;
    }

    if (!password || password.length < 6) {
      setLocalError('Ingrese una contraseña válida (mínimo 6 caracteres).');
      return;
    }

    if (mode === 'bootstrap_admin') {
      if (cleanInput !== ADMIN_BOOTSTRAP_EMAIL) {
        setLocalError(
          `La activación inicial de administrador está reservada exclusivamente para ${ADMIN_BOOTSTRAP_EMAIL}.`
        );
        return;
      }
      await onBootstrapAdminAccount(cleanInput, password);
      return;
    }

    await onEmailLogin(cleanInput, password);
  };

  const displayError = localError || authError;

  return (
    <div
      className="min-h-screen bg-[#080D1A] flex items-center justify-center p-4 sm:p-6 md:p-8"
      id="lock_screen_root"
    >
      <div className="max-w-md w-full bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl overflow-hidden animate-fade-in">
        {/* Cabecera corporativa */}
        <div className="px-6 py-6 bg-[#0B1120] border-b border-[#1E2D4A] text-center space-y-3">
          <div className="mx-auto w-12 h-12 bg-[#004CE6] rounded-xl flex items-center justify-center shadow-lg shadow-blue-900/30">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">
              RE/MAX Power Expo <span className="text-sky-400">· RRHH y Operaciones</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Acceso individual con usuario y contraseña
            </p>
          </div>
        </div>

        {/* Estado discreto de red */}
        <div className="px-6 py-2.5 bg-[#0B1120]/70 border-b border-[#1E2D4A] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            {cloudOnline ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>
                  {isSyncing ? 'Verificando sesión y permisos...' : 'Conexión segura con Firebase activa'}
                </span>
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-amber-300">Sin conexión a internet (se requiere red para iniciar sesión)</span>
              </>
            )}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {emailProviderDisabled && (
            <div className="p-3.5 bg-amber-950/40 border border-amber-500/40 rounded-xl text-amber-200 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <Info className="w-4 h-4 shrink-0" />
                Acción pendiente en la Consola de Firebase
              </div>
              <p className="leading-relaxed">
                Habilite el método <strong>Correo electrónico / Contraseña</strong> en{' '}
                <em>Firebase Console → checklist-cierre-app → Authentication → Sign-in method</em> para activar el acceso con cuentas individuales.
              </p>
            </div>
          )}

          {displayError && (
            <div
              className="p-3.5 bg-rose-950/40 border border-rose-500/40 rounded-xl text-rose-200 flex items-start gap-2.5 text-xs animate-fade-in"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span className="leading-relaxed">{displayError}</span>
            </div>
          )}

          {authNotice && (
            <div className="p-3.5 bg-emerald-950/40 border border-emerald-500/40 rounded-xl text-emerald-200 flex items-start gap-2.5 text-xs animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span className="leading-relaxed">{authNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                {mode === 'login'
                  ? 'Iniciar sesión'
                  : mode === 'bootstrap_admin'
                  ? 'Activación inicial de Administrador'
                  : 'Restablecer contraseña'}
              </h2>
              <span className="text-xs text-slate-400">Firebase Auth</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login_email_input" className="block text-xs font-bold text-slate-300">
                {mode === 'login' ? 'Usuario o correo electrónico' : 'Correo electrónico'}
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="login_email_input"
                  type={mode === 'login' ? 'text' : 'email'}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError('');
                  }}
                  placeholder={
                    mode === 'bootstrap_admin'
                      ? ADMIN_BOOTSTRAP_EMAIL
                      : mode === 'reset'
                      ? 'correo@ejemplo.com'
                      : 'Ej. jheremy o osruce@gmail.com'
                  }
                  required
                  autoComplete="username"
                  className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="login_password_input"
                  className="block text-xs font-bold text-slate-300"
                >
                  {mode === 'bootstrap_admin' ? 'Definir contraseña de administrador' : 'Contraseña'}
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    id="login_password_input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError('');
                    }}
                    placeholder="Ingrese su contraseña"
                    required
                    autoComplete={mode === 'bootstrap_admin' ? 'new-password' : 'current-password'}
                    className="block w-full pl-9 pr-11 py-2.5 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {mode === 'reset' ? (
                <>
                  <KeyRound className="w-4 h-4" />
                  {isSubmitting ? 'Enviando enlace...' : 'Enviar enlace de contraseña'}
                </>
              ) : mode === 'bootstrap_admin' ? (
                <>
                  <Shield className="w-4 h-4" />
                  {isSubmitting ? 'Activando cuenta...' : 'Activar cuenta administradora'}
                </>
              ) : (
                <>
                  <LockOpen className="w-4 h-4" />
                  {isSubmitting ? 'Validando acceso...' : 'Ingresar al sistema'}
                </>
              )}
            </button>
          </form>

          {/* Opciones secundarias discretas */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E2D4A] text-xs">
            {mode !== 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError('');
                }}
                className="text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
              >
                ← Volver a iniciar sesión
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setLocalError('');
                  }}
                  className="text-slate-400 hover:text-sky-300 cursor-pointer"
                >
                  ¿Olvidó su contraseña?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('bootstrap_admin');
                    setEmail(ADMIN_BOOTSTRAP_EMAIL);
                    setLocalError('');
                  }}
                  className="text-slate-400 hover:text-sky-300 cursor-pointer"
                >
                  Activar cuenta Admin inicial
                </button>
              </>
            )}
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-400 pt-1">
            <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Las cuentas son individuales y los permisos se validan directamente en Firebase. Los colaboradores deben solicitar su acceso al administrador.
            </p>
          </div>
        </div>

        <div className="bg-[#0B1120] px-6 py-3 text-center border-t border-[#1E2D4A]">
          <p className="text-xs text-slate-400">RE/MAX Power Expo · Lima, Perú</p>
        </div>
      </div>
    </div>
  );
}
