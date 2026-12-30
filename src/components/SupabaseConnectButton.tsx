import React, { useEffect, useState } from 'react';
import {
  isSupabaseConfigured,
  supabase,
  signInSupabase,
  signUpSupabase,
  signOutSupabase,
  syncCitasToSupabase,
} from '../lib/supabase';

interface Props {
  citas: Array<Record<string, any>>;
}

export const SupabaseConnectButton: React.FC<Props> = ({ citas }) => {
  const [email, setEmail] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [inputEmail, setInputEmail] = useState('');
  const [inputPass, setInputPass] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setEmail(data.session?.user?.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !email || citas.length === 0) return;
    void syncCitasToSupabase(citas);
  }, [email, citas]);

  if (!isSupabaseConfigured) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'signin') {
        await signInSupabase(inputEmail.trim(), inputPass);
      } else {
        await signUpSupabase(inputEmail.trim(), inputPass);
      }
      setOpen(false);
      setInputPass('');
    } catch (err: any) {
      setError(err?.message || 'Error al conectar con Supabase.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {email ? (
        <button
          type="button"
          onClick={() => void signOutSupabase()}
          title={`Conectado a Supabase (${email}). Clic para cerrar sesión.`}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-200 font-bold hover:bg-emerald-500/25 transition cursor-pointer"
        >
          <span>Supabase: {email.split('@')[0]}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-200 font-bold hover:bg-amber-500/25 transition cursor-pointer"
        >
          <span>Conectar Supabase</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#0B1120] text-slate-100 rounded-2xl shadow-2xl max-w-md w-full p-6 border border-[#1E2D4A]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold">
                {mode === 'signin' ? 'Conectar Asistente a Supabase' : 'Crear cuenta en Supabase'}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white text-sm font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Sincroniza tus citas y prospecciones con la base unificada <strong>remax-core-peru</strong>.
            </p>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Correo electrónico</label>
                <input
                  type="email"
                  required
                  value={inputEmail}
                  onChange={(e) => setInputEmail(e.target.value)}
                  placeholder="osruce@gmail.com"
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#1E2D4A] rounded-lg focus:outline-none focus:border-[#004CE6]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Contraseña</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={inputPass}
                  onChange={(e) => setInputPass(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#1E2D4A] rounded-lg focus:outline-none focus:border-[#004CE6]"
                />
              </div>
              {error && (
                <div className="text-xs text-rose-300 bg-rose-950/40 border border-rose-800 rounded-lg p-2">
                  {error}
                </div>
              )}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'signin' ? 'signup' : 'signin');
                    setError(null);
                  }}
                  className="text-xs text-blue-400 hover:underline font-medium"
                >
                  {mode === 'signin' ? '¿Primera vez? Crear cuenta' : 'Ya tengo cuenta'}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-[#004CE6] text-white text-xs font-bold rounded-lg hover:bg-blue-600 disabled:opacity-50"
                >
                  {loading ? 'Conectando...' : mode === 'signin' ? 'Conectar' : 'Crear y conectar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
