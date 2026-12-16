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
  Plus,
  Users,
  ShieldAlert,
  ShieldCheck,
  Calendar,
  Building2,
  Percent,
  Download,
  Database,
  Lock,
  Unlock,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  Mail,
  UserPlus,
  X,
  Bell,
} from 'lucide-react';
import {
  Asistente,
  BovedaAcceso,
  ConfigGeneral,
  RmvHistoryEntry,
  BasicoProspeccionVersion,
  PermisosAsistente,
  DEFAULT_PERMISOS_ASISTENTE,
  PermisosAsistenteComercial,
  DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
  CondicionComercialVersion,
  DEFAULT_CONDICION_COMERCIAL,
  PerfilAcceso,
  AlertasConfig,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_BASICO_PROSPECCION,
  BONO_ALQUILER_USD,
  BONO_VENTA_USD,
} from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { getActiveRmvForDate, getEffectiveRmvHistory } from '../utils/payroll';
import {
  getActiveBasicoProspeccionForDate,
  getEffectiveBasicoProspeccionHistory,
  getEffectiveNewSchemeDate,
} from '../utils/prospectionBonuses';
import { getEffectiveModalidad, getModalidadShortLabel } from '../utils/commercial';
import { formatDisplayUsername, normalizeLoginIdentifier } from '../lib/firebase';

