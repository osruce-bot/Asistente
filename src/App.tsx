/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';
import {
  Asistente,
  Cita,
  EstadoCita,
  EstadoCierre,
  TipoOperacionCita,
  ConfigGeneral,
  LiquidacionMensual,
  AuditLog,
  DEFAULT_PERMISOS_ASISTENTE,
} from './types';
import Dashboard from './components/Dashboard';
import AsistentesManager from './components/AsistentesManager';
import CitasManager from './components/CitasManager';
import CalendarView from './components/CalendarView';
import ReportesLiquidacion from './components/ReportesLiquidacion';
import ConfigManager from './components/ConfigManager';
import LockScreen from './components/LockScreen';
import { getLocalDateString } from './utils/date';

// Firebase Integrations
import {
  auth,
  db,
  getGoogleProvider,
  handleFirestoreError,
  cleanFirestoreObject,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  signInAnonymously,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  getDoc,
} from 'firebase/firestore';

export const WORKSPACE_ID = 'remax_expo';

const ALLOWED_ASSISTANT_TABS = new Set(['dashboard', 'registrar', 'citas', 'calendario']);

const PRESET_ASISTENTES: Asistente[] = [
  {
    id: 'as-1',
    nombreCompleto: 'María Fernanda Morales',
    dni: '70258149',
    celular: '984512365',
    correo: 'm.morales@remaxpower.pe',
    banco: 'BCP',
    tipoCuenta: 'Ahorros Sueldo',
    numeroCuenta: '191-9458214-0-45',
    cci: '002-19100945821404551',
    fechaIngreso: '2026-01-15',
    cargo: 'Asistente de Captaciones',
    sueldoBasico: 1130,
    activo: true,
  },
  {
    id: 'as-2',
    nombreCompleto: 'Carlos Ruiz Segura',
    dni: '45812973',
    celular: '991254367',
    correo: 'c.ruiz@remaxpower.pe',
    banco: 'BBVA',
    tipoCuenta: 'Ahorros Soles',
    numeroCuenta: '0011-0185-0200384912',
    cci: '001-1185020038491244',
    fechaIngreso: '2026-03-01',
    cargo: 'Coordinador de Campo',
    sueldoBasico: 1130,
    activo: true,
  },
];

