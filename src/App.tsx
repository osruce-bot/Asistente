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
  Bell,
  AlertTriangle,
  Clock,
  CheckCircle2,
  X,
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
  AlertasConfig,
  ObjetivoAsistente,
  BonoProspeccion,
  TipoCambioRegistro,
  EstadoCobroHonorariosProspeccion,
  TipoCambioMetodo,
  DEFAULT_PERMISOS_ASISTENTE,
  DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  DEFAULT_CONDICION_COMERCIAL,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_BASICO_PROSPECCION,
  BONO_ALQUILER_USD,
  BONO_VENTA_USD,
} from './types';
import Dashboard from './components/Dashboard';
import AsistentesManager from './components/AsistentesManager';
import CitasManager from './components/CitasManager';
import CalendarView from './components/CalendarView';
import { SupabaseConnectButton } from './components/SupabaseConnectButton';
import { isSupabaseConfigured, signInSupabase } from './lib/supabase';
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
  annulUnpaidBono,
  applyHonorariosUpdateToBono,
  buildOrPreserveProspectionBonus,
  getActiveBasicoProspeccionForDate,
  getBonoDocId,
  getEffectiveBasicoProspeccionHistory,
  getEffectiveNewSchemeDate,
  GOOGLE_FINANCE_USD_PEN_SOURCE,
  GOOGLE_FINANCE_USD_PEN_URL,
  includeBonoInLiquidation,
  isPeriodUnderNewProspectionScheme,
  settleBonoPayment,
} from './utils/prospectionBonuses';
import {
  purgeLegacyGlobalCache,
  clearScopedCache,
  readScopedCache,
  writeScopedCache,
} from './utils/storageCache';
import { decryptVaultPassword, encryptVaultPassword } from './utils/vaultCrypto';
import { buildSeguimientoAlerts, getAlertaTipoLabel } from './utils/alerts';
import { buildCitaChangeEntries } from './utils/citaHistory';
import {
  sanitizeAsistenteForFirestore,
  sanitizeAuditLogForFirestore,
  sanitizeBonoProspeccionForFirestore,
  sanitizeCitaForFirestore,
  sanitizeConfigGeneralForFirestore,
  sanitizeDatosEconomicosForFirestore,
  sanitizeLiquidacionComercialForFirestore,
  sanitizeLiquidacionForFirestore,
  sanitizeOperacionForFirestore,
  sanitizeTipoCambioForFirestore,
} from './utils/firestoreSanitizer';

