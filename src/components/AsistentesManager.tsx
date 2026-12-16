/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Edit,
  Trash2,
  CheckCircle2,
  CreditCard,
  Briefcase,
  Mail,
  Phone,
  AlertCircle,
  Info,
  Eye,
  EyeOff,
  UserCheck,
  X,
  KeyRound,
  ShieldCheck,
  UserX,
  UserCheck2,
  Percent,
  Copy,
  Check,
  RefreshCw,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  Asistente,
  BovedaAcceso,
  ConfigGeneral,
  Cita,
  LiquidacionMensual,
  OperacionComercial,
  LiquidacionComercial,
  ModalidadColaborador,
  DEFAULT_CONDICION_COMERCIAL,
} from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { capitalizeWords, maskSensitiveNumber } from '../utils/string';
import {
  getEffectiveModalidad,
  getModalidadLabel,
  getModalidadShortLabel,
  resolveEffectiveCommercialCondition,
} from '../utils/commercial';
import { formatDisplayUsername, normalizeLoginIdentifier } from '../lib/firebase';

const suggestUsername = (asistente: Asistente): string => {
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
  return asistente.correo || '';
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

interface AsistentesManagerProps {
  asistentes: Asistente[];
  citas: Cita[];
  liquidaciones?: LiquidacionMensual[];
  operaciones?: OperacionComercial[];
  liquidacionesComerciales?: LiquidacionComercial[];
  bovedaAccesos?: BovedaAcceso[];
  isVaultUnlocked?: boolean;
  hasExistingVaultEntries?: boolean;
  config: ConfigGeneral;
  onSaveAsistente: (asistente: Asistente) => void | Promise<void>;
  onDeleteAsistente: (id: string) => void | Promise<void>;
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
  onToggleAsistenteActivo?: (asistente: Asistente, nextActivo: boolean) => Promise<void>;
  isSyncing: boolean;
  userRole?: 'admin' | 'asistente' | null;
}

export default function AsistentesManager({
  asistentes,
  citas,
  liquidaciones = [],
  operaciones = [],
  liquidacionesComerciales = [],
  bovedaAccesos = [],
  isVaultUnlocked = false,
  hasExistingVaultEntries = false,
  config,
  onSaveAsistente,
  onDeleteAsistente,
  onProvisionAssistantAccount,
  onSendAssistantPasswordReset,
  onUnlockVault,
  onRevealVaultPassword,
  onResetVault,
  onToggleAsistenteActivo,
  userRole = 'admin',
}: AsistentesManagerProps) {
  if (userRole !== 'admin') {
    return (
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-8 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Acceso restringido</h3>
        <p className="text-sm text-slate-400">
          El módulo de Recursos Humanos está disponible únicamente para el perfil Administrador.
        </p>
      </div>
    );
  }

  const todayStr = getLocalDateString();
  const latestDefaultCond = resolveEffectiveCommercialCondition(undefined, config, todayStr);

  // Estados del formulario
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [dni, setDni] = useState('');
  const [ruc, setRuc] = useState('');
  const [celular, setCelular] = useState('');
  const [correo, setCorreo] = useState('');
  const [banco, setBanco] = useState('BCP');
  const [tipoCuenta, setTipoCuenta] = useState('Ahorros Sueldo');
  const [numeroCuenta, setNumeroCuenta] = useState('');
  const [cci, setCci] = useState('');
  const [fechaIngreso, setFechaIngreso] = useState('');
  const [cargo, setCargo] = useState('Asistente de Captaciones');
  const [modalidad, setModalidad] = useState<ModalidadColaborador>('BASICO_BONOS');
  const [fechaVigenciaModalidad, setFechaVigenciaModalidad] = useState(todayStr);
  const [observacionModalidad, setObservacionModalidad] = useState('');
  const [sueldoBasico, setSueldoBasico] = useState<number>(config.rmvVigente);
  const [participacionOscar, setParticipacionOscar] = useState<number>(
    latestDefaultCond.participacionOscar ?? DEFAULT_CONDICION_COMERCIAL.participacionOscar
  );
  const [participacionAsistente, setParticipacionAsistente] = useState<number>(
    latestDefaultCond.participacionAsistente ?? DEFAULT_CONDICION_COMERCIAL.participacionAsistente
  );
  const [fechaVigenciaCondicion, setFechaVigenciaCondicion] = useState<string>(todayStr);
  const [activo, setActivo] = useState(true);

  // Filtros y consulta de datos bancarios
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'ACTIVOS' | 'INACTIVOS'>('TODOS');
  const [modalidadFilter, setModalidadFilter] = useState<'TODAS' | ModalidadColaborador>('TODAS');
  const [revealedBankIds, setRevealedBankIds] = useState<Record<string, boolean>>({});
  const [detailAsistente, setDetailAsistente] = useState<Asistente | null>(null);

  // Modal de creación de cuenta individual Firebase Auth
  const [accountModalTarget, setAccountModalTarget] = useState<Asistente | null>(null);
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
  const [resettingAsistenteId, setResettingAsistenteId] = useState<string | null>(null);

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

  // Mensajes y confirmaciones
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const existingEditingAsistente = editingId
    ? asistentes.find((a) => a.id === editingId) || null
    : null;
  const originalModalidad: ModalidadColaborador | null = existingEditingAsistente
    ? getEffectiveModalidad(existingEditingAsistente)
    : null;
  const isChangingModalidad = Boolean(
    existingEditingAsistente && originalModalidad && modalidad !== originalModalidad
  );

  useEffect(() => {
    if (!editingId && modalidad === 'BASICO_BONOS') {
      setSueldoBasico(config.rmvVigente);
    }
  }, [config.rmvVigente, editingId, modalidad]);

  const hasCollaboratorHistory = (asistenteId: string): boolean => {
    const hasCitas = citas.some((c) => c.asistenteId === asistenteId);
    const hasLiq = liquidaciones.some((l) => l.asistenteId === asistenteId);
    const hasOps = operaciones.some((o) => o.asistenteOrigenId === asistenteId);
    const hasLiqCom = liquidacionesComerciales.some((l) => l.asistenteId === asistenteId);
    return hasCitas || hasLiq || hasOps || hasLiqCom;
  };

  const resetForm = () => {
    setEditingId(null);
    setNombreCompleto('');
    setDni('');
    setRuc('');
    setCelular('');
    setCorreo('');
    setBanco('BCP');
    setTipoCuenta('Ahorros Sueldo');
    setNumeroCuenta('');
    setCci('');
    setFechaIngreso('');
    setCargo('Asistente de Captaciones');
    setModalidad('BASICO_BONOS');
    setFechaVigenciaModalidad(todayStr);
    setObservacionModalidad('');
    setSueldoBasico(config.rmvVigente);
    setParticipacionOscar(latestDefaultCond.participacionOscar ?? 45);
    setParticipacionAsistente(latestDefaultCond.participacionAsistente ?? 20);
    setFechaVigenciaCondicion(todayStr);
    setActivo(true);
    setErrorMsg('');
  };

  const handleNewCollaborator = () => {
    resetForm();
    setSuccessMsg('');
    const formElement = document.getElementById('asistente_form_container');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTimeout(() => {
      const input = document.getElementById('input_nombre');
      input?.focus();
    }, 200);
  };

  const handleEdit = (as: Asistente) => {
    if (!as) return;
    const effMod = getEffectiveModalidad(as);
    const cond = as.condicionesComerciales || latestDefaultCond;
    setEditingId(as.id);
    setNombreCompleto(as.nombreCompleto || '');
    setDni(as.dni || '');
    setRuc(as.ruc || '');
    setCelular(as.celular || '');
    setCorreo(as.correo || '');
    setBanco(as.banco || 'BCP');
    setTipoCuenta(as.tipoCuenta || 'Ahorros Sueldo');
    setNumeroCuenta(as.numeroCuenta || '');
    setCci(as.cci || '');
    setFechaIngreso(as.fechaIngreso || '');
    setCargo(
      as.cargo ||
        (effMod === 'COMISION_CIERRE' ? 'Asistente Comercial' : 'Asistente de Captaciones')
    );
    setModalidad(effMod);
    setFechaVigenciaModalidad(todayStr);
    setObservacionModalidad('');
    setSueldoBasico(
      effMod === 'COMISION_CIERRE' ? 0 : as.sueldoBasico ?? (config?.rmvVigente || 1130)
    );
    setParticipacionOscar(cond.participacionOscar ?? 45);
    setParticipacionAsistente(cond.participacionAsistente ?? 20);
    setFechaVigenciaCondicion(cond.fechaVigencia || todayStr);
    setActivo(as.activo ?? true);
    setErrorMsg('');
    setSuccessMsg('');
    const formElement = document.getElementById('asistente_form_container');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleModalidadChange = (nextMod: ModalidadColaborador) => {
    setModalidad(nextMod);
    if (!editingId) {
      if (nextMod === 'COMISION_CIERRE') {
        setSueldoBasico(0);
        if (!cargo || cargo === 'Asistente de Captaciones') {
          setCargo('Asistente Comercial');
        }
      } else {
        setSueldoBasico(config.rmvVigente);
        if (!cargo || cargo === 'Asistente Comercial') {
          setCargo('Asistente de Captaciones');
        }
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!nombreCompleto.trim()) {
      setErrorMsg('Ingrese el nombre completo del colaborador.');
      return;
    }
    if (!dni.trim() || dni.length < 8) {
      setErrorMsg('Ingrese un DNI válido de 8 dígitos.');
      return;
    }
    if (ruc.trim() && ruc.trim().length !== 11) {
      setErrorMsg('Si registra RUC, debe contener exactamente 11 dígitos.');
      return;
    }
    if (!celular.trim()) {
      setErrorMsg('Ingrese el número de celular del colaborador.');
      return;
    }
    if (!numeroCuenta.trim()) {
      setErrorMsg('Ingrese el número de cuenta bancaria para abonos.');
      return;
    }

    // Bloqueo de cambio retroactivo de modalidad
    if (isChangingModalidad) {
      if (!fechaVigenciaModalidad || fechaVigenciaModalidad < todayStr) {
        setErrorMsg(
          'No se permite cambiar la modalidad de forma retroactiva. La fecha de vigencia debe ser igual o posterior a hoy.'
        );
        return;
      }
    }

    if (modalidad === 'COMISION_CIERRE') {
      if (participacionOscar <= 0 || participacionOscar > 100) {
        setErrorMsg('La participación de Oscar debe estar entre 1% y 100%.');
        return;
      }
      if (participacionAsistente <= 0 || participacionAsistente > 100) {
        setErrorMsg('La participación del asistente comercial debe estar entre 1% y 100%.');
        return;
      }
    }

    const existingAs = editingId ? asistentes.find((as) => as.id === editingId) : null;
    const nowIso = new Date().toISOString();
    const prevHistorial = existingAs?.historialModalidad || [
      ...(existingAs
        ? [
            {
              modalidad: getEffectiveModalidad(existingAs),
              fechaVigencia: existingAs.fechaIngreso || todayStr,
              observacion: 'Modalidad inicial',
              fechaRegistro: nowIso,
            },
          ]
        : []),
    ];

    const updatedHistorial = isChangingModalidad
      ? [
          ...prevHistorial,
          {
            modalidad,
            fechaVigencia: fechaVigenciaModalidad,
            observacion:
              observacionModalidad.trim() ||
              `Cambio a futuro de ${getModalidadShortLabel(originalModalidad || undefined)} a ${getModalidadShortLabel(modalidad)}`,
            fechaRegistro: nowIso,
          },
        ]
      : existingAs
      ? prevHistorial
      : [
          {
            modalidad,
            fechaVigencia: fechaIngreso || todayStr,
            observacion: 'Registro inicial',
            fechaRegistro: nowIso,
          },
        ];

    const compiledAsistente: Asistente = {
      id: editingId || `as-${Date.now().toString(36)}`,
      nombreCompleto: nombreCompleto.trim(),
      dni: dni.trim(),
      ruc: ruc.trim(),
      celular: celular.trim(),
      correo: correo.trim().toLowerCase(),
      banco,
      tipoCuenta: tipoCuenta.trim() || 'Ahorros',
      numeroCuenta: numeroCuenta.trim(),
      cci: cci.trim(),
      fechaIngreso: fechaIngreso || todayStr,
      cargo:
        cargo.trim() ||
        (modalidad === 'COMISION_CIERRE' ? 'Asistente Comercial' : 'Asistente de Captaciones'),
      sueldoBasico: modalidad === 'COMISION_CIERRE' ? 0 : Number(sueldoBasico),
      activo,
      llamadasMensuales: existingAs?.llamadasMensuales || {},
      modalidad,
      authUid: existingAs?.authUid,
      condicionesComerciales:
        modalidad === 'COMISION_CIERRE'
          ? {
              id: existingAs?.condicionesComerciales?.id || `cond-${Date.now().toString(36)}`,
              participacionOscar: Number(participacionOscar),
              participacionAsistente: Number(participacionAsistente),
              fechaVigencia: fechaVigenciaCondicion || todayStr,
              observacion: 'Condición vigente del colaborador',
              fechaRegistro: nowIso,
            }
          : existingAs?.condicionesComerciales,
      historialModalidad: updatedHistorial,
    };

    try {
      await onSaveAsistente(compiledAsistente);
      setSuccessMsg(
        editingId
          ? 'Datos del colaborador actualizados correctamente.'
          : 'Nuevo colaborador registrado con éxito.'
      );
      resetForm();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo guardar el colaborador.');
    }
  };

  const handleDelete = async (id: string) => {
    if (hasCollaboratorHistory(id)) {
      setErrorMsg(
        'Este colaborador posee registros, planillas u operaciones históricas. Por trazabilidad legal y comercial, utilice «Desactivar» en lugar de eliminar.'
      );
      setDeleteConfirmId(null);
      return;
    }
    try {
      await onDeleteAsistente(id);
      setDeleteConfirmId(null);
      setSuccessMsg('Colaborador eliminado correctamente.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo eliminar el colaborador.');
      setDeleteConfirmId(null);
    }
  };

  const handleToggleActivo = async (as: Asistente) => {
    const nextActivo = !as.activo;
    try {
      if (onToggleAsistenteActivo) {
        await onToggleAsistenteActivo(as, nextActivo);
      } else {
        await onSaveAsistente({ ...as, activo: nextActivo });
      }
      setSuccessMsg(
        nextActivo
          ? `${as.nombreCompleto} fue reactivado correctamente.`
          : `${as.nombreCompleto} fue desactivado. Su acceso queda bloqueado y sus derechos económicos históricos permanecen íntegros.`
      );
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo actualizar el estado del colaborador.');
    }
  };

  const vaultByAsistenteId = new Map<string, BovedaAcceso>(
    (bovedaAccesos || []).map((item) => [item.asistenteId, item])
  );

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

  const openAccountModal = (as: Asistente) => {
    setAccountModalTarget(as);
    setAccountEmail(
      as.authUid ? `${suggestUsername(as) || 'asistente'}2` : suggestUsername(as)
    );
    setAccountPassword('');
    setShowAccountPassword(true);
    setModalMasterPass('');
    setModalMasterPassConfirm('');
    setShowModalMasterPass(false);
    setAccountError('');
    setCreatedCredentials(null);
    setCopiedCredentials(false);
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountModalTarget || !onProvisionAssistantAccount) return;
    setAccountError('');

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
        setAccountError(
          'Defina o ingrese su clave maestra de bóveda (mínimo 4 caracteres) para guardar y consultar contraseñas.'
        );
        return;
      }
      if (!hasExistingVaultEntries && modalMasterPass !== modalMasterPassConfirm) {
        setAccountError('La confirmación de la clave maestra de bóveda no coincide.');
        return;
      }
    }

    setAccountSubmitting(true);
    try {
      const result = await onProvisionAssistantAccount(
        accountModalTarget,
        normalized.displayUsername,
        accountPassword,
        isVaultUnlocked ? undefined : modalMasterPass
      );
      if (!result.ok) {
        setAccountError(result.error || 'No se pudo asignar el usuario y contraseña.');
      } else {
        setRevealedPasswords((prev) => {
          const next = { ...prev };
          delete next[accountModalTarget.id];
          return next;
        });
        setModalMasterPass('');
        setModalMasterPassConfirm('');
        setCreatedCredentials({
          nombre: accountModalTarget.nombreCompleto,
          email: result.email || normalized.displayUsername,
          password: accountPassword,
        });
        setSuccessMsg(
          `Usuario y contraseña asignados y guardados en su bóveda para ${accountModalTarget.nombreCompleto} (${result.email || normalized.displayUsername}).`
        );
        setTimeout(() => setSuccessMsg(''), 6000);
      }
    } finally {
      setAccountSubmitting(false);
    }
  };

  const handleCopyCreatedCredentials = async () => {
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

  const handleResetAssistantPassword = async (as: Asistente) => {
    if (!onSendAssistantPasswordReset || !as.correo) return;
    setErrorMsg('');
    setResettingAsistenteId(as.id);
    try {
      const res = await onSendAssistantPasswordReset(as.correo);
      if (!res.ok) {
        setErrorMsg(res.error || 'No se pudo enviar el enlace de restablecimiento.');
      } else {
        setSuccessMsg(
          `Se envió un enlace para restablecer la contraseña a ${as.correo}.`
        );
        setTimeout(() => setSuccessMsg(''), 6000);
      }
    } finally {
      setResettingAsistenteId(null);
    }
  };

  const toggleRevealBank = (id: string) => {
    setRevealedBankIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredAsistentes = (asistentes || []).filter((as) => {
    if (!as) return false;
    if (statusFilter === 'ACTIVOS' && !as.activo) return false;
    if (statusFilter === 'INACTIVOS' && as.activo) return false;
    const effMod = getEffectiveModalidad(as);
    if (modalidadFilter !== 'TODAS' && effMod !== modalidadFilter) return false;
    const q = (searchTerm || '').trim().toLowerCase();
    return (
      !q ||
      (as.nombreCompleto || '').toLowerCase().includes(q) ||
      (as.dni || '').includes(q) ||
      (as.ruc || '').includes(q) ||
      (as.cargo || '').toLowerCase().includes(q) ||
      (as.banco || '').toLowerCase().includes(q) ||
      (as.correo || '').toLowerCase().includes(q)
    );
  });

  const totalActivos = asistentes.filter((a) => a.activo).length;
  const totalBasico = asistentes.filter((a) => getEffectiveModalidad(a) === 'BASICO_BONOS').length;
  const totalComercial = asistentes.filter(
    (a) => getEffectiveModalidad(a) === 'COMISION_CIERRE'
  ).length;

  return (
    <div className="space-y-6 animate-fade-in" id="asistentes_manager_root">
      {/* Cabecera del módulo con botón destacado Nuevo colaborador */}
      <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-sky-400" />
            Recursos Humanos y Colaboradores
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Gestión de modalidades (Básico + bonos y Comisión sobre cierre), cuentas individuales de acceso y datos bancarios.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewCollaborator}
          className="px-4 py-2.5 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-xl font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 shrink-0"
          id="btn_nuevo_colaborador"
        >
          <UserPlus className="w-4 h-4" />
          Nuevo colaborador
        </button>
      </div>

      {/* Alertas */}
      {errorMsg && (
        <div
          className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start gap-2.5 text-rose-200 animate-fade-in"
          id="error_alert_hr"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
          <div className="text-xs sm:text-sm">{errorMsg}</div>
        </div>
      )}

      {successMsg && (
        <div
          className="p-4 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-emerald-200 animate-fade-in"
          id="success_alert_hr"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          <div className="text-xs sm:text-sm">{successMsg}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna izquierda: Formulario organizado por secciones */}
        <div className="lg:col-span-5">
          <div
            className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden"
            id="asistente_form_container"
          >
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex justify-between items-center">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-400" />
                {editingId ? 'Editar colaborador' : 'Nuevo colaborador'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 font-bold px-3 py-1 rounded-lg border border-[#2A3B5C] cursor-pointer"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-6">
              {/* Sección A: Datos personales */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-2">
                  <UserCheck className="w-4 h-4 text-sky-400" />
                  <h4 className="text-xs font-bold text-sky-300">Datos personales</h4>
                </div>

                <div>
                  <label
                    htmlFor="input_nombre"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    id="input_nombre"
                    placeholder="Ej. Kenia Olivera"
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(capitalizeWords(e.target.value))}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="input_dni"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      DNI (8 dígitos) *
                    </label>
                    <input
                      type="text"
                      id="input_dni"
                      maxLength={8}
                      placeholder="45678912"
                      value={dni}
                      onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="input_celular"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Celular *
                    </label>
                    <input
                      type="tel"
                      id="input_celular"
                      placeholder="987654321"
                      value={celular}
                      onChange={(e) => setCelular(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="input_correo"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Correo electrónico (acceso)
                    </label>
                    <input
                      type="email"
                      id="input_correo"
                      placeholder="colaborador@remaxpower.pe"
                      value={correo}
                      onChange={(e) => setCorreo(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="input_ruc"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      RUC (11 dígitos · RxH)
                    </label>
                    <input
                      type="text"
                      id="input_ruc"
                      maxLength={11}
                      placeholder="10XXXXXXXXX"
                      value={ruc}
                      onChange={(e) => setRuc(e.target.value.replace(/\D/g, ''))}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Sección B: Modalidad e Información laboral */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-bold text-emerald-300">
                    Modalidad e información laboral
                  </h4>
                </div>

                {/* Selector obligatorio de modalidad */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Modalidad de contratación *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleModalidadChange('BASICO_BONOS')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        modalidad === 'BASICO_BONOS'
                          ? 'bg-[#004CE6]/15 border-sky-400 text-white'
                          : 'bg-[#0B1120] border-[#2A3B5C] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className="text-xs font-bold block">Básico + bonos</span>
                      <span className="text-[11px] text-slate-400 block mt-0.5">
                        RMV mensual + bonos por cierre
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleModalidadChange('COMISION_CIERRE')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        modalidad === 'COMISION_CIERRE'
                          ? 'bg-emerald-500/15 border-emerald-400 text-white'
                          : 'bg-[#0B1120] border-[#2A3B5C] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className="text-xs font-bold block">Comisión sobre cierre</span>
                      <span className="text-[11px] text-slate-400 block mt-0.5">
                        Asistente comercial · Sin sueldo fijo
                      </span>
                    </button>
                  </div>
                </div>

                {/* Cambio de modalidad solo a futuro */}
                {isChangingModalidad && (
                  <div className="p-3 bg-amber-950/35 border border-amber-500/40 rounded-xl space-y-2.5 text-xs">
                    <div className="flex items-start gap-2 text-amber-200">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        El cambio de modalidad aplica exclusivamente a futuro. Las citas, planillas y operaciones anteriores conservan su modalidad y reglas originales.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-amber-200 mb-1">
                          Vigencia desde *
                        </label>
                        <input
                          type="date"
                          min={todayStr}
                          value={fechaVigenciaModalidad}
                          onChange={(e) => setFechaVigenciaModalidad(e.target.value)}
                          className="block w-full py-1.5 px-2.5 text-xs bg-[#0B1120] border border-amber-500/40 rounded-lg text-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-amber-200 mb-1">
                          Motivo del cambio
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Pase a esquema comercial"
                          value={observacionModalidad}
                          onChange={(e) => setObservacionModalidad(e.target.value)}
                          className="block w-full py-1.5 px-2.5 text-xs bg-[#0B1120] border border-amber-500/40 rounded-lg text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="input_cargo"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Cargo o rol
                  </label>
                  <input
                    type="text"
                    id="input_cargo"
                    placeholder={
                      modalidad === 'COMISION_CIERRE'
                        ? 'Ej. Asistente Comercial'
                        : 'Ej. Asistente de Captaciones'
                    }
                    value={cargo}
                    onChange={(e) => setCargo(capitalizeWords(e.target.value))}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                </div>

                {modalidad === 'BASICO_BONOS' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="input_sueldo"
                        className="block text-xs font-bold text-slate-300 mb-1.5"
                      >
                        Sueldo base mensual (S/)
                      </label>
                      <input
                        type="number"
                        id="input_sueldo"
                        min={0}
                        step="any"
                        value={sueldoBasico || ''}
                        onChange={(e) =>
                          setSueldoBasico(e.target.value === '' ? 0 : Number(e.target.value))
                        }
                        className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-sky-400 font-bold tabular-nums"
                      />
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        RMV vigente: {formatPEN(config.rmvVigente)}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="input_fecha_ingreso"
                        className="block text-xs font-bold text-slate-300 mb-1.5"
                      >
                        Fecha de ingreso
                      </label>
                      <input
                        type="date"
                        id="input_fecha_ingreso"
                        value={fechaIngreso}
                        onChange={(e) => setFechaIngreso(e.target.value)}
                        className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 p-3.5 bg-[#0B1120] border border-emerald-500/30 rounded-xl">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <Percent className="w-3.5 h-3.5" />
                      Condiciones comerciales vigentes
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Oscar (% s/ propia)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          step="0.5"
                          value={participacionOscar}
                          onChange={(e) => setParticipacionOscar(Number(e.target.value) || 0)}
                          className="block w-full py-2 px-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Asistente (% s/ Oscar)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          step="0.5"
                          value={participacionAsistente}
                          onChange={(e) => setParticipacionAsistente(Number(e.target.value) || 0)}
                          className="block w-full py-2 px-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-emerald-400 font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Fecha ingreso
                        </label>
                        <input
                          type="date"
                          id="input_fecha_ingreso"
                          value={fechaIngreso}
                          onChange={(e) => setFechaIngreso(e.target.value)}
                          className="block w-full py-2 px-2.5 text-xs bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Sin sueldo fijo ni ingreso a planilla mensual. La comisión se calcula únicamente sobre operaciones cerradas y cobradas íntegramente.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">Estado laboral</span>
                    <span className="text-xs text-slate-400">
                      Desactivar bloquea el acceso pero preserva derechos económicos previos
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivo(!activo)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors border shrink-0 ${
                      activo
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {activo ? 'Activo' : 'Inactivo'}
                  </button>
                </div>
              </div>

              {/* Sección C: Información bancaria */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#1E2D4A] pb-2">
                  <CreditCard className="w-4 h-4 text-amber-400" />
                  <h4 className="text-xs font-bold text-amber-300">Información bancaria</h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="select_banco"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Banco
                    </label>
                    <select
                      id="select_banco"
                      value={banco}
                      onChange={(e) => setBanco(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    >
                      <option value="BCP">BCP</option>
                      <option value="Interbank">Interbank</option>
                      <option value="BBVA">BBVA</option>
                      <option value="Scotiabank">Scotiabank</option>
                      <option value="Banco de la Nación">Banco de la Nación</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="input_tipo_cuenta"
                      className="block text-xs font-bold text-slate-300 mb-1.5"
                    >
                      Tipo de cuenta
                    </label>
                    <input
                      type="text"
                      id="input_tipo_cuenta"
                      placeholder="Ahorros Sueldo"
                      value={tipoCuenta}
                      onChange={(e) => setTipoCuenta(capitalizeWords(e.target.value))}
                      className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="input_cuenta"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    Número de cuenta *
                  </label>
                  <input
                    type="text"
                    id="input_cuenta"
                    placeholder="191-xxxxxx-x-xx"
                    value={numeroCuenta}
                    onChange={(e) => setNumeroCuenta(e.target.value)}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="input_cci"
                    className="block text-xs font-bold text-slate-300 mb-1.5"
                  >
                    CCI (interbancario)
                  </label>
                  <input
                    type="text"
                    id="input_cci"
                    placeholder="002-xxxxxxxxxxxxxx"
                    value={cci}
                    onChange={(e) => setCci(e.target.value)}
                    className="block w-full py-2 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 bg-[#004CE6] hover:bg-[#003EC2] text-white py-2.5 px-4 rounded-xl font-bold text-sm transition-colors cursor-pointer"
                id="submit_asistente_btn"
              >
                <Users className="w-4 h-4" />
                {editingId ? 'Guardar cambios' : 'Registrar colaborador'}
              </button>
            </form>
          </div>
        </div>

        {/* Columna derecha: Listado de colaboradores */}
        <div className="lg:col-span-7 space-y-4">
          {/* Buscador y filtros */}
          <div className="bg-[#111A2E] p-4 rounded-2xl border border-[#1E2D4A] space-y-3" id="search_panel_hr">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Buscar por nombre, DNI, RUC, correo o banco..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-3 py-2 w-full text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 placeholder-slate-400 text-white"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#0B1120] rounded-lg border border-[#1E2D4A] shrink-0">
                {(['TODOS', 'ACTIVOS', 'INACTIVOS'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#004CE6] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st === 'TODOS' ? 'Todos' : st === 'ACTIVOS' ? 'Activos' : 'Inactivos'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['TODAS', 'BASICO_BONOS', 'COMISION_CIERRE'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModalidadFilter(m)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md border transition-colors cursor-pointer ${
                      modalidadFilter === m
                        ? 'bg-[#16223B] text-sky-300 border-sky-400/50'
                        : 'bg-[#0B1120] text-slate-400 border-[#1E2D4A] hover:text-white'
                    }`}
                  >
                    {m === 'TODAS'
                      ? 'Todas las modalidades'
                      : m === 'BASICO_BONOS'
                      ? `Básico + bonos (${totalBasico})`
                      : `Comisión cierre (${totalComercial})`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
                <span>
                  Total: <strong className="text-white">{asistentes.length}</strong>
                </span>
                <span>·</span>
                <span>
                  Activos: <strong className="text-emerald-400">{totalActivos}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Tabla (escritorio) y tarjetas (móvil) */}
          <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] overflow-hidden" id="asistentes_table_wrapper">
            {filteredAsistentes.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Info className="w-8 h-8 text-slate-500 mx-auto" />
                <h4 className="text-sm font-bold text-slate-200">
                  No se encontraron colaboradores
                </h4>
                <p className="text-xs text-slate-400">
                  {searchTerm || statusFilter !== 'TODOS' || modalidadFilter !== 'TODAS'
                    ? 'Ajuste los filtros de búsqueda, modalidad o estado.'
                    : 'Utilice el botón «Nuevo colaborador» para registrar al primer integrante.'}
                </p>
              </div>
            ) : (
              <>
                {/* Vista escritorio */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 text-xs font-bold">
                        <th className="py-3.5 px-4">Colaborador / Modalidad</th>
                        <th className="py-3.5 px-4">Contacto y acceso</th>
                        <th className="py-3.5 px-4">Información bancaria</th>
                        <th className="py-3.5 px-4">Esquema</th>
                        <th className="py-3.5 px-4">Estado</th>
                        <th className="py-3.5 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D4A] text-sm text-slate-200">
                      {filteredAsistentes.map((as) => {
                        const isBankRevealed = !!revealedBankIds[as.id];
                        const effMod = getEffectiveModalidad(as);
                        const hasHist = hasCollaboratorHistory(as.id);
                        return (
                          <tr
                            key={as.id}
                            className={`transition-colors ${
                              as.activo ? 'hover:bg-[#16223B]' : 'bg-[#0B1120]/40 opacity-80'
                            }`}
                            id={`colab_row_${as.id}`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-white">{as.nombreCompleto}</div>
                              <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                                DNI: {as.dni}
                                {as.ruc ? ` · RUC: ${as.ruc}` : ''}
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold border ${
                                    effMod === 'COMISION_CIERRE'
                                      ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/40'
                                      : 'bg-sky-950/50 text-sky-300 border-sky-500/40'
                                  }`}
                                >
                                  {getModalidadShortLabel(effMod)}
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 text-xs tabular-nums space-y-1">
                              <div className="flex items-center gap-1.5 text-slate-200">
                                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{as.celular}</span>
                              </div>
                              {as.correo && (
                                <div className="flex items-center gap-1.5 text-slate-400">
                                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate max-w-[150px]">{as.correo}</span>
                                </div>
                              )}
                              {as.authUid ? (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-bold">
                                    <ShieldCheck className="w-3 h-3" />
                                    Usuario: {formatDisplayUsername(as.correo, as.usuarioAcceso) || 'Activo'}
                                  </span>
                                  {vaultByAsistenteId.has(as.id) && revealedPasswords[as.id] && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/35 text-emerald-300 font-mono font-bold text-[11px]">
                                        {revealedPasswords[as.id]}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleRevealRowPassword(as.id)}
                                        className="text-[11px] text-slate-400 hover:text-white font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <EyeOff className="w-3 h-3" />
                                        Ocultar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopyRowCredentials(
                                            as.id,
                                            as.nombreCompleto,
                                            formatDisplayUsername(as.correo, as.usuarioAcceso) || '',
                                            revealedPasswords[as.id]
                                          )
                                        }
                                        className="text-[11px] text-sky-400 hover:text-sky-300 font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                      >
                                        {copiedRowId === as.id ? (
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
                                  )}
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    {vaultByAsistenteId.has(as.id) && !revealedPasswords[as.id] && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleRevealRowPassword(as.id)}
                                        className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
                                      >
                                        <Eye className="w-3 h-3" />
                                        Ver clave
                                      </button>
                                    )}
                                    {onProvisionAssistantAccount && (
                                      <button
                                        type="button"
                                        onClick={() => openAccountModal(as)}
                                        className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
                                      >
                                        <KeyRound className="w-3 h-3" />
                                        Nuevo usuario / clave
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : onProvisionAssistantAccount ? (
                                <button
                                  type="button"
                                  onClick={() => openAccountModal(as)}
                                  className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  Crear usuario y clave
                                </button>
                              ) : null}
                            </td>

                            <td className="py-3.5 px-4 text-xs tabular-nums">
                              <div className="font-bold text-white">
                                {as.banco} ({as.tipoCuenta})
                              </div>
                              <div className="text-slate-300 mt-0.5">
                                Cta:{' '}
                                {isBankRevealed
                                  ? as.numeroCuenta
                                  : maskSensitiveNumber(as.numeroCuenta)}
                              </div>
                              {as.cci && (
                                <div className="text-slate-400">
                                  CCI: {isBankRevealed ? as.cci : maskSensitiveNumber(as.cci)}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleRevealBank(as.id)}
                                className="mt-1 text-xs text-sky-400 hover:text-sky-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {isBankRevealed ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    Ocultar
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    Consultar
                                  </>
                                )}
                              </button>
                            </td>

                            <td className="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap">
                              {effMod === 'COMISION_CIERRE' ? (
                                <div>
                                  <span className="font-bold text-emerald-400 block">
                                    {as.condicionesComerciales?.participacionAsistente ?? 20}% s/ Oscar
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    Base Oscar: {as.condicionesComerciales?.participacionOscar ?? 45}%
                                  </span>
                                </div>
                              ) : (
                                <div>
                                  <span className="font-bold text-sky-400 block">
                                    {formatPEN(as.sueldoBasico)}
                                  </span>
                                  <span className="text-[11px] text-slate-400">+ Bonos cierre</span>
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${
                                  as.activo
                                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                    : 'bg-slate-800 text-slate-400 border-slate-700'
                                }`}
                              >
                                {as.activo ? 'Activo' : 'Inactivo'}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDetailAsistente(as)}
                                  className="p-2 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                                  title="Consultar ficha completa"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEdit(as)}
                                  className="p-2 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-400 rounded-lg transition-colors cursor-pointer"
                                  title="Editar colaborador"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActivo(as)}
                                  className={`p-2 bg-[#0B1120] border border-[#2A3B5C] rounded-lg transition-colors cursor-pointer ${
                                    as.activo
                                      ? 'text-amber-400 hover:bg-amber-950/40'
                                      : 'text-emerald-400 hover:bg-emerald-950/40'
                                  }`}
                                  title={as.activo ? 'Desactivar colaborador' : 'Reactivar colaborador'}
                                >
                                  {as.activo ? (
                                    <UserX className="w-4 h-4" />
                                  ) : (
                                    <UserCheck2 className="w-4 h-4" />
                                  )}
                                </button>

                                {!hasHist &&
                                  (deleteConfirmId === as.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDelete(as.id)}
                                        className="px-2 py-1 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-lg cursor-pointer"
                                      >
                                        Sí
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteConfirmId(null)}
                                        className="px-2 py-1 text-xs font-bold bg-[#16223B] text-slate-300 rounded-lg cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmId(as.id)}
                                      className="p-2 bg-[#0B1120] hover:bg-rose-950/50 border border-[#2A3B5C] hover:border-rose-500/40 text-slate-400 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                                      title="Eliminar colaborador sin historial"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Vista móvil */}
                <div className="md:hidden divide-y divide-[#1E2D4A]">
                  {filteredAsistentes.map((as) => {
                    const isBankRevealed = !!revealedBankIds[as.id];
                    const effMod = getEffectiveModalidad(as);
                    const hasHist = hasCollaboratorHistory(as.id);
                    return (
                      <div
                        key={as.id}
                        className={`p-4 space-y-3 ${as.activo ? '' : 'opacity-80 bg-[#0B1120]/40'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-white">{as.nombreCompleto}</h4>
                            <p className="text-xs text-slate-400 tabular-nums">
                              DNI: {as.dni} · {as.cargo}
                            </p>
                            <span
                              className={`inline-flex mt-1 px-2 py-0.5 rounded text-[11px] font-bold border ${
                                effMod === 'COMISION_CIERRE'
                                  ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/40'
                                  : 'bg-sky-950/50 text-sky-300 border-sky-500/40'
                              }`}
                            >
                              {getModalidadShortLabel(effMod)}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-bold border shrink-0 ${
                              as.activo
                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            {as.activo ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-[#0B1120] p-3 rounded-xl border border-[#1E2D4A] tabular-nums">
                          <div>
                            <span className="text-slate-400 block">Celular</span>
                            <span className="text-slate-200 font-bold">{as.celular}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Esquema</span>
                            <span
                              className={`font-bold ${
                                effMod === 'COMISION_CIERRE' ? 'text-emerald-400' : 'text-sky-400'
                              }`}
                            >
                              {effMod === 'COMISION_CIERRE'
                                ? `${as.condicionesComerciales?.participacionAsistente ?? 20}% s/ Oscar`
                                : formatPEN(as.sueldoBasico)}
                            </span>
                          </div>
                          <div className="col-span-2 pt-1 border-t border-[#1E2D4A]">
                            <span className="text-slate-400 block">
                              {as.banco} ({as.tipoCuenta})
                            </span>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <span className="text-slate-200">
                                {isBankRevealed
                                  ? as.numeroCuenta
                                  : maskSensitiveNumber(as.numeroCuenta)}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleRevealBank(as.id)}
                                className="text-sky-400 font-bold text-xs cursor-pointer"
                              >
                                {isBankRevealed ? 'Ocultar' : 'Ver cuenta'}
                              </button>
                            </div>
                          </div>
                          {as.authUid && (
                            <div className="col-span-2 pt-1.5 border-t border-[#1E2D4A] space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-400">Usuario acceso</span>
                                <span className="text-emerald-300 font-mono font-bold">
                                  {formatDisplayUsername(as.correo, as.usuarioAcceso) || 'Activo'}
                                </span>
                              </div>
                              {vaultByAsistenteId.has(as.id) && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-400">Contraseña</span>
                                  {revealedPasswords[as.id] ? (
                                    <div className="inline-flex items-center gap-2">
                                      <span className="text-emerald-300 font-mono font-bold">
                                        {revealedPasswords[as.id]}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleRevealRowPassword(as.id)}
                                        className="text-slate-400 font-bold cursor-pointer"
                                      >
                                        Ocultar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopyRowCredentials(
                                            as.id,
                                            as.nombreCompleto,
                                            formatDisplayUsername(as.correo, as.usuarioAcceso) || '',
                                            revealedPasswords[as.id]
                                          )
                                        }
                                        className="text-sky-400 font-bold cursor-pointer"
                                      >
                                        {copiedRowId === as.id ? 'Copiado' : 'Copiar'}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleRevealRowPassword(as.id)}
                                      className="text-sky-400 font-bold cursor-pointer"
                                    >
                                      Ver clave
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {onProvisionAssistantAccount && (
                            <button
                              type="button"
                              onClick={() => openAccountModal(as)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                as.authUid
                                  ? 'bg-[#0B1120] border border-sky-500/40 text-sky-300'
                                  : 'bg-amber-950/40 border border-amber-500/40 text-amber-300'
                              }`}
                            >
                              {as.authUid ? 'Nuevo usuario / clave' : 'Crear usuario y clave'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailAsistente(as)}
                            className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Consultar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEdit(as)}
                            className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-sky-400 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActivo(as)}
                            className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-amber-300 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            {as.activo ? 'Desactivar' : 'Reactivar'}
                          </button>
                          {!hasHist && (
                            <button
                              type="button"
                              onClick={() => handleDelete(as.id)}
                              className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-rose-400 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Nota operativa de modalidades independientes */}
          <div className="p-4 bg-[#111A2E] border border-[#1E2D4A] rounded-2xl flex gap-3 text-xs text-slate-300">
            <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-white">Coexistencia independiente de modalidades</p>
              <p className="text-slate-400 leading-relaxed tabular-nums">
                <strong>Básico + bonos</strong> liquida RMV vigente ({formatPEN(config.rmvVigente)}) y bonos por cierre en <em>Planilla</em>.{' '}
                <strong>Comisión sobre cierre</strong> opera sin sueldo fijo, registra sus cierres en <em>Operaciones inmobiliarias</em> y liquida su comisión en pago único tras el cobro íntegro y la entrega del RxH.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de provisión de cuenta individual Firebase Auth */}
      {accountModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-400" />
                {createdCredentials
                  ? 'Credenciales de acceso creadas'
                  : 'Crear usuario y contraseña de acceso'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAccountModalTarget(null);
                  setCreatedCredentials(null);
                  setAccountPassword('');
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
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
                    onClick={handleCopyCreatedCredentials}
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
                      setAccountModalTarget(null);
                      setCreatedCredentials(null);
                      setAccountPassword('');
                    }}
                    className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Listo
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateAccountSubmit} className="p-5 space-y-4">
                <div className="p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Colaborador:</span>
                    <strong className="text-white">{accountModalTarget.nombreCompleto}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Modalidad asignada:</span>
                    <strong className="text-emerald-300">
                      {getModalidadShortLabel(getEffectiveModalidad(accountModalTarget))}
                    </strong>
                  </div>
                </div>

                {accountModalTarget.authUid && (
                  <div className="p-2.5 bg-amber-950/30 border border-amber-500/35 rounded-lg text-[11px] text-amber-200">
                    Al guardar este nuevo usuario y contraseña, el acceso anterior de este colaborador quedará desactivado y su historial se conservará intacto.
                  </div>
                )}

                {accountError && (
                  <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{accountError}</span>
                  </div>
                )}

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
                    className="block w-full py-2.5 px-3 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Usted define libremente el usuario (sin espacios). El asistente ingresará de inmediato sin verificar correos.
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
                      className="block w-full py-2.5 pl-3 pr-10 text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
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
                    onClick={() => setAccountModalTarget(null)}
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

      {/* Visor completo de colaborador para Administrador */}
      {detailAsistente && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#1E2D4A] rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-fade-in max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-white">Ficha completa del colaborador</h3>
              <button
                type="button"
                onClick={() => setDetailAsistente(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Cerrar ficha"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-300 tabular-nums overflow-y-auto">
              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5">
                <p className="font-bold text-sky-300 mb-1">Datos personales</p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nombre:</span>
                  <strong className="text-white">{detailAsistente.nombreCompleto}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">DNI:</span>
                  <strong className="text-white">{detailAsistente.dni}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">RUC:</span>
                  <strong className="text-white">{detailAsistente.ruc || 'No registrado'}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Celular:</span>
                  <strong className="text-white">{detailAsistente.celular}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Correo:</span>
                  <strong className="text-white">{detailAsistente.correo || 'No registrado'}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Usuario de acceso:</span>
                  <strong className={detailAsistente.authUid ? 'text-emerald-400 font-mono' : 'text-amber-300'}>
                    {detailAsistente.authUid
                      ? formatDisplayUsername(detailAsistente.correo, detailAsistente.usuarioAcceso) || 'Activo'
                      : 'Pendiente de crear'}
                  </strong>
                </div>
                {detailAsistente.authUid && (
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-400">Contraseña:</span>
                    {vaultByAsistenteId.has(detailAsistente.id) ? (
                      revealedPasswords[detailAsistente.id] ? (
                        <div className="inline-flex items-center gap-1.5">
                          <strong className="text-emerald-300 font-mono">
                            {revealedPasswords[detailAsistente.id]}
                          </strong>
                          <button
                            type="button"
                            onClick={() => handleToggleRevealRowPassword(detailAsistente.id)}
                            className="text-[11px] text-slate-400 hover:text-white font-bold cursor-pointer"
                          >
                            Ocultar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyRowCredentials(
                                detailAsistente.id,
                                detailAsistente.nombreCompleto,
                                formatDisplayUsername(
                                  detailAsistente.correo,
                                  detailAsistente.usuarioAcceso
                                ) || '',
                                revealedPasswords[detailAsistente.id]
                              )
                            }
                            className="text-[11px] text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
                          >
                            {copiedRowId === detailAsistente.id ? 'Copiado' : 'Copiar'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleRevealRowPassword(detailAsistente.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Ver contraseña
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] text-slate-500">Sin guardar en bóveda</span>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5">
                <p className="font-bold text-emerald-300 mb-1">Información laboral y modalidad</p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Modalidad:</span>
                  <strong className="text-white">
                    {getModalidadLabel(getEffectiveModalidad(detailAsistente))}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cargo:</span>
                  <strong className="text-white">{detailAsistente.cargo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Fecha de ingreso:</span>
                  <strong className="text-white">
                    {formatToDDMMYYYY(detailAsistente.fechaIngreso)}
                  </strong>
                </div>
                {getEffectiveModalidad(detailAsistente) === 'COMISION_CIERRE' ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Participación Oscar:</span>
                      <strong className="text-white">
                        {detailAsistente.condicionesComerciales?.participacionOscar ?? 45}%
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Participación Asistente:</span>
                      <strong className="text-emerald-400">
                        {detailAsistente.condicionesComerciales?.participacionAsistente ?? 20}% sobre parte Oscar
                      </strong>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Sueldo base:</span>
                    <strong className="text-sky-400">{formatPEN(detailAsistente.sueldoBasico)}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-400">Estado:</span>
                  <strong className={detailAsistente.activo ? 'text-emerald-400' : 'text-slate-400'}>
                    {detailAsistente.activo ? 'Activo' : 'Inactivo'}
                  </strong>
                </div>
              </div>

              <div className="bg-[#0B1120] p-3.5 rounded-xl border border-[#1E2D4A] space-y-1.5">
                <p className="font-bold text-amber-300 mb-1">Información bancaria completa</p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Banco / Tipo:</span>
                  <strong className="text-white">
                    {detailAsistente.banco} ({detailAsistente.tipoCuenta})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Número de cuenta:</span>
                  <strong className="text-white">{detailAsistente.numeroCuenta}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">CCI:</span>
                  <strong className="text-white">{detailAsistente.cci || 'No registrado'}</strong>
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[#0B1120] border-t border-[#1E2D4A] flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const target = detailAsistente;
                  setDetailAsistente(null);
                  handleEdit(target);
                }}
                className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-400 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
              >
                Editar colaborador
              </button>
              <button
                type="button"
                onClick={() => setDetailAsistente(null)}
                className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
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