const getPresetCitas = (): Cita[] => {
  const d = new Date();
  const currentMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

  let prevYear = d.getFullYear();
  let prevMonthNum = d.getMonth();
  if (prevMonthNum === 0) {
    prevMonthNum = 12;
    prevYear -= 1;
  }
  const prevMonth = `${prevYear}-${String(prevMonthNum).padStart(2, '0')}`;

  return [
    {
      id: 'cita-1',
      asistenteId: 'as-1',
      asistenteNombre: 'María Fernanda Morales',
      fechaCita: `${currentMonth}-10`,
      horaCita: '10:30',
      clienteNombre: 'Alejandro Toledo Rivas',
      clienteCelular: '945123687',
      direccionPropiedad: 'Av. El Polo 405, Santiago de Surco',
      tipoPropiedad: 'Departamento',
      tipoOperacion: TipoOperacionCita.VENTA,
      estadoCita: EstadoCita.REALIZADA,
      estadoCierre: EstadoCierre.CERRADO,
      fechaCierre: `${currentMonth}-15`,
      montoBono: 150,
      notas: 'Cita productiva con exclusividad de venta por 6 meses.',
      fechaLlamada: `${currentMonth}-08`,
      distritoPropiedad: 'Santiago de Surco',
    },
    {
      id: 'cita-2',
      asistenteId: 'as-2',
      asistenteNombre: 'Carlos Ruiz Segura',
      fechaCita: `${currentMonth}-12`,
      horaCita: '15:00',
      clienteNombre: 'Juana de Arco Alva',
      clienteCelular: '992147586',
      direccionPropiedad: 'Calle Cantuarias 248, Miraflores',
      tipoPropiedad: 'Oficina',
      tipoOperacion: TipoOperacionCita.ALQUILER,
      estadoCita: EstadoCita.REALIZADA,
      estadoCierre: EstadoCierre.CERRADO,
      fechaCierre: `${currentMonth}-18`,
      montoBono: 80,
      notas: 'Oficina comercial con contrato de alquiler por 2 años.',
      fechaLlamada: `${currentMonth}-10`,
      distritoPropiedad: 'Miraflores',
    },
    {
      id: 'cita-3',
      asistenteId: 'as-1',
      asistenteNombre: 'María Fernanda Morales',
      fechaCita: `${currentMonth}-20`,
      horaCita: '11:00',
      clienteNombre: 'Humberto Martínez',
      clienteCelular: '984512369',
      direccionPropiedad: 'Av. Primavera 1250, Dpto 501, Surco',
      tipoPropiedad: 'Departamento',
      tipoOperacion: TipoOperacionCita.VENTA,
      estadoCita: EstadoCita.AGENDADA,
      estadoCierre: EstadoCierre.PENDIENTE,
      montoBono: 150,
      notas: 'Reunión confirmada para toma de fotos profesionales.',
      fechaLlamada: `${currentMonth}-18`,
      distritoPropiedad: 'Santiago de Surco',
    },
    {
      id: 'cita-4',
      asistenteId: 'as-2',
      asistenteNombre: 'Carlos Ruiz Segura',
      fechaCita: `${prevMonth}-05`,
      horaCita: '16:30',
      clienteNombre: 'Beatriz Ortiz',
      clienteCelular: '965412879',
      direccionPropiedad: 'Av. Manuel Olguín 325, Surco',
      tipoPropiedad: 'Departamento',
      tipoOperacion: TipoOperacionCita.VENTA,
      estadoCita: EstadoCita.REALIZADA,
      estadoCierre: EstadoCierre.LIQUIDADO,
      fechaCierre: `${prevMonth}-12`,
      montoBono: 150,
      notas: 'Liquidado en la planilla del mes anterior.',
      fechaLlamada: `${prevMonth}-02`,
      distritoPropiedad: 'Santiago de Surco',
    },
    {
      id: 'cita-5',
      asistenteId: 'as-1',
      asistenteNombre: 'María Fernanda Morales',
      fechaCita: `${currentMonth}-02`,
      horaCita: '09:00',
      clienteNombre: 'Roberto Gómez Bolaños',
      clienteCelular: '912543876',
      direccionPropiedad: 'Jr. Carabaya 541, Cercado de Lima',
      tipoPropiedad: 'Local Comercial',
      tipoOperacion: TipoOperacionCita.VENTA,
      estadoCita: EstadoCita.CANCELADA,
      estadoCierre: EstadoCierre.DESCARTADO,
      montoBono: 150,
      notas: 'El propietario desistió de vender por motivos personales.',
      fechaLlamada: `${currentMonth}-01`,
      distritoPropiedad: 'Lima (Cercado)',
    },
  ];
};