// Firebase Integrations
import {
  auth,
  db,
  getSecondaryAuth,
  handleFirestoreError,
  cleanFirestoreObject,
  isFirestoreNetworkError,
  isFirestorePermissionError,
  formatFirestoreUserError,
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
  alertasConfig?: AlertasConfig;
  objetivosAsistentes?: Record<string, ObjetivoAsistente>;
  basicoProspeccionVigente?: number;
  fechaVigenciaNuevoEsquemaProspeccion?: string;
  bonoAlquilerUsd?: number;
  bonoVentaUsd?: number;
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

const DEFAULT_NEW_SCHEME_DATE = `${getLocalDateString().slice(0, 7)}-01`;

const DEFAULT_CONFIG: ConfigGeneral = {
  rmvVigente: 1130,
  bonoVentaPredeterminado: 150,
  bonoAlquilerPredeterminado: 80,
  basicoProspeccionVigente: DEFAULT_BASICO_PROSPECCION,
  fechaVigenciaNuevoEsquemaProspeccion: DEFAULT_NEW_SCHEME_DATE,
  bonoAlquilerUsd: BONO_ALQUILER_USD,
  bonoVentaUsd: BONO_VENTA_USD,
  historialBasicoProspeccion: [
    {
      id: 'basico-prospeccion-inicial',
      monto: DEFAULT_BASICO_PROSPECCION,
      fechaVigencia: DEFAULT_NEW_SCHEME_DATE,
      usuario: 'Administrador',
      observacion: 'Básico fijo mensual prospección (independiente de la RMV)',
      fechaRegistro: new Date().toISOString(),
    },
  ],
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
  objetivosAsistentes: {},
  alertasConfig: DEFAULT_ALERTAS_CONFIG,
  nombreEmpresa: 'Oscar Russo · RE/MAX Power Expo',
  rucEmpresa: '10077932823',
  faseMigracion: 'FASE_A',
};

function normalizeConfig(raw: Partial<ConfigGeneral> | null | undefined): ConfigGeneral {
  const safe = raw || {};
  const baseRmv = typeof safe.rmvVigente === 'number' && safe.rmvVigente > 0 ? safe.rmvVigente : 1130;
  const effSchemeDate = getEffectiveNewSchemeDate(safe as ConfigGeneral);
  const effBasico =
    typeof safe.basicoProspeccionVigente === 'number' && safe.basicoProspeccionVigente > 0
      ? safe.basicoProspeccionVigente
      : DEFAULT_BASICO_PROSPECCION;
  const merged: ConfigGeneral = {
    ...DEFAULT_CONFIG,
    ...safe,
    rmvVigente: baseRmv,
    basicoProspeccionVigente: effBasico,
    fechaVigenciaNuevoEsquemaProspeccion: effSchemeDate,
    bonoAlquilerUsd:
      typeof safe.bonoAlquilerUsd === 'number' && safe.bonoAlquilerUsd > 0
        ? safe.bonoAlquilerUsd
        : BONO_ALQUILER_USD,
    bonoVentaUsd:
      typeof safe.bonoVentaUsd === 'number' && safe.bonoVentaUsd > 0
        ? safe.bonoVentaUsd
        : BONO_VENTA_USD,
    permisosAsistente: {
      ...DEFAULT_PERMISOS_ASISTENTE,
      ...(safe.permisosAsistente || {}),
    },
    permisosAsistenteComercial: {
      ...DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
      ...(safe.permisosAsistenteComercial || {}),
    },
    alertasConfig: {
      ...DEFAULT_ALERTAS_CONFIG,
      ...(safe.alertasConfig || {}),
    },
    objetivosAsistentes:
      safe.objetivosAsistentes &&
      typeof safe.objetivosAsistentes === 'object' &&
      !Array.isArray(safe.objetivosAsistentes)
        ? safe.objetivosAsistentes
        : {},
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
  merged.historialBasicoProspeccion = getEffectiveBasicoProspeccionHistory(merged);
  return merged;
}

function buildConfigOperativa(cfg: ConfigGeneral): ConfigOperativa {
  return {
    ownerId: WORKSPACE_ID,
    nombreEmpresa: cfg.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo',
    rucEmpresa: cfg.rucEmpresa || '10077932823',
    permisosAsistente: cfg.permisosAsistente || DEFAULT_PERMISOS_ASISTENTE,
    permisosAsistenteComercial:
      cfg.permisosAsistenteComercial || DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
    alertasConfig: {
      ...DEFAULT_ALERTAS_CONFIG,
      ...(cfg.alertasConfig || {}),
    },
    objetivosAsistentes:
      cfg.objetivosAsistentes &&
      typeof cfg.objetivosAsistentes === 'object' &&
      !Array.isArray(cfg.objetivosAsistentes)
        ? cfg.objetivosAsistentes
        : {},
    basicoProspeccionVigente:
      typeof cfg.basicoProspeccionVigente === 'number' && cfg.basicoProspeccionVigente > 0
        ? cfg.basicoProspeccionVigente
        : DEFAULT_BASICO_PROSPECCION,
    fechaVigenciaNuevoEsquemaProspeccion: getEffectiveNewSchemeDate(cfg),
    bonoAlquilerUsd: cfg.bonoAlquilerUsd ?? BONO_ALQUILER_USD,
    bonoVentaUsd: cfg.bonoVentaUsd ?? BONO_VENTA_USD,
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
  const [bonosProspeccion, setBonosProspeccion] = useState<BonoProspeccion[]>([]);
  const [tiposCambio, setTiposCambio] = useState<TipoCambioRegistro[]>([]);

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
  const [focusCitaId, setFocusCitaId] = useState<string | null>(null);
  const [alertsPanelOpen, setAlertsPanelOpen] = useState<boolean>(false);
  const [alertsFilter, setAlertsFilter] = useState<'todas' | 'vencida' | 'proxima' | 'pendiente'>('todas');

  const activeCitas = useMemo(() => citas.filter((c) => !c.eliminado), [citas]);
  const deletedCitas = useMemo(() => citas.filter((c) => c.eliminado === true), [citas]);
  const seguimientoAlerts = useMemo(
    () => buildSeguimientoAlerts(activeCitas, config.alertasConfig),
    [activeCitas, config.alertasConfig]
  );

  const unsubscribersRef = useRef<Array<() => void>>([]);
  const activeUidRef = useRef<string | null>(null);
  const isBootstrappingRef = useRef<boolean>(false);
  const autoRescheduledKeysRef = useRef<Set<string>>(new Set());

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
    setBonosProspeccion([]);
    setTiposCambio([]);
    setPreselectedCitaForOp(null);
    setFocusCitaId(null);
    setAlertsPanelOpen(false);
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
        setBonosProspeccion(readScopedCache<BonoProspeccion[]>(uid, 'bonos_prospeccion', []));
        setTiposCambio(readScopedCache<TipoCambioRegistro[]>(uid, 'tipos_cambio_historial', []));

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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Asistente));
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Cita));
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as LiquidacionMensual));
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as OperacionComercial));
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as DatosEconomicosOperacion));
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as LiquidacionComercial));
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
              const list = snap.docs.map((d) => ({ ...d.data(), uid: d.id } as PerfilAcceso));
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as BovedaAcceso));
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
                .map((d) => ({ ...d.data(), id: d.id } as AuditLog))
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
              setAuditLogs(list);
              writeScopedCache(uid, 'audit_logs', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
          )
        );

        // 10. bonos_prospeccion
        unsubs.push(
          onSnapshot(
            query(collection(db, 'bonos_prospeccion'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as BonoProspeccion));
              setBonosProspeccion(list);
              writeScopedCache(uid, 'bonos_prospeccion', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'bonos_prospeccion')
          )
        );

        // 11. tipos_cambio_historial
        unsubs.push(
          onSnapshot(
            query(collection(db, 'tipos_cambio_historial'), where('ownerId', '==', WORKSPACE_ID)),
            (snap) => {
              const list = snap.docs
                .map((d) => ({ ...d.data(), id: d.id } as TipoCambioRegistro))
                .sort((a, b) => (b.fechaHoraConsulta || '').localeCompare(a.fechaHoraConsulta || ''));
              setTiposCambio(list);
              writeScopedCache(uid, 'tipos_cambio_historial', list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'tipos_cambio_historial')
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
                    alertasConfig: opCfg.alertasConfig || prev.alertasConfig,
                    objetivosAsistentes:
                      opCfg.objetivosAsistentes &&
                      typeof opCfg.objetivosAsistentes === 'object' &&
                      !Array.isArray(opCfg.objetivosAsistentes)
                        ? opCfg.objetivosAsistentes
                        : prev.objetivosAsistentes,
                    basicoProspeccionVigente:
                      opCfg.basicoProspeccionVigente ?? prev.basicoProspeccionVigente,
                    fechaVigenciaNuevoEsquemaProspeccion:
                      opCfg.fechaVigenciaNuevoEsquemaProspeccion ??
                      prev.fechaVigenciaNuevoEsquemaProspeccion,
                    bonoAlquilerUsd: opCfg.bonoAlquilerUsd ?? prev.bonoAlquilerUsd,
                    bonoVentaUsd: opCfg.bonoVentaUsd ?? prev.bonoVentaUsd,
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
                  const ownAs = { ...snap.data(), id: snap.id } as Asistente;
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
              const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Cita));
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
                const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as OperacionComercial));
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
                const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as DatosEconomicosOperacion));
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
                const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as LiquidacionComercial));
                setLiquidacionesComerciales(list);
                writeScopedCache(uid, 'liquidaciones_comerciales', list);
              },
              (err) =>
                handleFirestoreError(err, OperationType.LIST, 'liquidaciones_comerciales (scoped)')
            )
          );
        } else {
          // Asistente de prospección: sus propios bonos (solo lectura)
          setBonosProspeccion(readScopedCache<BonoProspeccion[]>(uid, 'bonos_prospeccion', []));
          unsubs.push(
            onSnapshot(
              query(
                collection(db, 'bonos_prospeccion'),
                where('ownerId', '==', WORKSPACE_ID),
                where('asistenteAuthUid', '==', uid)
              ),
              (snap) => {
                const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as BonoProspeccion));
                setBonosProspeccion(list);
                writeScopedCache(uid, 'bonos_prospeccion', list);
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'bonos_prospeccion (scoped)')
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
        try {
          await refreshedUser.getIdToken(true);
        } catch {
          // continuar con el token vigente si no hay red
        }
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

  // Reprogramación automática al día de hoy de re-llamadas vencidas (con guardia anti-bucle y sanitización)
  useEffect(() => {
    if (!auth.currentUser || !perfilAcceso || !citas || citas.length === 0) return;
    const canAutoReschedule =
      perfilAcceso.role === 'ADMIN' ||
      Boolean(
        config.permisosAsistente?.puedeEditarRegistros ||
          config.permisosAsistente?.puedeReprogramarCalendario
      );
    if (!canAutoReschedule) return;

    const todayStr = getLocalDateString();
    const expiredCitas = citas.filter((c) => {
      if (c.eliminado) return false;
      if (perfilAcceso.role !== 'ADMIN' && c.estadoCierre === EstadoCierre.LIQUIDADO) return false;
      if (c.estadoCita !== EstadoCita.REPROGRAMAR) return false;
      if (c.fechaNuevaLlamada && c.fechaNuevaLlamada >= todayStr) return false;
      const key = `${c.id}:${todayStr}`;
      return !autoRescheduledKeysRef.current.has(key);
    });

    if (expiredCitas.length === 0) return;

    const batch = writeBatch(db);
    expiredCitas.forEach((c) => {
      autoRescheduledKeysRef.current.add(`${c.id}:${todayStr}`);
      batch.set(
        doc(db, 'citas', c.id),
        sanitizeCitaForFirestore({ ...c, fechaNuevaLlamada: todayStr }, c.id)
      );
    });
    batch.commit().catch(() => {});
  }, [citas, perfilAcceso, config.permisosAsistente]);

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
      if (isSupabaseConfigured && normalized.authEmail.includes('@')) {
        void signInSupabase(normalized.authEmail, password).catch(() => {});
      }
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
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede guardar datos de colaboradores.');
    }
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: Asistente = {
        ...as,
        modalidad: getEffectiveModalidad(as),
      };
      const batch = writeBatch(db);
      batch.set(doc(db, 'asistentes', payload.id), sanitizeAsistenteForFirestore(payload));
      if (payload.authUid && perfilesAcceso.some((p) => p.uid === payload.authUid)) {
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
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `asistentes/${as.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo guardar el colaborador.'));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleAsistenteActivo = async (as: Asistente, nextActivo: boolean) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede cambiar el estado de un colaborador.');
    }
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedAs: Asistente = {
        ...as,
        activo: nextActivo,
        modalidad: getEffectiveModalidad(as),
      };
      const audit = buildAuditRecord(
        'GESTION_COLABORADOR',
        `${nextActivo ? 'Reactivación' : 'Desactivación lógica'} de ${as.nombreCompleto} (${getEffectiveModalidad(as)}). Historial y derechos económicos conservados.`,
        { asistenteNombre: as.nombreCompleto }
      );
      const batch = writeBatch(db);
      batch.set(doc(db, 'asistentes', as.id), sanitizeAsistenteForFirestore(updatedAs));
      if (as.authUid && perfilesAcceso.some((p) => p.uid === as.authUid)) {
        batch.set(
          doc(db, 'perfiles_acceso', as.authUid),
          { activo: nextActivo, updatedAt: nowIso },
          { merge: true }
        );
      }
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `asistentes/${as.id}`);
      throw new Error(
        formatFirestoreUserError(err, 'No se pudo actualizar el estado del colaborador.')
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteAsistente = async (id: string) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede eliminar colaboradores.');
    }
    setIsSyncing(true);
    try {
      try {
        await deleteDoc(doc(db, 'asistentes', id));
      } catch (firstErr) {
        if (isFirestorePermissionError(firstErr) && auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          await deleteDoc(doc(db, 'asistentes', id));
        } else {
          throw firstErr;
        }
      }
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.DELETE, `asistentes/${id}`);
      throw new Error(
        formatFirestoreUserError(err, 'No se pudo eliminar el colaborador.', `asistentes/${id}`)
      );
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

  // --- PROSPECCIÓN / CITAS + DUPLICADO GLOBAL + HISTORIAL + PAPELERA ---

  const handleCheckGlobalDuplicatePhone = useCallback(
    async (
      phone: string,
      excludeCitaId?: string
    ): Promise<{ exists: boolean; ownRecord: boolean }> => {
      const normalized = normalizePhoneNumber(phone);
      if (normalized.length < 7) return { exists: false, ownRecord: false };

      const localMatches = activeCitas.filter(
        (c) => c.id !== excludeCitaId && normalizePhoneNumber(c.clienteCelular) === normalized
      );
      if (localMatches.length > 0) {
        const ownRecord =
          userRole === 'admin' ||
          localMatches.some(
            (m) =>
              m.asistenteAuthUid === auth.currentUser?.uid ||
              (perfilAcceso?.asistenteId && m.asistenteId === perfilAcceso.asistenteId)
          );
        return { exists: true, ownRecord };
      }

      if (!auth.currentUser) return { exists: false, ownRecord: false };
      try {
        const hash = await hashPhoneSHA256(normalized);
        if (!hash) return { exists: false, ownRecord: false };
        const snap = await getDoc(doc(db, 'telefonos_registrados', hash));
        if (!snap.exists()) return { exists: false, ownRecord: false };
        if (excludeCitaId) {
          const existingOwn = activeCitas.find((c) => c.id === excludeCitaId);
          if (existingOwn && normalizePhoneNumber(existingOwn.clienteCelular) === normalized) {
            return { exists: false, ownRecord: true };
          }
        }
        const data = snap.data() as { asistenteOrigenUid?: string } | undefined;
        const ownRecord =
          userRole === 'admin' || data?.asistenteOrigenUid === auth.currentUser.uid;
        return { exists: true, ownRecord };
      } catch {
        return { exists: false, ownRecord: false };
      }
    },
    [activeCitas, userRole, perfilAcceso?.asistenteId]
  );

  const handleSaveCita = async (cita: Cita) => {
    if (!auth.currentUser || !perfilAcceso) {
      throw new Error('Su sesión no se encuentra activa. Vuelva a iniciar sesión.');
    }
    setIsSyncing(true);
    try {
      const existing = citas.find((c) => c.id === cita.id);
      const assignedAs = asistentes.find((a) => a.id === cita.asistenteId);
      // Nunca asignar el UID del administrador como asistenteAuthUid del colaborador
      const authUidToStore =
        userRole === 'asistente'
          ? auth.currentUser.uid
          : assignedAs?.authUid ||
            (cita.asistenteAuthUid && cita.asistenteAuthUid !== auth.currentUser.uid
              ? cita.asistenteAuthUid
              : undefined) ||
            (existing?.asistenteAuthUid && existing.asistenteAuthUid !== auth.currentUser.uid
              ? existing.asistenteAuthUid
              : undefined);

      const normalizedPhone = normalizePhoneNumber(cita.clienteCelular);
      const newHash = normalizedPhone.length >= 7 ? await hashPhoneSHA256(normalizedPhone) : '';
      const oldNormalized = existing ? normalizePhoneNumber(existing.clienteCelular) : '';
      const oldHash =
        oldNormalized && oldNormalized !== normalizedPhone
          ? await hashPhoneSHA256(oldNormalized)
          : '';

      const nowIso = new Date().toISOString();
      const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Usuario';
      const actorRole: 'ADMIN' | 'ASISTENTE' = userRole === 'admin' ? 'ADMIN' : 'ASISTENTE';

      const newHistoryEntries = buildCitaChangeEntries(existing, cita, {
        usuario: actorName,
        rol: actorRole,
      });
      const baseHistory = existing?.historialCambios || cita.historialCambios || [];
      const mergedHistory = [...baseHistory, ...newHistoryEntries].slice(-150);

      const payload: Cita = {
        ...cita,
        asistenteAuthUid: authUidToStore,
        modalidadOrigen:
          existing?.modalidadOrigen ||
          cita.modalidadOrigen ||
          (assignedAs ? getEffectiveModalidad(assignedAs) : userModalidad),
        ultimaActividad: nowIso,
        historialCambios: mergedHistory,
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'citas', payload.id), sanitizeCitaForFirestore(payload, payload.id));

      // Solo escribir en telefonos_registrados si el hash aún no existe (o si Admin actualiza),
      // evitando colisiones de permisos cuando un asistente registra un segundo inmueble del mismo propietario.
      if (newHash && (!existing || oldNormalized !== normalizedPhone)) {
        let shouldWritePhoneIndex = true;
        try {
          const phoneSnap = await getDoc(doc(db, 'telefonos_registrados', newHash));
          if (phoneSnap.exists()) {
            const phoneData = phoneSnap.data();
            shouldWritePhoneIndex =
              userRole === 'admin' || phoneData?.asistenteOrigenUid === auth.currentUser.uid;
          }
        } catch {
          shouldWritePhoneIndex = userRole === 'admin';
        }
        if (shouldWritePhoneIndex) {
          batch.set(
            doc(db, 'telefonos_registrados', newHash),
            cleanFirestoreObject({
              hash: newHash,
              ownerId: WORKSPACE_ID,
              asistenteOrigenUid: authUidToStore || auth.currentUser.uid,
              asistenteOrigenId: payload.asistenteId,
              createdAt: nowIso,
            }),
            { merge: true }
          );
        }
      }

      let oldHashToClean = '';
      if (oldHash && userRole === 'admin') {
        const otherUsesOldPhone = activeCitas.some(
          (c) => c.id !== payload.id && normalizePhoneNumber(c.clienteCelular) === oldNormalized
        );
        if (!otherUsesOldPhone) {
          oldHashToClean = oldHash;
        }
      }

      // Nuevo esquema de prospección: si una cita BASICO_BONOS pasa a CERRADO bajo vigencia >= fechaVigenciaNuevoEsquema,
      // registrar bono USD en estado PENDIENTE_COBRO_HONORARIOS sin duplicar jamás.
      if (
        userRole === 'admin' &&
        payload.modalidadOrigen !== 'COMISION_CIERRE' &&
        payload.estadoCierre === EstadoCierre.CERRADO
      ) {
        const cierreDate = (payload.fechaCierre || getLocalDateString()).slice(0, 10);
        if (isPeriodUnderNewProspectionScheme(cierreDate, config)) {
          const bonoId = getBonoDocId(payload.id);
          const existingBono = bonosProspeccion.find(
            (b) => b.id === bonoId || b.operacionUniqueId === payload.id
          );
          if (!existingBono) {
            let existsInCloud = false;
            try {
              const bonoSnap = await getDoc(doc(db, 'bonos_prospeccion', bonoId));
              existsInCloud = bonoSnap.exists();
            } catch {
              existsInCloud = false;
            }
            if (!existsInCloud) {
              const as = asistentes.find((a) => a.id === payload.asistenteId);
              const built = buildOrPreserveProspectionBonus({
                cita: { ...payload, asistenteAuthUid: authUidToStore, fechaCierre: cierreDate },
                asistente: as,
                existingBono: undefined,
                config,
                actorName,
              });
              if (built.created && built.bono) {
                batch.set(
                  doc(db, 'bonos_prospeccion', built.bono.id),
                  sanitizeBonoProspeccionForFirestore(built.bono)
                );
              }
            }
          }
        }
      }

      await batch.commit();

      if (oldHashToClean) {
        try {
          await deleteDoc(doc(db, 'telefonos_registrados', oldHashToClean));
        } catch {
          // índice opcional, no bloquea el guardado
        }
      }
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `citas/${cita.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo guardar el registro.'));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSoftDeleteCita = async (cita: Cita, motivo?: string) => {
    if (!auth.currentUser || !perfilAcceso) {
      throw new Error('Su sesión no se encuentra activa.');
    }
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Usuario';
      const actorRole: 'ADMIN' | 'ASISTENTE' = userRole === 'admin' ? 'ADMIN' : 'ASISTENTE';
      const cleanMotivo = (motivo || '').trim() || 'Enviado a papelera de recuperación';
      const historyEntry = {
        id: `hc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-del`,
        fecha: nowIso,
        usuario: actorName,
        rol: actorRole,
        accion: 'ELIMINACION' as const,
        detalle: `Movido a papelera (${cleanMotivo})`,
      };
      const updatedCita: Cita = {
        ...cita,
        eliminado: true,
        eliminadoEn: nowIso,
        eliminadoPor: actorName,
        motivoEliminacion: cleanMotivo,
        ultimaActividad: nowIso,
        historialCambios: [...(cita.historialCambios || []), historyEntry].slice(-150),
      };

      const sanitizedCita = sanitizeCitaForFirestore(updatedCita, cita.id);
      try {
        await setDoc(doc(db, 'citas', cita.id), sanitizedCita);
      } catch (firstErr) {
        if (isFirestorePermissionError(firstErr) && auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          await setDoc(doc(db, 'citas', cita.id), sanitizedCita);
        } else {
          throw firstErr;
        }
      }

      if (userRole === 'admin') {
        const audit = buildAuditRecord(
          'PAPELERA_GESTION',
          `Registro de ${cita.clienteNombre || cita.clienteCelular} (${cita.distritoPropiedad || 'Sin distrito'}) enviado a papelera. Motivo: ${cleanMotivo}.`,
          { asistenteNombre: cita.asistenteNombre }
        );
        try {
          await setDoc(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
        } catch (auditErr) {
          handleFirestoreError(auditErr, OperationType.CREATE, `audit_logs/${audit.id}`);
        }
      }

      // Limpieza secundaria del índice de teléfono fuera de la operación principal
      if (userRole === 'admin') {
        const norm = normalizePhoneNumber(cita.clienteCelular);
        if (norm.length >= 7) {
          const otherActiveUsesPhone = activeCitas.some(
            (c) => c.id !== cita.id && normalizePhoneNumber(c.clienteCelular) === norm
          );
          if (!otherActiveUsesPhone) {
            const hash = await hashPhoneSHA256(norm);
            if (hash) {
              try {
                await deleteDoc(doc(db, 'telefonos_registrados', hash));
              } catch {
                // índice opcional, no bloquea el envío a papelera
              }
            }
          }
        }
      }

      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `citas/${cita.id}`);
      throw new Error(
        formatFirestoreUserError(
          err,
          'No se pudo mover el registro a la papelera.',
          `citas/papelera:${cita.id}`
        )
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRestoreCita = async (cita: Cita) => {
    if (userRole !== 'admin' || !auth.currentUser || !perfilAcceso) {
      throw new Error('Solo el administrador puede restaurar registros desde la papelera.');
    }
    setIsSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Administrador';
      const historyEntry = {
        id: `hc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-res`,
        fecha: nowIso,
        usuario: actorName,
        rol: 'ADMIN' as const,
        accion: 'RESTAURACION' as const,
        detalle: 'Registro restaurado desde papelera por el administrador',
      };
      const restoredCita: Cita = {
        ...cita,
        eliminado: false,
        eliminadoEn: '',
        eliminadoPor: '',
        motivoEliminacion: '',
        ultimaActividad: nowIso,
        historialCambios: [...(cita.historialCambios || []), historyEntry].slice(-150),
      };

      const sanitizedCita = sanitizeCitaForFirestore(restoredCita, cita.id);
      try {
        await setDoc(doc(db, 'citas', cita.id), sanitizedCita);
      } catch (firstErr) {
        if (isFirestorePermissionError(firstErr) && auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          await setDoc(doc(db, 'citas', cita.id), sanitizedCita);
        } else {
          throw firstErr;
        }
      }

      const audit = buildAuditRecord(
        'PAPELERA_GESTION',
        `Registro de ${cita.clienteNombre || cita.clienteCelular} (${cita.distritoPropiedad || 'Sin distrito'}) restaurado desde la papelera.`,
        { asistenteNombre: cita.asistenteNombre }
      );
      try {
        await setDoc(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      } catch (auditErr) {
        handleFirestoreError(auditErr, OperationType.CREATE, `audit_logs/${audit.id}`);
      }

      const norm = normalizePhoneNumber(cita.clienteCelular);
      if (norm.length >= 7) {
        const hash = await hashPhoneSHA256(norm);
        if (hash) {
          try {
            await setDoc(
              doc(db, 'telefonos_registrados', hash),
              cleanFirestoreObject({
                hash,
                ownerId: WORKSPACE_ID,
                asistenteOrigenUid: cita.asistenteAuthUid || auth.currentUser.uid,
                asistenteOrigenId: cita.asistenteId,
                createdAt: nowIso,
              }),
              { merge: true }
            );
          } catch {
            // índice opcional, no bloquea la restauración
          }
        }
      }

      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `citas/${cita.id}`);
      throw new Error(
        formatFirestoreUserError(err, 'No se pudo restaurar el registro.', `citas/restaurar:${cita.id}`)
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleHardDeleteCita = async (cita: Cita) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede eliminar registros definitivamente.');
    }
    setIsSyncing(true);
    try {
      try {
        await deleteDoc(doc(db, 'citas', cita.id));
      } catch (firstErr) {
        if (isFirestorePermissionError(firstErr) && auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          await deleteDoc(doc(db, 'citas', cita.id));
        } else {
          throw firstErr;
        }
      }

      const audit = buildAuditRecord(
        'PAPELERA_GESTION',
        `Eliminación definitiva desde papelera del registro de ${cita.clienteNombre || cita.clienteCelular} (${cita.distritoPropiedad || 'Sin distrito'}).`,
        { asistenteNombre: cita.asistenteNombre }
      );
      try {
        await setDoc(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      } catch (auditErr) {
        handleFirestoreError(auditErr, OperationType.CREATE, `audit_logs/${audit.id}`);
      }

      // Limpieza secundaria del índice de teléfono fuera de la operación principal
      const norm = normalizePhoneNumber(cita.clienteCelular);
      if (norm.length >= 7) {
        const otherActiveUsesPhone = activeCitas.some(
          (c) => c.id !== cita.id && normalizePhoneNumber(c.clienteCelular) === norm
        );
        if (!otherActiveUsesPhone) {
          const hash = await hashPhoneSHA256(norm);
          if (hash) {
            try {
              await deleteDoc(doc(db, 'telefonos_registrados', hash));
            } catch {
              // índice opcional, no bloquea la eliminación definitiva
            }
          }
        }
      }

      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.DELETE, `citas/${cita.id}`);
      throw new Error(
        formatFirestoreUserError(err, 'No se pudo eliminar el registro.', `citas/eliminar:${cita.id}`)
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleOpenAlertCita = useCallback(
    (citaId: string) => {
      setAlertsPanelOpen(false);
      setFocusCitaId(citaId);
      navigateToTab('citas');
    },
    [navigateToTab]
  );

  const handlePromoteCitaToOperacion = (cita: Cita) => {
    setPreselectedCitaForOp(cita.id);
    navigateToTab('operaciones');
  };

  // --- OPERACIONES INMOBILIARIAS Y COMISIONES COMERCIALES ---

  const handleSaveOperacion = async (op: OperacionComercial, auditDetail: string) => {
    if (!auth.currentUser || !perfilAcceso) {
      throw new Error('Su sesión no se encuentra activa.');
    }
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
      batch.set(doc(db, 'operaciones_comerciales', payload.id), sanitizeOperacionForFirestore(payload));
      if (payload.citaId) {
        const linkedCita = citas.find((c) => c.id === payload.citaId);
        const shouldLinkCita =
          linkedCita &&
          linkedCita.operacionComercialId !== payload.id &&
          (userRole === 'admin' || linkedCita.estadoCierre !== EstadoCierre.LIQUIDADO);
        if (shouldLinkCita) {
          batch.set(
            doc(db, 'citas', payload.citaId),
            sanitizeCitaForFirestore({ ...linkedCita, operacionComercialId: payload.id }, linkedCita.id)
          );
        }
      }
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `operaciones_comerciales/${op.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo guardar la operación comercial.'));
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
      const commitDeleteBatch = async () => {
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

        if (linkedCita) {
          if (options?.deleteOriginCita) {
            batch.delete(doc(db, 'citas', linkedCita.id));
          } else {
            const unlinkedCita: Cita = { ...linkedCita };
            delete unlinkedCita.operacionComercialId;
            batch.set(
              doc(db, 'citas', linkedCita.id),
              sanitizeCitaForFirestore(unlinkedCita, linkedCita.id)
            );
          }
        }

        await batch.commit();
      };

      const linkedCita = op.citaId ? citas.find((c) => c.id === op.citaId) : undefined;
      let phoneHashToClean = '';
      if (linkedCita && options?.deleteOriginCita) {
        const normPhone = normalizePhoneNumber(linkedCita.clienteCelular);
        if (normPhone.length >= 7) {
          const otherActiveUsesPhone = activeCitas.some(
            (c) => c.id !== linkedCita.id && normalizePhoneNumber(c.clienteCelular) === normPhone
          );
          if (!otherActiveUsesPhone) {
            phoneHashToClean = await hashPhoneSHA256(normPhone);
          }
        }
      }

      try {
        await commitDeleteBatch();
      } catch (firstErr) {
        if (isFirestorePermissionError(firstErr) && auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          await commitDeleteBatch();
        } else {
          throw firstErr;
        }
      }

      const audit = buildAuditRecord(
        'OPERACION_COMERCIAL',
        `Eliminación definitiva de operación ${op.inmuebleCodigo} (${op.asistenteOrigenNombre}), incluyendo cierre económico y liquidación comercial vinculada${
          options?.deleteOriginCita && linkedCita ? ' + registro de cita de origen' : ''
        }.`,
        { asistenteNombre: op.asistenteOrigenNombre }
      );
      try {
        await setDoc(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      } catch (auditErr) {
        handleFirestoreError(auditErr, OperationType.CREATE, `audit_logs/${audit.id}`);
      }

      if (phoneHashToClean) {
        try {
          await deleteDoc(doc(db, 'telefonos_registrados', phoneHashToClean));
        } catch {
          // índice opcional, no bloquea la eliminación
        }
      }

      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.DELETE, `operaciones_comerciales/${op.id}`);
      throw new Error(
        formatFirestoreUserError(
          err,
          'No se pudo eliminar la operación comercial.',
          `operaciones_comerciales/${op.id}`
        )
      );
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
        sanitizeDatosEconomicosForFirestore(econPayload)
      );
      batch.set(
        doc(db, 'operaciones_comerciales', opPayload.id),
        sanitizeOperacionForFirestore(opPayload)
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `datos_economicos_operacion/${econ.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo guardar el cálculo económico.'));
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
        sanitizeDatosEconomicosForFirestore(updatedEcon)
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `datos_economicos_operacion/${econ.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo registrar el cobro efectivo.'));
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
      batch.set(
        doc(db, 'liquidaciones_comerciales', finalLiq.id),
        sanitizeLiquidacionComercialForFirestore(finalLiq)
      );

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

      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `liquidaciones_comerciales/${liq.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo guardar el RxH.'));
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
      batch.set(doc(db, 'liquidaciones', liq.id), sanitizeLiquidacionForFirestore(liq));
      if (newAuditRecord) {
        batch.set(doc(db, 'audit_logs', newAuditRecord.id), sanitizeAuditLogForFirestore(newAuditRecord));
      }
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `liquidaciones/${liq.id}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo actualizar la liquidación.'));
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
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede liquidar bonos en planilla.');
    }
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
            sanitizeCitaForFirestore({ ...matchingCita, estadoCierre: EstadoCierre.LIQUIDADO }, id)
          );
        }
      });
      batch.set(doc(db, 'liquidaciones', liqId), sanitizeLiquidacionForFirestore(logRecord));
      batch.set(
        doc(db, 'audit_logs', newAuditRecord.id),
        sanitizeAuditLogForFirestore(newAuditRecord)
      );
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, 'citas/batch-liquidate');
      throw new Error(formatFirestoreUserError(err, 'No se pudo completar la liquidación.'));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteLiquidacion = async (liqId: string) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede eliminar liquidaciones.');
    }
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
      const commitLiqDelete = async () => {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'liquidaciones', liqId));

        (liqToDelete.citasLiquidadasIds || []).forEach((id) => {
          const matchingCita = citas.find((c) => c.id === id);
          if (matchingCita) {
            batch.set(
              doc(db, 'citas', id),
              sanitizeCitaForFirestore({ ...matchingCita, estadoCierre: EstadoCierre.CERRADO }, id)
            );
          }
        });

        await batch.commit();
      };

      try {
        await commitLiqDelete();
      } catch (firstErr) {
        if (isFirestorePermissionError(firstErr) && auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
          await commitLiqDelete();
        } else {
          throw firstErr;
        }
      }

      try {
        await setDoc(
          doc(db, 'audit_logs', newAuditRecord.id),
          sanitizeAuditLogForFirestore(newAuditRecord)
        );
      } catch (auditErr) {
        handleFirestoreError(auditErr, OperationType.CREATE, `audit_logs/${newAuditRecord.id}`);
      }
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.DELETE, `liquidaciones/${liqId}`);
      throw new Error(
        formatFirestoreUserError(err, 'No se pudo eliminar la liquidación.', `liquidaciones/${liqId}`)
      );
    } finally {
      setIsSyncing(false);
    }
  };

  // --- CONFIGURACIÓN Y MIGRACIÓN EN DOS FASES ---

  const handleSaveConfig = async (newConfig: ConfigGeneral) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede modificar la configuración.');
    }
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
        sanitizeConfigGeneralForFirestore(normalized)
      );
      batch.set(
        doc(db, 'config_operativa', WORKSPACE_ID),
        cleanFirestoreObject(buildConfigOperativa(normalized))
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.WRITE, `config_general/${WORKSPACE_ID}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo guardar la configuración.'));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleTogglePerfilAccesoActivo = async (perfil: PerfilAcceso, nextActivo: boolean) => {
    if (userRole !== 'admin' || !auth.currentUser) {
      throw new Error('Solo el administrador puede gestionar accesos.');
    }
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
        const linkedAs = asistentes.find((a) => a.id === perfil.asistenteId);
        if (linkedAs) {
          batch.set(
            doc(db, 'asistentes', linkedAs.id),
            sanitizeAsistenteForFirestore({ ...linkedAs, activo: nextActivo })
          );
        }
      }
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
    } catch (err) {
      if (isFirestoreNetworkError(err)) {
        setCloudOnline(false);
      }
      handleFirestoreError(err, OperationType.UPDATE, `perfiles_acceso/${perfil.uid}`);
      throw new Error(formatFirestoreUserError(err, 'No se pudo actualizar el acceso del usuario.'));
    } finally {
      setIsSyncing(false);
    }
  };

  // --- BONOS DE PROSPECCIÓN (USD / PEN) Y TIPO DE CAMBIO GOOGLE FINANCE ---

  const handleSyncBonosProspeccionFromCitas = async (): Promise<number> => {
    if (userRole !== 'admin' || !auth.currentUser || !perfilAcceso) return 0;
    const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Administrador';
    const closedBasicoCitas = activeCitas.filter((c) => {
      const as = asistentes.find((a) => a.id === c.asistenteId);
      if (!as || !as.activo) return false;
      if (c.modalidadOrigen === 'COMISION_CIERRE') return false;
      if (c.estadoCierre !== EstadoCierre.CERRADO) return false;
      const cierreDate = (c.fechaCierre || '').slice(0, 10);
      return Boolean(cierreDate && isPeriodUnderNewProspectionScheme(cierreDate, config));
    });

    const missing = closedBasicoCitas.filter(
      (c) => !bonosProspeccion.some((b) => b.id === getBonoDocId(c.id) || b.operacionUniqueId === c.id)
    );
    if (missing.length === 0) return 0;

    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      let createdCount = 0;
      missing.forEach((c) => {
        const as = asistentes.find((a) => a.id === c.asistenteId);
        const built = buildOrPreserveProspectionBonus({
          cita: c,
          asistente: as,
          config,
          actorName,
        });
        if (built.created && built.bono) {
          createdCount++;
          batch.set(
            doc(db, 'bonos_prospeccion', built.bono.id),
            sanitizeBonoProspeccionForFirestore(built.bono)
          );
        }
      });
      if (createdCount > 0) {
        await batch.commit();
      }
      setCloudOnline(true);
      return createdCount;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdateBonoHonorarios = async (
    bono: BonoProspeccion,
    nuevoEstado: EstadoCobroHonorariosProspeccion,
    fechaCobro?: string,
    observacion?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser || !perfilAcceso) {
      return { ok: false, error: 'Solo el administrador puede validar cobro de honorarios.' };
    }
    const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Administrador';
    const result = applyHonorariosUpdateToBono(bono, {
      estadoCobroHonorarios: nuevoEstado,
      fechaCobroHonorarios: fechaCobro,
      observaciones: observacion,
      adminUser: actorName,
    });
    if (!result.ok || !result.bono) {
      return { ok: false, error: result.error };
    }

    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'bonos_prospeccion', result.bono.id),
        sanitizeBonoProspeccionForFirestore(result.bono)
      );
      const audit = buildAuditRecord(
        'HONORARIOS_PROSPECCION',
        `Honorarios de ${bono.clienteNombre || bono.operacionUniqueId} actualizados a ${nuevoEstado}. Estado bono: ${result.bono.estadoBono}.`,
        { asistenteNombre: bono.asistenteNombre }
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
      return { ok: true };
    } catch (err: any) {
      if (isFirestoreNetworkError(err)) setCloudOnline(false);
      handleFirestoreError(err, OperationType.UPDATE, `bonos_prospeccion/${bono.id}`);
      return { ok: false, error: formatFirestoreUserError(err, 'Error al actualizar estado de honorarios.') };
    } finally {
      setIsSyncing(false);
    }
  };

  const handleIncludeBonoInLiquidacion = async (
    bono: BonoProspeccion,
    liquidacionId: string,
    liquidacionMes: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser || !perfilAcceso) {
      return { ok: false, error: 'Solo el administrador puede incluir bonos en liquidación.' };
    }
    const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Administrador';
    const result = includeBonoInLiquidation(bono, liquidacionId, liquidacionMes, actorName);
    if (!result.ok || !result.bono) {
      return { ok: false, error: result.error };
    }
    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'bonos_prospeccion', result.bono.id),
        sanitizeBonoProspeccionForFirestore(result.bono)
      );
      const audit = buildAuditRecord(
        'BONO_PROSPECCION',
        `Bono ${bono.id} (US$ ${bono.montoUsd}) incluido en liquidación ${liquidacionMes}.`,
        { asistenteNombre: bono.asistenteNombre, mes: liquidacionMes }
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
      return { ok: true };
    } catch (err: any) {
      if (isFirestoreNetworkError(err)) setCloudOnline(false);
      return { ok: false, error: formatFirestoreUserError(err, 'Error al incluir bono en liquidación.') };
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePayBonoProspeccion = async (params: {
    bono: BonoProspeccion;
    fechaPagoBono: string;
    tipoCambio: number;
    tipoCambioMetodo: TipoCambioMetodo;
    tipoCambioFuente: string;
    tipoCambioFechaCotizacion?: string;
    referenciaPago?: string;
    observacion?: string;
  }): Promise<{ ok: boolean; error?: string; bono?: BonoProspeccion }> => {
    if (userRole !== 'admin' || !auth.currentUser || !perfilAcceso) {
      return { ok: false, error: 'Solo el administrador puede registrar pagos de bonos.' };
    }
    const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Administrador';
    const nowIso = new Date().toISOString();
    const res = settleBonoPayment(params.bono, {
      fechaPago: params.fechaPagoBono,
      tipoCambioAplicado: params.tipoCambio,
      tipoCambioFechaCotizacion: params.tipoCambioFechaCotizacion || params.fechaPagoBono,
      tipoCambioFechaConsulta: nowIso,
      tipoCambioMetodo: params.tipoCambioMetodo,
      tipoCambioObservacion: params.observacion,
      referenciaPago: params.referenciaPago,
      observaciones: params.observacion,
      adminUser: actorName,
    });
    if (!res.ok || !res.bono) {
      return { ok: false, error: res.error };
    }

    const tcRecord: TipoCambioRegistro = {
      id: `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerId: WORKSPACE_ID,
      monedaOrigen: 'USD',
      monedaDestino: 'PEN',
      tipoCambio: params.tipoCambio,
      fechaCotizacion: params.tipoCambioFechaCotizacion || params.fechaPagoBono,
      fechaHoraConsulta: nowIso,
      fuente: params.tipoCambioFuente || GOOGLE_FINANCE_USD_PEN_SOURCE,
      fuenteUrl: GOOGLE_FINANCE_USD_PEN_URL,
      metodo: params.tipoCambioMetodo,
      usuario: actorName,
      observacion: params.observacion,
      bonoId: res.bono.id,
      operacionUniqueId: res.bono.operacionUniqueId,
    };

    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'bonos_prospeccion', res.bono.id),
        sanitizeBonoProspeccionForFirestore(res.bono)
      );
      batch.set(
        doc(db, 'tipos_cambio_historial', tcRecord.id),
        sanitizeTipoCambioForFirestore(tcRecord)
      );
      if (params.bono.citaId) {
        const linkedCita = citas.find((c) => c.id === params.bono.citaId);
        if (linkedCita) {
          batch.set(
            doc(db, 'citas', linkedCita.id),
            sanitizeCitaForFirestore(
              {
                ...linkedCita,
                estadoCierre: EstadoCierre.LIQUIDADO,
                montoBono: res.bono.montoSolesDefinitivo ?? linkedCita.montoBono,
              },
              linkedCita.id
            )
          );
        }
      }
      const audit = buildAuditRecord(
        'BONO_PROSPECCION',
        `Pago definitivo de bono ${res.bono.tipoOperacion} (US$ ${res.bono.montoUsd.toFixed(2)} × TC ${res.bono.tipoCambioAplicado} = S/ ${res.bono.montoSolesDefinitivo?.toFixed(2)}) para ${res.bono.asistenteNombre}. Fuente: ${res.bono.tipoCambioFuente} (${res.bono.tipoCambioMetodo}).`,
        { asistenteNombre: res.bono.asistenteNombre, monto: res.bono.montoSolesDefinitivo }
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
      return { ok: true, bono: res.bono };
    } catch (err: any) {
      if (isFirestoreNetworkError(err)) setCloudOnline(false);
      handleFirestoreError(err, OperationType.WRITE, `bonos_prospeccion/${params.bono.id}`);
      return { ok: false, error: formatFirestoreUserError(err, 'Error al registrar pago de bono.') };
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAnnulBonoProspeccion = async (
    bono: BonoProspeccion,
    motivo: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (userRole !== 'admin' || !auth.currentUser || !perfilAcceso) {
      return { ok: false, error: 'Solo el administrador puede anular bonos no pagados.' };
    }
    const actorName = perfilAcceso.nombre || auth.currentUser.email || 'Administrador';
    const res = annulUnpaidBono(bono, motivo, actorName);
    if (!res.ok || !res.bono) {
      return { ok: false, error: res.error };
    }
    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'bonos_prospeccion', res.bono.id),
        sanitizeBonoProspeccionForFirestore(res.bono)
      );
      const audit = buildAuditRecord(
        'BONO_PROSPECCION',
        `Bono ${bono.id} (US$ ${bono.montoUsd}) anulado antes de pago. Motivo: ${motivo}.`,
        { asistenteNombre: bono.asistenteNombre }
      );
      batch.set(doc(db, 'audit_logs', audit.id), sanitizeAuditLogForFirestore(audit));
      await batch.commit();
      setCloudOnline(true);
      return { ok: true };
    } catch (err: any) {
      if (isFirestoreNetworkError(err)) setCloudOnline(false);
      return { ok: false, error: formatFirestoreUserError(err, 'Error al anular bono.') };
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
        bonos_prospeccion: bonosProspeccion.length,
        tipos_cambio_historial: tiposCambio.length,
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
        bonos_prospeccion: bonosProspeccion,
        tipos_cambio_historial: tiposCambio,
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

        if (!c.eliminado && hash && !seenHashes.has(hash)) {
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

            <div className="flex items-center gap-2.5 text-xs relative">
              <SupabaseConnectButton citas={citas} />
              {/* Centro interno de alertas de seguimiento */}
              {(() => {
                const vencidasCount = seguimientoAlerts.filter((a) => a.severidad === 'vencida').length;
                const totalAlertsCount = seguimientoAlerts.length;
                return (
                  <button
                    type="button"
                    onClick={() => setAlertsPanelOpen((prev) => !prev)}
                    className={`relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold transition-colors cursor-pointer ${
                      vencidasCount > 0
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/25'
                        : totalAlertsCount > 0
                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'
                        : 'bg-[#111A2E] border-[#1E2D4A] text-slate-300 hover:text-white hover:bg-[#16223B]'
                    }`}
                    title="Centro de alertas de seguimiento"
                    id="header_alerts_btn"
                  >
                    <Bell className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Alertas</span>
                    {totalAlertsCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                          vencidasCount > 0
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-slate-950'
                        }`}
                      >
                        {totalAlertsCount}
                      </span>
                    )}
                  </button>
                );
              })()}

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
              citas={activeCitas}
              config={config}
              onNavigateToTab={navigateToTab}
              userRole={userRole}
              userModalidad={userModalidad}
              operaciones={operaciones}
              datosEconomicos={datosEconomicos}
              bonosProspeccion={bonosProspeccion}
              liquidaciones={liquidaciones}
              liquidacionesComerciales={liquidacionesComerciales}
              alerts={seguimientoAlerts}
              onOpenAlertCita={handleOpenAlertCita}
              onSaveConfig={userRole === 'admin' ? handleSaveConfig : undefined}
              onSoftDeleteCita={userRole === 'admin' ? handleSoftDeleteCita : undefined}
              onHardDeleteCita={userRole === 'admin' ? handleHardDeleteCita : undefined}
            />
          )}

          {activeTab === 'asistentes' && userRole === 'admin' && (
            <AsistentesManager
              asistentes={asistentes}
              citas={activeCitas}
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
              citas={activeCitas}
              deletedCitas={deletedCitas}
              asistentes={asistentes}
              config={config}
              liquidaciones={liquidaciones}
              onSaveCita={handleSaveCita}
              onSoftDeleteCita={handleSoftDeleteCita}
              onRestoreCita={userRole === 'admin' ? handleRestoreCita : undefined}
              onHardDeleteCita={userRole === 'admin' ? handleHardDeleteCita : undefined}
              isSyncing={isSyncing}
              userRole={userRole}
              userModalidad={userModalidad}
              currentAsistenteId={perfilAcceso.asistenteId}
              currentAuthUid={auth.currentUser?.uid}
              currentUserName={perfilAcceso.nombre}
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
              focusCitaId={focusCitaId}
              onClearFocusCita={() => setFocusCitaId(null)}
            />
          )}

          {activeTab === 'calendario' && (
            <CalendarView
              citas={activeCitas}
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
              citas={activeCitas}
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
              citas={activeCitas}
              allCitas={citas}
              config={config}
              liquidaciones={liquidaciones}
              liquidacionesComerciales={liquidacionesComerciales}
              bonosProspeccion={bonosProspeccion}
              tiposCambio={tiposCambio}
              auditLogs={auditLogs}
              userRole={userRole}
              currentUserName={perfilAcceso.nombre}
              cloudOnline={cloudOnline}
              onLiquidateAppointments={handleLiquidateCitas}
              onUpdateLiquidacion={handleUpdateLiquidacion}
              onDeleteLiquidacion={handleDeleteLiquidacion}
              onSyncBonosProspeccion={handleSyncBonosProspeccionFromCitas}
              onUpdateBonoHonorarios={handleUpdateBonoHonorarios}
              onIncludeBonoInLiquidacion={handleIncludeBonoInLiquidacion}
              onPayBonoProspeccion={handlePayBonoProspeccion}
              onAnnulBonoProspeccion={handleAnnulBonoProspeccion}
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
                Prospección: Básico fijo S/{' '}
                {getActiveBasicoProspeccionForDate(config, getLocalDateString()).toFixed(2)} · Bonos: Alquiler US${' '}
                {(config.bonoAlquilerUsd ?? BONO_ALQUILER_USD).toFixed(0)} / Venta US${' '}
                {(config.bonoVentaUsd ?? BONO_VENTA_USD).toFixed(0)} · Comisión comercial por cierre activa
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

      {alertsPanelOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex justify-end"
          onClick={() => setAlertsPanelOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#0B1120] border-l border-[#1E2D4A] h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-[#1E2D4A] flex items-center justify-between gap-2 bg-[#111A2E]">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-sky-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">Alertas de seguimiento</h3>
                  <p className="text-[11px] text-slate-400">
                    {userRole === 'admin'
                      ? 'Vista consolidada de todo el equipo'
                      : 'Alertas de sus registros asignados'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlertsPanelOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#16223B] cursor-pointer"
                aria-label="Cerrar panel de alertas"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2.5 border-b border-[#1E2D4A] flex flex-wrap items-center gap-1.5 bg-[#080D1A]">
              {(
                [
                  { id: 'todas', label: `Todas (${seguimientoAlerts.length})` },
                  {
                    id: 'vencida',
                    label: `Vencidas (${seguimientoAlerts.filter((a) => a.severidad === 'vencida').length})`,
                  },
                  {
                    id: 'proxima',
                    label: `Próximas (${seguimientoAlerts.filter((a) => a.severidad === 'proxima').length})`,
                  },
                  {
                    id: 'pendiente',
                    label: `Pendientes (${seguimientoAlerts.filter((a) => a.severidad === 'pendiente').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAlertsFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    alertsFilter === tab.id
                      ? 'bg-[#004CE6] text-white'
                      : 'bg-[#111A2E] text-slate-300 border border-[#1E2D4A] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {(() => {
                const visibleAlerts =
                  alertsFilter === 'todas'
                    ? seguimientoAlerts
                    : seguimientoAlerts.filter((a) => a.severidad === alertsFilter);
                if (visibleAlerts.length === 0) {
                  return (
                    <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-xl p-6 text-center space-y-2">
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-200">Sin alertas en esta categoría</p>
                      <p className="text-xs text-slate-400">
                        Todos los seguimientos y citas bajo este filtro se encuentran al día.
                      </p>
                    </div>
                  );
                }
                return visibleAlerts.slice(0, 80).map((alerta) => (
                  <button
                    key={alerta.id}
                    type="button"
                    onClick={() => handleOpenAlertCita(alerta.citaId)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      alerta.severidad === 'vencida'
                        ? 'bg-rose-950/25 border-rose-500/35 hover:bg-rose-950/40'
                        : alerta.severidad === 'proxima'
                        ? 'bg-amber-950/25 border-amber-500/35 hover:bg-amber-950/40'
                        : 'bg-[#111A2E] border-[#1E2D4A] hover:bg-[#16223B]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        {alerta.severidad === 'vencida' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        {alerta.titulo}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          alerta.severidad === 'vencida'
                            ? 'bg-rose-500/20 text-rose-300'
                            : alerta.severidad === 'proxima'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {getAlertaTipoLabel(alerta.tipo)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 font-medium mt-1">
                      {alerta.clienteNombre} · {alerta.clienteCelular}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{alerta.detalle}</p>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-400">
                      <span>{alerta.distritoPropiedad}</span>
                      {userRole === 'admin' && (
                        <span className="text-sky-300 font-medium">{alerta.asistenteNombre}</span>
                      )}
                    </div>
                  </button>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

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
