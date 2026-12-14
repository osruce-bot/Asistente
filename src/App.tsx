/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Building2,
  LayoutDashboard,
  PlusCircle,
  Calendar,
  FileText,
  Settings,
  Cloud,
  CloudOff,
  Users,
  LogOut,
  Lock,
  ClipboardList,
  RefreshCw,
  Briefcase,
  Coins,
  ShieldAlert,
} from 'lucide-react';
import {
  Asistente,
  Cita,
  EstadoCita,
  EstadoCierre,
  ConfigGeneral,
  LiquidacionMensual,
  AuditLog,
  PerfilAcceso,
  BovedaAcceso,
  ModalidadColaborador,
  OperacionComercial,
  DatosEconomicosOperacion,
  LiquidacionComercial,
  EstadoEconomicoOperacion,
  AjusteCompensatorioComision,
  PermisosAsistente,
  PermisosAsistenteComercial,
  DEFAULT_PERMISOS_ASISTENTE,
  DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  DEFAULT_CONDICION_COMERCIAL,
} from './types';
import Dashboard from './components/Dashboard';
import AsistentesManager from './components/AsistentesManager';
import CitasManager from './components/CitasManager';
import CalendarView from './components/CalendarView';
import ReportesLiquidacion from './components/ReportesLiquidacion';
import ConfigManager from './components/ConfigManager';
import LockScreen from './components/LockScreen';
import OperacionesComerciales from './components/OperacionesComerciales';
import LiquidacionComisiones from './components/LiquidacionComisiones';
import { getLocalDateString } from './utils/date';
import {
  getEffectiveModalidad,
  hashPhoneSHA256,
  normalizePhoneNumber,
  validateFullCollectionMatch,
  validateSinglePayoutEligibility,
} from './utils/commercial';
import {
  purgeLegacyGlobalCache,
  clearScopedCache,
  readScopedCache,
  writeScopedCache,
} from './utils/storageCache';
import { decryptVaultPassword, encryptVaultPassword } from './utils/vaultCrypto';

// Firebase Integrations
import {
  auth,
  db,
  getSecondaryAuth,
  handleFirestoreError,
  cleanFirestoreObject,
  isFirestoreNetworkError,
  OperationType,
  testConnection,
  normalizeLoginIdentifier,
} from './lib/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  query,
  where,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  getDoc,
  onSnapshot,
  runTransaction,
} from 'firebase/firestore';

export const WORKSPACE_ID = 'remax_expo';
const BOOTSTRAP_ADMIN_EMAIL = 'osruce@gmail.com';

interface ConfigOperativa {
  ownerId: string;
  nombreEmpresa: string;
  rucEmpresa: string;
  permisosAsistente: PermisosAsistente;
  permisosAsistenteComercial: PermisosAsistenteComercial;
}

const ADMIN_TABS = new Set([
  'dashboard',
  'asistentes',
  'registrar',
  'citas',
  'calendario',
  'operaciones',
  'liquidacion',
  'comisiones',
  'config',
]);
const BASICO_ASSISTANT_TABS = new Set(['dashboard', 'registrar', 'citas', 'calendario']);
const COMERCIAL_ASSISTANT_TABS = new Set([
  'dashboard',
  'registrar',
  'citas',
  'calendario',
  'operaciones',
  'comisiones',
]);

const DEFAULT_CONFIG: ConfigGeneral = {
  rmvVigente: 1130,
  bonoVentaPredeterminado: 150,
  bonoAlquilerPredeterminado: 80,
  historialRmv: [
    {
      id: 'rmv-inicial',
      monto: 1130,
      fechaVigencia: '2020-01-01',
      observacion: 'RMV vigente inicial',
    },
  ],
  permisosAsistente: DEFAULT_PERMISOS_ASISTENTE,
  permisosAsistenteComercial: DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  historialCondicionesComerciales: [DEFAULT_CONDICION_COMERCIAL],
  nombreEmpresa: 'Oscar Russo · RE/MAX Power Expo',
  rucEmpresa: '10077932823',
  faseMigracion: 'FASE_A',
};

function normalizeConfig(raw: Partial<ConfigGeneral> | null | undefined): ConfigGeneral {
  const safe = raw || {};
  const baseRmv = typeof safe.rmvVigente === 'number' && safe.rmvVigente > 0 ? safe.rmvVigente : 1130;
  return {
    ...DEFAULT_CONFIG,
    ...safe,
    rmvVigente: baseRmv,
    permisosAsistente: {
      ...DEFAULT_PERMISOS_ASISTENTE,
      ...(safe.permisosAsistente || {}),
    },
    permisosAsistenteComercial: {
      ...DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
      ...(safe.permisosAsistenteComercial || {}),
    },
    historialCondicionesComerciales:
      safe.historialCondicionesComerciales && safe.historialCondicionesComerciales.length > 0
        ? safe.historialCondicionesComerciales
        : [DEFAULT_CONDICION_COMERCIAL],
    historialRmv:
      safe.historialRmv && safe.historialRmv.length > 0
        ? safe.historialRmv
        : [
            {
              id: 'rmv-inicial',
              monto: baseRmv,
              fechaVigencia: '2020-01-01',
              observacion: 'RMV vigente inicial',
            },
          ],
  };
}

function buildConfigOperativa(cfg: ConfigGeneral): ConfigOperativa {
  return {
    ownerId: WORKSPACE_ID,
    nombreEmpresa: cfg.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo',
    rucEmpresa: cfg.rucEmpresa || '10077932823',
    permisosAsistente: cfg.permisosAsistente || DEFAULT_PERMISOS_ASISTENTE,
    permisosAsistenteComercial:
      cfg.permisosAsistenteComercial || DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  };
}

