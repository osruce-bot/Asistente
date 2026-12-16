import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize primary Firebase app
const app = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);

export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
  },
  firebaseConfig.firestoreDatabaseId
); /* CRITICAL: The app will break without this line */

export const auth = getAuth(app);
export const storage = getStorage(app);

/**
 * Instancia secundaria de Firebase Auth para que el Administrador pueda crear
 * cuentas individuales de asistentes (usuario y contraseña) sin cerrar su propia sesión.
 */
export function getSecondaryAuth() {
  const secondaryName = 'user-provisioner';
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  return getAuth(secondaryApp);
}

export const INTERNAL_AUTH_DOMAIN = 'acceso.remaxpower.pe';

/**
 * Convierte un usuario definido por el administrador (ej. "jheremy" o "asistente1")
 * o un correo electrónico en el identificador que utiliza Firebase Auth.
 */
export function normalizeLoginIdentifier(rawInput: string): {
  authEmail: string;
  displayUsername: string;
  isCustomUsername: boolean;
  valid: boolean;
} {
  const cleaned = (rawInput || '').trim().toLowerCase();
  if (!cleaned) {
    return { authEmail: '', displayUsername: '', isCustomUsername: false, valid: false };
  }
  if (cleaned.includes('@')) {
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned);
    const suffix = `@${INTERNAL_AUTH_DOMAIN}`;
    const isInternal = cleaned.endsWith(suffix);
    return {
      authEmail: cleaned,
      displayUsername: isInternal ? cleaned.slice(0, -suffix.length) : cleaned,
      isCustomUsername: isInternal,
      valid: validEmail,
    };
  }
  const validUser = /^[a-z0-9._-]{3,40}$/.test(cleaned);
  return {
    authEmail: `${cleaned}@${INTERNAL_AUTH_DOMAIN}`,
    displayUsername: cleaned,
    isCustomUsername: true,
    valid: validUser,
  };
}

export function formatDisplayUsername(emailOrUser?: string, usuarioAcceso?: string): string {
  if (usuarioAcceso && usuarioAcceso.trim()) return usuarioAcceso.trim();
  const clean = (emailOrUser || '').trim().toLowerCase();
  const suffix = `@${INTERNAL_AUTH_DOMAIN}`;
  if (clean.endsWith(suffix)) {
    return clean.slice(0, -suffix.length);
  }
  return clean;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): string {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore notice:', JSON.stringify(errInfo));
  return rawMessage;
}

// Utility function to recursively remove undefined and null properties (including inside arrays) before saving to Firestore
function cleanFirestoreValue(val: any): any {
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined && item !== null)
      .map((item) => cleanFirestoreValue(item));
  }
  if (val && typeof val === 'object' && !(val instanceof Date)) {
    return cleanFirestoreObject(val);
  }
  return val;
}

export function cleanFirestoreObject<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== undefined && val !== null) {
      result[key] = cleanFirestoreValue(val);
    }
  }
  return result;
}

export function isFirestoreNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const code = String((error as any)?.code || '').toLowerCase();
  if (code === 'unavailable' || code === 'deadline-exceeded') return true;
  const msg = String((error as any)?.message || error || '').toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable')
  );
}

export function isFirestorePermissionError(error: unknown): boolean {
  const code = String((error as any)?.code || '').toLowerCase();
  const msg = String((error as any)?.message || '').toLowerCase();
  return code === 'permission-denied' || msg.includes('missing or insufficient permissions');
}

/**
 * Traduce códigos de error de Firestore en mensajes claros en español sin ocultar la causa operativa.
 */
export function formatFirestoreUserError(
  error: unknown,
  fallback = 'No se pudo guardar el registro.',
  context?: string
): string {
  const msg = String((error as any)?.message || '');
  if (isFirestorePermissionError(error)) {
    const suffix = context ? ` [${context}]` : '';
    return `Permisos insuficientes en Firestore para completar esta operación${suffix}. Verifique que su sesión siga activa, que su rol tenga permiso para esta acción y que todos los campos obligatorios sean válidos.`;
  }
  if (isFirestoreNetworkError(error)) {
    return 'No se pudo conectar con la nube (Firestore). Verifique su conexión a internet e intente nuevamente.';
  }
  return msg || fallback;
}

const ALLOWED_STORAGE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_STORAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Sube un comprobante (RxH o sustento de cobro) a Firebase Storage con validación estricta de tipo y tamaño.
 */
export async function uploadCommercialDocument(
  storagePath: string,
  file: File
): Promise<{ url: string; path: string; name: string }> {
  if (!ALLOWED_STORAGE_MIME_TYPES.has(file.type)) {
    throw new Error('Formato no permitido. Solo se aceptan archivos PDF, JPG, PNG o WEBP.');
  }
  if (file.size > MAX_STORAGE_FILE_BYTES) {
    throw new Error('El archivo supera el límite máximo permitido de 5 MB.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const fullPath = `${storagePath}/${Date.now()}_${safeName}`;
  const fileRef = ref(storage, fullPath);
  await uploadBytes(fileRef, file, { contentType: file.type });
  const url = await getDownloadURL(fileRef);
  return { url, path: fullPath, name: file.name };
}

// Validation helper for test connection
export async function testConnection(): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('offline') || error.message.includes('unavailable'))
    ) {
      console.warn('Conexión a Firestore temporalmente no disponible.');
    }
    return false;
  }
}