const DEFAULT_CONFIG: ConfigGeneral = {
  rmvVigente: 1130,
  bonoVentaPredeterminado: 150,
  bonoAlquilerPredeterminado: 80,
  claveAdmin: 'admin123',
  claveAsistente: 'asistente123',
  accesosPermitidos: [
    {
      id: 'acc-1',
      nombre: 'Oscar Russo',
      usuario: 'oscar',
      rol: 'admin',
      clave: 'admin123',
    },
    {
      id: 'acc-2',
      nombre: 'Asistente Principal',
      usuario: 'asistente',
      rol: 'asistente',
      clave: 'asistente123',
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
  nombreEmpresa: 'Oscar Russo · RE/MAX Power Expo',
  rucEmpresa: '10077932823',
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

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [userRole, setUserRole] = useState<'admin' | 'asistente' | null>(() => {
    const saved = sessionStorage.getItem('remax_user_role');
    return saved === 'admin' || saved === 'asistente' ? saved : null;
  });
  const [asistentes, setAsistentes] = useState<Asistente[]>([]);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [config, setConfig] = useState<ConfigGeneral>(DEFAULT_CONFIG);
  const [liquidaciones, setLiquidaciones] = useState<LiquidacionMensual[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [cloudOnline, setCloudOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [googleLoginError, setGoogleLoginError] = useState<string | null>(null);
  const [logoutModalOpen, setLogoutModalOpen] = useState<boolean>(false);
  const [unlockedProfileName, setUnlockedProfileName] = useState<string>(() => {
    return sessionStorage.getItem('remax_profile_name') || '';
  });

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  // Control estricto de navegación y acceso por perfil
  const navigateToTab = useCallback(
    (nextTab: string) => {
      if (userRole !== 'admin' && !ALLOWED_ASSISTANT_TABS.has(nextTab)) {
        setActiveTab('dashboard');
        if (window.location.hash) {
          window.history.replaceState(null, '', '#dashboard');
        }
        return;
      }
      setActiveTab(nextTab);
    },
    [userRole]
  );

  useEffect(() => {
    if (userRole && userRole !== 'admin' && !ALLOWED_ASSISTANT_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [userRole, activeTab]);

  useEffect(() => {
    const handleHashChange = () => {
      const hashTab = window.location.hash.replace('#', '').trim();
      if (!hashTab) return;
      if (userRole !== 'admin' && !ALLOWED_ASSISTANT_TABS.has(hashTab)) {
        setActiveTab('dashboard');
        window.history.replaceState(null, '', '#dashboard');
      } else if (
        ['dashboard', 'asistentes', 'registrar', 'citas', 'calendario', 'liquidacion', 'config'].includes(
          hashTab
        )
      ) {
        setActiveTab(hashTab);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [userRole]);

  // Listeners de red del navegador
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

  // 1. Carga inicial desde localStorage (respaldo inmediato)
  useEffect(() => {
    const localAsistentes = localStorage.getItem('remax_hr_asistentes');
    if (localAsistentes) {
      try {
        setAsistentes(JSON.parse(localAsistentes));
      } catch {
        setAsistentes(PRESET_ASISTENTES);
      }
    } else {
      setAsistentes(PRESET_ASISTENTES);
      localStorage.setItem('remax_hr_asistentes', JSON.stringify(PRESET_ASISTENTES));
    }

    const localCitas = localStorage.getItem('remax_hr_citas');
    if (localCitas) {
      try {
        setCitas(JSON.parse(localCitas));
      } catch {
        setCitas(getPresetCitas());
      }
    } else {
      const presets = getPresetCitas();
      setCitas(presets);
      localStorage.setItem('remax_hr_citas', JSON.stringify(presets));
    }

    const localConfig = localStorage.getItem('remax_hr_config');
    if (localConfig) {
      try {
        setConfig(normalizeConfig(JSON.parse(localConfig)));
      } catch {
        setConfig(DEFAULT_CONFIG);
      }
    } else {
      setConfig(DEFAULT_CONFIG);
      localStorage.setItem('remax_hr_config', JSON.stringify(DEFAULT_CONFIG));
    }

    const localLiq = localStorage.getItem('remax_hr_liquidaciones');
    if (localLiq) {
      try {
        setLiquidaciones(JSON.parse(localLiq));
      } catch {
        setLiquidaciones([]);
      }
    } else {
      setLiquidaciones([]);
      localStorage.setItem('remax_hr_liquidaciones', JSON.stringify([]));
    }

    const localAuditLogs = localStorage.getItem('remax_hr_audit_logs');
    if (localAuditLogs) {
      try {
        setAuditLogs(JSON.parse(localAuditLogs));
      } catch {
        setAuditLogs([]);
      }
    } else {
      setAuditLogs([]);
      localStorage.setItem('remax_hr_audit_logs', JSON.stringify([]));
    }
  }, []);

  // Sincronización con Firestore reutilizable
  const syncFromFirestore = useCallback(async (currentUser: User) => {
    if (!currentUser) return;
    setIsSyncing(true);
    setSyncError(null);

    const reachable = await testConnection();
    setCloudOnline(reachable);

    try {
      let configExists = false;
      try {
        const configDocRef = doc(db, 'config_general', WORKSPACE_ID);
        const configSnap = await getDoc(configDocRef);
        if (configSnap.exists()) {
          configExists = true;
          const cloudConfig = normalizeConfig(configSnap.data() as ConfigGeneral);
          setConfig(cloudConfig);
          try {
            localStorage.setItem('remax_hr_config', JSON.stringify(cloudConfig));
          } catch {
            // ignore storage quota
          }
        } else {
          let localConf = DEFAULT_CONFIG;
          try {
            const localConfigStr = localStorage.getItem('remax_hr_config');
            if (localConfigStr) localConf = normalizeConfig(JSON.parse(localConfigStr));
          } catch {
            // fallback
          }
          await setDoc(configDocRef, cleanFirestoreObject({ ...localConf, ownerId: WORKSPACE_ID }));
        }
      } catch (err: any) {
        setCloudOnline(false);
        setSyncError(handleFirestoreError(err, OperationType.GET, `config_general/${WORKSPACE_ID}`));
      }

      try {
        const qAs = query(collection(db, 'asistentes'), where('ownerId', '==', WORKSPACE_ID));
        const asSnap = await getDocs(qAs);
        const cloudAsList: Asistente[] = [];
        asSnap.forEach((docSnap) => {
          cloudAsList.push(docSnap.data() as Asistente);
        });

        if (cloudAsList.length > 0 || configExists) {
          setAsistentes(cloudAsList);
          try {
            localStorage.setItem('remax_hr_asistentes', JSON.stringify(cloudAsList));
          } catch {
            // ignore
          }
        } else {
          let localAsList = PRESET_ASISTENTES;
          try {
            const localAsStr = localStorage.getItem('remax_hr_asistentes');
            if (localAsStr) localAsList = JSON.parse(localAsStr);
          } catch {
            // fallback
          }
          const batch = writeBatch(db);
          localAsList.forEach((as: Asistente) => {
            const docRef = doc(db, 'asistentes', as.id);
            batch.set(docRef, cleanFirestoreObject({ ...as, ownerId: WORKSPACE_ID }));
          });
          await batch.commit();
          setAsistentes(localAsList);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'asistentes');
      }

      try {
        const qCitas = query(collection(db, 'citas'), where('ownerId', '==', WORKSPACE_ID));
        const citasSnap = await getDocs(qCitas);
        const cloudCitasList: Cita[] = [];
        citasSnap.forEach((docSnap) => {
          cloudCitasList.push(docSnap.data() as Cita);
        });

        if (cloudCitasList.length > 0 || configExists) {
          setCitas(cloudCitasList);
          try {
            localStorage.setItem('remax_hr_citas', JSON.stringify(cloudCitasList));
          } catch {
            // ignore
          }
        } else {
          let localCitasList = getPresetCitas();
          try {
            const localCitasStr = localStorage.getItem('remax_hr_citas');
            if (localCitasStr) localCitasList = JSON.parse(localCitasStr);
          } catch {
            // fallback
          }
          const batch = writeBatch(db);
          localCitasList.forEach((c: Cita) => {
            const docRef = doc(db, 'citas', c.id);
            batch.set(docRef, cleanFirestoreObject({ ...c, ownerId: WORKSPACE_ID }));
          });
          await batch.commit();
          setCitas(localCitasList);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'citas');
      }

      try {
        const qLiq = query(collection(db, 'liquidaciones'), where('ownerId', '==', WORKSPACE_ID));
        const liqSnap = await getDocs(qLiq);
        const cloudLiqList: LiquidacionMensual[] = [];
        liqSnap.forEach((docSnap) => {
          cloudLiqList.push(docSnap.data() as LiquidacionMensual);
        });
        setLiquidaciones(cloudLiqList);
        try {
          localStorage.setItem('remax_hr_liquidaciones', JSON.stringify(cloudLiqList));
        } catch {
          // ignore
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'liquidaciones');
      }

      try {
        const qAudit = query(collection(db, 'audit_logs'), where('ownerId', '==', WORKSPACE_ID));
        const auditSnap = await getDocs(qAudit);
        const cloudAuditList: AuditLog[] = [];
        auditSnap.forEach((docSnap) => {
          cloudAuditList.push(docSnap.data() as AuditLog);
        });
        cloudAuditList.sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        setAuditLogs(cloudAuditList);
        try {
          localStorage.setItem('remax_hr_audit_logs', JSON.stringify(cloudAuditList));
        } catch {
          // ignore
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'audit_logs');
      }
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // 2. Autenticación Firebase + sincronización
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        try {
          await signInAnonymously(auth);
          setSyncError(null);
        } catch {
          setCloudOnline(false);
          setSyncError('Trabajando con copia local (autenticación en la nube no disponible).');
        }
        return;
      }

      setUser(currentUser);
      await syncFromFirestore(currentUser);
    });

    return () => unsubscribe();
  }, [syncFromFirestore]);

  const handleRetrySync = async () => {
    if (auth.currentUser) {
      await syncFromFirestore(auth.currentUser);
    } else {
      try {
        await signInAnonymously(auth);
      } catch {
        setCloudOnline(false);
      }
    }
  };

  // Helpers de persistencia local
  const saveAndSyncAsistentes = (newAsistentes: Asistente[]) => {
    setAsistentes(newAsistentes);
    localStorage.setItem('remax_hr_asistentes', JSON.stringify(newAsistentes));
  };

  const saveAndSyncCitas = (newCitas: Cita[]) => {
    setCitas(newCitas);
    localStorage.setItem('remax_hr_citas', JSON.stringify(newCitas));
  };

  // Reprogramación automática al día de hoy de re-llamadas vencidas
  useEffect(() => {
    if (!citas || citas.length === 0) return;
    const todayStr = getLocalDateString();
    let hasChanges = false;

    const updatedCitas = citas.map((cita) => {
      if (cita.estadoCita === EstadoCita.REPROGRAMAR) {
        if (!cita.fechaNuevaLlamada || cita.fechaNuevaLlamada < todayStr) {
          hasChanges = true;
          return {
            ...cita,
            fechaNuevaLlamada: todayStr,
          };
        }
      }
      return cita;
    });

    if (hasChanges) {
      saveAndSyncCitas(updatedCitas);
      if (auth.currentUser) {
        try {
          const batch = writeBatch(db);
          updatedCitas.forEach((c) => {
            if (c.estadoCita === EstadoCita.REPROGRAMAR && c.fechaNuevaLlamada === todayStr) {
              const docRef = doc(db, 'citas', c.id);
              batch.set(docRef, cleanFirestoreObject({ ...c, ownerId: WORKSPACE_ID }), {
                merge: true,
              });
            }
          });
          batch.commit().catch(() => {
            setCloudOnline(false);
          });
        } catch {
          // keep local
        }
      }
    }
  }, [citas]);

  const saveAndSyncConfig = (newConfig: ConfigGeneral) => {
    setConfig(newConfig);
    localStorage.setItem('remax_hr_config', JSON.stringify(newConfig));
  };

  const saveAndSyncLiquidaciones = (newLiquidaciones: LiquidacionMensual[]) => {
    setLiquidaciones(newLiquidaciones);
    localStorage.setItem('remax_hr_liquidaciones', JSON.stringify(newLiquidaciones));
  };

  const saveAndSyncAuditLogs = (newAuditLogs: AuditLog[]) => {
    setAuditLogs(newAuditLogs);
    localStorage.setItem('remax_hr_audit_logs', JSON.stringify(newAuditLogs));
  };

  const handleUpdateLiquidacion = async (
    liq: LiquidacionMensual,
    customAudit?: Partial<AuditLog>
  ) => {
    const originalLiq = liquidaciones.find((item) => item.id === liq.id);
    const exists = !!originalLiq;
    const updated = exists
      ? liquidaciones.map((item) => (item.id === liq.id ? liq : item))
      : [liq, ...liquidaciones];

    saveAndSyncLiquidaciones(updated);

    let newAuditRecord: AuditLog | null = null;
    const userDisplay =
      auth.currentUser?.email || (userRole === 'admin' ? 'Oscar Russo (Admin)' : 'Asistente');

    if (customAudit && customAudit.details) {
      newAuditRecord = {
        id: `audit-${Date.now()}`,
        action: customAudit.action || 'PAGO_PLANILLA',
        timestamp: new Date().toISOString(),
        details: customAudit.details,
        usuario: userDisplay,
        asistenteNombre: liq.asistenteNombre,
        mes: liq.mes,
        monto: customAudit.monto ?? liq.montoTotal,
      };
    } else if (originalLiq) {
      if (originalLiq.reciboHonorariosEntregado !== liq.reciboHonorariosEntregado) {
        const actionDesc = liq.reciboHonorariosEntregado ? 'Recibido' : 'Pendiente';
        newAuditRecord = {
          id: `audit-${Date.now()}`,
          action: 'ENTREGA_RHE',
          timestamp: new Date().toISOString(),
          details: `Estado RxH Fin de mes cambiado a "${actionDesc}" para ${liq.asistenteNombre} (${liq.mes})`,
          usuario: userDisplay,
          asistenteNombre: liq.asistenteNombre,
          mes: liq.mes,
          monto: liq.montoTotal,
        };
      } else if (originalLiq.reciboAdelantoEntregado !== liq.reciboAdelantoEntregado) {
        const actionDesc = liq.reciboAdelantoEntregado ? 'Recibido' : 'Pendiente';
        newAuditRecord = {
          id: `audit-${Date.now()}`,
          action: 'ENTREGA_RHE',
          timestamp: new Date().toISOString(),
          details: `Estado RxH Quincena cambiado a "${actionDesc}" para ${liq.asistenteNombre} (${liq.mes})`,
          usuario: userDisplay,
          asistenteNombre: liq.asistenteNombre,
          mes: liq.mes,
          monto: liq.montoAdelantoQuincena || 0,
        };
      }
    }

    if (newAuditRecord) {
      saveAndSyncAuditLogs([newAuditRecord, ...auditLogs]);
    }

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);
        const docRef = doc(db, 'liquidaciones', liq.id);
        batch.set(docRef, cleanFirestoreObject({ ...liq, ownerId: WORKSPACE_ID }));
        if (newAuditRecord) {
          const auditDocRef = doc(db, 'audit_logs', newAuditRecord.id);
          batch.set(auditDocRef, cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID }));
        }
        await batch.commit();
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.WRITE, `liquidaciones/${liq.id}`);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  // Inicio de sesión con Google
  const handleGoogleLogin = async () => {
    setGoogleLoginError(null);
    try {
      setIsSyncing(true);
      await signInWithPopup(auth, getGoogleProvider());
      setCloudOnline(true);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setGoogleLoginError('Se cerró la ventana de Google antes de completar el acceso.');
      } else if (code === 'auth/network-request-failed') {
        setGoogleLoginError('No se pudo conectar con Google. Verifique su conexión a internet.');
      } else {
        setGoogleLoginError('No fue posible iniciar sesión con Google en este momento.');
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      setIsSyncing(true);
      await signOut(auth);
    } catch {
      // ignore
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogout = () => {
    setLogoutModalOpen(true);
  };

  // --- MANEJADORES DE DATOS ---

  const handleSaveAsistente = async (as: Asistente) => {
    const exists = asistentes.some((item) => item.id === as.id);
    const updated = exists
      ? asistentes.map((item) => (item.id === as.id ? as : item))
      : [as, ...asistentes];

    saveAndSyncAsistentes(updated);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'asistentes', as.id);
        await setDoc(docRef, cleanFirestoreObject({ ...as, ownerId: WORKSPACE_ID }));
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.WRITE, `asistentes/${as.id}`);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const handleDeleteAsistente = async (id: string) => {
    const updated = asistentes.filter((as) => as.id !== id);
    saveAndSyncAsistentes(updated);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'asistentes', id);
        await deleteDoc(docRef);
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.DELETE, `asistentes/${id}`);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const handleSaveCita = async (cita: Cita) => {
    const exists = citas.some((item) => item.id === cita.id);
    const updated = exists
      ? citas.map((item) => (item.id === cita.id ? cita : item))
      : [cita, ...citas];

    saveAndSyncCitas(updated);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'citas', cita.id);
        await setDoc(docRef, cleanFirestoreObject({ ...cita, ownerId: WORKSPACE_ID }));
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.WRITE, `citas/${cita.id}`);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const handleDeleteCita = async (id: string) => {
    const updated = citas.filter((c) => c.id !== id);
    saveAndSyncCitas(updated);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'citas', id);
        await deleteDoc(docRef);
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.DELETE, `citas/${id}`);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const handleSaveConfig = async (newConfig: ConfigGeneral) => {
    const normalized = normalizeConfig(newConfig);
    saveAndSyncConfig(normalized);

    const auditId = `audit-${Date.now()}`;
    const userDisplay =
      auth.currentUser?.email || (userRole === 'admin' ? 'Oscar Russo (Admin)' : 'Asistente');
    const newAuditRecord: AuditLog = {
      id: auditId,
      action: 'CONFIG_CAMBIO',
      timestamp: new Date().toISOString(),
      details: `Actualización de configuración global (RMV vigente: S/ ${normalized.rmvVigente.toFixed(2)}, Bono venta: S/ ${normalized.bonoVentaPredeterminado.toFixed(2)}, Bono alquiler: S/ ${normalized.bonoAlquilerPredeterminado.toFixed(2)})`,
      usuario: userDisplay,
    };
    saveAndSyncAuditLogs([newAuditRecord, ...auditLogs]);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);
        const docRef = doc(db, 'config_general', WORKSPACE_ID);
        batch.set(docRef, cleanFirestoreObject({ ...normalized, ownerId: WORKSPACE_ID }));
        const auditDocRef = doc(db, 'audit_logs', auditId);
        batch.set(auditDocRef, cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID }));
        await batch.commit();
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.WRITE, `config_general/${WORKSPACE_ID}`);
      } finally {
        setIsSyncing(false);
      }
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
    const valAdelanto = montoAdelanto || 0;
    const valReciboAdelanto = !!reciboAdelantoEntregado;

    const updatedCitas = citas.map((c) => {
      if (citasIdsToLiquidate.includes(c.id)) {
        return {
          ...c,
          estadoCierre: EstadoCierre.LIQUIDADO,
        };
      }
      return c;
    });

    saveAndSyncCitas(updatedCitas);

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

    const updatedLiqs = [logRecord, ...liquidaciones.filter((l) => l.id !== liqId)];
    saveAndSyncLiquidaciones(updatedLiqs);

    const auditId = `audit-${Date.now()}`;
    const userDisplay =
      auth.currentUser?.email || (userRole === 'admin' ? 'Oscar Russo (Admin)' : 'Asistente');
    const newAuditRecord: AuditLog = {
      id: auditId,
      action: 'LIQUIDAR_CITAS',
      timestamp: new Date().toISOString(),
      details: `Se liquidaron ${citasIdsToLiquidate.length} cita(s) cerrada(s) de ${
        targetAsistente?.nombreCompleto || 'Colaborador'
      } para el periodo ${mes} (Bonos totales: S/ ${bonos.toFixed(2)})`,
      usuario: userDisplay,
      asistenteNombre: targetAsistente?.nombreCompleto || 'Colaborador',
      mes,
      monto: bonos,
    };

    saveAndSyncAuditLogs([newAuditRecord, ...auditLogs]);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);

        citasIdsToLiquidate.forEach((id) => {
          const matchingCita = updatedCitas.find((c) => c.id === id);
          if (matchingCita) {
            const docRef = doc(db, 'citas', id);
            batch.set(docRef, cleanFirestoreObject({ ...matchingCita, ownerId: WORKSPACE_ID }));
          }
        });

        const liqDocRef = doc(db, 'liquidaciones', liqId);
        batch.set(liqDocRef, cleanFirestoreObject({ ...logRecord, ownerId: WORKSPACE_ID }));

        const auditDocRef = doc(db, 'audit_logs', auditId);
        batch.set(auditDocRef, cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID }));

        await batch.commit();
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.WRITE, 'citas/batch-liquidate');
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const handleDeleteLiquidacion = async (liqId: string) => {
    const liqToDelete = liquidaciones.find((l) => l.id === liqId);
    if (!liqToDelete) return;

    const updatedCitas = citas.map((c) => {
      if (liqToDelete.citasLiquidadasIds?.includes(c.id)) {
        return {
          ...c,
          estadoCierre: EstadoCierre.CERRADO,
        };
      }
      return c;
    });
    saveAndSyncCitas(updatedCitas);

    const updatedLiqs = liquidaciones.filter((l) => l.id !== liqId);
    saveAndSyncLiquidaciones(updatedLiqs);

    const auditId = `audit-${Date.now()}`;
    const userDisplay =
      auth.currentUser?.email || (userRole === 'admin' ? 'Oscar Russo (Admin)' : 'Asistente');
    const newAuditRecord: AuditLog = {
      id: auditId,
      action: 'ENTREGA_RHE',
      timestamp: new Date().toISOString(),
      details: `Se eliminó la liquidación de ${liqToDelete.asistenteNombre} del periodo ${liqToDelete.mes}. Citas asociadas reabiertas a Cerrado.`,
      usuario: userDisplay,
      asistenteNombre: liqToDelete.asistenteNombre,
      mes: liqToDelete.mes,
      monto: liqToDelete.montoTotal,
    };
    saveAndSyncAuditLogs([newAuditRecord, ...auditLogs]);

    if (auth.currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);

        const liqDocRef = doc(db, 'liquidaciones', liqId);
        batch.delete(liqDocRef);

        (liqToDelete.citasLiquidadasIds || []).forEach((id) => {
          const matchingCita = updatedCitas.find((c) => c.id === id);
          if (matchingCita) {
            const docRef = doc(db, 'citas', id);
            batch.set(docRef, cleanFirestoreObject({ ...matchingCita, ownerId: WORKSPACE_ID }));
          }
        });

        const auditDocRef = doc(db, 'audit_logs', auditId);
        batch.set(auditDocRef, cleanFirestoreObject({ ...newAuditRecord, ownerId: WORKSPACE_ID }));

        await batch.commit();
        setCloudOnline(true);
      } catch (err) {
        setCloudOnline(false);
        handleFirestoreError(err, OperationType.DELETE, `liquidaciones/${liqId}`);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  if (!userRole) {
    return (
      <LockScreen
        config={config}
        onUnlock={(role, profileName) => {
          setUserRole(role);
          sessionStorage.setItem('remax_user_role', role);
          if (profileName) {
            setUnlockedProfileName(profileName);
            sessionStorage.setItem('remax_profile_name', profileName);
          }
          setActiveTab('dashboard');
        }}
        user={user}
        isSyncing={isSyncing}
        cloudOnline={cloudOnline}
        cloudSyncError={syncError}
        googleLoginError={googleLoginError}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        onRetrySync={handleRetrySync}
      />
    );
  }

  const permisosAsistente = config.permisosAsistente || DEFAULT_PERMISOS_ASISTENTE;

  return (
    <div
      className="min-h-screen bg-[#080D1A] font-sans text-slate-100 flex flex-col justify-between"
      id="app_root"
    >
      <div>
        {/* Cabecera superior compacta */}
        <header className="bg-[#0B1120] border-b border-[#1E2D4A]">
          <div className="w-full max-w-full px-4 sm:px-8 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Marca */}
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
                    ? 'Gestión de RRHH, captaciones y planilla'
                    : 'Gestión operativa de captaciones y agenda'}
                </p>
              </div>
            </div>

            {/* Estado de sesión y nube */}
            <div className="flex items-center gap-2.5 text-xs">
              <div className="flex items-center gap-2 bg-[#111A2E] border border-[#1E2D4A] py-1.5 px-3 rounded-xl">
                <div className="w-6 h-6 rounded-full bg-[#004CE6] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {(unlockedProfileName || 'O')[0].toUpperCase()}
                </div>
                <div className="flex flex-col text-left min-w-0">
                  <span className="font-bold text-xs text-white leading-tight truncate max-w-[130px]">
                    {unlockedProfileName || (userRole === 'admin' ? 'Oscar Russo' : 'Asistente')}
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
                        <span className="text-amber-300">Modo local</span>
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
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  }`}
                >
                  {userRole === 'admin' ? 'Administrador' : 'Asistente'}
                </span>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Cerrar sesión de perfil"
                  className="ml-1 text-xs font-bold text-slate-200 hover:text-rose-300 bg-[#16223B] hover:bg-rose-950/40 px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1 border border-[#2A3B5C]"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Barra de navegación */}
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

        {/* Contenido principal */}
        <main className="w-full max-w-full px-4 sm:px-8 lg:px-10 py-6 sm:py-8">
          {activeTab === 'dashboard' && (
            <Dashboard
              asistentes={asistentes}
              citas={citas}
              config={config}
              onNavigateToTab={navigateToTab}
              userRole={userRole}
            />
          )}

          {activeTab === 'asistentes' && userRole === 'admin' && (
            <AsistentesManager
              asistentes={asistentes}
              citas={citas}
              config={config}
              onSaveAsistente={handleSaveAsistente}
              onDeleteAsistente={handleDeleteAsistente}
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
              permisosAsistente={permisosAsistente}
              onSaveAsistente={handleSaveAsistente}
              activeTab={activeTab}
              setActiveTab={navigateToTab}
            />
          )}

          {activeTab === 'calendario' && (
            <CalendarView
              citas={citas}
              asistentes={asistentes}
              onSaveCita={handleSaveCita}
              userRole={userRole}
              permisosAsistente={permisosAsistente}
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

          {activeTab === 'config' && userRole === 'admin' && (
            <ConfigManager
              config={config}
              onSaveConfig={handleSaveConfig}
              isSyncing={isSyncing}
              userRole={userRole}
            />
          )}
        </main>
      </div>

      {/* Pie corporativo adaptado por perfil */}
      <footer className="bg-[#0B1120] text-slate-300 py-5 mt-10 text-xs border-t border-[#1E2D4A]">
        <div className="w-full max-w-full px-4 sm:px-8 lg:px-10 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="text-center md:text-left space-y-1">
            <p className="font-bold text-slate-200">
              {config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'} (RUC:{' '}
              {config.rucEmpresa || '10077932823'}) · Lima, Perú
            </p>
            {userRole === 'admin' ? (
              <p className="text-xs text-slate-400 tabular-nums">
                Esquema vigente: RMV S/ {config.rmvVigente.toFixed(2)} · Bono venta S/{' '}
                {config.bonoVentaPredeterminado.toFixed(2)} · Bono alquiler S/{' '}
                {config.bonoAlquilerPredeterminado.toFixed(2)}
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                Portal operativo de captación y seguimiento de citas
              </p>
            )}
          </div>
          <p className="text-xs text-slate-400">RE/MAX Power Expo</p>
        </div>
      </footer>

      {/* Modal de confirmación de cierre de sesión */}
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
                  ¿Confirma que desea salir de su sesión? Todos los registros y cambios guardados permanecen respaldados.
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
                onClick={() => {
                  setLogoutModalOpen(false);
                  setIsSyncing(true);
                  setTimeout(() => {
                    setUserRole(null);
                    setUnlockedProfileName('');
                    sessionStorage.removeItem('remax_user_role');
                    sessionStorage.removeItem('remax_profile_name');
                    setActiveTab('dashboard');
                    setIsSyncing(false);
                  }, 250);
                }}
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