function mapFirebaseAuthError(err: any): { message: string; providerDisabled?: boolean } {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'Correo o contraseña incorrectos. Verifique sus credenciales.' };
    case 'auth/invalid-email':
      return { message: 'El formato del correo electrónico no es válido.' };
    case 'auth/user-disabled':
      return { message: 'Esta cuenta se encuentra deshabilitada. Consulte con el administrador.' };
    case 'auth/too-many-requests':
      return { message: 'Demasiados intentos seguidos. Espere unos minutos antes de reintentar.' };
    case 'auth/email-already-in-use':
      return {
        message:
          'Este correo ya cuenta con una cuenta registrada en Firebase Auth. Inicie sesión con su contraseña o utilice «Olvidé mi contraseña».',
      };
    case 'auth/weak-password':
      return { message: 'La contraseña debe tener al menos 8 caracteres.' };
    case 'auth/network-request-failed':
      return { message: 'No se pudo conectar con el servidor. Verifique su conexión a internet.' };
    case 'auth/operation-not-allowed':
      return {
        message:
          'El inicio de sesión con Correo y Contraseña aún no está habilitado en la consola de Firebase.',
        providerDisabled: true,
      };
    default:
      return { message: 'No fue posible completar la autenticación en este momento.' };
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [perfilAcceso, setPerfilAcceso] = useState<PerfilAcceso | null>(null);

  // Estados de colecciones
  const [asistentes, setAsistentes] = useState<Asistente[]>([]);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [config, setConfig] = useState<ConfigGeneral>(DEFAULT_CONFIG);
  const [liquidaciones, setLiquidaciones] = useState<LiquidacionMensual[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [perfilesAcceso, setPerfilesAcceso] = useState<PerfilAcceso[]>([]);
  const [bovedaAccesos, setBovedaAccesos] = useState<BovedaAcceso[]>([]);
  const [vaultPassphrase, setVaultPassphrase] = useState<string>('');
  const [operaciones, setOperaciones] = useState<OperacionComercial[]>([]);
  const [datosEconomicos, setDatosEconomicos] = useState<DatosEconomicosOperacion[]>([]);
  const [liquidacionesComerciales, setLiquidacionesComerciales] = useState<LiquidacionComercial[]>(
    []
  );

  // Estados de UI y red
  const [isSubmittingAuth, setIsSubmittingAuth] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [cloudOnline, setCloudOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [logoutModalOpen, setLogoutModalOpen] = useState<boolean>(false);
  const [preselectedCitaForOp, setPreselectedCitaForOp] = useState<string | null>(null);

  const unsubscribersRef = useRef<Array<() => void>>([]);
  const activeUidRef = useRef<string | null>(null);
  const isBootstrappingRef = useRef<boolean>(false);

  const userRole: 'admin' | 'asistente' | null = useMemo(() => {
    if (!perfilAcceso || !perfilAcceso.activo) return null;
    return perfilAcceso.role === 'ADMIN' ? 'admin' : 'asistente';
  }, [perfilAcceso]);

  const userModalidad: ModalidadColaborador = useMemo(() => {
    return perfilAcceso?.modalidad === 'COMISION_CIERRE' ? 'COMISION_CIERRE' : 'BASICO_BONOS';
  }, [perfilAcceso]);

  const allowedTabs = useMemo(() => {
    if (userRole === 'admin') return ADMIN_TABS;
    if (userRole === 'asistente') {
      return userModalidad === 'COMISION_CIERRE' ? COMERCIAL_ASSISTANT_TABS : BASICO_ASSISTANT_TABS;
    }
    return new Set<string>();
  }, [userRole, userModalidad]);

  const clearAllListeners = useCallback(() => {
    unsubscribersRef.current.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // ignore
      }
    });
    unsubscribersRef.current = [];
  }, []);

  const resetAllDataState = useCallback(() => {
    setAsistentes([]);
    setCitas([]);
    setConfig(DEFAULT_CONFIG);
    setLiquidaciones([]);
    setAuditLogs([]);
    setPerfilesAcceso([]);
    setBovedaAccesos([]);
    setVaultPassphrase('');
    setOperaciones([]);
    setDatosEconomicos([]);
    setLiquidacionesComerciales([]);
    setPreselectedCitaForOp(null);
    setSyncError(null);
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    purgeLegacyGlobalCache();
  }, []);

  useEffect(() => {
    const onOnline = () => setCloudOnline(true);
    const onOffline = () => setCloudOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const navigateToTab = useCallback(
    (nextTab: string) => {
      if (!allowedTabs.has(nextTab)) {
        setActiveTab('dashboard');
        if (window.location.hash) {
          window.history.replaceState(null, '', '#dashboard');
        }
        return;
      }
      setActiveTab(nextTab);
    },
    [allowedTabs]
  );

  useEffect(() => {
    if (userRole && !allowedTabs.has(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [userRole, allowedTabs, activeTab]);

  useEffect(() => {
    const handleHashChange = () => {
      const hashTab = window.location.hash.replace('#', '').trim();
      if (!hashTab || !userRole) return;
      if (!allowedTabs.has(hashTab)) {
        setActiveTab('dashboard');
        window.history.replaceState(null, '', '#dashboard');
      } else {
        setActiveTab(hashTab);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [userRole, allowedTabs]);

  // Suscripciones en tiempo real estrictamente acotadas por rol y UID
  const attachScopedSubscriptions = useCallback(
    (uid: string, perfil: PerfilAcceso) => {
      clearAllListeners();
      setIsSyncing(true);
      setSyncError(null);

      setCitas(readScopedCache<Cita[]>(uid, 'citas', []));
      setAsistentes(readScopedCache<Asistente[]>(uid, 'asistentes', []));

      const unsubs: Array<() => void> = [];

      if (perfil.role === 'ADMIN') {
        setConfig(normalizeConfig(readScopedCache<ConfigGeneral>(uid, 'config', DEFAULT_CONFIG)));
        setLiquidaciones(readScopedCache<LiquidacionMensual[]>(uid, 'liquidaciones', []));
        setAuditLogs(readScopedCache<AuditLog[]>(uid, 'audit_logs', []));
        setOperaciones(readScopedCache<OperacionComercial[]>(uid, 'operaciones', []));
        setDatosEconomicos(readScopedCache<DatosEconomicosOperacion[]>(uid, 'datos_economicos', []));
        setLiquidacionesComerciales(
          readScopedCache<LiquidacionComercial[]>(uid, 'liquidaciones_comerciales', [])
        );

        // 1. config_general
        unsubs.push(
          onSnapshot(
            doc(db, 'config_general', WORKSPACE_ID),
            async (snap) => {
              if (snap.exists()) {
                const cloudCfg = normalizeConfig(snap.data() as ConfigGeneral);
                setConfig(cloudCfg);
                writeScopedCache(uid, 'config', cloudCfg);
                try {
                  await setDoc(
                    doc(db, 'config_operativa', WORKSPACE_ID),
                    cleanFirestoreObject(buildConfigOperativa(cloudCfg)),
                    { merge: true }
                  );
                } catch {
                  // ignore non-critical sync
                }
              } else {
                const initCfg = normalizeConfig(DEFAULT_CONFIG);
                setConfig(initCfg);
                try {
                  const batch = writeBatch(db);
                  batch.set(
                    doc(db, 'config_general', WORKSPACE_ID),
                    cleanFirestoreObject({ ...initCfg, ownerId: WORKSPACE_ID })
                  );
                  batch.set(
                    doc(db, 'config_operativa', WORKSPACE_ID),
                    cleanFirestoreObject(buildConfigOperativa(initCfg))
                  );
                  await batch.commit();
                } catch (err) {
                  handleFirestoreError(err, OperationType.WRITE, `config_general/${WORKSPACE_ID}`);
                }
              }
              setCloudOnline(true);
              setIsSyncing(false);
            },
            (err) => {
              setSyncError(
                handleFirestoreError(err, OperationType.GET, `config_general/${WORKSPACE_ID}`)
              );
              setIsSyncing(false);
            }
          )
        );

        // 2. asistentes
        unsubs.push(
          onSnapshot(
            query(collection(db, 'asistentes'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as Asistente);
              setAsistentes(list);
              writeScopedCache(uid, 'asistentes', list);
              setCloudOnline(true);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'asistentes')
          )
        );

        // 3. citas
        unsubs.push(
          onSnapshot(
            query(collection(db, 'citas'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as Cita);
              setCitas(list);
              writeScopedCache(uid, 'citas', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'citas')
          )
        );

        // 4. liquidaciones (Planilla BASICO_BONOS)
        unsubs.push(
          onSnapshot(
            query(collection(db, 'liquidaciones'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as LiquidacionMensual);
              setLiquidaciones(list);
              writeScopedCache(uid, 'liquidaciones', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'liquidaciones')
          )
        );

        // 5. operaciones_comerciales
        unsubs.push(
          onSnapshot(
            query(collection(db, 'operaciones_comerciales'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as OperacionComercial);
              setOperaciones(list);
              writeScopedCache(uid, 'operaciones', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'operaciones_comerciales')
          )
        );

        // 6. datos_economicos_operacion
        unsubs.push(
          onSnapshot(
            query(collection(db, 'datos_economicos_operacion'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as DatosEconomicosOperacion);
              setDatosEconomicos(list);
              writeScopedCache(uid, 'datos_economicos', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'datos_economicos_operacion')
          )
        );

        // 7. liquidaciones_comerciales
        unsubs.push(
          onSnapshot(
            query(collection(db, 'liquidaciones_comerciales'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as LiquidacionComercial);
              setLiquidacionesComerciales(list);
              writeScopedCache(uid, 'liquidaciones_comerciales', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'liquidaciones_comerciales')
          )
        );

        // 8. perfiles_acceso
        unsubs.push(
          onSnapshot(
            query(collection(db, 'perfiles_acceso'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as PerfilAcceso);
              setPerfilesAcceso(list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'perfiles_acceso')
          )
        );

        // 8B. boveda_accesos (cifrada con AES-256-GCM en cliente, nunca en caché local)
        unsubs.push(
          onSnapshot(
            query(collection(db, 'boveda_accesos'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as BovedaAcceso);
              setBovedaAccesos(list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'boveda_accesos')
          )
        );

        // 9. audit_logs
        unsubs.push(
          onSnapshot(
            query(collection(db, 'audit_logs'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs
                .map((d) => d.data() as AuditLog)
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
              setAuditLogs(list);
              writeScopedCache(uid, 'audit_logs', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
          )
        );
      } else {
        // ASISTENTE: suscripciones estrictamente limitadas a su propio UID
        unsubs.push(
          onSnapshot(
            doc(db, 'config_operativa', WORKSPACE_ID),
            (snap) => {
              if (snap.exists()) {
                const opCfg = snap.data() as ConfigOperativa;
                setConfig((prev) =>
                  normalizeConfig({
                    ...prev,
                    nombreEmpresa: opCfg.nombreEmpresa || prev.nombreEmpresa,
                    rucEmpresa: opCfg.rucEmpresa || prev.rucEmpresa,
                    permisosAsistente: opCfg.permisosAsistente || DEFAULT_PERMISOS_ASISTENTE,
                    permisosAsistenteComercial:
                      opCfg.permisosAsistenteComercial || DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
                  })
                );
              }
              setCloudOnline(true);
              setIsSyncing(false);
            },
            (err) => {
              handleFirestoreError(err, OperationType.GET, `config_operativa/${WORKSPACE_ID}`);
              setIsSyncing(false);
            }
          )
        );

        if (perfil.asistenteId) {
          unsubs.push(
            onSnapshot(
              doc(db, 'asistentes', perfil.asistenteId),
              (snap) => {
                if (snap.exists()) {
                  const ownAs = snap.data() as Asistente;
                  setAsistentes([ownAs]);
                  writeScopedCache(uid, 'asistentes', [ownAs]);
                } else {
                  setAsistentes([]);
                }
              },
              (err) =>
                handleFirestoreError(err, OperationType.GET, `asistentes/${perfil.asistenteId}`)
            )
          );
        }

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'citas'),
              where('ownerId', '==', WORKSPACE_ID),
              where('asistenteAuthUid', '==', uid)
            ),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as Cita);
              setCitas(list);
              writeScopedCache(uid, 'citas', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'citas (scoped)')
          )
        );

        if (perfil.modalidad === 'COMISION_CIERRE') {
          setOperaciones(readScopedCache<OperacionComercial[]>(uid, 'operaciones', []));
          setDatosEconomicos(readScopedCache<DatosEconomicosOperacion[]>(uid, 'datos_economicos', []));
          setLiquidacionesComerciales(
            readScopedCache<LiquidacionComercial[]>(uid, 'liquidaciones_comerciales', [])
          );

          unsubs.push(
            onSnapshot(
              query(
                collection(db, 'operaciones_comerciales'),
                where('ownerId', '==', WORKSPACE_ID),
                where('asistenteOrigenUid', '==', uid)
              ),
              (snap) => {
                const list = snap.docs.map((d) => d.data() as OperacionComercial);
                setOperaciones(list);
                writeScopedCache(uid, 'operaciones', list);
              },
              (err) =>
                handleFirestoreError(err, OperationType.LIST, 'operaciones_comerciales (scoped)')
            )
          );

          unsubs.push(
            onSnapshot(
              query(
                collection(db, 'datos_economicos_operacion'),
                where('ownerId', '==', WORKSPACE_ID),
                where('asistenteOrigenUid', '==', uid)
              ),
              (snap) => {
                const list = snap.docs.map((d) => d.data() as DatosEconomicosOperacion);
                setDatosEconomicos(list);
                writeScopedCache(uid, 'datos_economicos', list);
              },
              (err) =>
                handleFirestoreError(err, OperationType.LIST, 'datos_economicos_operacion (scoped)')
            )
          );

          unsubs.push(
            onSnapshot(
              query(
                collection(db, 'liquidaciones_comerciales'),
                where('ownerId', '==', WORKSPACE_ID),
                where('asistenteAuthUid', '==', uid)
              ),
              (snap) => {
                const list = snap.docs.map((d) => d.data() as LiquidacionComercial);
                setLiquidacionesComerciales(list);
                writeScopedCache(uid, 'liquidaciones_comerciales', list);
              },
              (err) =>
                handleFirestoreError(err, OperationType.LIST, 'liquidaciones_comerciales (scoped)')
            )
          );
        }
      }

      unsubscribersRef.current = unsubs;
    },
    [clearAllListeners]
  );

  // Resolver perfil de acceso en Firebase Auth + Firestore
  const resolveAuthenticatedProfile = useCallback(
    async (currentUser: User) => {
      // Cerrar silenciosamente sesiones anónimas heredadas de la versión anterior
      if (currentUser.isAnonymous || !currentUser.email) {
        await signOut(auth).catch(() => {});
        setPerfilAcceso(null);
        setCloudOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
        return;
      }

      setIsSyncing(true);
      setAuthError(null);

      try {
        try {
          await currentUser.reload();
        } catch {
          // continuar con el estado actual si reload falla
        }

        const refreshedUser = auth.currentUser || currentUser;
        const emailLower = (refreshedUser.email || '').trim().toLowerCase();

        // Verificación de correo obligatoria únicamente para la cuenta administradora principal
        if (emailLower === BOOTSTRAP_ADMIN_EMAIL && !refreshedUser.emailVerified) {
          try {
            await sendEmailVerification(refreshedUser);
          } catch {
            // puede lanzar auth/too-many-requests si ya se envió recientemente
          }
          await signOut(auth);
          setPerfilAcceso(null);
          setAuthNotice(
            `Su correo administrador (${refreshedUser.email}) aún no ha sido verificado. Revise su bandeja de entrada o carpeta de spam, haga clic en el enlace de verificación y vuelva a iniciar sesión.`
          );
          setIsSyncing(false);
          return;
        }

        const reachable = await testConnection();
        setCloudOnline(reachable || (typeof navigator !== 'undefined' ? navigator.onLine : true));

        const perfilRef = doc(db, 'perfiles_acceso', refreshedUser.uid);
        const perfilSnap = await getDoc(perfilRef);

        let resolvedPerfil: PerfilAcceso | null = null;

        if (perfilSnap.exists()) {
          resolvedPerfil = perfilSnap.data() as PerfilAcceso;
        } else if (emailLower === BOOTSTRAP_ADMIN_EMAIL && refreshedUser.emailVerified) {
          const nowIso = new Date().toISOString();
          const adminPerfil: PerfilAcceso = {
            uid: refreshedUser.uid,
            ownerId: WORKSPACE_ID,
            email: emailLower,
            usuarioAcceso: emailLower,
            nombre: 'Oscar Russo',
            role: 'ADMIN',
            activo: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          const batch = writeBatch(db);
          batch.set(doc(db, 'admins', refreshedUser.uid), {
            uid: refreshedUser.uid,
            email: emailLower,
            createdAt: nowIso,
            ownerId: WORKSPACE_ID,
          });
          batch.set(perfilRef, cleanFirestoreObject(adminPerfil));
          await batch.commit();
          resolvedPerfil = adminPerfil;
        }

        if (!resolvedPerfil) {
          await signOut(auth);
          setPerfilAcceso(null);
          setAuthError(
            'Su cuenta no tiene un perfil autorizado en RE/MAX Power Expo. Solicite al administrador su usuario y contraseña.'
          );
          setIsSyncing(false);
          return;
        }

        if (resolvedPerfil.role === 'ADMIN' && !refreshedUser.emailVerified) {
          await signOut(auth);
          setPerfilAcceso(null);
          setAuthNotice(
            `La cuenta administradora (${refreshedUser.email}) requiere verificación de correo electrónico antes de ingresar.`
          );
          setIsSyncing(false);
          return;
        }

        if (!resolvedPerfil.activo) {
          await signOut(auth);
          setPerfilAcceso(null);
          setAuthError(
            'Su cuenta de acceso se encuentra desactivada o fue reemplazada por el administrador. Solicite sus credenciales vigentes.'
          );
          setIsSyncing(false);
          return;
        }

        if (activeUidRef.current && activeUidRef.current !== refreshedUser.uid) {
          clearScopedCache(activeUidRef.current);
        }
        activeUidRef.current = refreshedUser.uid;

        setPerfilAcceso(resolvedPerfil);
        setActiveTab('dashboard');
        attachScopedSubscriptions(refreshedUser.uid, resolvedPerfil);
      } catch (err: any) {
        const msg = handleFirestoreError(err, OperationType.GET, `perfiles_acceso/${currentUser.uid}`);
        setSyncError(msg);
        setAuthError(
          `No se pudo validar su perfil de acceso en Firestore (${err?.code || 'error de permisos o red'}). Verifique su conexión e intente nuevamente.`
        );
        await signOut(auth).catch(() => {});
        setPerfilAcceso(null);
      } finally {
        setIsSyncing(false);
      }
    },
    [attachScopedSubscriptions]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (isBootstrappingRef.current) {
        return;
      }
      if (!currentUser) {
        clearAllListeners();
        resetAllDataState();
        setUser(null);
        setPerfilAcceso(null);
        setCloudOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
        setAuthReady(true);
        return;
      }

      setUser(currentUser);
      await resolveAuthenticatedProfile(currentUser);
      setAuthReady(true);
    });

    return () => {
      unsubscribe();
      clearAllListeners();
    };
  }, [clearAllListeners, resetAllDataState, resolveAuthenticatedProfile]);

  // Reprogramación automática al día de hoy de re-llamadas vencidas
  useEffect(() => {
    if (!auth.currentUser || !perfilAcceso || !citas || citas.length === 0) return;
    const todayStr = getLocalDateString();
    const expiredIds = citas
      .filter(
        (c) =>
          c.estadoCita === EstadoCita.REPROGRAMAR &&
          (!c.fechaNuevaLlamada || c.fechaNuevaLlamada < todayStr)
      )
      .map((c) => c.id);

    if (expiredIds.length === 0) return;

    const batch = writeBatch(db);
    expiredIds.forEach((id) => {
      batch.set(doc(db, 'citas', id), { fechaNuevaLlamada: todayStr }, { merge: true });
    });
    batch.commit().catch(() => {});
  }, [citas, perfilAcceso]);

  // --- AUTENTICACIÓN ---

  const handleEmailLogin = async (identifier: string, password: string) => {
    setIsSubmittingAuth(true);
    setAuthError(null);
    setAuthNotice(null);
    setEmailProviderDisabled(false);
    try {
      const normalized = normalizeLoginIdentifier(identifier);
      if (!normalized.valid) {
        setAuthError(
          'Ingrese un usuario válido (mín. 3 caracteres, letras/números sin espacios) o un correo electrónico.'
        );
        return;
      }
      await signInWithEmailAndPassword(auth, normalized.authEmail, password);
    } catch (err: any) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      if (mapped.providerDisabled) setEmailProviderDisabled(true);
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleBootstrapAdminAccount = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== BOOTSTRAP_ADMIN_EMAIL) {
      setAuthError(
        `Solo el correo autorizado (${BOOTSTRAP_ADMIN_EMAIL}) puede activar la cuenta principal.`
      );
      return;
    }
    setIsSubmittingAuth(true);
    setAuthError(null);
    setAuthNotice(null);
    setEmailProviderDisabled(false);
    isBootstrappingRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await sendEmailVerification(cred.user);
      await signOut(auth);
      setAuthNotice(
        `Cuenta creada para ${cleanEmail}. Se envió un enlace de verificación a su correo electrónico. Haga clic en ese enlace y luego inicie sesión normalmente.`
      );
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        try {
          await sendPasswordResetEmail(auth, cleanEmail);
          setAuthNotice(
            `El correo ${cleanEmail} ya existe en Firebase Auth (por su acceso previo). Se acaba de enviar un enlace a su correo para definir su contraseña; una vez creada, vuelva a «Iniciar sesión» e ingrese con su correo y contraseña.`
          );
        } catch (resetErr: any) {
          const mapped = mapFirebaseAuthError(resetErr);
          setAuthError(mapped.message);
          if (mapped.providerDisabled) setEmailProviderDisabled(true);
        }
      } else {
        const mapped = mapFirebaseAuthError(err);
        setAuthError(mapped.message);
        if (mapped.providerDisabled) setEmailProviderDisabled(true);
      }
    } finally {
      isBootstrappingRef.current = false;
      setIsSubmittingAuth(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setIsSubmittingAuth(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      setAuthNotice(
        `Si el correo ${email.trim().toLowerCase()} está registrado, recibirá un enlace para restablecer su contraseña.`
      );
    } catch (err: any) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      if (mapped.providerDisabled) setEmailProviderDisabled(true);
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleConfirmLogout = async () => {
    setLogoutModalOpen(false);
    const uidToClear = auth.currentUser?.uid;
    clearAllListeners();
    clearScopedCache(uidToClear);
    purgeLegacyGlobalCache();
    activeUidRef.current = null;
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    resetAllDataState();
    setPerfilAcceso(null);
    setActiveTab('dashboard');
  };

  const handleRetrySync = async () => {
    if (auth.currentUser && perfilAcceso) {
      const reachable = await testConnection();
      setCloudOnline(reachable);
      if (reachable) {
        attachScopedSubscriptions(auth.currentUser.uid, perfilAcceso);
      }
    }
  };

  const buildAuditRecord = (
    action: AuditLog['action'],
    details: string,
    extra?: Partial<AuditLog>
  ): AuditLog => ({
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    timestamp: new Date().toISOString(),
    details,
    usuario: auth.currentUser?.email || perfilAcceso?.nombre || 'Usuario',
    ...extra,
  });

  // --- RRHH ---

  const handleSaveAsistente = async (as: Asistente) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: Asistente = {
        ...as,
        modalidad: getEffectiveModalidad(as),
      };
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'asistentes', payload.id),
        cleanFirestoreObject({ ...payload, ownerId: WORKSPACE_ID })
      );
      if (payload.authUid) {
        batch.set(
          doc(db, 'perfiles_acceso', payload.authUid),
          cleanFirestoreObject({
            nombre: payload.nombreCompleto,
            modalidad: payload.modalidad,
            activo: payload.activo,
            updatedAt: nowIso,
          }),
          { merge: true }
        );
      }
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.WRITE, `asistentes/${as.id}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleAsistenteActivo = async (as: Asistente, nextActivo: boolean) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedAs: Asistente = {
        ...as,
        activo: nextActivo,
      };
      const audit = buildAuditRecord(
        'GESTION_COLABORADOR',
        `${nextActivo ? 'Reactivación' : 'Desactivación lógica'} de ${as.nombreCompleto} (${getEffectiveModalidad(as)}). Historial y derechos económicos conservados.`,
        { asistenteNombre: as.nombreCompleto }
      );
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'asistentes', as.id),
        cleanFirestoreObject({ ...updatedAs, ownerId: WORKSPACE_ID })
      );
      if (as.authUid) {
        batch.set(
          doc(db, 'perfiles_acceso', as.authUid),
          { activo: nextActivo, updatedAt: nowIso },
          { merge: true }
        );
      }
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.UPDATE, `asistentes/${as.id}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteAsistente = async (id: string) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    setIsSyncing(true);
    try {
      await deleteDoc(doc(db, 'asistentes', id));
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.DELETE, `asistentes/${id}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUnlockVault = async (
    passphrase: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser) {
      return { ok: false, error: 'Solo el administrador puede desbloquear la bóveda.' };
    }
    const cleanPass = (passphrase || '').trim();
    if (cleanPass.length < 4) {
      return { ok: false, error: 'La clave maestra de bóveda debe tener al menos 4 caracteres.' };
    }
    if (bovedaAccesos.length > 0) {
      try {
        await decryptVaultPassword(bovedaAccesos[0], cleanPass);
      } catch {
        return {
          ok: false,
          error: 'Clave maestra de bóveda incorrecta. Intente nuevamente.',
        };
      }
    }
    setVaultPassphrase(cleanPass);
    return { ok: true };
  };

  const handleRevealVaultPassword = async (
    asistenteId: string,
    overridePassphrase?: string
  ): Promise<{ ok: boolean; password?: string; error?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser) {
      return { ok: false, error: 'Acceso restringido al administrador.' };
    }
    const entry = bovedaAccesos.find((b) => b.asistenteId === asistenteId || b.id === asistenteId);
    if (!entry) {
      return {
        ok: false,
        error:
          'Esta cuenta fue creada antes de activar la bóveda. Use «Nuevo usuario / clave» para asignarle una contraseña y guardarla cifrada.',
      };
    }
    const effectivePass = (overridePassphrase || vaultPassphrase || '').trim();
    if (!effectivePass) {
      return { ok: false, error: 'LOCKED' };
    }
    try {
      const decrypted = await decryptVaultPassword(entry, effectivePass);
      if (overridePassphrase && overridePassphrase.trim() !== vaultPassphrase) {
        setVaultPassphrase(effectivePass);
      }
      return { ok: true, password: decrypted };
    } catch {
      return { ok: false, error: 'Clave maestra de bóveda incorrecta.' };
    }
  };

  const handleResetVault = async (): Promise<void> => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    setIsSyncing(true);
    try {
      if (bovedaAccesos.length > 0) {
        const batch = writeBatch(db);
        bovedaAccesos.forEach((b) => {
          batch.delete(doc(db, 'boveda_accesos', b.id));
        });
        await batch.commit();
      }
      setVaultPassphrase('');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleProvisionAssistantAccount = async (
    asistente: Asistente,
    usernameOrEmailInput: string,
    password: string,
    masterPassphraseInput?: string
  ): Promise<{ ok: boolean; error?: string; uid?: string; email?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser) {
      return { ok: false, error: 'Solo el administrador puede crear cuentas de acceso.' };
    }
    const normalized = normalizeLoginIdentifier(usernameOrEmailInput);
    if (!normalized.valid) {
      return {
        ok: false,
        error:
          'Ingrese un usuario válido (mín. 3 caracteres: letras, números, punto o guion, sin espacios) o un correo electrónico.',
      };
    }
    if (!password || password.length < 6) {
      return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
    }

    const effectiveVaultPass = (masterPassphraseInput || vaultPassphrase || '').trim();
    if (effectiveVaultPass.length < 4) {
      return {
        ok: false,
        error:
          'Defina o ingrese su clave maestra de bóveda (mín. 4 caracteres) para poder consultar esta contraseña cuando lo necesite.',
      };
    }

    // Si ya existen registros en bóveda y la bóveda estaba bloqueada, validar coherencia de clave maestra
    if (bovedaAccesos.length > 0 && !vaultPassphrase) {
      try {
        await decryptVaultPassword(bovedaAccesos[0], effectiveVaultPass);
      } catch {
        return {
          ok: false,
          error:
            'La clave maestra de bóveda no coincide con la bóveda existente. Ingrese la misma clave maestra o reinicie la bóveda.',
        };
      }
    }

    try {
      setIsSyncing(true);
      const encryptedVault = await encryptVaultPassword(password, effectiveVaultPass);

      const secondaryAuth = getSecondaryAuth();
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        normalized.authEmail,
        password
      );
      const newUid = cred.user.uid;
      await signOut(secondaryAuth);

      const nowIso = new Date().toISOString();
      const modalidad = getEffectiveModalidad(asistente);
      const previousUid = asistente.authUid;
      const isReplacing = Boolean(previousUid && previousUid !== newUid);

      const perfilDoc: PerfilAcceso = {
        uid: newUid,
        ownerId: WORKSPACE_ID,
        email: normalized.authEmail,
        usuarioAcceso: normalized.displayUsername,
        nombre: asistente.nombreCompleto,
        role: 'ASISTENTE',
        modalidad,
        asistenteId: asistente.id,
        activo: asistente.activo,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const bovedaDoc: BovedaAcceso = {
        id: asistente.id,
        ownerId: WORKSPACE_ID,
        asistenteId: asistente.id,
        asistenteAuthUid: newUid,
        usuarioAcceso: normalized.displayUsername,
        salt: encryptedVault.salt,
        iv: encryptedVault.iv,
        ciphertext: encryptedVault.ciphertext,
        updatedAt: nowIso,
      };

      const audit = buildAuditRecord(
        'GESTION_COLABORADOR',
        `${isReplacing ? 'Credenciales de acceso actualizadas' : 'Usuario y contraseña creados'} por el administrador para ${asistente.nombreCompleto} (usuario: ${normalized.displayUsername}) · Modalidad: ${modalidad}. Acceso inmediato habilitado.`,
        { asistenteNombre: asistente.nombreCompleto }
      );

      const batch = writeBatch(db);
      batch.set(doc(db, 'perfiles_acceso', newUid), cleanFirestoreObject(perfilDoc));
      batch.set(doc(db, 'boveda_accesos', asistente.id), cleanFirestoreObject(bovedaDoc));

      if (isReplacing && previousUid) {
        const oldPerfil = perfilesAcceso.find((p) => p.uid === previousUid);
        if (oldPerfil) {
          batch.set(
            doc(db, 'perfiles_acceso', previousUid),
            cleanFirestoreObject({
              ...oldPerfil,
              activo: false,
              updatedAt: nowIso,
            })
          );
        }
      }

      batch.set(
        doc(db, 'asistentes', asistente.id),
        cleanFirestoreObject({
          ...asistente,
          correo:
            !asistente.correo && !normalized.isCustomUsername
              ? normalized.authEmail
              : asistente.correo || '',
          authUid: newUid,
          usuarioAcceso: normalized.displayUsername,
          modalidad,
          ownerId: WORKSPACE_ID,
        })
      );

      citas
        .filter((c) => c.asistenteId === asistente.id && c.asistenteAuthUid !== newUid)
        .forEach((c) => {
          batch.set(doc(db, 'citas', c.id), { asistenteAuthUid: newUid }, { merge: true });
        });

      operaciones
        .filter((o) => o.asistenteOrigenId === asistente.id && o.asistenteOrigenUid !== newUid)
        .forEach((o) => {
          batch.set(
            doc(db, 'operaciones_comerciales', o.id),
            { asistenteOrigenUid: newUid },
            { merge: true }
          );
        });

      datosEconomicos
        .filter(
          (d) =>
            d.asistenteOrigenId === asistente.id &&
            d.asistenteOrigenUid !== newUid &&
            d.estadoEconomico !== 'PAGADA'
        )
        .forEach((d) => {
          batch.set(
            doc(db, 'datos_economicos_operacion', d.id),
            { asistenteOrigenUid: newUid },
            { merge: true }
          );
        });

      liquidacionesComerciales
        .filter(
          (l) =>
            l.asistenteId === asistente.id &&
            l.asistenteAuthUid !== newUid &&
            l.estadoEconomico !== 'PAGADA'
        )
        .forEach((l) => {
          batch.set(
            doc(db, 'liquidaciones_comerciales', l.id),
            { asistenteAuthUid: newUid },
            { merge: true }
          );
        });

      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();

      if (!vaultPassphrase) {
        setVaultPassphrase(effectiveVaultPass);
      }

      return { ok: true, uid: newUid, email: normalized.displayUsername };
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        return {
          ok: false,
          error: `El usuario «${normalized.displayUsername}» ya está registrado. Elija otro nombre de usuario (por ejemplo, agregando un apellido o número).`,
        };
      }
      const mapped = mapFirebaseAuthError(err);
      return { ok: false, error: mapped.message };
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSendAssistantPasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser) {
      return { ok: false, error: 'Solo el administrador puede restablecer contraseñas.' };
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'El correo del colaborador no es válido.' };
    }
    try {
      setIsSyncing(true);
      await sendPasswordResetEmail(auth, cleanEmail);
      const audit = buildAuditRecord(
        'GESTION_COLABORADOR',
        `Se envió un enlace de restablecimiento de contraseña a ${cleanEmail}.`
      );
      await setDoc(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      return { ok: true };
    } catch (err: any) {
      const mapped = mapFirebaseAuthError(err);
      return { ok: false, error: mapped.message };
    } finally {
      setIsSyncing(false);
    }
  };

  // --- PROSPECCIÓN / CITAS + DUPLICADO GLOBAL SIN FILTRAR PII ---

  const handleCheckGlobalDuplicatePhone = useCallback(
    async (phone: string, excludeCitaId?: string): Promise<boolean> => {
      const normalized = normalizePhoneNumber(phone);
      if (normalized.length < 7) return false;

      const localMatch = citas.some(
        (c) => c.id !== excludeCitaId && normalizePhoneNumber(c.clienteCelular) === normalized
      );
      if (localMatch) return true;

      if (!auth.currentUser) return false;
      try {
        const hash = await hashPhoneSHA256(normalized);
        if (!hash) return false;
        const snap = await getDoc(doc(db, 'telefonos_registrados', hash));
        if (!snap.exists()) return false;
        // Si editamos una cita propia cuyo teléfono no cambió, no marcar como duplicado
        if (excludeCitaId) {
          const existingOwn = citas.find((c) => c.id === excludeCitaId);
          if (existingOwn && normalizePhoneNumber(existingOwn.clienteCelular) === normalized) {
            return false;
          }
        }
        return true;
      } catch {
        return false;
      }
    },
    [citas]
  );

  const handleSaveCita = async (cita: Cita) => {
    if (!auth.currentUser || !perfilAcceso) return;
    setIsSyncing(true);
    try {
      const existing = citas.find((c) => c.id === cita.id);
      const assignedAs = asistentes.find((a) => a.id === cita.asistenteId);
      const authUidToStore =
        cita.asistenteAuthUid ||
        assignedAs?.authUid ||
        (userRole === 'asistente' ? auth.currentUser.uid : undefined);

      const normalizedPhone = normalizePhoneNumber(cita.clienteCelular);
      const newHash = normalizedPhone.length >= 7 ? await hashPhoneSHA256(normalizedPhone) : '';
      const oldNormalized = existing ? normalizePhoneNumber(existing.clienteCelular) : '';
      const oldHash =
        oldNormalized && oldNormalized !== normalizedPhone
          ? await hashPhoneSHA256(oldNormalized)
          : '';

      const payload: Cita = {
        ...cita,
        asistenteAuthUid: authUidToStore,
        modalidadOrigen:
          cita.modalidadOrigen ||
          (assignedAs ? getEffectiveModalidad(assignedAs) : userModalidad),
      };

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'citas', payload.id),
        cleanFirestoreObject({ ...payload, ownerId: WORKSPACE_ID })
      );

      if (newHash && (!existing || oldNormalized !== normalizedPhone)) {
        batch.set(
          doc(db, 'telefonos_registrados', newHash),
          cleanFirestoreObject({
            hash: newHash,
            ownerId: WORKSPACE_ID,
            asistenteOrigenUid: authUidToStore || auth.currentUser.uid,
            asistenteOrigenId: payload.asistenteId,
            createdAt: new Date().toISOString(),
          })
        );
      }

      if (oldHash && userRole === 'admin') {
        batch.delete(doc(db, 'telefonos_registrados', oldHash));
      }

      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.WRITE, `citas/${cita.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteCita = async (id: string) => {
    if (!auth.currentUser) return;
    setIsSyncing(true);
    try {
      const target = citas.find((c) => c.id === id);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'citas', id));
      if (target && userRole === 'admin') {
        const norm = normalizePhoneNumber(target.clienteCelular);
        if (norm.length >= 7) {
          const hash = await hashPhoneSHA256(norm);
          if (hash) {
            batch.delete(doc(db, 'telefonos_registrados', hash));
          }
        }
      }
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.DELETE, `citas/${id}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePromoteCitaToOperacion = (cita: Cita) => {
    setPreselectedCitaForOp(cita.id);
    navigateToTab('operaciones');
  };

  // --- OPERACIONES INMOBILIARIAS Y COMISIONES COMERCIALES ---

  const handleSaveOperacion = async (op: OperacionComercial, auditDetail: string) => {
    if (!auth.currentUser || !perfilAcceso) return;
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: OperacionComercial = {
        ...op,
        ownerId: WORKSPACE_ID,
        fechaUltimaActualizacion: nowIso,
        fechaCreacion: op.fechaCreacion || nowIso,
      };
      const audit = buildAuditRecord('OPERACION_COMERCIAL', auditDetail, {
        asistenteNombre: payload.asistenteOrigenNombre,
      });

      const batch = writeBatch(db);
      batch.set(doc(db, 'operaciones_comerciales', payload.id), cleanFirestoreObject(payload));
      if (payload.citaId) {
        const linkedCita = citas.find((c) => c.id === payload.citaId);
        const shouldLinkCita =
          linkedCita &&
          linkedCita.operacionComercialId !== payload.id &&
          (userRole === 'admin' || linkedCita.estadoCierre !== EstadoCierre.LIQUIDADO);
        if (shouldLinkCita) {
          batch.set(
            doc(db, 'citas', payload.citaId),
            { operacionComercialId: payload.id },
            { merge: true }
          );
        }
      }
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `operaciones_comerciales/${op.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteOperacionComercial = async (
    op: OperacionComercial,
    options?: { deleteOriginCita?: boolean }
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede eliminar operaciones comerciales.');
    }
    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'operaciones_comerciales', op.id));

      // Eliminar snapshot económico vinculado (si existe)
      const econIdsToDelete = new Set<string>([op.id]);
      datosEconomicos.forEach((d) => {
        if (d.operacionId === op.id || d.id === op.id) econIdsToDelete.add(d.id);
      });
      econIdsToDelete.forEach((id) => {
        batch.delete(doc(db, 'datos_economicos_operacion', id));
      });

      // Eliminar liquidación comercial vinculada (si existe)
      const liqComIdsToDelete = new Set<string>([op.id]);
      liquidacionesComerciales.forEach((l) => {
        if (l.operacionId === op.id || l.id === op.id) liqComIdsToDelete.add(l.id);
      });
      liqComIdsToDelete.forEach((id) => {
        batch.delete(doc(db, 'liquidaciones_comerciales', id));
      });

      // Gestionar cita de origen (eliminar con índice de teléfono o solo desvincular)
      const linkedCita = op.citaId ? citas.find((c) => c.id === op.citaId) : undefined;
      if (linkedCita) {
        if (options?.deleteOriginCita) {
          batch.delete(doc(db, 'citas', linkedCita.id));
          const normPhone = normalizePhoneNumber(linkedCita.clienteCelular);
          if (normPhone.length >= 7) {
            const hash = await hashPhoneSHA256(normPhone);
            if (hash) {
              batch.delete(doc(db, 'telefonos_registrados', hash));
            }
          }
        } else {
          batch.update(doc(db, 'citas', linkedCita.id), {
            operacionComercialId: deleteField(),
          });
        }
      }

      const audit = buildAuditRecord(
        'OPERACION_COMERCIAL',
        `Eliminación definitiva de operación ${op.inmuebleCodigo} (${op.asistenteOrigenNombre}), incluyendo cierre económico y liquidación comercial vinculada${
          options?.deleteOriginCita && linkedCita ? ' + registro de cita de origen' : ''
        }.`,
        { asistenteNombre: op.asistenteOrigenNombre }
      );
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );

      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.DELETE, `operaciones_comerciales/${op.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveDatosEconomicos = async (
    econ: DatosEconomicosOperacion,
    opUpdated: OperacionComercial,
    auditDetail: string
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede registrar datos económicos de cierre.');
    }
    if (!cloudOnline) {
      throw new Error(
        'Sin conexión confirmada con la nube. Restablezca conectividad antes de guardar el cálculo económico.'
      );
    }
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const econPayload: DatosEconomicosOperacion = {
        ...econ,
        ownerId: WORKSPACE_ID,
        updatedAt: nowIso,
      };
      const opPayload: OperacionComercial = {
        ...opUpdated,
        ownerId: WORKSPACE_ID,
        fechaUltimaActualizacion: nowIso,
      };
      const audit = buildAuditRecord('OPERACION_COMERCIAL', auditDetail, {
        asistenteNombre: opPayload.asistenteOrigenNombre,
        monto: econPayload.importeAsistente,
        moneda: econPayload.moneda,
      });

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'datos_economicos_operacion', econPayload.id),
        cleanFirestoreObject(econPayload)
      );
      batch.set(doc(db, 'operaciones_comerciales', opPayload.id), cleanFirestoreObject(opPayload));
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `datos_economicos_operacion/${econ.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRegisterFullCollection = async (
    econ: DatosEconomicosOperacion,
    payload: {
      fechaCobro: string;
      importeCobrado: number;
      cobroObservacion: string;
      cobroSustentoUrl?: string;
      cobroSustentoNombre?: string;
      cobroSustentoPath?: string;
    }
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede registrar el cobro efectivo.');
    }
    if (!cloudOnline) {
      throw new Error('Se requiere conexión activa a la nube para confirmar el cobro efectivo.');
    }
    if (econ.estadoEconomico === 'PAGADA') {
      throw new Error('Esta operación ya fue pagada y no admite nuevo registro de cobro.');
    }

    const check = validateFullCollectionMatch(payload.importeCobrado, econ.partePropia);
    if (!check.ok) {
      throw new Error(check.error || 'El importe cobrado no coincide con la parte propia esperada.');
    }

    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedEcon: DatosEconomicosOperacion = {
        ...econ,
        fechaCobro: payload.fechaCobro,
        importeCobrado: payload.importeCobrado,
        cobroObservacion: payload.cobroObservacion,
        cobroSustentoUrl: payload.cobroSustentoUrl || econ.cobroSustentoUrl,
        cobroSustentoNombre: payload.cobroSustentoNombre || econ.cobroSustentoNombre,
        cobroSustentoPath: payload.cobroSustentoPath || econ.cobroSustentoPath,
        estadoEconomico: 'RXH_PENDIENTE',
        updatedAt: nowIso,
      };
      const audit = buildAuditRecord(
        'COBRO_COMERCIAL',
        `Cobro íntegro confirmado (${econ.moneda} ${payload.importeCobrado.toFixed(2)}) para ${econ.codigoInmueble} el ${payload.fechaCobro}. Habilitada carga de RxH.`,
        {
          asistenteNombre: econ.asistenteOrigenNombre,
          monto: payload.importeCobrado,
          moneda: econ.moneda,
        }
      );

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'datos_economicos_operacion', updatedEcon.id),
        cleanFirestoreObject({ ...updatedEcon, ownerId: WORKSPACE_ID })
      );
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `datos_economicos_operacion/${econ.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveRxhComercial = async (
    econ: DatosEconomicosOperacion,
    liq: LiquidacionComercial,
    validateNow: boolean
  ) => {
    if (!auth.currentUser || !perfilAcceso) return;
    if (!cloudOnline) {
      throw new Error('Se requiere conexión activa a la nube para guardar o validar el RxH.');
    }
    if (validateNow && userRole !== 'admin') {
      throw new Error('Solo el administrador puede validar el RxH.');
    }

    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const nextEstadoEcon: EstadoEconomicoOperacion =
        validateNow && liq.rxhEstado === 'VALIDADO' ? 'PENDIENTE_PAGO' : 'RXH_PENDIENTE';

      const finalLiq: LiquidacionComercial = {
        ...liq,
        ownerId: WORKSPACE_ID,
        estadoEconomico: userRole === 'admin' ? nextEstadoEcon : liq.estadoEconomico,
        updatedAt: nowIso,
      };

      const audit = buildAuditRecord(
        'ENTREGA_RHE',
        validateNow
          ? `RxH N.° ${finalLiq.rxhNumero} validado por el administrador (${finalLiq.moneda} ${finalLiq.importeComisionNeto.toFixed(2)}) para ${finalLiq.asistenteNombre} · ${finalLiq.codigoInmueble}.`
          : `RxH N.° ${finalLiq.rxhNumero} registrado (${finalLiq.moneda} ${finalLiq.importeComisionNeto.toFixed(2)}) para ${finalLiq.asistenteNombre} · ${finalLiq.codigoInmueble}.`,
        {
          asistenteNombre: finalLiq.asistenteNombre,
          monto: finalLiq.importeComisionNeto,
          moneda: finalLiq.moneda,
        }
      );

      const batch = writeBatch(db);
      batch.set(doc(db, 'liquidaciones_comerciales', finalLiq.id), cleanFirestoreObject(finalLiq));

      if (userRole === 'admin') {
        batch.set(
          doc(db, 'datos_economicos_operacion', econ.id),
          {
            estadoEconomico: nextEstadoEcon,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }

      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `liquidaciones_comerciales/${liq.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmSingleCommissionPayment = async (
    econ: DatosEconomicosOperacion,
    liq: LiquidacionComercial,
    paymentData: {
      fechaPago: string;
      referenciaPago: string;
      observaciones: string;
    }
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede confirmar el pago único de comisión.');
    }
    if (!cloudOnline) {
      throw new Error('No se puede confirmar un pago de comisión sin conexión activa con la nube.');
    }

    const adminEmail = auth.currentUser.email || 'Oscar Russo';
    setIsSyncing(true);

    try {
      await runTransaction(db, async (tx) => {
        const econRef = doc(db, 'datos_economicos_operacion', econ.id);
        const liqRef = doc(db, 'liquidaciones_comerciales', liq.id);
        const [econSnap, liqSnap] = await Promise.all([tx.get(econRef), tx.get(liqRef)]);

        if (!econSnap.exists() || !liqSnap.exists()) {
          throw new Error(
            'No se encontraron los registros económicos y de RxH necesarios para confirmar el pago.'
          );
        }

        const freshEcon = econSnap.data() as DatosEconomicosOperacion;
        const freshLiq = liqSnap.data() as LiquidacionComercial;

        if (freshEcon.estadoEconomico === 'PAGADA' || freshLiq.estadoEconomico === 'PAGADA') {
          throw new Error(
            'Esta operación ya fue pagada anteriormente. El sistema bloquea pagos duplicados.'
          );
        }

        const eligibility = validateSinglePayoutEligibility(
          freshEcon,
          freshLiq,
          freshEcon.importeAsistente
        );
        if (!eligibility.ok) {
          throw new Error(
            eligibility.error || 'La operación no cumple los requisitos de pago único.'
          );
        }

        const nowIso = new Date().toISOString();
        const auditId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const auditDoc: AuditLog = {
          id: auditId,
          action: 'LIQUIDACION_COMERCIAL',
          timestamp: nowIso,
          details: `Pago único confirmado (${freshLiq.moneda} ${freshLiq.importeComisionNeto.toFixed(2)}) a ${freshLiq.asistenteNombre} · ${freshLiq.codigoInmueble} · RxH ${freshLiq.rxhNumero} · Ref: ${paymentData.referenciaPago} · Fecha: ${paymentData.fechaPago}.`,
          usuario: adminEmail,
          asistenteNombre: freshLiq.asistenteNombre,
          monto: freshLiq.importeComisionNeto,
          moneda: freshLiq.moneda,
        };

        tx.set(
          econRef,
          {
            estadoEconomico: 'PAGADA',
            updatedAt: nowIso,
          },
          { merge: true }
        );

        tx.set(
          liqRef,
          {
            estadoEconomico: 'PAGADA',
            fechaPago: paymentData.fechaPago,
            referenciaPago: paymentData.referenciaPago,
            observaciones: paymentData.observaciones,
            pagadoPor: adminEmail,
            updatedAt: nowIso,
          },
          { merge: true }
        );

        tx.set(
          doc(db, 'audit_logs', auditId),
          cleanFirestoreObject({ ...auditDoc, ownerId: WORKSPACE_ID })
        );
      });
      setCloudOnline(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `liquidaciones_comerciales/${liq.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddCompensatoryAdjustment = async (
    liq: LiquidacionComercial,
    ajuste: AjusteCompensatorioComision
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede registrar ajustes compensatorios.');
    }
    if (!cloudOnline) {
      throw new Error('Se requiere conexión activa a la nube para registrar un ajuste compensatorio.');
    }
    if (liq.estadoEconomico !== 'PAGADA') {
      throw new Error('Los ajustes compensatorios solo aplican sobre liquidaciones ya pagadas.');
    }

    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedAjustes = [...(liq.ajustesCompensatorios || []), ajuste];
      const audit = buildAuditRecord(
        'LIQUIDACION_COMERCIAL',
        `Ajuste compensatorio (${ajuste.moneda} ${ajuste.monto.toFixed(2)}) sobre liquidación pagada de ${liq.asistenteNombre} (${liq.codigoInmueble}): ${ajuste.motivo}`,
        {
          asistenteNombre: liq.asistenteNombre,
          monto: ajuste.monto,
          moneda: ajuste.moneda,
        }
      );

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'liquidaciones_comerciales', liq.id),
        cleanFirestoreObject({
          ajustesCompensatorios: updatedAjustes,
          updatedAt: nowIso,
        }),
        { merge: true }
      );
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `liquidaciones_comerciales/${liq.id}`);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  // --- PLANILLA DINÁMICA (BASICO_BONOS — PRESERVADA INTACTA) ---

  const handleUpdateLiquidacion = async (
    liq: LiquidacionMensual,
    customAudit?: Partial<AuditLog>
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    const originalLiq = liquidaciones.find((item) => item.id === liq.id);
    let newAuditRecord: AuditLog | null = null;

    if (customAudit && customAudit.details) {
      newAuditRecord = buildAuditRecord(customAudit.action || 'PAGO_PLANILLA', customAudit.details, {
        asistenteNombre: liq.asistenteNombre,
        mes: liq.mes,
        monto: customAudit.monto ?? liq.montoTotal,
      });
    } else if (originalLiq) {
      if (originalLiq.reciboHonorariosEntregado !== liq.reciboHonorariosEntregado) {
        const actionDesc = liq.reciboHonorariosEntregado ? 'Recibido' : 'Pendiente';
        newAuditRecord = buildAuditRecord(
          'ENTREGA_RHE',
          `Estado RxH Fin de mes cambiado a "${actionDesc}" para ${liq.asistenteNombre} (${liq.mes})`,
          { asistenteNombre: liq.asistenteNombre, mes: liq.mes, monto: liq.montoTotal }
        );
      } else if (originalLiq.reciboAdelantoEntregado !== liq.reciboAdelantoEntregado) {
        const actionDesc = liq.reciboAdelantoEntregado ? 'Recibido' : 'Pendiente';
        newAuditRecord = buildAuditRecord(
          'ENTREGA_RHE',
          `Estado RxH Quincena cambiado a "${actionDesc}" para ${liq.asistenteNombre} (${liq.mes})`,
          {
            asistenteNombre: liq.asistenteNombre,
            mes: liq.mes,
            monto: liq.montoAdelantoQuincena || 0,
          }
        );
      }
    }

    try {
      setIsSyncing(true);
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'liquidaciones', liq.id),
        cleanFirestoreObject({ ...liq, ownerId: WORKSPACE_ID })
      );
      if (newAuditRecord) {
        batch.set(
          doc(db, 'audit_logs', newAuditRecord.id),
          cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID })
        );
      }
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.WRITE, `liquidaciones/${liq.id}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLiquidateCitas = async (
    asistenteId: string,
    mes: string,
    citasIdsToLiquidate: string[],
    sueldo: number,
    bonos: number,
    montoAdelanto?: number,
    reciboAdelantoEntregado?: boolean,
    payrollSnapshot?: Partial<LiquidacionMensual>
  ) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    const valAdelanto = montoAdelanto || 0;
    const valReciboAdelanto = !!reciboAdelantoEntregado;

    const liqId = `liq-${asistenteId}-${mes}`;
    const targetAsistente = asistentes.find((as) => as.id === asistenteId);
    const existingLiq = liquidaciones.find((l) => l.id === liqId);

    const mergedCitasIds = Array.from(
      new Set([...(existingLiq?.citasLiquidadasIds || []), ...citasIdsToLiquidate])
    );

    const logRecord: LiquidacionMensual = {
      id: liqId,
      asistenteId,
      asistenteNombre: targetAsistente?.nombreCompleto || 'Colaborador',
      mes,
      sueldoBasico: sueldo,
      totalBonos: bonos,
      montoAdelantoQuincena: valAdelanto,
      reciboAdelantoEntregado: valReciboAdelanto,
      fechaPagoAdelanto: existingLiq?.fechaPagoAdelanto || getLocalDateString(),
      montoTotal: payrollSnapshot?.finMesCalculado ?? sueldo + bonos - valAdelanto,
      fechaPago: existingLiq?.fechaPago || getLocalDateString(),
      estado:
        payrollSnapshot?.quincenaEstado === 'pagado' && payrollSnapshot?.finMesEstado === 'pagado'
          ? 'PAGADO'
          : existingLiq?.estado || 'PENDIENTE',
      citasLiquidadasIds: mergedCitasIds,
      banco: targetAsistente?.banco || '--',
      numeroCuenta: targetAsistente?.numeroCuenta || '--',
      cci: targetAsistente?.cci || '--',
      reciboHonorariosEntregado: existingLiq?.reciboHonorariosEntregado || false,
      ...payrollSnapshot,
    };

    const newAuditRecord = buildAuditRecord(
      'LIQUIDAR_CITAS',
      `Se liquidaron ${citasIdsToLiquidate.length} cita(s) cerrada(s) de ${
        targetAsistente?.nombreCompleto || 'Colaborador'
      } para el periodo ${mes} (Bonos totales: S/ ${bonos.toFixed(2)})`,
      {
        asistenteNombre: targetAsistente?.nombreCompleto || 'Colaborador',
        mes,
        monto: bonos,
      }
    );

    try {
      setIsSyncing(true);
      const batch = writeBatch(db);
      citasIdsToLiquidate.forEach((id) => {
        const matchingCita = citas.find((c) => c.id === id);
        if (matchingCita) {
          batch.set(
            doc(db, 'citas', id),
            cleanFirestoreObject({
              ...matchingCita,
              estadoCierre: EstadoCierre.LIQUIDADO,
              ownerId: WORKSPACE_ID,
            })
          );
        }
      });
      batch.set(
        doc(db, 'liquidaciones', liqId),
        cleanFirestoreObject({ ...logRecord, ownerId: WORKSPACE_ID })
      );
      batch.set(
        doc(db, 'audit_logs', newAuditRecord.id),
        cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.WRITE, 'citas/batch-liquidate');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteLiquidacion = async (liqId: string) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    const liqToDelete = liquidaciones.find((l) => l.id === liqId);
    if (!liqToDelete) return;

    const newAuditRecord = buildAuditRecord(
      'ENTREGA_RHE',
      `Se eliminó la liquidación de ${liqToDelete.asistenteNombre} del periodo ${liqToDelete.mes}. Citas asociadas reabiertas a Cerrado.`,
      {
        asistenteNombre: liqToDelete.asistenteNombre,
        mes: liqToDelete.mes,
        monto: liqToDelete.montoTotal,
      }
    );

    try {
      setIsSyncing(true);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'liquidaciones', liqId));

      (liqToDelete.citasLiquidadasIds || []).forEach((id) => {
        const matchingCita = citas.find((c) => c.id === id);
        if (matchingCita) {
          batch.set(
            doc(db, 'citas', id),
            cleanFirestoreObject({
              ...matchingCita,
              estadoCierre: EstadoCierre.CERRADO,
              ownerId: WORKSPACE_ID,
            })
          );
        }
      });

      batch.set(
        doc(db, 'audit_logs', newAuditRecord.id),
        cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.DELETE, `liquidaciones/${liqId}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // --- CONFIGURACIÓN Y MIGRACIÓN EN DOS FASES ---

  const handleSaveConfig = async (newConfig: ConfigGeneral) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    const normalized = normalizeConfig(newConfig);
    const audit = buildAuditRecord(
      'CONFIG_CAMBIO',
      `Actualización de configuración global (RMV vigente: S/ ${normalized.rmvVigente.toFixed(2)}, Bono venta: S/ ${normalized.bonoVentaPredeterminado.toFixed(2)}, Bono alquiler: S/ ${normalized.bonoAlquilerPredeterminado.toFixed(2)})`
    );

    try {
      setIsSyncing(true);
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'config_general', WORKSPACE_ID),
        cleanFirestoreObject({ ...normalized, ownerId: WORKSPACE_ID })
      );
      batch.set(
        doc(db, 'config_operativa', WORKSPACE_ID),
        cleanFirestoreObject(buildConfigOperativa(normalized))
      );
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.WRITE, `config_general/${WORKSPACE_ID}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleTogglePerfilAccesoActivo = async (perfil: PerfilAcceso, nextActivo: boolean) => {
    if (userRole !== 'admin' || !auth.currentUser) return;
    if (perfil.uid === auth.currentUser.uid && !nextActivo) return;
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const audit = buildAuditRecord(
        'GESTION_COLABORADOR',
        `Acceso ${nextActivo ? 'reactivado' : 'revocado'} para ${perfil.nombre} (${perfil.email}).`,
        { asistenteNombre: perfil.nombre }
      );
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'perfiles_acceso', perfil.uid),
        { activo: nextActivo, updatedAt: nowIso },
        { merge: true }
      );
      if (perfil.asistenteId) {
        batch.set(
          doc(db, 'asistentes', perfil.asistenteId),
          { activo: nextActivo },
          { merge: true }
        );
      }
      batch.set(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      setCloudOnline(false);
      handleFirestoreError(err, OperationType.UPDATE, `perfiles_acceso/${perfil.uid}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportBackupJson = async () => {
    if (userRole !== 'admin') return;
    const backup = {
      exportedAt: new Date().toISOString(),
      workspaceId: WORKSPACE_ID,
      counts: {
        asistentes: asistentes.length,
        citas: citas.length,
        liquidaciones: liquidaciones.length,
        operaciones_comerciales: operaciones.length,
        datos_economicos_operacion: datosEconomicos.length,
        liquidaciones_comerciales: liquidacionesComerciales.length,
        perfiles_acceso: perfilesAcceso.length,
        audit_logs: auditLogs.length,
      },
      data: {
        config_general: config,
        asistentes,
        citas,
        liquidaciones,
        operaciones_comerciales: operaciones,
        datos_economicos_operacion: datosEconomicos,
        liquidaciones_comerciales: liquidacionesComerciales,
        perfiles_acceso: perfilesAcceso,
        audit_logs: auditLogs,
      },
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo_remax_power_expo_${getLocalDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRunPhaseABackfill = async (): Promise<{
    updatedAsistentes: number;
    updatedCitas: number;
    indexedPhones: number;
  }> => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede ejecutar la Fase A.');
    }
    setIsSyncing(true);
    let updatedAsistentes = 0;
    let updatedCitas = 0;
    let indexedPhones = 0;

    try {
      let currentBatch = writeBatch(db);
      let opCount = 0;
      const batches = [currentBatch];

      const enqueue = (fn: (b: ReturnType<typeof writeBatch>) => void) => {
        if (opCount >= 400) {
          currentBatch = writeBatch(db);
          batches.push(currentBatch);
          opCount = 0;
        }
        fn(currentBatch);
        opCount += 1;
      };

      const asMap = new Map<string, Asistente>();
      asistentes.forEach((a) => {
        asMap.set(a.id, a);
        if (!a.modalidad) {
          updatedAsistentes += 1;
          enqueue((b) =>
            b.set(doc(db, 'asistentes', a.id), { modalidad: 'BASICO_BONOS' }, { merge: true })
          );
        }
      });

      const seenHashes = new Set<string>();
      for (const c of citas) {
        const as = asMap.get(c.asistenteId);
        const mod: ModalidadColaborador =
          c.modalidadOrigen || (as ? getEffectiveModalidad(as) : 'BASICO_BONOS');
        const normPhone = normalizePhoneNumber(c.clienteCelular);
        const hash = normPhone.length >= 7 ? await hashPhoneSHA256(normPhone) : '';

        const patch: Record<string, any> = {};
        if (!c.modalidadOrigen) patch.modalidadOrigen = mod;
        if (as?.authUid && c.asistenteAuthUid !== as.authUid) patch.asistenteAuthUid = as.authUid;

        if (Object.keys(patch).length > 0) {
          updatedCitas += 1;
          enqueue((b) => b.set(doc(db, 'citas', c.id), patch, { merge: true }));
        }

        if (hash && !seenHashes.has(hash)) {
          seenHashes.add(hash);
          indexedPhones += 1;
          enqueue((b) =>
            b.set(
              doc(db, 'telefonos_registrados', hash),
              {
                hash,
                ownerId: WORKSPACE_ID,
                asistenteOrigenUid: as?.authUid || auth.currentUser?.uid || 'admin',
                asistenteOrigenId: c.asistenteId || 'admin',
                createdAt: new Date().toISOString(),
              },
              { merge: true }
            )
          );
        }
      }

      const audit = buildAuditRecord(
        'MIGRACION_SEGURIDAD',
        `Fase A ejecutada sin sobrescritura destructiva: ${updatedAsistentes} colaborador(es) etiquetados, ${updatedCitas} registro(s) normalizados, ${indexedPhones} teléfono(s) indexados.`
      );
      enqueue((b) =>
        b.set(doc(db, 'audit_logs', audit.id), cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID }))
      );

      for (const b of batches) {
        await b.commit();
      }
      return { updatedAsistentes, updatedCitas, indexedPhones };
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRunPhaseBCleanup = async () => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede ejecutar la limpieza Fase B.');
    }
    setIsSyncing(true);
    try {
      const configRef = doc(db, 'config_general', WORKSPACE_ID);
      await updateDoc(configRef, {
        claveAdmin: deleteField(),
        claveAsistente: deleteField(),
        accesosPermitidos: deleteField(),
        faseMigracion: 'FASE_B',
      });
      const audit = buildAuditRecord(
        'MIGRACION_SEGURIDAD',
        'Fase B completada: se eliminaron los campos heredados de contraseñas en texto plano (claveAdmin, claveAsistente, accesosPermitidos) de config_general.'
      );
      await setDoc(
        doc(db, 'audit_logs', audit.id),
        cleanFirestoreObject({ ...audit, ownerId: WORKSPACE_ID })
      );
    } finally {
      setIsSyncing(false);
    }
  };

  // --- RENDER ---

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#080D1A] text-slate-200 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 bg-[#004CE6] rounded-xl flex items-center justify-center animate-pulse">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <p className="text-xs text-slate-400">Verificando sesión segura...</p>
        </div>
      </div>
    );
  }

  if (!user || !perfilAcceso || !userRole) {
    return (
      <LockScreen
        onEmailLogin={handleEmailLogin}
        onBootstrapAdminAccount={handleBootstrapAdminAccount}
        onSendPasswordReset={handleSendPasswordReset}
        isSubmitting={isSubmittingAuth}
        authError={authError}
        authNotice={authNotice}
        cloudOnline={cloudOnline}
        isSyncing={isSyncing}
        emailProviderDisabled={emailProviderDisabled}
      />
    );
  }

  const effectivePermisosCitas: PermisosAsistente =
    userRole === 'asistente' && userModalidad === 'COMISION_CIERRE'
      ? {
          puedeEditarRegistros: config.permisosAsistenteComercial?.puedeEditarRegistros ?? true,
          puedeEliminarRegistros: false,
          puedeReprogramarCalendario:
            config.permisosAsistenteComercial?.puedeReprogramarCalendario ?? true,
          puedeQuitarDeCalendario:
            config.permisosAsistenteComercial?.puedeQuitarDeCalendario ?? false,
          puedeCambiarEstadoCierre: false,
        }
      : config.permisosAsistente || DEFAULT_PERMISOS_ASISTENTE;

  const isComercialAssistant = userRole === 'asistente' && userModalidad === 'COMISION_CIERRE';

  return (
    <div
      className="min-h-screen bg-[#080D1A] font-sans text-slate-100 flex flex-col justify-between"
      id="app_root"
    >
      <div>
        <header className="bg-[#0B1120] border-b border-[#1E2D4A]">
          <div className="w-full max-w-full px-4 sm:px-8 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-[#004CE6] rounded-xl flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-white truncate">
                  {config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'}
                </h1>
                <p className="text-xs text-slate-400 truncate">
                  {userRole === 'admin'
                    ? 'Gestión integral de RRHH, operaciones, planilla y comisiones'
                    : isComercialAssistant
                    ? 'Portal comercial de prospección, operaciones y comisiones'
                    : 'Gestión operativa de captaciones y agenda'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 text-xs">
              <div className="flex items-center gap-2 bg-[#111A2E] border border-[#1E2D4A] py-1.5 px-3 rounded-xl">
                <div className="w-6 h-6 rounded-full bg-[#004CE6] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {(perfilAcceso.nombre || 'U')[0].toUpperCase()}
                </div>
                <div className="flex flex-col text-left min-w-0">
                  <span className="font-bold text-xs text-white leading-tight truncate max-w-[140px]">
                    {perfilAcceso.nombre}
                  </span>
                  <span className="text-[11px] flex items-center gap-1 text-slate-400">
                    {cloudOnline && !syncError ? (
                      <>
                        <Cloud className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>{isSyncing ? 'Sincronizando...' : 'Nube activa'}</span>
                      </>
                    ) : (
                      <>
                        <CloudOff className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="text-amber-300">Sin conexión</span>
                      </>
                    )}
                  </span>
                </div>

                {(!cloudOnline || syncError) && !isSyncing && (
                  <button
                    type="button"
                    onClick={handleRetrySync}
                    className="p-1 text-sky-400 hover:text-sky-300 cursor-pointer"
                    title="Reintentar sincronización"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}

                <span
                  className={`hidden sm:inline-block ml-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                    userRole === 'admin'
                      ? 'bg-blue-500/15 text-blue-300 border border-blue-500/35'
                      : isComercialAssistant
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/35'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  }`}
                >
                  {userRole === 'admin'
                    ? 'Administrador'
                    : isComercialAssistant
                    ? 'Asistente comercial'
                    : 'Asistente'}
                </span>

                <button
                  type="button"
                  onClick={() => setLogoutModalOpen(true)}
                  title="Cerrar sesión"
                  className="ml-1 text-xs font-bold text-slate-200 hover:text-rose-300 bg-[#16223B] hover:bg-rose-950/40 px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1 border border-[#2A3B5C]"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {!cloudOnline && (
          <div className="bg-amber-950/50 border-b border-amber-500/30 px-4 sm:px-8 lg:px-10 py-2 text-xs text-amber-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              Conexión temporalmente interrumpida. Las confirmaciones de cobro, validaciones de RxH y
              pagos económicos quedan bloqueados hasta restablecer conectividad con la nube.
            </span>
          </div>
        )}

        <nav className="bg-[#0B1120]/95 border-b border-[#1E2D4A] sticky top-0 z-40 backdrop-blur-md">
          <div className="w-full max-w-full px-4 sm:px-8 lg:px-10">
            <div className="flex items-center h-13 overflow-x-auto no-scrollbar gap-1.5 py-2">
              <button
                type="button"
                onClick={() => navigateToTab('dashboard')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                }`}
                id="tab_dashboard_btn"
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                Inicio
              </button>

              {userRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigateToTab('asistentes')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'asistentes'
                      ? 'bg-[#004CE6] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                  }`}
                  id="tab_asistentes_btn"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  Recursos Humanos
                </button>
              )}

              <button
                type="button"
                onClick={() => navigateToTab('registrar')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'registrar'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                }`}
                id="tab_registrar_btn"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                Nuevo registro
              </button>

              <button
                type="button"
                onClick={() => navigateToTab('citas')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'citas'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                }`}
                id="tab_citas_btn"
              >
                <ClipboardList className="w-4 h-4 shrink-0" />
                Registros
              </button>

              <button
                type="button"
                onClick={() => navigateToTab('calendario')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'calendario'
                    ? 'bg-[#004CE6] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                }`}
                id="tab_calendario_btn"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                Calendario
              </button>

              {(userRole === 'admin' || isComercialAssistant) && (
                <button
                  type="button"
                  onClick={() => navigateToTab('operaciones')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'operaciones'
                      ? 'bg-[#004CE6] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                  }`}
                  id="tab_operaciones_btn"
                >
                  <Briefcase className="w-4 h-4 shrink-0" />
                  Operaciones
                </button>
              )}

              {userRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigateToTab('liquidacion')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'liquidacion'
                      ? 'bg-[#004CE6] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                  }`}
                  id="tab_reports_btn"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  Planilla
                </button>
              )}

              {(userRole === 'admin' || isComercialAssistant) && (
                <button
                  type="button"
                  onClick={() => navigateToTab('comisiones')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'comisiones'
                      ? 'bg-[#004CE6] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                  }`}
                  id="tab_comisiones_btn"
                >
                  <Coins className="w-4 h-4 shrink-0" />
                  {userRole === 'admin' ? 'Liquidación de comisiones' : 'Mis comisiones'}
                </button>
              )}

              {userRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigateToTab('config')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === 'config'
                      ? 'bg-[#004CE6] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-[#111A2E]'
                  }`}
                  id="tab_config_btn"
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  Configuración
                </button>
              )}
            </div>
          </div>
        </nav>

        <main className="w-full max-w-full px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
          {activeTab === 'dashboard' && (
            <Dashboard
              asistentes={asistentes}
              citas={citas}
              config={config}
              onNavigateToTab={navigateToTab}
              userRole={userRole}
              userModalidad={userModalidad}
              operaciones={operaciones}
              datosEconomicos={datosEconomicos}
            />
          )}

          {activeTab === 'asistentes' && userRole === 'admin' && (
            <AsistentesManager
              asistentes={asistentes}
              citas={citas}
              liquidaciones={liquidaciones}
              operaciones={operaciones}
              liquidacionesComerciales={liquidacionesComerciales}
              bovedaAccesos={bovedaAccesos}
              isVaultUnlocked={Boolean(vaultPassphrase)}
              hasExistingVaultEntries={bovedaAccesos.length > 0}
              config={config}
              onSaveAsistente={handleSaveAsistente}
              onDeleteAsistente={handleDeleteAsistente}
              onProvisionAssistantAccount={handleProvisionAssistantAccount}
              onSendAssistantPasswordReset={handleSendAssistantPasswordReset}
              onUnlockVault={handleUnlockVault}
              onRevealVaultPassword={handleRevealVaultPassword}
              onResetVault={handleResetVault}
              onToggleAsistenteActivo={handleToggleAsistenteActivo}
              isSyncing={isSyncing}
              userRole={userRole}
            />
          )}

          {(activeTab === 'citas' || activeTab === 'registrar') && (
            <CitasManager
              citas={citas}
              asistentes={asistentes}
              config={config}
              onSaveCita={handleSaveCita}
              onDeleteCita={handleDeleteCita}
              isSyncing={isSyncing}
              userRole={userRole}
              userModalidad={userModalidad}
              currentAsistenteId={perfilAcceso.asistenteId}
              currentAuthUid={auth.currentUser?.uid}
              permisosAsistente={effectivePermisosCitas}
              activeTab={activeTab}
              setActiveTab={navigateToTab}
              operaciones={operaciones}
              onCheckGlobalDuplicatePhone={handleCheckGlobalDuplicatePhone}
              onPromoteCitaToOperacion={
                userRole === 'admin' || isComercialAssistant
                  ? handlePromoteCitaToOperacion
                  : undefined
              }
            />
          )}

          {activeTab === 'calendario' && (
            <CalendarView
              citas={citas}
              asistentes={asistentes}
              onSaveCita={handleSaveCita}
              userRole={userRole}
              permisosAsistente={effectivePermisosCitas}
            />
          )}

          {activeTab === 'operaciones' && (userRole === 'admin' || isComercialAssistant) && (
            <OperacionesComerciales
              operaciones={operaciones}
              datosEconomicos={datosEconomicos}
              citas={citas}
              asistentes={asistentes}
              config={config}
              userRole={userRole}
              userModalidad={userModalidad}
              currentUserName={perfilAcceso.nombre}
              currentAsistenteId={perfilAcceso.asistenteId}
              currentAuthUid={auth.currentUser?.uid}
              permisosComercial={config.permisosAsistenteComercial}
              cloudOnline={cloudOnline}
              preselectedCitaId={preselectedCitaForOp}
              onClearPreselectedCita={() => setPreselectedCitaForOp(null)}
              onSaveOperacion={handleSaveOperacion}
              onSaveDatosEconomicos={handleSaveDatosEconomicos}
              onDeleteOperacion={userRole === 'admin' ? handleDeleteOperacionComercial : undefined}
              onGoToComisiones={() => navigateToTab('comisiones')}
            />
          )}

          {activeTab === 'liquidacion' && userRole === 'admin' && (
            <ReportesLiquidacion
              asistentes={asistentes}
              citas={citas}
              config={config}
              liquidaciones={liquidaciones}
              auditLogs={auditLogs}
              userRole={userRole}
              onLiquidateAppointments={handleLiquidateCitas}
              onUpdateLiquidacion={handleUpdateLiquidacion}
              onDeleteLiquidacion={handleDeleteLiquidacion}
              isSyncing={isSyncing}
            />
          )}

          {activeTab === 'comisiones' && (userRole === 'admin' || isComercialAssistant) && (
            <LiquidacionComisiones
              operaciones={operaciones}
              datosEconomicos={datosEconomicos}
              liquidacionesComerciales={liquidacionesComerciales}
              asistentes={asistentes}
              config={config}
              userRole={userRole}
              userModalidad={userModalidad}
              currentUserName={perfilAcceso.nombre}
              permisosComercial={config.permisosAsistenteComercial}
              cloudOnline={cloudOnline}
              onRegisterFullCollection={handleRegisterFullCollection}
              onSaveRxhComercial={handleSaveRxhComercial}
              onConfirmSingleCommissionPayment={handleConfirmSingleCommissionPayment}
              onAddCompensatoryAdjustment={handleAddCompensatoryAdjustment}
              onDeleteOperacion={userRole === 'admin' ? handleDeleteOperacionComercial : undefined}
            />
          )}

          {activeTab === 'config' && userRole === 'admin' && (
            <ConfigManager
              config={config}
              asistentes={asistentes}
              perfilesAcceso={perfilesAcceso}
              bovedaAccesos={bovedaAccesos}
              isVaultUnlocked={Boolean(vaultPassphrase)}
              hasExistingVaultEntries={bovedaAccesos.length > 0}
              onSaveConfig={handleSaveConfig}
              onExportBackupJson={handleExportBackupJson}
              onRunPhaseABackfill={handleRunPhaseABackfill}
              onRunPhaseBCleanup={handleRunPhaseBCleanup}
              onTogglePerfilAccesoActivo={handleTogglePerfilAccesoActivo}
              onProvisionAssistantAccount={handleProvisionAssistantAccount}
              onSendAssistantPasswordReset={handleSendAssistantPasswordReset}
              onUnlockVault={handleUnlockVault}
              onRevealVaultPassword={handleRevealVaultPassword}
              onResetVault={handleResetVault}
              onNavigateToAsistentes={() => navigateToTab('asistentes')}
              isSyncing={isSyncing}
              userRole={userRole}
            />
          )}
        </main>
      </div>

      <footer className="bg-[#0B1120] text-slate-300 py-5 mt-10 text-xs border-t border-[#1E2D4A]">
        <div className="w-full max-w-full px-4 sm:px-8 lg:px-10 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="text-center md:text-left space-y-1">
            <p className="font-bold text-slate-200">
              {config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'} (RUC:{' '}
              {config.rucEmpresa || '10077932823'}) · Lima, Perú
            </p>
            {userRole === 'admin' ? (
              <p className="text-xs text-slate-400 tabular-nums">
                Básico + bonos: RMV S/ {config.rmvVigente.toFixed(2)} · Bono venta S/{' '}
                {config.bonoVentaPredeterminado.toFixed(2)} · Bono alquiler S/{' '}
                {config.bonoAlquilerPredeterminado.toFixed(2)} · Comisión por cierre activa
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                {isComercialAssistant
                  ? 'Portal operativo de prospección, operaciones inmobiliarias y comisiones'
                  : 'Portal operativo de captación y seguimiento de citas'}
              </p>
            )}
          </div>
          <p className="text-xs text-slate-400">RE/MAX Power Expo</p>
        </div>
      </footer>

      {logoutModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl max-w-sm w-full border border-[#1E2D4A] shadow-2xl overflow-hidden animate-fade-in">
            <div className="p-5 space-y-3">
              <div className="w-10 h-10 bg-sky-500/10 border border-sky-500/20 rounded-xl flex items-center justify-center text-sky-400">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-white text-sm">Cerrar sesión</h4>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  ¿Confirma que desea salir de su cuenta? Se cerrará su sesión de Firebase y se
                  limpiará la caché local de este dispositivo.
                </p>
              </div>
            </div>
            <div className="bg-[#0B1120] p-4 border-t border-[#1E2D4A] flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setLogoutModalOpen(false)}
                className="px-3.5 py-2 text-xs font-bold text-slate-200 border border-[#2A3B5C] bg-[#16223B] hover:bg-[#1E2D4A] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="px-3.5 py-2 text-xs font-bold text-white bg-[#004CE6] hover:bg-[#003EC2] rounded-lg cursor-pointer"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
