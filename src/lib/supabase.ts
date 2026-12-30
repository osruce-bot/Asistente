/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey)
  : null;

export async function signInSupabase(email: string, password: string) {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpSupabase(email: string, password: string) {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signOutSupabase() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function syncCitasToSupabase(citas: Array<Record<string, any>>): Promise<number> {
  if (!supabase || citas.length === 0) return 0;
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return 0;

  let synced = 0;
  for (const cita of citas) {
    if (!cita?.id) continue;
    const datePart =
      typeof cita.fechaCita === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cita.fechaCita)
        ? cita.fechaCita
        : new Date().toISOString().slice(0, 10);
    const timePart =
      typeof cita.horaCita === 'string' && /^\d{2}:\d{2}$/.test(cita.horaCita)
        ? cita.horaCita
        : '09:00';
    const scheduledAt = new Date(`${datePart}T${timePart}:00-05:00`).toISOString();

    const { error } = await supabase.from('visits').upsert(
      {
        user_id: user.id,
        external_id: String(cita.id),
        scheduled_at: scheduledAt,
        status: cita.eliminado ? 'Eliminada' : String(cita.estadoCita || 'Programada'),
        notes: [
          cita.clienteNombre ? `Cliente: ${cita.clienteNombre}` : null,
          cita.clienteCelular ? `Tel: ${cita.clienteCelular}` : null,
          cita.direccionPropiedad ? `Dir: ${cita.direccionPropiedad}` : null,
        ]
          .filter(Boolean)
          .join(' | '),
        metadata: cita,
      },
      { onConflict: 'user_id,external_id' }
    );
    if (!error) synced++;
  }
  return synced;
}