const suggestUsername = (asistente?: Asistente): string => {
  if (!asistente) return '';
  if (asistente.usuarioAcceso) return asistente.usuarioAcceso;
  const parts = (asistente.nombreCompleto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0]}.${parts[1]}`;
  if (parts.length === 1) return parts[0];
  return '';
};

const generateInitialPassword = (): string => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const bytes = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
  ];
  for (let i = 3; i < 10; i++) {
    chars.push(all[bytes[i] % all.length]);
  }
  return chars.join('');
};

interface ConfigManagerProps {
  config: ConfigGeneral;
  asistentes?: Asistente[];
  perfilesAcceso?: PerfilAcceso[];
  bovedaAccesos?: BovedaAcceso[];
  isVaultUnlocked?: boolean;
  hasExistingVaultEntries?: boolean;
  onSaveConfig: (newConfig: ConfigGeneral) => void | Promise<void>;
  onExportBackupJson?: () => Promise<void>;
  onRunPhaseABackfill?: () => Promise<{ updatedAsistentes: number; updatedCitas: number; indexedPhones: number }>;
  onRunPhaseBCleanup?: () => Promise<void>;
  onTogglePerfilAccesoActivo?: (perfil: PerfilAcceso, nextActivo: boolean) => Promise<void>;
  onProvisionAssistantAccount?: (
    asistente: Asistente,
    email: string,
    password: string,
    masterPassphrase?: string
  ) => Promise<{ ok: boolean; error?: string; uid?: string; email?: string }>;
  onSendAssistantPasswordReset?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onUnlockVault?: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  onRevealVaultPassword?: (
    asistenteId: string,
    overridePassphrase?: string
  ) => Promise<{ ok: boolean; password?: string; error?: string }>;
  onResetVault?: () => Promise<void>;
  onNavigateToAsistentes?: () => void;
  isSyncing: boolean;
  userRole?: 'admin' | 'asistente' | null;
}

export default function ConfigManager({
  config,
  asistentes = [],
  perfilesAcceso = [],
  bovedaAccesos = [],
  isVaultUnlocked = false,
  hasExistingVaultEntries = false,
  onSaveConfig,
  onExportBackupJson,
  onRunPhaseABackfill,
  onRunPhaseBCleanup,
  onTogglePerfilAccesoActivo,
  onProvisionAssistantAccount,
  onSendAssistantPasswordReset,
  onUnlockVault,
  onRevealVaultPassword,
  onResetVault,
  onNavigateToAsistentes,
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

  // Sección 1A: Básico fijo mensual de Prospección (independiente de la RMV)
  const [fechaVigenciaNuevoEsquema, setFechaVigenciaNuevoEsquema] = useState<string>(() =>
    getEffectiveNewSchemeDate(config)
  );
  const [historialBasicoProsp, setHistorialBasicoProsp] = useState<BasicoProspeccionVersion[]>(() =>
    getEffectiveBasicoProspeccionHistory(config)
  );
  const [newBasicoMonto, setNewBasicoMonto] = useState<string>('');
  const [newBasicoFecha, setNewBasicoFecha] = useState<string>(todayStr);
  const [newBasicoObs, setNewBasicoObs] = useState<string>('');
  const [basicoError, setBasicoError] = useState<string>('');

  // Sección 1B: Historial RMV (solo referencia histórica de periodos anteriores)
  const [historialRmv, setHistorialRmv] = useState<RmvHistoryEntry[]>(() =>
    getEffectiveRmvHistory(config)
  );
  const [newRmvMonto, setNewRmvMonto] = useState<string>('');
  const [newRmvFecha, setNewRmvFecha] = useState<string>(todayStr);
  const [newRmvObs, setNewRmvObs] = useState<string>('');
  const [rmvError, setRmvError] = useState<string>('');

  // Sección 2: Bonos USD de prospección (nuevo esquema) + referencia histórica PEN
  const [bonoAlquilerUsd, setBonoAlquilerUsd] = useState<number>(
    config.bonoAlquilerUsd ?? BONO_ALQUILER_USD
  );
  const [bonoVentaUsd, setBonoVentaUsd] = useState<number>(
    config.bonoVentaUsd ?? BONO_VENTA_USD
  );
  const [bonoVenta, setBonoVenta] = useState(config.bonoVentaPredeterminado);
  const [bonoAlquiler, setBonoAlquiler] = useState(config.bonoAlquilerPredeterminado);

  // Sección 2B: Condiciones comerciales versionadas (COMISION_CIERRE)
  const [historialComercial, setHistorialComercial] = useState<CondicionComercialVersion[]>(() =>
    config.historialCondicionesComerciales && config.historialCondicionesComerciales.length > 0
      ? config.historialCondicionesComerciales
      : [DEFAULT_CONDICION_COMERCIAL]
  );
  const [newPartOscar, setNewPartOscar] = useState<number>(45);
  const [newPartAsistente, setNewPartAsistente] = useState<number>(20);
  const [newCondFecha, setNewCondFecha] = useState<string>(todayStr);
  const [newCondObs, setNewCondObs] = useState<string>('');
  const [condError, setCondError] = useState<string>('');

  // Sección 4: Permisos operativos (BASICO_BONOS y COMISION_CIERRE)
  const [permisosAsistente, setPermisosAsistente] = useState<PermisosAsistente>(() => ({
    ...DEFAULT_PERMISOS_ASISTENTE,
    ...(config.permisosAsistente || {}),
  }));
  const [permisosComercial, setPermisosComercial] = useState<PermisosAsistenteComercial>(() => ({
    ...DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
    ...(config.permisosAsistenteComercial || {}),
  }));

  // Sección 5: Datos generales de empresa
  const [nombreEmpresa, setNombreEmpresa] = useState(
    config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo'
  );
  const [rucEmpresa, setRucEmpresa] = useState(config.rucEmpresa || '10077932823');

  // Sección 7: Plazos de alertas de seguimiento
  const [alertasConfig, setAlertasConfig] = useState<AlertasConfig>(() => ({
    ...DEFAULT_ALERTAS_CONFIG,
    ...(config.alertasConfig || {}),
  }));

  // Migración y estados
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmPhaseBOpen, setConfirmPhaseBOpen] = useState(false);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modal de creación de usuario y contraseña para asistentes
  const [createAccountOpen, setCreateAccountOpen] = useState(false);
  const [selectedAsistenteId, setSelectedAsistenteId] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [showAccountPassword, setShowAccountPassword] = useState(true);
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<{
    nombre: string;
    email: string;
    password: string;
  } | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  const [resettingUid, setResettingUid] = useState<string | null>(null);

  // Bóveda cifrada de contraseñas (solo Administrador, en memoria)
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({});
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);
  const [vaultUnlockOpen, setVaultUnlockOpen] = useState(false);
  const [vaultUnlockInput, setVaultUnlockInput] = useState('');
  const [showVaultUnlockInput, setShowVaultUnlockInput] = useState(false);
  const [vaultUnlockError, setVaultUnlockError] = useState('');
  const [vaultUnlockBusy, setVaultUnlockBusy] = useState(false);
  const [pendingRevealAsistenteId, setPendingRevealAsistenteId] = useState<string | null>(null);
  const [confirmResetVault, setConfirmResetVault] = useState(false);
  const [modalMasterPass, setModalMasterPass] = useState('');
  const [modalMasterPassConfirm, setModalMasterPassConfirm] = useState('');
  const [showModalMasterPass, setShowModalMasterPass] = useState(false);

  useEffect(() => {
    setFechaVigenciaNuevoEsquema(getEffectiveNewSchemeDate(config));
    setHistorialBasicoProsp(getEffectiveBasicoProspeccionHistory(config));
    setBonoAlquilerUsd(config.bonoAlquilerUsd ?? BONO_ALQUILER_USD);
    setBonoVentaUsd(config.bonoVentaUsd ?? BONO_VENTA_USD);
    setHistorialRmv(getEffectiveRmvHistory(config));
    setBonoVenta(config.bonoVentaPredeterminado);
    setBonoAlquiler(config.bonoAlquilerPredeterminado);
    setHistorialComercial(
      config.historialCondicionesComerciales && config.historialCondicionesComerciales.length > 0
        ? config.historialCondicionesComerciales
        : [DEFAULT_CONDICION_COMERCIAL]
    );
    setPermisosAsistente({
      ...DEFAULT_PERMISOS_ASISTENTE,
      ...(config.permisosAsistente || {}),
    });
    setPermisosComercial({
      ...DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
      ...(config.permisosAsistenteComercial || {}),
    });
    setNombreEmpresa(config.nombreEmpresa || 'Oscar Russo · RE/MAX Power Expo');
    setRucEmpresa(config.rucEmpresa || '10077932823');
    setAlertasConfig({
      ...DEFAULT_ALERTAS_CONFIG,
      ...(config.alertasConfig || {}),
    });
  }, [config]);

  const sortedBasicoHistory = useMemo(
    () =>
      [...historialBasicoProsp].sort((a, b) => {
        const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
        if (cmp !== 0) return cmp;
        return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
      }),
    [historialBasicoProsp]
  );

  const currentEffectiveBasicoProsp = useMemo(
    () =>
      getActiveBasicoProspeccionForDate(
        {
          ...config,
          historialBasicoProspeccion: sortedBasicoHistory,
          fechaVigenciaNuevoEsquemaProspeccion: fechaVigenciaNuevoEsquema,
        },
        todayStr
      ),
    [config, sortedBasicoHistory, fechaVigenciaNuevoEsquema, todayStr]
  );

  const sortedHistory = useMemo(
    () =>
      [...historialRmv].sort((a, b) => {
        const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
        if (cmp !== 0) return cmp;
        return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
      }),
    [historialRmv]
  );

  const sortedComercialHistory = useMemo(
    () =>
      [...historialComercial].sort((a, b) => {
        const cmp = a.fechaVigencia.localeCompare(b.fechaVigencia);
        if (cmp !== 0) return cmp;
        return (a.fechaRegistro || '').localeCompare(b.fechaRegistro || '');
      }),
    [historialComercial]
  );

  const currentEffectiveRmv = useMemo(
    () => getActiveRmvForDate(sortedHistory, todayStr, config.rmvVigente),
    [sortedHistory, todayStr, config.rmvVigente]
  );

  const hasLegacyCredentials = Boolean(
    config.claveAdmin ||
      config.claveAsistente ||
      (config.accesosPermitidos && config.accesosPermitidos.length > 0)
  );

  const assistantsWithoutAccount = useMemo(
    () => (asistentes || []).filter((a) => !a.authUid),
    [asistentes]
  );

  // Ocultar perfiles antiguos ya reemplazados por un nuevo usuario del mismo asistente
  const visiblePerfilesAcceso = useMemo(() => {
    const activeUidByAsistente = new Map<string, string>();
    (asistentes || []).forEach((a) => {
      if (a.authUid) activeUidByAsistente.set(a.id, a.authUid);
    });
    return (perfilesAcceso || []).filter((p) => {
      if (p.role === 'ADMIN') return true;
      if (!p.asistenteId) return true;
      const currentUid = activeUidByAsistente.get(p.asistenteId);
      if (currentUid && currentUid !== p.uid && !p.activo) return false;
      return true;
    });
  }, [asistentes, perfilesAcceso]);

  const sortedAsistentesForModal = useMemo(
    () =>
      [...(asistentes || [])].sort((a, b) => {
        const aMissing = a.authUid ? 1 : 0;
        const bMissing = b.authUid ? 1 : 0;
        if (aMissing !== bMissing) return aMissing - bMissing;
        return a.nombreCompleto.localeCompare(b.nombreCompleto);
      }),
    [asistentes]
  );

  const vaultByAsistenteId = useMemo(() => {
    const map = new Map<string, BovedaAcceso>();
    (bovedaAccesos || []).forEach((item) => map.set(item.asistenteId, item));
    return map;
  }, [bovedaAccesos]);

  const openVaultUnlockModal = (targetAsistenteId: string | null = null) => {
    setPendingRevealAsistenteId(targetAsistenteId);
    setVaultUnlockInput('');
    setShowVaultUnlockInput(false);
    setVaultUnlockError('');
    setConfirmResetVault(false);
    setVaultUnlockOpen(true);
  };

  const handleToggleRevealRowPassword = async (asistenteId: string) => {
    if (revealedPasswords[asistenteId]) {
      setRevealedPasswords((prev) => {
        const next = { ...prev };
        delete next[asistenteId];
        return next;
      });
      return;
    }
    if (!onRevealVaultPassword) return;
    if (!isVaultUnlocked) {
      openVaultUnlockModal(asistenteId);
      return;
    }
    const res = await onRevealVaultPassword(asistenteId);
    if (res.ok && res.password) {
      setRevealedPasswords((prev) => ({ ...prev, [asistenteId]: res.password! }));
    } else {
      openVaultUnlockModal(asistenteId);
      if (res.error) setVaultUnlockError(res.error);
    }
  };

  const handleSubmitVaultUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultUnlockError('');
    if (!vaultUnlockInput.trim()) {
      setVaultUnlockError('Ingrese su clave maestra de bóveda.');
      return;
    }
    setVaultUnlockBusy(true);
    try {
      if (pendingRevealAsistenteId && onRevealVaultPassword) {
        const res = await onRevealVaultPassword(pendingRevealAsistenteId, vaultUnlockInput);
        if (!res.ok || !res.password) {
          setVaultUnlockError(res.error || 'Clave maestra incorrecta.');
          return;
        }
        setRevealedPasswords((prev) => ({
          ...prev,
          [pendingRevealAsistenteId]: res.password!,
        }));
      } else if (onUnlockVault) {
        const res = await onUnlockVault(vaultUnlockInput);
        if (!res.ok) {
          setVaultUnlockError(res.error || 'Clave maestra incorrecta.');
          return;
        }
      }
      setVaultUnlockOpen(false);
      setVaultUnlockInput('');
      setPendingRevealAsistenteId(null);
    } finally {
      setVaultUnlockBusy(false);
    }
  };

  const handleConfirmResetVault = async () => {
    if (!onResetVault) return;
    setVaultUnlockBusy(true);
    try {
      await onResetVault();
      setRevealedPasswords({});
      setConfirmResetVault(false);
      setVaultUnlockOpen(false);
      setVaultUnlockInput('');
      setPendingRevealAsistenteId(null);
      setSuccessMsg(
        'Bóveda reiniciada. Las cuentas activas siguen funcionando; defina una nueva clave maestra al asignar o actualizar contraseñas.'
      );
      setTimeout(() => setSuccessMsg(''), 6000);
    } finally {
      setVaultUnlockBusy(false);
    }
  };

  const handleCopyRowCredentials = async (
    asistenteId: string,
    nombre: string,
    displayUser: string,
    password: string
  ) => {
    const text = [
      `Acceso al sistema RE/MAX Power Expo (${nombre})`,
      `Usuario: ${displayUser}`,
      `Contraseña: ${password}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRowId(asistenteId);
      setTimeout(() => setCopiedRowId((prev) => (prev === asistenteId ? null : prev)), 2500);
    } catch {
      setCopiedRowId(null);
    }
  };

  const openCreateAccountModal = (preselectedAsistente?: Asistente) => {
    setAccountError('');
    setCreatedCredentials(null);
    setCopiedCredentials(false);
    setShowAccountPassword(true);
    setModalMasterPass('');
    setModalMasterPassConfirm('');
    setShowModalMasterPass(false);
    const target = preselectedAsistente || assistantsWithoutAccount[0] || sortedAsistentesForModal[0];
    setSelectedAsistenteId(target ? target.id : '');
    const suggested = target
      ? target.authUid
        ? `${suggestUsername(target) || 'asistente'}2`
        : suggestUsername(target) || target.correo || ''
      : '';
    setAccountEmail(suggested);
    setAccountPassword('');
    setCreateAccountOpen(true);
  };

  const handleSelectAsistenteForAccount = (id: string) => {
    setSelectedAsistenteId(id);
    setAccountError('');
    const found = sortedAsistentesForModal.find((a) => a.id === id);
    if (found) {
      setAccountEmail(
        found.authUid
          ? `${suggestUsername(found) || 'asistente'}2`
          : suggestUsername(found) || found.correo || ''
      );
    } else {
      setAccountEmail('');
    }
  };

  const handleCreateAssistantAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onProvisionAssistantAccount) return;
    setAccountError('');

    const target = sortedAsistentesForModal.find((a) => a.id === selectedAsistenteId);
    if (!target) {
      setAccountError('Seleccione un colaborador.');
      return;
    }
    const normalized = normalizeLoginIdentifier(accountEmail);
    if (!normalized.valid) {
      setAccountError(
        'Ingrese un usuario válido (mín. 3 caracteres, letras/números/punto/guion sin espacios) o un correo electrónico.'
      );
      return;
    }
    if (accountPassword.length < 6) {
      setAccountError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (!isVaultUnlocked) {
      if (modalMasterPass.trim().length < 4) {
        setAccountError('Defina o ingrese su clave maestra de bóveda (mínimo 4 caracteres) para guardar y consultar contraseñas.');
        return;
      }
      if (!hasExistingVaultEntries && modalMasterPass !== modalMasterPassConfirm) {
        setAccountError('La confirmación de la clave maestra de bóveda no coincide.');
        return;
      }
    }

    setAccountSubmitting(true);
    try {
      const res = await onProvisionAssistantAccount(
        target,
        normalized.displayUsername,
        accountPassword,
        isVaultUnlocked ? undefined : modalMasterPass
      );
      if (!res.ok) {
        setAccountError(res.error || 'No se pudo crear el usuario y contraseña.');
      } else {
        setRevealedPasswords((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        setModalMasterPass('');
        setModalMasterPassConfirm('');
        setCreatedCredentials({
          nombre: target.nombreCompleto,
          email: res.email || normalized.displayUsername,
          password: accountPassword,
        });
        setSuccessMsg(
          `Usuario y contraseña asignados y guardados en su bóveda para ${target.nombreCompleto} (${res.email || normalized.displayUsername}).`
        );
        setTimeout(() => setSuccessMsg(''), 6000);
      }
    } finally {
      setAccountSubmitting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const text = [
      `Acceso al sistema RE/MAX Power Expo (${createdCredentials.nombre})`,
      `Usuario: ${createdCredentials.email}`,
      `Contraseña: ${createdCredentials.password}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 3000);
    } catch {
      setCopiedCredentials(false);
    }
  };

  const handleResetPassword = async (perfil: PerfilAcceso) => {
    if (!onSendAssistantPasswordReset) return;
    setErrorMsg('');
    setResettingUid(perfil.uid);
    try {
      const res = await onSendAssistantPasswordReset(perfil.email);
      if (!res.ok) {
        setErrorMsg(res.error || 'No se pudo enviar el enlace de restablecimiento.');
      } else {
        setSuccessMsg(
          `Se envió un enlace para restablecer la contraseña al correo ${perfil.email}.`
        );
        setTimeout(() => setSuccessMsg(''), 6000);
      }
    } finally {
      setResettingUid(null);
    }
  };

  const handleAddBasicoProspEntry = () => {
    setBasicoError('');
    const montoNum = parseFloat(newBasicoMonto);
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setBasicoError('Ingrese un sueldo básico fijo válido mayor a cero.');
      return;
    }
    if (!newBasicoFecha) {
      setBasicoError('Seleccione la fecha de vigencia.');
      return;
    }
    const entry: BasicoProspeccionVersion = {
      id: `basico-prosp-${Date.now()}`,
      monto: Math.round(montoNum * 100) / 100,
      fechaVigencia: newBasicoFecha,
      usuario: 'Administrador',
      observacion: newBasicoObs.trim() || 'Actualización manual de sueldo básico fijo prospección',
      fechaRegistro: new Date().toISOString(),
    };
    setHistorialBasicoProsp([...sortedBasicoHistory, entry]);
    setNewBasicoMonto('');
    setNewBasicoObs('');
  };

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
      observacion: newRmvObs.trim() || 'Actualización de RMV (referencia histórica)',
      fechaRegistro: new Date().toISOString(),
    };

    setHistorialRmv([...sortedHistory, entry]);
    setNewRmvMonto('');
    setNewRmvObs('');
  };

  const handleAddComercialCondition = () => {
    setCondError('');
    if (newPartOscar <= 0 || newPartOscar > 100 || newPartAsistente <= 0 || newPartAsistente > 100) {
      setCondError('Los porcentajes deben estar entre 1% y 100%.');
      return;
    }
    if (!newCondFecha) {
      setCondError('Seleccione la fecha de inicio de vigencia.');
      return;
    }

    const entry: CondicionComercialVersion = {
      id: `cond-${Date.now()}`,
      participacionOscar: Number(newPartOscar),
      participacionAsistente: Number(newPartAsistente),
      fechaVigencia: newCondFecha,
      observacion: newCondObs.trim() || 'Actualización de esquema comercial',
      fechaRegistro: new Date().toISOString(),
    };

    setHistorialComercial([...sortedComercialHistory, entry]);
    setNewCondObs('');
  };

  const handleSaveConfirmed = async () => {
    setErrorMsg('');
    try {
      await onSaveConfig({
        ...config,
        basicoProspeccionVigente: currentEffectiveBasicoProsp,
        fechaVigenciaNuevoEsquemaProspeccion: fechaVigenciaNuevoEsquema || todayStr,
        historialBasicoProspeccion: sortedBasicoHistory,
        bonoAlquilerUsd: Math.max(0, Number(bonoAlquilerUsd) || BONO_ALQUILER_USD),
        bonoVentaUsd: Math.max(0, Number(bonoVentaUsd) || BONO_VENTA_USD),
        rmvVigente: currentEffectiveRmv,
        bonoVentaPredeterminado: Number(bonoVenta),
        bonoAlquilerPredeterminado: Number(bonoAlquiler),
        historialRmv: sortedHistory,
        historialCondicionesComerciales: sortedComercialHistory,
        permisosAsistente,
        permisosAsistenteComercial: permisosComercial,
        nombreEmpresa: nombreEmpresa.trim() || 'Oscar Russo · RE/MAX Power Expo',
        rucEmpresa: rucEmpresa.trim() || '10077932823',
        alertasConfig: {
          diasSinActividad: Math.max(1, Math.min(90, Math.round(Number(alertasConfig.diasSinActividad) || 7))),
          diasCitaProxima: Math.max(0, Math.min(30, Math.round(Number(alertasConfig.diasCitaProxima) || 2))),
          diasSeguimientoProximo: Math.max(0, Math.min(30, Math.round(Number(alertasConfig.diasSeguimientoProximo) || 1))),
        },
      });

      setConfirmSaveOpen(false);
      setSuccessMsg('Configuración guardada y sincronizada correctamente.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setConfirmSaveOpen(false);
      setErrorMsg(err?.message || 'No se pudo guardar la configuración en la nube.');
    }
  };

  const resetToPeruDefaults = async () => {
    setErrorMsg('');
    const defaultHistory: RmvHistoryEntry[] = sortedHistory.some(
      (h) => h.monto === 1130 && h.fechaVigencia === todayStr
    )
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

    try {
      await onSaveConfig({
        ...config,
        rmvVigente: 1130,
        bonoVentaPredeterminado: 150,
        bonoAlquilerPredeterminado: 80,
        historialRmv: defaultHistory,
        historialCondicionesComerciales: sortedComercialHistory,
        permisosAsistente: DEFAULT_PERMISOS_ASISTENTE,
        permisosAsistenteComercial: DEFAULT_PERMISOS_ASISTENTE_COMERCIAL,
        nombreEmpresa: nombreEmpresa.trim() || 'Oscar Russo · RE/MAX Power Expo',
        rucEmpresa: rucEmpresa.trim() || '10077932823',
      });

      setHistorialRmv(defaultHistory);
      setBonoVenta(150);
      setBonoAlquiler(80);
      setPermisosAsistente(DEFAULT_PERMISOS_ASISTENTE);
      setPermisosComercial(DEFAULT_PERMISOS_ASISTENTE_COMERCIAL);

      setSuccessMsg('Valores estándar de ley restaurados conservando el historial previo.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudieron restaurar los valores estándar.');
    }
  };

  const handleRunBackup = async () => {
    if (!onExportBackupJson) return;
    setErrorMsg('');
    setMigrationBusy(true);
    try {
      await onExportBackupJson();
      setSuccessMsg('Respaldo JSON completo descargado correctamente.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al generar el respaldo JSON.');
    } finally {
      setMigrationBusy(false);
    }
  };

  const handleRunBackfill = async () => {
    if (!onRunPhaseABackfill) return;
    setErrorMsg('');
    setMigrationBusy(true);
    try {
      const res = await onRunPhaseABackfill();
      setSuccessMsg(
        `Fase A completada sin sobrescribir datos: ${res.updatedAsistentes} colaboradores normalizados a BASICO_BONOS, ${res.updatedCitas} citas actualizadas y ${res.indexedPhones} teléfonos indexados con hash SHA-256.`
      );
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al ejecutar el backfill de Fase A.');
    } finally {
      setMigrationBusy(false);
    }
  };

  const handleConfirmPhaseB = async () => {
    if (!onRunPhaseBCleanup) return;
    setErrorMsg('');
    setMigrationBusy(true);
    try {
      await onRunPhaseBCleanup();
      setConfirmPhaseBOpen(false);
      setSuccessMsg(
        'Fase B completada: las contraseñas heredadas en texto plano fueron retiradas de config_general.'
      );
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al retirar las credenciales heredadas.');
    } finally {
      setMigrationBusy(false);
    }
  };

  return (
    <div className="w-full space-y-6 animate-fade-in" id="config_manager_root">
      {errorMsg && (
        <div
          className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start gap-2.5 text-rose-200 text-sm"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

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
            Historial RMV, bonos, condiciones comerciales versionadas, cuentas individuales y migración de seguridad.
          </p>
        </div>

        <button
          type="button"
          onClick={resetToPeruDefaults}
          className="text-xs bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 px-3 py-2 rounded-lg font-bold transition-colors flex items-center gap-1.5 border border-[#2A3B5C] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
          Restaurar estándar Perú
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirmSaveOpen(true);
        }}
        className="space-y-6"
      >
        {/* SECCIÓN 1: Sueldo Básico Fijo de Asistente de Prospección (Independiente de la RMV) */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Coins className="w-4 h-4 text-sky-400" />
                1. Remuneración fija mensual — Asistente de Prospección (Independiente de la RMV)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Sueldo básico fijo de S/ 1,500.00 mensuales. No cambia automáticamente si varía la RMV y no recalcula periodos históricos anteriores.
              </p>
            </div>
            <div className="px-3 py-1.5 bg-emerald-950/50 border border-emerald-500/35 rounded-lg text-xs tabular-nums">
              <span className="text-emerald-300">Básico fijo vigente hoy: </span>
              <strong className="text-white">{formatPEN(currentEffectiveBasicoProsp)}</strong>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1 flex-1">
                <label className="block text-xs font-bold text-slate-200">
                  Fecha de inicio de vigencia del nuevo esquema (S/ 1,500 + Bonos US$ 50 / US$ 100)
                </label>
                <p className="text-[11px] text-slate-400">
                  Los periodos anteriores a esta fecha conservan intactos sus cálculos históricos y liquidaciones pagadas.
                </p>
              </div>
              <input
                type="date"
                value={fechaVigenciaNuevoEsquema}
                onChange={(e) => setFechaVigenciaNuevoEsquema(e.target.value)}
                className="px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-3">
              <p className="text-xs font-bold text-slate-200">
                Registrar modificación manual futura del sueldo básico fijo de prospección
              </p>
              {basicoError && (
                <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{basicoError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-xs text-slate-400 mb-1">Sueldo fijo (S/)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Ej. 1500.00"
                    value={newBasicoMonto}
                    onChange={(e) => setNewBasicoMonto(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs text-slate-400 mb-1">Vigencia desde</label>
                  <input
                    type="date"
                    value={newBasicoFecha}
                    onChange={(e) => setNewBasicoFecha(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs text-slate-400 mb-1">Observación</label>
                  <input
                    type="text"
                    placeholder="Acuerdo administrativo"
                    value={newBasicoObs}
                    onChange={(e) => setNewBasicoObs(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddBasicoProspEntry}
                    className="w-full py-2 px-3 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Agregar
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#1E2D4A] rounded-xl">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 font-bold">
                  <tr>
                    <th className="px-4 py-2.5">Vigencia desde</th>
                    <th className="px-4 py-2.5">Básico fijo mensual</th>
                    <th className="px-4 py-2.5">Referencia</th>
                    <th className="px-4 py-2.5 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A]">
                  {sortedBasicoHistory.map((item, idx) => {
                    const isFuture = item.fechaVigencia > todayStr;
                    const isCurrent =
                      !isFuture &&
                      (idx === sortedBasicoHistory.length - 1 ||
                        sortedBasicoHistory[idx + 1].fechaVigencia > todayStr);
                    return (
                      <tr key={item.id} className="hover:bg-[#1E2D4A]/30">
                        <td className="px-4 py-2.5 font-bold tabular-nums">
                          {formatToDDMMYYYY(item.fechaVigencia)}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-white tabular-nums">
                          {formatPEN(item.monto)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400">
                          {item.observacion || 'Básico fijo prospección'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          {isCurrent ? (
                            <span className="text-emerald-400">Vigente actual</span>
                          ) : isFuture ? (
                            <span className="text-sky-400">Programado</span>
                          ) : (
                            <span className="text-slate-500">Histórico</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Referencia histórica RMV (desvinculada del sueldo actual) */}
            <details className="bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4">
              <summary className="text-xs font-bold text-slate-300 cursor-pointer">
                Referencia histórica RMV (solo aplica a periodos previos al {formatToDDMMYYYY(fechaVigenciaNuevoEsquema)} · RMV actual ref: {formatPEN(currentEffectiveRmv)})
              </summary>
              <div className="mt-4 space-y-3">
                {rmvError && (
                  <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs">
                    {rmvError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-slate-400 mb-1">RMV ref. (S/)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Ej. 1130.00"
                      value={newRmvMonto}
                      onChange={(e) => setNewRmvMonto(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-slate-400 mb-1">Vigencia</label>
                    <input
                      type="date"
                      value={newRmvFecha}
                      onChange={(e) => setNewRmvFecha(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs text-slate-400 mb-1">Decreto / referencia</label>
                    <input
                      type="text"
                      value={newRmvObs}
                      onChange={(e) => setNewRmvObs(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddRmvEntry}
                      className="w-full py-2 px-3 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Agregar ref.
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Nota: Registrar variaciones en la RMV no modifica el sueldo básico fijo vigente ({formatPEN(currentEffectiveBasicoProsp)}) de la asistente de prospección.
                </p>
              </div>
            </details>
          </div>
        </section>

        {/* SECCIÓN 2: Bonos por venta y alquiler en USD (Prospección — sin tope mensual) */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-400" />
              2. Bonos por operación concretada — Asistente de Prospección (USD pagaderos en PEN)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Sin tope mensual. Exige operación concretada originada por prospección y honorarios efectivamente cobrados; se convierte a Soles al tipo de cambio USD/PEN de Google Finance del día de pago.
            </p>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-2">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  Bono por venta concretada (USD)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={bonoVentaUsd || ''}
                  onChange={(e) =>
                    setBonoVentaUsd(e.target.value === '' ? 0 : Number(e.target.value))
                  }
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-emerald-300 font-bold tabular-nums focus:outline-none focus:border-sky-400"
                />
                <p className="text-[11px] text-slate-400">Estándar vigente: US$ 100.00 por venta.</p>
              </div>

              <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-2">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-sky-400" />
                  Bono por alquiler concretado (USD)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={bonoAlquilerUsd || ''}
                  onChange={(e) =>
                    setBonoAlquilerUsd(e.target.value === '' ? 0 : Number(e.target.value))
                  }
                  className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-sky-300 font-bold tabular-nums focus:outline-none focus:border-sky-400"
                />
                <p className="text-[11px] text-slate-400">Estándar vigente: US$ 50.00 por alquiler.</p>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 bg-[#0B1120] border border-[#1E2D4A] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span>
                Referencia histórica previa al {formatToDDMMYYYY(fechaVigenciaNuevoEsquema)}: Venta S/ {bonoVenta} · Alquiler S/ {bonoAlquiler} (solo meses anteriores).
              </span>
            </div>
          </div>
        </section>

        {/* SECCIÓN 2B: Condiciones comerciales versionadas (COMISION_CIERRE) */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Percent className="w-4 h-4 text-emerald-400" />
              3. Condiciones comerciales versionadas (Modalidad Comisión sobre cierre)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Los cambios aplican únicamente a operaciones cerradas desde la fecha de vigencia; nunca alteran cierres congelados previos.
            </p>
          </div>

          <div className="p-5 space-y-4">
            <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-3">
              {condError && (
                <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs">
                  {condError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Oscar (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={newPartOscar}
                    onChange={(e) => setNewPartOscar(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Asistente (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={newPartAsistente}
                    onChange={(e) => setNewPartAsistente(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-emerald-400 font-bold tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs text-slate-400 mb-1">Vigencia desde</label>
                  <input
                    type="date"
                    value={newCondFecha}
                    onChange={(e) => setNewCondFecha(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs text-slate-400 mb-1">Observación</label>
                  <input
                    type="text"
                    value={newCondObs}
                    onChange={(e) => setNewCondObs(e.target.value)}
                    placeholder="Acuerdo comercial"
                    className="w-full px-3 py-2 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddComercialCondition}
                    className="w-full py-2 px-3 bg-[#16223B] hover:bg-[#1E2D4A] border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Versionar
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#1E2D4A] rounded-xl">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 font-bold">
                  <tr>
                    <th className="px-4 py-2.5">Vigencia</th>
                    <th className="px-4 py-2.5">Participación Oscar</th>
                    <th className="px-4 py-2.5">Participación Asistente</th>
                    <th className="px-4 py-2.5">Referencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A] tabular-nums">
                  {sortedComercialHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-[#1E2D4A]/30">
                      <td className="px-4 py-2.5 font-bold text-white">
                        {formatToDDMMYYYY(item.fechaVigencia)}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-sky-300">
                        {item.participacionOscar}% (Oficina {100 - item.participacionOscar}%)
                      </td>
                      <td className="px-4 py-2.5 font-bold text-emerald-400">
                        {item.participacionAsistente}% sobre parte Oscar
                      </td>
                      <td className="px-4 py-2.5 text-slate-400">{item.observacion || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* SECCIÓN 4: Cuentas individuales Firebase Auth y Migración en Dos Fases */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                4. Cuentas individuales de acceso (Usuario y contraseña)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Defina directamente el usuario y la contraseña de cada asistente para ingreso inmediato, o reemplace/desactive accesos existentes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isVaultUnlocked ? (
                <span className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 inline-flex items-center gap-1.5">
                  <Unlock className="w-3.5 h-3.5" />
                  Bóveda abierta
                </span>
              ) : hasExistingVaultEntries && onUnlockVault ? (
                <button
                  type="button"
                  onClick={() => openVaultUnlockModal(null)}
                  className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 text-sky-400" />
                  Abrir bóveda
                </button>
              ) : null}

              {onProvisionAssistantAccount && (
                <button
                  type="button"
                  onClick={() => openCreateAccountModal()}
                  id="config_create_assistant_account_btn"
                  className="px-3.5 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  Crear usuario y contraseña
                  {assistantsWithoutAccount.length > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 bg-white/15 rounded text-[11px] tabular-nums">
                      {assistantsWithoutAccount.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="p-5 space-y-5">
            {assistantsWithoutAccount.length > 0 && onProvisionAssistantAccount && (
              <div className="p-3.5 bg-amber-950/30 border border-amber-500/35 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2 text-amber-200">
                  <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Tiene <strong>{assistantsWithoutAccount.length}</strong>{' '}
                    {assistantsWithoutAccount.length === 1
                      ? 'colaborador registrado sin usuario ni contraseña de acceso.'
                      : 'colaboradores registrados sin usuario ni contraseña de acceso.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateAccountModal(assistantsWithoutAccount[0])}
                  className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded-lg font-bold cursor-pointer"
                >
                  Asignar usuario y clave
                </button>
              </div>
            )}

            {/* Listado de perfiles_acceso con consulta segura de bóveda cifrada */}
            <div className="overflow-x-auto border border-[#1E2D4A] rounded-xl bg-[#0B1120]">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#111A2E] text-slate-300 font-bold border-b border-[#1E2D4A]">
                  <tr>
                    <th className="px-4 py-2.5">Nombre</th>
                    <th className="px-4 py-2.5">Usuario de acceso</th>
                    <th className="px-4 py-2.5">Contraseña</th>
                    <th className="px-4 py-2.5">Rol / Modalidad</th>
                    <th className="px-4 py-2.5">Estado</th>
                    <th className="px-4 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D4A]">
                  {visiblePerfilesAcceso.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-4 text-center text-slate-400">
                        Sin cuentas adicionales registradas. Utilice «Crear usuario y contraseña» para habilitar el ingreso de un asistente.
                      </td>
                    </tr>
                  ) : (
                    visiblePerfilesAcceso.map((p) => {
                      const linkedAsistente = p.asistenteId
                        ? asistentes.find((a) => a.id === p.asistenteId)
                        : undefined;
                      const displayUser = formatDisplayUsername(p.email, p.usuarioAcceso);
                      const hasVaultEntry = Boolean(
                        p.role !== 'ADMIN' && p.asistenteId && vaultByAsistenteId.has(p.asistenteId)
                      );
                      const revealedPass = p.asistenteId ? revealedPasswords[p.asistenteId] : undefined;
                      return (
                        <tr key={p.uid} className="hover:bg-[#1E2D4A]/30">
                          <td className="px-4 py-3 font-bold text-white">{p.nombre}</td>
                          <td className="px-4 py-3 text-slate-200 font-medium font-mono">{displayUser}</td>
                          <td className="px-4 py-3">
                            {p.role === 'ADMIN' ? (
                              <span className="text-slate-500">—</span>
                            ) : hasVaultEntry && p.asistenteId ? (
                              revealedPass ? (
                                <div className="inline-flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/35 text-emerald-300 font-mono font-bold">
                                    {revealedPass}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleRevealRowPassword(p.asistenteId!)}
                                    className="px-2 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] rounded text-[11px] font-bold text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                                    title="Ocultar contraseña"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                    Ocultar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyRowCredentials(
                                        p.asistenteId!,
                                        p.nombre,
                                        displayUser,
                                        revealedPass
                                      )
                                    }
                                    className="px-2 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 rounded text-[11px] font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                                    title="Copiar usuario y contraseña"
                                  >
                                    {copiedRowId === p.asistenteId ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-400" />
                                        Copiado
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copiar
                                      </>
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <span className="text-slate-500 tracking-widest">••••••••</span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleRevealRowPassword(p.asistenteId!)}
                                    className="px-2 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 rounded text-[11px] font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Ver
                                  </button>
                                </div>
                              )
                            ) : (
                              <span className="text-[11px] text-slate-500">
                                Sin guardar (use Nuevo usuario / clave)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-xs font-bold border ${
                                p.role === 'ADMIN'
                                  ? 'bg-blue-500/15 text-blue-300 border-blue-500/35'
                                  : p.modalidad === 'COMISION_CIERRE'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                              }`}
                            >
                              {p.role === 'ADMIN'
                                ? 'Administrador'
                                : `Asistente · ${getModalidadShortLabel(p.modalidad)}`}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-bold ${
                                p.activo ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              {p.activo ? 'Activo' : 'Bloqueado'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {p.role === 'ADMIN' ? (
                              <span className="text-slate-500">Cuenta principal</span>
                            ) : (
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {onProvisionAssistantAccount && linkedAsistente && (
                                  <button
                                    type="button"
                                    onClick={() => openCreateAccountModal(linkedAsistente)}
                                    className="px-2.5 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 rounded text-xs font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <KeyRound className="w-3 h-3" />
                                    Nuevo usuario / clave
                                  </button>
                                )}
                                {onSendAssistantPasswordReset &&
                                  p.email.includes('@') &&
                                  !p.email.endsWith('@acceso.remaxpower.pe') && (
                                    <button
                                      type="button"
                                      disabled={resettingUid === p.uid}
                                      onClick={() => handleResetPassword(p)}
                                      className="px-2.5 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] rounded text-xs font-bold text-slate-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                      title="Enviar enlace por correo"
                                    >
                                      <Mail className="w-3 h-3" />
                                      {resettingUid === p.uid ? 'Enviando...' : 'Enviar enlace'}
                                    </button>
                                  )}
                                {onTogglePerfilAccesoActivo && (
                                  <button
                                    type="button"
                                    onClick={() => onTogglePerfilAccesoActivo(p, !p.activo)}
                                    className="px-2.5 py-1 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] rounded text-xs font-bold text-slate-200 cursor-pointer"
                                  >
                                    {p.activo ? 'Desactivar acceso' : 'Reactivar acceso'}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Panel de Migración en Dos Fases */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-[#0B1120] border border-sky-500/35 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                  <Database className="w-4 h-4" />
                  Fase A · Respaldo previo y normalización no destructiva
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Descargue un respaldo JSON verificable de todas las colecciones y complete automáticamente el campo <code>modalidad = BASICO_BONOS</code> y el índice SHA-256 de teléfonos sin sobrescribir registros históricos.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={migrationBusy}
                    onClick={handleRunBackup}
                    className="px-3 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar respaldo JSON
                  </button>
                  <button
                    type="button"
                    disabled={migrationBusy}
                    onClick={handleRunBackfill}
                    className="px-3 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Ejecutar backfill Fase A
                  </button>
                </div>
              </div>

              <div className="p-4 bg-[#0B1120] border border-amber-500/35 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Lock className="w-4 h-4" />
                  Fase B · Retiro de contraseñas heredadas
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {hasLegacyCredentials
                    ? 'Aún existen campos heredados (claveAdmin, claveAsistente o accesosPermitidos) en config_general. Una vez verificadas las cuentas Firebase Auth y descargado su respaldo, retírelos permanentemente.'
                    : 'Configuración saneada: no existen contraseñas heredadas en texto plano dentro de config_general.'}
                </p>
                {hasLegacyCredentials ? (
                  <button
                    type="button"
                    disabled={migrationBusy}
                    onClick={() => setConfirmPhaseBOpen(true)}
                    className="px-3 py-2 bg-rose-950/50 hover:bg-rose-900/50 border border-rose-500/40 text-rose-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Retirar contraseñas heredadas (Fase B)
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    Fase B completada
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SECCIÓN 5: Permisos operativos (Básico + bonos y Comercial) */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              5. Permisos operativos por perfil de Asistente
            </h3>
          </div>

          <div className="p-5 space-y-5">
            <div className="p-3.5 bg-[#0B1120] border border-sky-500/30 rounded-xl text-xs text-slate-300 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                Los módulos <strong>Recursos Humanos</strong>, <strong>Planilla</strong> y{' '}
                <strong>Configuración</strong> permanecen siempre bloqueados para todos los perfiles de asistente, tanto en interfaz como en reglas de Firestore.
              </span>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-sky-300">
                Asistente de prospección (Básico + bonos)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  {
                    key: 'puedeEditarRegistros' as const,
                    title: 'Editar sus propios registros en Registros',
                    desc: 'Permite actualizar datos de contacto, inmueble y citas.',
                  },
                  {
                    key: 'puedeEliminarRegistros' as const,
                    title: 'Eliminar registros propios',
                    desc: 'Habilita la eliminación de sus propios registros de prospección.',
                  },
                  {
                    key: 'puedeReprogramarCalendario' as const,
                    title: 'Reprogramar citas y llamadas en Calendario',
                    desc: 'Permite arrastrar o cambiar fechas de su agenda.',
                  },
                  {
                    key: 'puedeQuitarDeCalendario' as const,
                    title: 'Quitar compromisos del Calendario',
                    desc: 'Permite retirar fechas agendadas conservando el prospecto.',
                  },
                  {
                    key: 'puedeCambiarEstadoCierre' as const,
                    title: 'Modificar estado de cierre',
                    desc: 'Recomendado desactivado (control reservado al Administrador).',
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

            <div className="space-y-2.5 pt-3 border-t border-[#1E2D4A]">
              <h4 className="text-xs font-bold text-emerald-300">
                Asistente comercial (Comisión sobre cierre)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  {
                    key: 'puedeEditarRegistros' as const,
                    title: 'Editar sus propios registros de prospección',
                    desc: 'Permite actualizar contactos y citas en etapas tempranas.',
                  },
                  {
                    key: 'puedeReprogramarCalendario' as const,
                    title: 'Reprogramar citas en Calendario',
                    desc: 'Permite mover citas y re-llamadas de su propia agenda.',
                  },
                  {
                    key: 'puedeQuitarDeCalendario' as const,
                    title: 'Quitar compromisos del Calendario',
                    desc: 'Retira fechas agendadas manteniendo trazabilidad.',
                  },
                  {
                    key: 'puedeRegistrarAudiovisual' as const,
                    title: 'Registrar producción audiovisual',
                    desc: 'Permite avanzar sus operaciones a Producción audiovisual y añadir notas.',
                  },
                  {
                    key: 'puedeSubirRxh' as const,
                    title: 'Cargar Recibo por Honorarios en Mis comisiones',
                    desc: 'Permite adjuntar el PDF/imagen y número de RxH para validación.',
                  },
                ].map((perm) => (
                  <label
                    key={perm.key}
                    className="flex items-start gap-3 p-3.5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl cursor-pointer hover:border-[#2A3B5C]"
                  >
                    <input
                      type="checkbox"
                      checked={permisosComercial[perm.key]}
                      onChange={(e) =>
                        setPermisosComercial((prev) => ({
                          ...prev,
                          [perm.key]: e.target.checked,
                        }))
                      }
                      className="mt-1 h-4 w-4 rounded border-[#2A3B5C] bg-[#111A2E] text-emerald-500 cursor-pointer"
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
          </div>
        </section>

        {/* SECCIÓN 6: Configuración general */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-400" />
              6. Datos generales de la oficina
            </h3>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Nombre comercial para boletas y constancias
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

        {/* SECCIÓN 7: Plazos de alertas internas de seguimiento */}
        <section className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-400" />
              7. Plazos de alertas de seguimiento (internas)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Define cuándo el sistema resalta prospectos sin actividad, citas próximas y seguimientos programados dentro de la aplicación.
            </p>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Días sin actividad para alertar
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={alertasConfig.diasSinActividad}
                onChange={(e) =>
                  setAlertasConfig((prev) => ({
                    ...prev,
                    diasSinActividad: Number(e.target.value) || 1,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Ej. 7 días sin actualización en registros abiertos.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Anticipación de citas próximas (días)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={alertasConfig.diasCitaProxima}
                onChange={(e) =>
                  setAlertasConfig((prev) => ({
                    ...prev,
                    diasCitaProxima: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Ej. 2 días antes de la fecha de cita agendada.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Anticipación de seguimientos (días)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={alertasConfig.diasSeguimientoProximo}
                onChange={(e) =>
                  setAlertasConfig((prev) => ({
                    ...prev,
                    diasSeguimientoProximo: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Ej. 1 día antes de la fecha de próximo seguimiento.
              </p>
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

      {/* Modal confirmar guardado */}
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
                Los parámetros de RMV, bonos, condiciones comerciales versionadas y permisos se guardarán sin modificar liquidaciones ni cierres congelados previos.
              </p>
              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] text-xs space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">RMV vigente actual:</span>
                  <span className="font-bold text-emerald-400">{formatPEN(currentEffectiveRmv)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Bono venta / alquiler:</span>
                  <span className="font-bold text-white">
                    {formatPEN(bonoVenta)} / {formatPEN(bonoAlquiler)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Versiones comerciales:</span>
                  <span className="font-bold text-emerald-300">{sortedComercialHistory.length}</span>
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

      {/* Modal confirmar Fase B */}
      {confirmPhaseBOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl border border-rose-500/40 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 bg-[#0B1120] border-b border-[#1E2D4A] flex justify-between items-center">
              <h3 className="text-sm font-bold text-rose-300 flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Confirmar Fase B · Retiro de claves heredadas
              </h3>
              <button
                type="button"
                onClick={() => setConfirmPhaseBOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                Esta acción eliminará los campos heredados <code>claveAdmin</code>, <code>claveAsistente</code> y <code>accesosPermitidos</code> del documento <code>config_general/remax_expo</code>.
              </p>
              <p className="text-amber-300">
                Verifique previamente que ya descargó su respaldo JSON de Fase A y que su cuenta administradora en Firebase Auth funciona correctamente.
              </p>
            </div>
            <div className="p-4 bg-[#0B1120] border-t border-[#1E2D4A] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmPhaseBOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-200 bg-[#16223B] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={migrationBusy}
                onClick={handleConfirmPhaseB}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {migrationBusy ? 'Limpiando...' : 'Retirar claves heredadas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal crear o reemplazar usuario y contraseña de asistente */}
      {createAccountOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl max-w-md w-full overflow-hidden animate-fade-in">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-400" />
                {createdCredentials
                  ? 'Credenciales listas para entregar'
                  : 'Definir usuario y contraseña del asistente'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreateAccountOpen(false);
                  setCreatedCredentials(null);
                  setAccountPassword('');
                }}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdCredentials ? (
              <div className="p-5 space-y-4">
                <div className="p-3.5 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Acceso habilitado de inmediato para <strong>{createdCredentials.nombre}</strong>. No requiere confirmación por correo electrónico.
                  </span>
                </div>

                <div className="p-4 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Usuario:</span>
                    <strong className="text-white break-all text-right font-mono text-sm">
                      {createdCredentials.email}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Contraseña:</span>
                    <strong className="text-emerald-300 font-mono text-sm">
                      {createdCredentials.password}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyCredentials}
                    className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-sky-500/40 text-sky-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCredentials ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Credenciales copiadas
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar credenciales
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateAccountOpen(false);
                      setCreatedCredentials(null);
                      setAccountPassword('');
                    }}
                    className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Listo
                  </button>
                </div>
              </div>
            ) : sortedAsistentesForModal.length === 0 ? (
              <div className="p-5 space-y-4 text-xs text-slate-300">
                <p className="leading-relaxed">
                  Aún no hay colaboradores registrados en <strong>Recursos Humanos</strong>.
                </p>
                <p className="text-slate-400 leading-relaxed">
                  Registre primero al colaborador en <strong>Recursos Humanos</strong> y luego defina aquí su usuario y contraseña de acceso.
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCreateAccountOpen(false)}
                    className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                  >
                    Cerrar
                  </button>
                  {onNavigateToAsistentes && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateAccountOpen(false);
                        onNavigateToAsistentes();
                      }}
                      className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg font-bold cursor-pointer"
                    >
                      Ir a Recursos Humanos
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateAssistantAccount} className="p-5 space-y-4">
                {accountError && (
                  <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{accountError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Colaborador *
                  </label>
                  <select
                    value={selectedAsistenteId}
                    onChange={(e) => handleSelectAsistenteForAccount(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                  >
                    {sortedAsistentesForModal.map((as) => (
                      <option key={as.id} value={as.id}>
                        {as.nombreCompleto} · {getModalidadShortLabel(getEffectiveModalidad(as))}
                        {as.authUid ? ' (reemplazar acceso)' : ' (sin acceso)'}
                      </option>
                    ))}
                  </select>
                  {sortedAsistentesForModal.find((a) => a.id === selectedAsistenteId)?.authUid && (
                    <p className="text-[11px] text-amber-300 mt-1">
                      Al crear un nuevo usuario y contraseña para este colaborador, su acceso anterior quedará desactivado y conservará todo su historial.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Usuario de ingreso (ej. jheremy o correo) *
                  </label>
                  <input
                    type="text"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    placeholder="Ej. jheremy, ana.lopez o correo@ejemplo.com"
                    required
                    className="w-full px-3 py-2.5 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Usted elige libremente el usuario (sin espacios). El asistente ingresará de inmediato sin verificar correos.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-300">
                      Contraseña (mín. 6 caracteres) *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountPassword(generateInitialPassword());
                        setShowAccountPassword(true);
                      }}
                      className="text-[11px] font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Sugerir clave
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showAccountPassword ? 'text' : 'password'}
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="Escriba la contraseña que asignará"
                      required
                      minLength={6}
                      className="block w-full py-2.5 pl-3 pr-10 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showAccountPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    La contraseña se guarda cifrada en su bóveda privada de Administrador para que pueda consultarla cuando la necesite.
                  </p>
                </div>

                {!isVaultUnlocked && (
                  <div className="p-3.5 bg-[#0B1120] border border-sky-500/35 rounded-xl space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                      <Lock className="w-3.5 h-3.5" />
                      {hasExistingVaultEntries
                        ? 'Clave maestra de su bóveda *'
                        : 'Defina su clave maestra de bóveda (única vez) *'}
                    </div>
                    <div className="relative">
                      <input
                        type={showModalMasterPass ? 'text' : 'password'}
                        value={modalMasterPass}
                        onChange={(e) => setModalMasterPass(e.target.value)}
                        placeholder={
                          hasExistingVaultEntries
                            ? 'Ingrese su clave maestra actual'
                            : 'Cree una clave maestra (mín. 4 caracteres)'
                        }
                        required
                        minLength={4}
                        className="block w-full py-2 pl-3 pr-10 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowModalMasterPass((prev) => !prev)}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showModalMasterPass ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    {!hasExistingVaultEntries && (
                      <input
                        type={showModalMasterPass ? 'text' : 'password'}
                        value={modalMasterPassConfirm}
                        onChange={(e) => setModalMasterPassConfirm(e.target.value)}
                        placeholder="Confirme su clave maestra"
                        required
                        minLength={4}
                        className="block w-full py-2 px-3 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                      />
                    )}
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {hasExistingVaultEntries
                        ? 'Solo usted conoce esta clave. Al validarla, la bóveda permanecerá abierta durante esta sesión.'
                        : 'Esta clave cifra todas las contraseñas de sus asistentes en su bóveda privada. Recuérdela para consultarlas cuando lo necesite.'}
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateAccountOpen(false)}
                    className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={accountSubmitting}
                    className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {accountSubmitting ? 'Guardando...' : 'Guardar usuario y contraseña'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal desbloquear bóveda privada de contraseñas */}
      {vaultUnlockOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-2xl max-w-sm w-full overflow-hidden animate-fade-in">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-400" />
                Desbloquear bóveda de contraseñas
              </h3>
              <button
                type="button"
                onClick={() => {
                  setVaultUnlockOpen(false);
                  setVaultUnlockInput('');
                  setVaultUnlockError('');
                  setConfirmResetVault(false);
                }}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmResetVault ? (
              <div className="p-5 space-y-4 text-xs text-slate-300">
                <div className="p-3 bg-amber-950/35 border border-amber-500/40 rounded-xl text-amber-200 leading-relaxed">
                  Al reiniciar la bóveda se eliminarán únicamente las copias cifradas anteriores que no puede abrir. Las cuentas de sus asistentes seguirán activas; luego podrá definir una nueva clave maestra al actualizar cada contraseña.
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmResetVault(false)}
                    className="px-3.5 py-2 bg-[#16223B] text-slate-300 rounded-lg font-bold cursor-pointer"
                  >
                    Volver
                  </button>
                  <button
                    type="button"
                    disabled={vaultUnlockBusy}
                    onClick={handleConfirmResetVault}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                  >
                    {vaultUnlockBusy ? 'Reiniciando...' : 'Confirmar reinicio'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitVaultUnlock} className="p-5 space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Ingrese su clave maestra de bóveda para visualizar las contraseñas guardadas de sus asistentes durante esta sesión.
                </p>

                {vaultUnlockError && (
                  <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{vaultUnlockError}</span>
                  </div>
                )}

                <div className="relative">
                  <input
                    type={showVaultUnlockInput ? 'text' : 'password'}
                    value={vaultUnlockInput}
                    onChange={(e) => setVaultUnlockInput(e.target.value)}
                    placeholder="Clave maestra de bóveda"
                    autoFocus
                    required
                    className="block w-full py-2.5 pl-3 pr-10 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowVaultUnlockInput((prev) => !prev)}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showVaultUnlockInput ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  {onResetVault ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResetVault(true)}
                      className="text-[11px] text-slate-400 hover:text-amber-300 underline cursor-pointer"
                    >
                      ¿Olvidó su clave?
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setVaultUnlockOpen(false)}
                      className="px-3 py-2 bg-[#16223B] text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={vaultUnlockBusy}
                      className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {vaultUnlockBusy ? 'Verificando...' : 'Desbloquear'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
