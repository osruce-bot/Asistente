/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  User,
  Phone,
  MapPin,
  PlusCircle,
  Search,
  Filter,
  Edit,
  Trash2,
  FileText,
  AlertCircle,
  CheckCircle2,
  Info,
  Eye,
  X,
  ExternalLink,
  RotateCcw,
  Building2,
  ClipboardCheck,
  Briefcase,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Download,
  History,
  Link2,
  Hash,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArchiveRestore,
  ShieldAlert,
} from 'lucide-react';
import {
  Asistente,
  Cita,
  EstadoCita,
  EstadoCierre,
  TipoOperacionCita,
  ConfigGeneral,
  PermisosAsistente,
  DEFAULT_PERMISOS_ASISTENTE,
  ModalidadColaborador,
  OperacionComercial,
  LiquidacionMensual,
} from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { capitalizeWords, getSafeHttpUrl } from '../utils/string';
import {
  getEffectiveModalidad,
  getModalidadShortLabel,
  normalizePhoneNumber,
} from '../utils/commercial';
import {
  ESTADO_CAPTACION_OPCIONES,
  ESTADO_CITA_OPCIONES,
  MOTIVOS_CANCELACION_OPCIONES,
  getEffectiveMotivoCancelacion,
  getEstadoCaptacionBadge,
  getEstadoCaptacionLabel,
  getEstadoCitaBadge,
  getEstadoCitaLabel,
} from '../utils/citaStatus';
import { analyzeCitaDuplicates } from '../utils/citaHistory';
import { exportHistorialCitaToExcel, exportProspectosToExcel } from '../utils/export';

const DISTRITOS_LIMA_CALLAO_PROVINCIAS = Array.from(
  new Set([
    'Ancón', 'Ate', 'Barranco', 'Breña', 'Carabayllo', 'Chaclacayo', 'Chorrillos', 'Cieneguilla', 'Comas',
    'El Agustino', 'Independencia', 'Jesús María', 'La Molina', 'La Victoria', 'Lima (Cercado)', 'Lince',
    'Los Olivos', 'Lurigancho-Chosica', 'Lurín', 'Magdalena del Mar', 'Miraflores', 'Pachacámac', 'Pucusana',
    'Pueblo Libre', 'Puente Piedra', 'Punta Hermosa', 'Punta Negra', 'Rímac', 'San Bartolo', 'San Borja',
    'San Isidro', 'San Juan de Lurigancho', 'San Juan de Miraflores', 'San Luis', 'San Martín de Porres',
    'San Miguel', 'Santa Anita', 'Santa María del Mar', 'Santa Rosa', 'Santiago de Surco', 'Surquillo',
    'Villa El Salvador', 'Villa María del Triunfo',
    'Bellavista', 'Callao (Cercado)', 'Carmen de la Legua Reynoso', 'La Perla', 'La Punta', 'Mi Perú', 'Ventanilla',
    'San Vicente de Cañete', 'Asia', 'Chilca', 'Mala', 'Lunahuaná', 'Cerro Azul', 'Coayllo', 'Imperial', 'Nuevo Imperial',
    'Pacarán', 'Quilmaná', 'San Antonio', 'Santa Cruz de Flores', 'Zúñiga',
    'Huacho', 'Ambar', 'Carquín', 'Checras', 'Hualmay', 'Huaura', 'Leoncio Prado', 'Paccho', 'Santa María', 'Sayán', 'Végueta',
    'Huaral', 'Atavillos Alto', 'Atavillos Bajo', 'Aucos', 'Chancay', 'Ihuarí', 'Lampián', 'Pacaraos', 'San Miguel de Acos',
    'Santa Cruz de Andamarca', 'Sumbal', '27 de Noviembre',
    'Matucana', 'Antioquía', 'Callahuanca', 'Carampoma', 'Chicla', 'Cuenca', 'Huachupampa', 'Huanza', 'Huarochirí',
    'Lahuaytambo', 'Langa', 'Laraos', 'Mariatana', 'Ricardo Palma', 'San Andrés de Tudela', 'San Antonio de Chaclla',
    'San Bartolomé', 'San Damián', 'San Juan de Iris', 'San Juan de Tantaranche', 'San Lorenzo de Quinti',
    'San Mateo', 'San Mateo de Otao', 'San Pedro de Casta', 'San Pedro de Huancayre', 'Sangallaya', 'Santa Cruz de Cocachacra',
    'Santa Eulalia', 'Santiago de Anchucaya', 'Santiago de Tuna', 'Santo Domingo de los Olleros', 'Surco',
    'Barranca', 'Paramonga', 'Pativilca', 'Supe', 'Supe Puerto',
    'Canta', 'Arahuay', 'Huamantanga', 'Huaros', 'Lachaqui', 'San Buenaventura', 'Santa Rosa de Quives',
    'Yauyos', 'Alis', 'Ayauca', 'Ayaví', 'Cacra', 'Carania', 'Catahuasi', 'Chupamarca', 'Colonia', 'Hongos', 'Huacrapampa',
    'Huampara', 'Huancaya', 'Huangáscar', 'Huantán', 'Lincha', 'Madean', 'Omas', 'Putinja', 'Quinches',
    'Quinquera', 'San Joaquín', 'San Pedro de Pilas', 'Tanta', 'Tauripampa', 'Tomas', 'Vitis', 'Viñac',
    'Oyón', 'Andajes', 'Caujul', 'Cochamarca', 'Naván', 'Pachangara',
    'Cajatambo', 'Copa', 'Gorgor', 'Huancapón', 'Manás',
  ])
).sort((a, b) => a.localeCompare(b));

const HORAS_CITA_SUGERIDAS: string[] = Array.from({ length: 30 }, (_, idx) => {
  const totalMinutes = 7 * 60 + idx * 30;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
});

const normalizeHoraCitaInput = (raw: string): { valid: boolean; normalized: string } => {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return { valid: true, normalized: '' };

  let meridiem: 'am' | 'pm' | null = null;
  let body = cleaned;
  const meridiemMatch = body.match(/\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/);
  if (meridiemMatch) {
    meridiem = meridiemMatch[1].startsWith('p') ? 'pm' : 'am';
    body = body.slice(0, meridiemMatch.index).trim();
  }

  let hours = -1;
  let minutes = 0;

  const sepMatch = body.match(/^(\d{1,2})[:.hH](\d{1,2})$/);
  if (sepMatch) {
    hours = Number(sepMatch[1]);
    minutes = Number(sepMatch[2]);
  } else if (/^\d{3,4}$/.test(body)) {
    const padded = body.padStart(4, '0');
    hours = Number(padded.slice(0, 2));
    minutes = Number(padded.slice(2, 4));
  } else if (/^\d{1,2}$/.test(body)) {
    hours = Number(body);
    minutes = 0;
  } else {
    return { valid: false, normalized: raw };
  }

  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return { valid: false, normalized: raw };
  }

  if (meridiem) {
    if (hours < 1 || hours > 12) return { valid: false, normalized: raw };
    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
  } else if (hours < 0 || hours > 23) {
    return { valid: false, normalized: raw };
  }

  return {
    valid: true,
    normalized: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
  };
};

type ColumnId =
  | 'asistente'
  | 'fechaRegistro'
  | 'propietario'
  | 'telefono'
  | 'distrito'
  | 'direccion'
  | 'inmueble'
  | 'operacion'
  | 'citaProgramada'
  | 'seguimiento'
  | 'contacto'
  | 'estadoCita'
  | 'estadoCaptacion'
  | 'fechaCierre'
  | 'motivoCancelacion'
  | 'observaciones'
  | 'bono';

type ColumnWidthPreset = 'compacta' | 'normal' | 'amplia';

interface ColumnPref {
  id: ColumnId;
  label: string;
  visible: boolean;
  width: ColumnWidthPreset;
  adminOnly?: boolean;
}

const DEFAULT_COLUMNS: ColumnPref[] = [
  { id: 'asistente', label: 'Asistente', visible: true, width: 'normal' },
  { id: 'fechaRegistro', label: 'Fecha registro', visible: true, width: 'compacta' },
  { id: 'propietario', label: 'Propietario', visible: true, width: 'normal' },
  { id: 'telefono', label: 'Teléfono', visible: true, width: 'compacta' },
  { id: 'distrito', label: 'Distrito', visible: true, width: 'compacta' },
  { id: 'direccion', label: 'Dirección', visible: true, width: 'amplia' },
  { id: 'inmueble', label: 'Inmueble / Cód.', visible: true, width: 'compacta' },
  { id: 'operacion', label: 'Operación', visible: true, width: 'compacta' },
  { id: 'citaProgramada', label: 'Fecha / Hora cita', visible: true, width: 'compacta' },
  { id: 'seguimiento', label: 'Próximo seguimiento', visible: true, width: 'compacta' },
  { id: 'contacto', label: 'Contacto', visible: false, width: 'compacta' },
  { id: 'estadoCita', label: 'Estado para la cita', visible: true, width: 'normal' },
  { id: 'estadoCaptacion', label: 'Estado de captación', visible: true, width: 'normal' },
  { id: 'fechaCierre', label: 'Fecha cierre', visible: false, width: 'compacta' },
  { id: 'motivoCancelacion', label: 'Motivo cancelación', visible: true, width: 'normal' },
  { id: 'observaciones', label: 'Observaciones', visible: false, width: 'amplia' },
  { id: 'bono', label: 'Bono (S/)', visible: true, width: 'compacta', adminOnly: true },
];

const WIDTH_CLASS_MAP: Record<ColumnWidthPreset, string> = {
  compacta: 'min-w-[115px] max-w-[155px]',
  normal: 'min-w-[155px] max-w-[210px]',
  amplia: 'min-w-[210px] max-w-[300px]',
};

function FieldTag({ kind }: { kind: 'obligatorio' | 'opcional' | 'automatico' | 'condicional' }) {
  if (kind === 'obligatorio') {
    return (
      <span className="text-[11px] font-bold text-rose-300 bg-rose-500/10 border border-rose-500/30 px-1.5 py-0.5 rounded">
        Obligatorio
      </span>
    );
  }
  if (kind === 'automatico') {
    return (
      <span className="text-[11px] font-bold text-sky-300 bg-sky-500/10 border border-sky-500/30 px-1.5 py-0.5 rounded">
        Automático
      </span>
    );
  }
  if (kind === 'condicional') {
    return (
      <span className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded">
        Solo en Cancelada: Descartado
      </span>
    );
  }
  return (
    <span className="text-[11px] font-normal text-slate-400 bg-[#16223B] border border-[#2A3B5C] px-1.5 py-0.5 rounded">
      Opcional
    </span>
  );
}

interface CitasManagerProps {
  citas: Cita[];
  deletedCitas?: Cita[];
  asistentes: Asistente[];
  config: ConfigGeneral;
  liquidaciones?: LiquidacionMensual[];
  onSaveCita: (cita: Cita) => void | Promise<void>;
  onSoftDeleteCita: (cita: Cita, motivo?: string) => void | Promise<void>;
  onRestoreCita?: (cita: Cita) => void | Promise<void>;
  onHardDeleteCita?: (cita: Cita) => void | Promise<void>;
  isSyncing: boolean;
  userRole?: 'admin' | 'asistente' | null;
  userModalidad?: ModalidadColaborador;
  currentAsistenteId?: string;
  currentAuthUid?: string;
  currentUserName?: string;
  permisosAsistente?: PermisosAsistente;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  operaciones?: OperacionComercial[];
  onCheckGlobalDuplicatePhone?: (
    phone: string,
    excludeCitaId?: string
  ) => Promise<{ exists: boolean; ownRecord: boolean }>;
  onPromoteCitaToOperacion?: (cita: Cita) => void;
  focusCitaId?: string | null;
  onClearFocusCita?: () => void;
}

export default function CitasManager({
  citas,
  deletedCitas = [],
  asistentes,
  config,
  liquidaciones = [],
  onSaveCita,
  onSoftDeleteCita,
  onRestoreCita,
  onHardDeleteCita,
  userRole = 'admin',
  userModalidad = 'BASICO_BONOS',
  currentAsistenteId,
  currentAuthUid,
  currentUserName = 'Usuario',
  permisosAsistente = DEFAULT_PERMISOS_ASISTENTE,
  activeTab = 'citas',
  setActiveTab,
  operaciones = [],
  onCheckGlobalDuplicatePhone,
  onPromoteCitaToOperacion,
  focusCitaId,
  onClearFocusCita,
}: CitasManagerProps) {
  const isAdmin = userRole === 'admin';
  const canEdit = isAdmin || permisosAsistente.puedeEditarRegistros;
  const canDelete = isAdmin || permisosAsistente.puedeEliminarRegistros;
  const canEditCierre = isAdmin || permisosAsistente.puedeCambiarEstadoCierre;

  // Subvista en Registros: activos vs Papelera (solo Admin)
  const [registrosView, setRegistrosView] = useState<'activos' | 'papelera'>('activos');
  const [papeleraSearch, setPapeleraSearch] = useState('');
  const [hardDeleteTarget, setHardDeleteTarget] = useState<Cita | null>(null);
  const [restoreWarning, setRestoreWarning] = useState<{ cita: Cita; msg: string } | null>(null);

  // Estado del formulario Nuevo Registro / Edición
  const [editingId, setEditingId] = useState<string | null>(null);
  const [asistenteId, setAsistenteId] = useState(
    !isAdmin && currentAsistenteId ? currentAsistenteId : ''
  );
  const [fechaCita, setFechaCita] = useState('');
  const [horaCita, setHoraCita] = useState('');
  const [horaCitaError, setHoraCitaError] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteCelular, setClienteCelular] = useState('');
  const [direccionPropiedad, setDireccionPropiedad] = useState('');
  const [tipoPropiedad, setTipoPropiedad] = useState('');
  const [tipoOperacion, setTipoOperacion] = useState<TipoOperacionCita>(TipoOperacionCita.VENTA);
  const [codigoInmueble, setCodigoInmueble] = useState('');
  const [enlaceAnuncio, setEnlaceAnuncio] = useState('');
  const [estadoCita, setEstadoCita] = useState<EstadoCita>(EstadoCita.PROSPECTO);
  const [estadoCierre, setEstadoCierre] = useState<EstadoCierre>(EstadoCierre.PENDIENTE);
  const [fechaCierre, setFechaCierre] = useState('');
  const [montoBono, setMontoBono] = useState<number>(config.bonoVentaPredeterminado);
  const [motivoCancelacion, setMotivoCancelacion] = useState('');
  const [notas, setNotas] = useState('');
  const [intentosContacto, setIntentosContacto] = useState<number>(1);
  const [contactoEfectivo, setContactoEfectivo] = useState<boolean>(false);

  const [fechaLlamada, setFechaLlamada] = useState(getLocalDateString());
  const [horaLlamada, setHoraLlamada] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [fechaNuevaLlamada, setFechaNuevaLlamada] = useState('');
  const [distritoPropiedad, setDistritoPropiedad] = useState('');
  const [showDistritos, setShowDistritos] = useState(false);

  // Confirmaciones de duplicado / multi-propiedad
  const [confirmDifferentProperty, setConfirmDifferentProperty] = useState(false);
  const [adminDuplicateOverride, setAdminDuplicateOverride] = useState(false);
  const [adminOverrideMotivo, setAdminOverrideMotivo] = useState('');
  const [globalPhoneCheck, setGlobalPhoneCheck] = useState<{
    checking: boolean;
    existsOtherAssistant: boolean;
  }>({ checking: false, existsOtherAssistant: false });
  const [isSaving, setIsSaving] = useState(false);

  // Filtros combinados en Registros
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAsistente, setFilterAsistente] = useState('TODOS');
  const [filterDistrito, setFilterDistrito] = useState('TODOS');
  const [filterTipoPropiedad, setFilterTipoPropiedad] = useState('TODOS');
  const [filterOperacion, setFilterOperacion] = useState('TODOS');
  const [filterEstadoCita, setFilterEstadoCita] = useState('TODOS');
  const [filterEstadoCierre, setFilterEstadoCierre] = useState('TODOS');
  const [filterDateField, setFilterDateField] = useState<
    'registro' | 'cita' | 'seguimiento' | 'cierre'
  >('registro');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [sortBy, setSortBy] = useState<
    'reciente' | 'urgente' | 'fechaCita' | 'propietario'
  >('urgente');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Paginación
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Columnas configurables (persistidas en localStorage por usuario)
  const columnsStorageKey = `remax_registros_cols_v2_${currentAuthUid || userRole || 'anon'}`;
  const [columnsConfig, setColumnsConfig] = useState<ColumnPref[]>(() => {
    try {
      const raw = localStorage.getItem(columnsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as ColumnPref[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validIds = new Set(DEFAULT_COLUMNS.map((c) => c.id));
          const merged = parsed.filter((c) => validIds.has(c.id));
          const present = new Set(merged.map((c) => c.id));
          DEFAULT_COLUMNS.forEach((def) => {
            if (!present.has(def.id)) merged.push(def);
          });
          return merged;
        }
      }
    } catch {
      // ignore storage error
    }
    return DEFAULT_COLUMNS;
  });
  const [columnsModalOpen, setColumnsModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(columnsStorageKey, JSON.stringify(columnsConfig));
    } catch {
      // ignore
    }
  }, [columnsConfig, columnsStorageKey]);

  const visibleColumns = useMemo(
    () =>
      columnsConfig.filter(
        (col) => col.visible && (!col.adminOnly || isAdmin)
      ),
    [columnsConfig, isAdmin]
  );

  // Mensajes y modales
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [softDeleteTarget, setSoftDeleteTarget] = useState<Cita | null>(null);
  const [softDeleteMotivo, setSoftDeleteMotivo] = useState('');
  const [viewingCita, setViewingCita] = useState<Cita | null>(null);
  const [viewModalTab, setViewModalTab] = useState<'detalle' | 'historial'>('detalle');
  const [inlineSavingId, setInlineSavingId] = useState<string | null>(null);

  // Abrir registro específico desde Alertas
  useEffect(() => {
    if (!focusCitaId) return;
    const found = citas.find((c) => c.id === focusCitaId);
    if (found) {
      setRegistrosView('activos');
      setViewingCita(found);
      setViewModalTab('detalle');
    }
    onClearFocusCita?.();
  }, [focusCitaId, citas, onClearFocusCita]);

  // Mantener viewingCita sincronizado con actualizaciones en vivo
  useEffect(() => {
    if (!viewingCita) return;
    const fresh =
      citas.find((c) => c.id === viewingCita.id) ||
      deletedCitas.find((c) => c.id === viewingCita.id);
    if (fresh) {
      setViewingCita(fresh);
    }
  }, [citas, deletedCitas, viewingCita?.id]);

  const activeAsistentes = useMemo(
    () => (asistentes || []).filter((as) => as.activo),
    [asistentes]
  );

  const selectedAsistenteObj = useMemo(
    () => (asistentes || []).find((as) => as.id === asistenteId),
    [asistentes, asistenteId]
  );

  const effectiveFormModalidad: ModalidadColaborador = useMemo(() => {
    if (!isAdmin) return userModalidad;
    if (selectedAsistenteObj) return getEffectiveModalidad(selectedAsistenteObj);
    return 'BASICO_BONOS';
  }, [isAdmin, userModalidad, selectedAsistenteObj]);

  const isCommercialForm = effectiveFormModalidad === 'COMISION_CIERRE';

  // Análisis inteligente de duplicados (mismo propietario vs mismo inmueble)
  const duplicateAnalysis = useMemo(
    () =>
      analyzeCitaDuplicates(
        {
          id: editingId,
          clienteCelular,
          clienteNombre,
          distritoPropiedad,
          direccionPropiedad,
          enlaceAnuncio,
          codigoInmueble,
          tipoPropiedad,
          tipoOperacion,
        },
        citas
      ),
    [
      editingId,
      clienteCelular,
      clienteNombre,
      distritoPropiedad,
      direccionPropiedad,
      enlaceAnuncio,
      codigoInmueble,
      tipoPropiedad,
      tipoOperacion,
      citas,
    ]
  );

  // Validación global contra índice hash para detectar teléfonos de OTROS asistentes sin exponer PII
  useEffect(() => {
    const norm = normalizePhoneNumber(clienteCelular);
    if (!onCheckGlobalDuplicatePhone || norm.length < 7 || isAdmin) {
      setGlobalPhoneCheck({ checking: false, existsOtherAssistant: false });
      return;
    }

    if (editingId) {
      const originalCita = citas.find((c) => c.id === editingId);
      if (originalCita && normalizePhoneNumber(originalCita.clienteCelular) === norm) {
        setGlobalPhoneCheck({ checking: false, existsOtherAssistant: false });
        return;
      }
    }

    // Si ya es del mismo asistente en `citas`, lo gestiona `duplicateAnalysis`
    const inOwnList = citas.some(
      (c) => normalizePhoneNumber(c.clienteCelular) === norm && c.id !== editingId
    );
    if (inOwnList) {
      setGlobalPhoneCheck({ checking: false, existsOtherAssistant: false });
      return;
    }

    let cancelled = false;
    setGlobalPhoneCheck({ checking: true, existsOtherAssistant: false });
    const timer = setTimeout(async () => {
      try {
        const res = await onCheckGlobalDuplicatePhone(clienteCelular, editingId || undefined);
        if (!cancelled) {
          setGlobalPhoneCheck({
            checking: false,
            existsOtherAssistant: res.exists && !res.ownRecord,
          });
        }
      } catch {
        if (!cancelled) setGlobalPhoneCheck({ checking: false, existsOtherAssistant: false });
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [clienteCelular, editingId, citas, isAdmin, onCheckGlobalDuplicatePhone]);

  // Reiniciar checkbox de confirmación cuando cambian los datos clave
  useEffect(() => {
    setConfirmDifferentProperty(false);
    setAdminDuplicateOverride(false);
    setAdminOverrideMotivo('');
  }, [clienteCelular, direccionPropiedad, distritoPropiedad, enlaceAnuncio, codigoInmueble]);

  // Auto-seleccionar asistente autenticado o único activo
  useEffect(() => {
    if (!isAdmin && currentAsistenteId) {
      setAsistenteId(currentAsistenteId);
      return;
    }
    if (!editingId && !asistenteId && activeAsistentes.length === 1) {
      setAsistenteId(activeAsistentes[0].id);
    }
  }, [activeAsistentes, editingId, asistenteId, isAdmin, currentAsistenteId]);

  const handleOperationTypeChange = (type: TipoOperacionCita) => {
    setTipoOperacion(type);
    if (!editingId) {
      setMontoBono(
        type === TipoOperacionCita.VENTA
          ? config?.bonoVentaPredeterminado || 150
          : config?.bonoAlquilerPredeterminado || 80
      );
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setAsistenteId(
      !isAdmin && currentAsistenteId
        ? currentAsistenteId
        : activeAsistentes.length === 1
        ? activeAsistentes[0].id
        : ''
    );
    setFechaCita('');
    setHoraCita('');
    setHoraCitaError('');
    setClienteNombre('');
    setClienteCelular('');
    setDireccionPropiedad('');
    setTipoPropiedad('');
    setTipoOperacion(TipoOperacionCita.VENTA);
    setCodigoInmueble('');
    setEnlaceAnuncio('');
    setEstadoCita(EstadoCita.PROSPECTO);
    setEstadoCierre(EstadoCierre.PENDIENTE);
    setFechaCierre('');
    setMontoBono(config.bonoVentaPredeterminado);
    setMotivoCancelacion('');
    setNotas('');
    setIntentosContacto(1);
    setContactoEfectivo(false);
    setFechaLlamada(getLocalDateString());
    setHoraLlamada(() => {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    });
    setFechaNuevaLlamada('');
    setDistritoPropiedad('');
    setConfirmDifferentProperty(false);
    setAdminDuplicateOverride(false);
    setAdminOverrideMotivo('');
    setGlobalPhoneCheck({ checking: false, existsOtherAssistant: false });
    setErrorMsg('');
  };

  const handleEdit = (cita: Cita) => {
    if (!cita || !canEdit) return;
    setEditingId(cita.id);
    setAsistenteId(cita.asistenteId || '');
    setFechaCita(cita.fechaCita || '');
    setHoraCita(cita.horaCita || '');
    setHoraCitaError('');
    setClienteNombre(cita.clienteNombre || '');
    setClienteCelular(cita.clienteCelular || '');
    setDireccionPropiedad(cita.direccionPropiedad || '');
    setTipoPropiedad(cita.tipoPropiedad || '');
    setTipoOperacion(cita.tipoOperacion || TipoOperacionCita.VENTA);
    setCodigoInmueble(cita.codigoInmueble || '');
    setEnlaceAnuncio(cita.enlaceAnuncio || '');
    setEstadoCita(cita.estadoCita || EstadoCita.PROSPECTO);
    setEstadoCierre(cita.estadoCierre || EstadoCierre.PENDIENTE);
    setFechaCierre(cita.fechaCierre || '');
    setMontoBono(cita.montoBono ?? (config?.bonoVentaPredeterminado || 150));

    // Preservar motivo de cancelación histórico sin sobrescribir observaciones
    const histMotivo = getEffectiveMotivoCancelacion(cita);
    setMotivoCancelacion(histMotivo);
    setNotas(cita.notas && cita.notas.trim() !== histMotivo ? cita.notas : '');
    setIntentosContacto(typeof cita.intentosContacto === 'number' ? cita.intentosContacto : 1);
    setContactoEfectivo(Boolean(cita.contactoEfectivo));

    setFechaLlamada(cita.fechaLlamada || getLocalDateString());
    setHoraLlamada(
      cita.horaLlamada ||
        (() => {
          const d = new Date();
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        })()
    );
    const todayStr = getLocalDateString();
    let initialFechaNueva = cita.fechaNuevaLlamada || '';
    if (cita.estadoCita === EstadoCita.REPROGRAMAR && (!initialFechaNueva || initialFechaNueva < todayStr)) {
      initialFechaNueva = todayStr;
    }
    setFechaNuevaLlamada(initialFechaNueva);
    setDistritoPropiedad(cita.distritoPropiedad || '');
    setConfirmDifferentProperty(false);
    setAdminDuplicateOverride(false);
    setAdminOverrideMotivo('');
    setErrorMsg('');
    setSuccessMsg('');

    if (setActiveTab) setActiveTab('registrar');
    setTimeout(() => {
      document.getElementById('cita_form_container')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // Determinar si el guardado está bloqueado por duplicado
  const isBlockedByCrossAssistant = !isAdmin && globalPhoneCheck.existsOtherAssistant;
  const isBlockedByExactDuplicate =
    duplicateAnalysis.kind === 'EXACT_DUPLICATE' && !(isAdmin && adminDuplicateOverride);
  const needsDifferentPropertyCheck =
    (duplicateAnalysis.kind === 'SAME_OWNER_OTHER_PROPERTY' ||
      duplicateAnalysis.kind === 'POSSIBLE_DUPLICATE') &&
    !confirmDifferentProperty;

  const isMotivoCancelacionEnabled = estadoCita === EstadoCita.CANCELADA;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setErrorMsg('');
    setSuccessMsg('');

    const finalAsistenteId = !isAdmin && currentAsistenteId ? currentAsistenteId : asistenteId;
    if (!finalAsistenteId) {
      setErrorMsg('Seleccione el colaborador responsable antes de guardar el registro.');
      return;
    }
    if (!clienteCelular.trim()) {
      setErrorMsg('Ingrese el número de celular de contacto del propietario.');
      return;
    }
    if (!fechaLlamada) {
      setErrorMsg('No se ha establecido la fecha de registro.');
      return;
    }
    if (!distritoPropiedad.trim()) {
      setErrorMsg('Seleccione o escriba el distrito del inmueble.');
      return;
    }

    if (isBlockedByCrossAssistant) {
      setErrorMsg(
        'Este teléfono ya está siendo gestionado por otro colaborador. Solicite autorización al administrador para evitar conflictos de asignación.'
      );
      return;
    }

    if (duplicateAnalysis.kind === 'EXACT_DUPLICATE') {
      if (!isAdmin) {
        setErrorMsg(
          'Registro duplicado detectado: ya existe un registro activo para este propietario y el mismo inmueble. Si se trata de una segunda propiedad, ingrese su dirección o distrito diferente.'
        );
        return;
      }
      if (!adminDuplicateOverride || !adminOverrideMotivo.trim()) {
        setErrorMsg(
          'Duplicado exacto detectado. Para guardar excepcionalmente como administrador, marque la autorización e indique el motivo.'
        );
        return;
      }
    }

    if (
      (duplicateAnalysis.kind === 'SAME_OWNER_OTHER_PROPERTY' ||
        duplicateAnalysis.kind === 'POSSIBLE_DUPLICATE') &&
      !confirmDifferentProperty
    ) {
      setErrorMsg(
        'Confirme que este registro corresponde a un inmueble distinto antes de guardar.'
      );
      return;
    }

    const horaCheck = normalizeHoraCitaInput(horaCita);
    if (!horaCheck.valid) {
      setHoraCitaError('Formato no válido. Ej.: 10:30, 15:00 o 3:30 pm');
      setErrorMsg('La hora de cita ingresada no es válida. Use formato HH:MM (ej. 10:30 o 15:00) o 3:30 pm.');
      return;
    }
    const finalHoraCita = horaCheck.normalized;

    const selectedAsistente = asistentes.find((as) => as.id === finalAsistenteId);
    if (!selectedAsistente) {
      setErrorMsg('El colaborador seleccionado no es válido.');
      return;
    }

    const existingCita = editingId ? citas.find((c) => c.id === editingId) : undefined;
    const modalidadOrigen: ModalidadColaborador =
      existingCita?.modalidadOrigen || getEffectiveModalidad(selectedAsistente);

    const finalEstadoCita: EstadoCita = estadoCita || EstadoCita.PROSPECTO;
    const finalEstadoCierre: EstadoCierre = canEditCierre
      ? estadoCierre || EstadoCierre.PENDIENTE
      : editingId
      ? existingCita?.estadoCierre || EstadoCierre.PENDIENTE
      : EstadoCierre.PENDIENTE;

    const todayStr = getLocalDateString();
    let finalFechaNuevaLlamada = fechaNuevaLlamada;
    if (finalEstadoCita === EstadoCita.REPROGRAMAR) {
      if (!finalFechaNuevaLlamada || finalFechaNuevaLlamada < todayStr) {
        finalFechaNuevaLlamada = todayStr;
      }
    } else {
      finalFechaNuevaLlamada = '';
    }

    const computedMontoBono =
      modalidadOrigen === 'COMISION_CIERRE'
        ? 0
        : editingId
        ? Number(montoBono)
        : tipoOperacion === TipoOperacionCita.VENTA
        ? config.bonoVentaPredeterminado || 150
        : config.bonoAlquilerPredeterminado || 80;

    let dupNote = existingCita?.autorizacionDuplicadoMotivo || '';
    if (duplicateAnalysis.kind === 'EXACT_DUPLICATE' && isAdmin && adminDuplicateOverride) {
      dupNote = `Autorización admin: ${adminOverrideMotivo.trim()}`;
    } else if (duplicateAnalysis.kind === 'SAME_OWNER_OTHER_PROPERTY' && confirmDifferentProperty) {
      dupNote = 'Mismo propietario · inmueble distinto confirmado';
    } else if (duplicateAnalysis.kind === 'POSSIBLE_DUPLICATE' && confirmDifferentProperty) {
      dupNote = 'Coincidencia revisada y confirmada';
    }

    // Preservar motivoCancelacion existente cuando el estado NO es Cancelada: Descartado
    const finalMotivoCancelacion = isMotivoCancelacionEnabled
      ? motivoCancelacion.trim()
      : existingCita
      ? getEffectiveMotivoCancelacion(existingCita)
      : motivoCancelacion.trim();

    const compiledCita: Cita = {
      ...(existingCita || {}),
      id: editingId || Math.random().toString(36).substring(2, 11),
      asistenteId: finalAsistenteId,
      asistenteNombre: selectedAsistente.nombreCompleto,
      asistenteAuthUid:
        selectedAsistente.authUid ||
        existingCita?.asistenteAuthUid ||
        (!isAdmin ? currentAuthUid : undefined),
      modalidadOrigen,
      operacionComercialId: existingCita?.operacionComercialId,
      fechaCita,
      horaCita: finalHoraCita,
      clienteNombre: clienteNombre.trim(),
      clienteCelular: clienteCelular.trim(),
      direccionPropiedad: direccionPropiedad.trim(),
      tipoPropiedad: tipoPropiedad || 'Departamento',
      tipoOperacion,
      codigoInmueble: codigoInmueble.trim(),
      enlaceAnuncio: enlaceAnuncio.trim(),
      estadoCita: finalEstadoCita,
      estadoCierre: finalEstadoCierre,
      fechaCierre:
        finalEstadoCierre === EstadoCierre.CERRADO || finalEstadoCierre === EstadoCierre.LIQUIDADO
          ? fechaCierre || existingCita?.fechaCierre || getLocalDateString()
          : existingCita?.fechaCierre || '',
      montoBono: computedMontoBono,
      motivoCancelacion: finalMotivoCancelacion,
      notas: notas.trim(),
      intentosContacto: Math.max(0, Number(intentosContacto) || 0),
      contactoEfectivo,
      ultimaActividad: new Date().toISOString(),
      autorizacionDuplicadoMotivo: dupNote,
      fechaLlamada: fechaLlamada.trim(),
      horaLlamada: horaLlamada.trim(),
      fechaNuevaLlamada: finalFechaNuevaLlamada,
      distritoPropiedad: distritoPropiedad.trim(),
    };

    setIsSaving(true);
    try {
      await onSaveCita(compiledCita);
      setSuccessMsg(
        editingId ? 'Registro actualizado correctamente.' : 'Nuevo registro guardado con éxito.'
      );
      resetForm();
      if (setActiveTab) {
        setTimeout(() => setActiveTab('citas'), 900);
      }
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo guardar el registro. Verifique su conexión.');
    } finally {
      setIsSaving(false);
    }
  };

  // Edición rápida en línea de estados (independientes entre sí)
  const handleInlineEstadoCitaChange = async (cita: Cita, nextEstado: EstadoCita) => {
    if (!canEdit || inlineSavingId) return;
    if (!isAdmin && cita.estadoCierre === EstadoCierre.LIQUIDADO) return;
    setInlineSavingId(cita.id);
    try {
      const todayStr = getLocalDateString();
      const updated: Cita = {
        ...cita,
        estadoCita: nextEstado,
        fechaNuevaLlamada:
          nextEstado === EstadoCita.REPROGRAMAR
            ? cita.fechaNuevaLlamada && cita.fechaNuevaLlamada >= todayStr
              ? cita.fechaNuevaLlamada
              : todayStr
            : '',
        ultimaActividad: new Date().toISOString(),
      };
      await onSaveCita(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo actualizar el estado para la cita.');
    } finally {
      setInlineSavingId(null);
    }
  };

  const handleInlineEstadoCaptacionChange = async (cita: Cita, nextEstado: EstadoCierre) => {
    if (!canEditCierre || inlineSavingId) return;
    if (!isAdmin && cita.estadoCierre === EstadoCierre.LIQUIDADO) return;
    setInlineSavingId(cita.id);
    try {
      const updated: Cita = {
        ...cita,
        estadoCierre: nextEstado,
        fechaCierre:
          nextEstado === EstadoCierre.CERRADO
            ? cita.fechaCierre || getLocalDateString()
            : cita.fechaCierre || '',
        ultimaActividad: new Date().toISOString(),
      };
      await onSaveCita(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo actualizar el estado de captación.');
    } finally {
      setInlineSavingId(null);
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!softDeleteTarget || !canDelete) return;
    if (!isAdmin && softDeleteTarget.estadoCierre === EstadoCierre.LIQUIDADO) {
      setErrorMsg('Un registro ya liquidado en planilla solo puede ser gestionado por el administrador.');
      setSoftDeleteTarget(null);
      return;
    }
    try {
      await onSoftDeleteCita(softDeleteTarget, softDeleteMotivo.trim());
      setSoftDeleteTarget(null);
      setSoftDeleteMotivo('');
      setSuccessMsg('Registro enviado a la papelera de recuperación.');
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err: any) {
      setSoftDeleteTarget(null);
      setErrorMsg(err?.message || 'No se pudo mover el registro a la papelera.');
    }
  };

  const handleAttemptRestore = async (cita: Cita) => {
    if (!isAdmin || !onRestoreCita) return;
    const dupCheck = analyzeCitaDuplicates(
      {
        id: cita.id,
        clienteCelular: cita.clienteCelular,
        clienteNombre: cita.clienteNombre,
        distritoPropiedad: cita.distritoPropiedad || '',
        direccionPropiedad: cita.direccionPropiedad || '',
        enlaceAnuncio: cita.enlaceAnuncio,
        codigoInmueble: cita.codigoInmueble,
        tipoPropiedad: cita.tipoPropiedad,
        tipoOperacion: cita.tipoOperacion,
      },
      citas
    );
    if (dupCheck.kind === 'EXACT_DUPLICATE') {
      setRestoreWarning({
        cita,
        msg: `Ya existe un registro activo coincidente (${dupCheck.matches[0]?.clienteNombre || dupCheck.matches[0]?.clienteCelular}). ¿Desea restaurarlo de todos modos?`,
      });
      return;
    }
    try {
      await onRestoreCita(cita);
      setSuccessMsg(`Registro de ${cita.clienteNombre || cita.clienteCelular} restaurado correctamente.`);
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo restaurar el registro.');
    }
  };

  const isCitaLinkedToPaidSettlement = (cita: Cita) => {
    if (cita.estadoCierre === EstadoCierre.LIQUIDADO) return true;
    return liquidaciones.some(
      (l) =>
        (l.estado === 'PAGADO' || (l.finMesPagado || 0) > 0 || (l.quincenaPagada || 0) > 0) &&
        (l.citasLiquidadasIds || []).includes(cita.id)
    );
  };

  // Listas para filtros dinámicos
  const distritosDisponibles = useMemo(
    () =>
      Array.from(new Set(citas.map((c) => c.distritoPropiedad).filter(Boolean) as string[])).sort(
        (a, b) => a.localeCompare(b)
      ),
    [citas]
  );

  const tiposPropiedadDisponibles = useMemo(
    () =>
      Array.from(new Set(citas.map((c) => c.tipoPropiedad).filter(Boolean) as string[])).sort(
        (a, b) => a.localeCompare(b)
      ),
    [citas]
  );

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    filterAsistente !== 'TODOS' ||
    filterDistrito !== 'TODOS' ||
    filterTipoPropiedad !== 'TODOS' ||
    filterOperacion !== 'TODOS' ||
    filterEstadoCita !== 'TODOS' ||
    filterEstadoCierre !== 'TODOS' ||
    filterDateFrom !== '' ||
    filterDateTo !== '';

  const handleClearFilters = () => {
    setSearchTerm('');
    setFilterAsistente('TODOS');
    setFilterDistrito('TODOS');
    setFilterTipoPropiedad('TODOS');
    setFilterOperacion('TODOS');
    setFilterEstadoCita('TODOS');
    setFilterEstadoCierre('TODOS');
    setFilterDateFrom('');
    setFilterDateTo('');
    setCurrentPage(1);
  };

  const filteredCitas = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return (citas || []).filter((cita) => {
      if (!cita || cita.eliminado) return false;
      if (term) {
        const motivo = getEffectiveMotivoCancelacion(cita).toLowerCase();
        const match =
          (cita.clienteNombre || '').toLowerCase().includes(term) ||
          (cita.asistenteNombre || '').toLowerCase().includes(term) ||
          (cita.direccionPropiedad || '').toLowerCase().includes(term) ||
          (cita.distritoPropiedad || '').toLowerCase().includes(term) ||
          (cita.clienteCelular || '').toLowerCase().includes(term) ||
          (cita.codigoInmueble || '').toLowerCase().includes(term) ||
          (cita.notas || '').toLowerCase().includes(term) ||
          motivo.includes(term);
        if (!match) return false;
      }

      if (filterAsistente !== 'TODOS' && cita.asistenteId !== filterAsistente) return false;
      if (filterDistrito !== 'TODOS' && cita.distritoPropiedad !== filterDistrito) return false;
      if (filterTipoPropiedad !== 'TODOS' && cita.tipoPropiedad !== filterTipoPropiedad) return false;
      if (filterOperacion !== 'TODOS' && cita.tipoOperacion !== filterOperacion) return false;
      if (filterEstadoCita !== 'TODOS' && cita.estadoCita !== filterEstadoCita) return false;
      if (filterEstadoCierre !== 'TODOS') {
        if (filterEstadoCierre === EstadoCierre.CERRADO) {
          if (cita.estadoCierre !== EstadoCierre.CERRADO && cita.estadoCierre !== EstadoCierre.LIQUIDADO) {
            return false;
          }
        } else if (cita.estadoCierre !== filterEstadoCierre) {
          return false;
        }
      }

      if (filterDateFrom || filterDateTo) {
        const refDate =
          filterDateField === 'registro'
            ? cita.fechaLlamada || ''
            : filterDateField === 'cita'
            ? cita.fechaCita || ''
            : filterDateField === 'seguimiento'
            ? cita.fechaNuevaLlamada || ''
            : cita.fechaCierre || '';
        if (!refDate) return false;
        if (filterDateFrom && refDate < filterDateFrom) return false;
        if (filterDateTo && refDate > filterDateTo) return false;
      }

      return true;
    });
  }, [
    citas,
    searchTerm,
    filterAsistente,
    filterDistrito,
    filterTipoPropiedad,
    filterOperacion,
    filterEstadoCita,
    filterEstadoCierre,
    filterDateField,
    filterDateFrom,
    filterDateTo,
  ]);

  const isReprogramadaAlert = (cita: Cita) => {
    if (cita.estadoCita !== EstadoCita.REPROGRAMAR) return false;
    const todayStr = getLocalDateString();
    return !cita.fechaNuevaLlamada || cita.fechaNuevaLlamada <= todayStr;
  };

  const sortedCitas = useMemo(() => {
    return [...filteredCitas].sort((a, b) => {
      if (sortBy === 'urgente') {
        const alertA = isReprogramadaAlert(a) ? 1 : 0;
        const alertB = isReprogramadaAlert(b) ? 1 : 0;
        if (alertA !== alertB) return alertB - alertA;
      }
      if (sortBy === 'fechaCita') {
        const da = a.fechaCita || '0000-00-00';
        const db = b.fechaCita || '0000-00-00';
        if (da !== db) return db.localeCompare(da);
      }
      if (sortBy === 'propietario') {
        return (a.clienteNombre || 'zzz').localeCompare(b.clienteNombre || 'zzz');
      }
      const dateA = a.fechaLlamada || '';
      const dateB = b.fechaLlamada || '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return b.id.localeCompare(a.id);
    });
  }, [filteredCitas, sortBy]);

  // Paginación segura
  const totalPages = Math.max(1, Math.ceil(sortedCitas.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCitas = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedCitas.slice(start, start + pageSize);
  }, [sortedCitas, safePage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    filterAsistente,
    filterDistrito,
    filterTipoPropiedad,
    filterOperacion,
    filterEstadoCita,
    filterEstadoCierre,
    filterDateField,
    filterDateFrom,
    filterDateTo,
    pageSize,
  ]);

  // Papelera filtrada
  const filteredDeletedCitas = useMemo(() => {
    const q = papeleraSearch.trim().toLowerCase();
    return [...deletedCitas]
      .sort((a, b) => (b.eliminadoEn || '').localeCompare(a.eliminadoEn || ''))
      .filter((c) => {
        if (!q) return true;
        return (
          (c.clienteNombre || '').toLowerCase().includes(q) ||
          (c.clienteCelular || '').toLowerCase().includes(q) ||
          (c.distritoPropiedad || '').toLowerCase().includes(q) ||
          (c.asistenteNombre || '').toLowerCase().includes(q) ||
          (c.motivoEliminacion || '').toLowerCase().includes(q)
        );
      });
  }, [deletedCitas, papeleraSearch]);

  const summaryBonos = useMemo(() => {
    let generadosPendientes = 0;
    let generadosLiquidados = 0;
    let estimados = 0;

    filteredCitas.forEach((c) => {
      if (c.modalidadOrigen === 'COMISION_CIERRE') return;
      const monto = Number(c.montoBono || 0);
      if (c.estadoCierre === EstadoCierre.CERRADO) {
        generadosPendientes += monto;
      } else if (c.estadoCierre === EstadoCierre.LIQUIDADO) {
        generadosLiquidados += monto;
      } else if (
        c.estadoCierre !== EstadoCierre.DESCARTADO &&
        c.estadoCita !== EstadoCita.CANCELADA
      ) {
        estimados += monto;
      }
    });

    return {
      generadosPendientes,
      generadosLiquidados,
      generadosTotal: generadosPendientes + generadosLiquidados,
      estimados,
    };
  }, [filteredCitas]);

  const editingInactiveAsistente =
    editingId && asistenteId && !activeAsistentes.some((a) => a.id === asistenteId)
      ? asistentes.find((a) => a.id === asistenteId)
      : null;

  const editingOriginalCita = editingId ? citas.find((c) => c.id === editingId) : undefined;

  // Controles de configuración de columnas
  const toggleColumnVisibility = (id: ColumnId) => {
    setColumnsConfig((prev) =>
      prev.map((col) => (col.id === id ? { ...col, visible: !col.visible } : col))
    );
  };

  const moveColumn = (id: ColumnId, dir: -1 | 1) => {
    setColumnsConfig((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const cycleColumnWidth = (id: ColumnId, width: ColumnWidthPreset) => {
    setColumnsConfig((prev) =>
      prev.map((col) => (col.id === id ? { ...col, width } : col))
    );
  };

  const handleExportExcel = async (mode: 'filtrados' | 'todos') => {
    setExportMenuOpen(false);
    const dataset = mode === 'filtrados' ? sortedCitas : citas.filter((c) => !c.eliminado);
    const scopeParts: string[] = [];
    if (mode === 'todos') {
      scopeParts.push('Todos los registros autorizados');
    } else {
      if (filterAsistente !== 'TODOS') {
        const asName = asistentes.find((a) => a.id === filterAsistente)?.nombreCompleto || filterAsistente;
        scopeParts.push(`Asistente: ${asName}`);
      }
      if (filterDistrito !== 'TODOS') scopeParts.push(`Distrito: ${filterDistrito}`);
      if (filterOperacion !== 'TODOS') scopeParts.push(`Operación: ${filterOperacion}`);
      if (filterEstadoCita !== 'TODOS') scopeParts.push(`Cita: ${getEstadoCitaLabel(filterEstadoCita)}`);
      if (filterEstadoCierre !== 'TODOS') scopeParts.push(`Captación: ${getEstadoCaptacionLabel(filterEstadoCierre)}`);
      if (filterDateFrom || filterDateTo) {
        scopeParts.push(`Fecha (${filterDateField}): ${filterDateFrom || '...'} a ${filterDateTo || '...'}`);
      }
      if (scopeParts.length === 0) scopeParts.push('Vista actual');
    }

    await exportProspectosToExcel(dataset, {
      scopeLabel: scopeParts.join(' · '),
      includeFinancials: isAdmin,
      userLabel: currentUserName,
      empresa: config.nombreEmpresa,
      ruc: config.rucEmpresa,
    });
  };

  const renderCell = (cita: Cita, col: ColumnPref) => {
    const alertActive = isReprogramadaAlert(cita);
    const isGenerated =
      cita.estadoCierre === EstadoCierre.CERRADO || cita.estadoCierre === EstadoCierre.LIQUIDADO;
    const isDiscarded =
      cita.estadoCierre === EstadoCierre.DESCARTADO || cita.estadoCita === EstadoCita.CANCELADA;
    const rowModalidad: ModalidadColaborador =
      cita.modalidadOrigen ||
      getEffectiveModalidad(asistentes.find((a) => a.id === cita.asistenteId));
    const isCommercialRow = rowModalidad === 'COMISION_CIERRE';
    const motivo = getEffectiveMotivoCancelacion(cita);
    const obs = cita.notas && cita.notas.trim() !== motivo ? cita.notas.trim() : '';

    switch (col.id) {
      case 'asistente':
        return (
          <div>
            <span className="font-bold text-white text-xs block truncate" title={cita.asistenteNombre}>
              {cita.asistenteNombre}
            </span>
            {isAdmin && (
              <span
                className={`inline-flex mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                  isCommercialRow
                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/35'
                    : 'bg-sky-950/40 text-sky-300 border-sky-500/30'
                }`}
              >
                {getModalidadShortLabel(rowModalidad)}
              </span>
            )}
          </div>
        );
      case 'fechaRegistro':
        return (
          <div className="tabular-nums text-xs">
            <span className="text-slate-200 font-bold block">
              {formatToDDMMYYYY(cita.fechaLlamada)}
            </span>
            {cita.horaLlamada && <span className="text-slate-400 text-[11px]">{cita.horaLlamada}</span>}
          </div>
        );
      case 'propietario':
        return (
          <div>
            <span
              className={`text-xs block truncate ${
                cita.clienteNombre ? 'font-bold text-white' : 'text-slate-500 italic'
              }`}
              title={cita.clienteNombre || 'Sin nombre'}
            >
              {cita.clienteNombre || 'Sin nombre'}
            </span>
            {alertActive && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] font-bold rounded border border-amber-500/40 mt-0.5">
                <Phone className="w-2.5 h-2.5" />
                Llamar hoy
              </span>
            )}
          </div>
        );
      case 'telefono':
        return <span className="text-xs text-slate-200 tabular-nums font-mono">{cita.clienteCelular}</span>;
      case 'distrito':
        return cita.distritoPropiedad ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-950/50 text-emerald-300 text-xs font-bold rounded border border-emerald-500/30 truncate max-w-full">
            <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate">{cita.distritoPropiedad}</span>
          </span>
        ) : (
          <span className="text-xs text-slate-500 italic">Sin distrito</span>
        );
      case 'direccion':
        return (
          <div className="min-w-0">
            <span
              className={`text-xs block truncate ${
                cita.direccionPropiedad ? 'text-slate-200' : 'text-slate-500 italic'
              }`}
              title={cita.direccionPropiedad || 'Sin dirección'}
            >
              {cita.direccionPropiedad || 'Sin dirección'}
            </span>
            {getSafeHttpUrl(cita.enlaceAnuncio) && (
              <a
                href={getSafeHttpUrl(cita.enlaceAnuncio)!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 mt-0.5"
              >
                <Link2 className="w-3 h-3" />
                Ver anuncio
              </a>
            )}
          </div>
        );
      case 'inmueble':
        return (
          <div className="text-xs">
            <span className="text-slate-200 block truncate">{cita.tipoPropiedad || '--'}</span>
            {cita.codigoInmueble && (
              <span className="text-[11px] text-sky-300 font-mono">{cita.codigoInmueble}</span>
            )}
          </div>
        );
      case 'operacion':
        return (
          <span
            className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold border ${
              cita.tipoOperacion === TipoOperacionCita.VENTA
                ? 'bg-blue-500/15 text-blue-300 border-blue-500/35'
                : 'bg-purple-500/15 text-purple-300 border-purple-500/35'
            }`}
          >
            {cita.tipoOperacion}
          </span>
        );
      case 'citaProgramada':
        return (
          <div className="tabular-nums text-xs">
            {cita.fechaCita ? (
              <>
                <span className="text-white font-bold block">{formatToDDMMYYYY(cita.fechaCita)}</span>
                {cita.horaCita && <span className="text-slate-400 text-[11px]">{cita.horaCita}</span>}
              </>
            ) : (
              <span className="text-slate-500 italic">Sin programar</span>
            )}
          </div>
        );
      case 'seguimiento':
        return cita.estadoCita === EstadoCita.REPROGRAMAR && cita.fechaNuevaLlamada ? (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold tabular-nums border ${
              alertActive
                ? 'bg-amber-900/80 text-amber-200 border-amber-400'
                : 'bg-amber-950/60 text-amber-300 border-amber-500/35'
            }`}
          >
            {formatToDDMMYYYY(cita.fechaNuevaLlamada)}
          </span>
        ) : (
          <span className="text-xs text-slate-500">—</span>
        );
      case 'contacto':
        return (
          <div className="text-xs tabular-nums">
            <span className="text-slate-200 block">
              {typeof cita.intentosContacto === 'number' ? `${cita.intentosContacto} intento(s)` : 'Sin dato'}
            </span>
            {cita.contactoEfectivo === true && (
              <span className="text-[11px] text-emerald-400 font-bold">Efectivo</span>
            )}
          </div>
        );
      case 'estadoCita':
        return canEdit && (isAdmin || cita.estadoCierre !== EstadoCierre.LIQUIDADO) ? (
          <select
            aria-label={`Estado para la cita de ${cita.clienteNombre || cita.clienteCelular}`}
            value={cita.estadoCita}
            disabled={inlineSavingId === cita.id}
            onChange={(e) => handleInlineEstadoCitaChange(cita, e.target.value as EstadoCita)}
            className={`text-xs rounded px-2 py-1 cursor-pointer focus:outline-none bg-[#0B1120] border transition-colors max-w-full ${getEstadoCitaBadge(
              cita.estadoCita
            )}`}
          >
            {ESTADO_CITA_OPCIONES.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#0B1120] text-white">
                {opt.shortLabel}
              </option>
            ))}
          </select>
        ) : (
          <span
            className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${getEstadoCitaBadge(
              cita.estadoCita
            )}`}
          >
            {getEstadoCitaLabel(cita.estadoCita)}
          </span>
        );
      case 'estadoCaptacion': {
        const isLiquidado = cita.estadoCierre === EstadoCierre.LIQUIDADO;
        const canInlineCap = canEditCierre && (isAdmin || !isLiquidado);
        return canInlineCap ? (
          <div className="space-y-1">
            <select
              aria-label={`Estado de captación de ${cita.clienteNombre || cita.clienteCelular}`}
              value={isLiquidado ? EstadoCierre.CERRADO : cita.estadoCierre}
              disabled={inlineSavingId === cita.id}
              onChange={(e) =>
                handleInlineEstadoCaptacionChange(cita, e.target.value as EstadoCierre)
              }
              className={`text-xs rounded px-2 py-1 cursor-pointer focus:outline-none bg-[#0B1120] border transition-colors max-w-full ${getEstadoCaptacionBadge(
                cita.estadoCierre
              )}`}
            >
              {ESTADO_CAPTACION_OPCIONES.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#0B1120] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
            {isLiquidado && (
              <span className="block text-[10px] text-blue-300 font-bold">
                Liquidado en planilla
              </span>
            )}
          </div>
        ) : (
          <span
            className={`inline-flex px-2 py-0.5 rounded text-xs ${getEstadoCaptacionBadge(
              cita.estadoCierre
            )}`}
          >
            {getEstadoCaptacionLabel(cita.estadoCierre)}
          </span>
        );
      }
      case 'fechaCierre':
        return cita.fechaCierre ? (
          <span className="text-xs text-emerald-300 font-bold tabular-nums">
            {formatToDDMMYYYY(cita.fechaCierre)}
          </span>
        ) : (
          <span className="text-xs text-slate-500">—</span>
        );
      case 'motivoCancelacion':
        return motivo ? (
          <span
            className="inline-flex items-center px-2 py-0.5 rounded bg-[#0B1120] text-slate-200 text-xs border border-[#2A3B5C] truncate max-w-full"
            title={motivo}
          >
            {motivo}
          </span>
        ) : (
          <span className="text-xs text-slate-500">—</span>
        );
      case 'observaciones':
        return obs ? (
          <span className="text-xs text-slate-300 block truncate" title={obs}>
            {obs}
          </span>
        ) : (
          <span className="text-xs text-slate-500">—</span>
        );
      case 'bono':
        if (isCommercialRow) {
          return (
            <span className="inline-flex px-2 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
              Comisión
            </span>
          );
        }
        return (
          <div className="tabular-nums">
            <span
              className={`text-xs font-bold block ${
                isGenerated
                  ? 'text-emerald-400'
                  : isDiscarded
                  ? 'text-slate-500 line-through'
                  : 'text-sky-300'
              }`}
            >
              {formatPEN(cita.montoBono)}
            </span>
            <span className="text-[10px] text-slate-400">
              {isGenerated ? 'Generado' : isDiscarded ? 'No aplica' : 'Estimado'}
            </span>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5" id="citas_manager_root">
      {/* Alertas de operación */}
      {errorMsg && (
        <div
          className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start justify-between gap-3 text-rose-200 animate-fade-in"
          id="error_alert"
          role="alert"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
            <div className="text-sm font-bold">{errorMsg}</div>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div
          className="p-4 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex items-start gap-2.5 text-emerald-200 animate-fade-in"
          id="success_alert"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 mt-0.5" />
          <div className="text-sm font-bold">{successMsg}</div>
        </div>
      )}

      {activeTab === 'registrar' ? (
        /* FORMULARIO REORGANIZADO EN 5 BLOQUES LÓGICOS */
        <div className="max-w-4xl mx-auto w-full space-y-6">
          <div
            className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-xl overflow-hidden"
            id="cita_form_container"
          >
            <div className="px-6 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-sky-400" />
                  {editingId ? 'Editar registro de prospecto' : 'Nuevo registro'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Complete los bloques en orden. Se admiten múltiples inmuebles de un mismo propietario diferenciando dirección o distrito.
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
              {activeAsistentes.length === 0 && (
                <div className="p-4 bg-amber-950/30 border border-amber-500/40 rounded-xl flex items-start gap-3 text-amber-200">
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm space-y-1">
                    <p className="font-bold">No hay colaboradores activos disponibles</p>
                    <p className="text-amber-200/80">
                      {isAdmin
                        ? 'Registre o reactive al menos un colaborador en Recursos Humanos antes de guardar.'
                        : 'Solicite al administrador que active su ficha de colaborador en Recursos Humanos.'}
                    </p>
                  </div>
                </div>
              )}

              {/* BLOQUE 1: Datos del propietario y contacto */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <User className="w-4 h-4 text-sky-400" />
                    1. Datos del propietario y contacto
                  </h3>
                  <span className="text-xs text-slate-400">Responsable y propietario</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_asistente" className="text-xs font-bold text-slate-300">
                        Colaborador asignado
                      </label>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <select
                      id="select_asistente"
                      value={asistenteId}
                      onChange={(e) => setAsistenteId(e.target.value)}
                      disabled={!isAdmin && Boolean(currentAsistenteId)}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-75 disabled:cursor-not-allowed"
                    >
                      <option value="">Seleccione un colaborador...</option>
                      {activeAsistentes.map((as) => (
                        <option key={as.id} value={as.id}>
                          {as.nombreCompleto} ({getModalidadShortLabel(getEffectiveModalidad(as))})
                        </option>
                      ))}
                      {editingInactiveAsistente && (
                        <option value={editingInactiveAsistente.id}>
                          {editingInactiveAsistente.nombreCompleto} (Inactivo)
                        </option>
                      )}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_cliente_celular" className="text-xs font-bold text-slate-300">
                        Celular de contacto
                      </label>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                        <Phone className="w-4 h-4" />
                      </span>
                      <input
                        type="tel"
                        id="input_cliente_celular"
                        placeholder="Ej. 999888777"
                        value={clienteCelular}
                        onChange={(e) => setClienteCelular(e.target.value)}
                        className={`block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border rounded-lg focus:outline-none text-white tabular-nums transition-colors ${
                          isBlockedByCrossAssistant || duplicateAnalysis.kind === 'EXACT_DUPLICATE'
                            ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-950/20'
                            : duplicateAnalysis.kind !== 'NONE'
                            ? 'border-amber-500/70 bg-amber-950/15'
                            : 'border-[#2A3B5C] focus:border-sky-400'
                        }`}
                      />
                    </div>
                    {globalPhoneCheck.checking && (
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Verificando coincidencia en el sistema...
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_cliente_nombre" className="text-xs font-bold text-slate-300">
                        Nombre del propietario
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        id="input_cliente_nombre"
                        placeholder="Ej. María Torres"
                        value={clienteNombre}
                        onChange={(e) => setClienteNombre(capitalizeWords(e.target.value))}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white capitalize"
                      />
                    </div>
                  </div>
                </div>

                {/* Alertas de duplicados y multi-inmueble (Sección 7) */}
                {isBlockedByCrossAssistant && (
                  <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Teléfono ya asignado a otro colaborador</p>
                      <p className="text-rose-200/80 mt-0.5">
                        Este número ya figura en el sistema bajo gestión de otro asistente. Solicite revisión del administrador para evitar duplicidad de gestiones.
                      </p>
                    </div>
                  </div>
                )}

                {duplicateAnalysis.kind !== 'NONE' && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                      duplicateAnalysis.kind === 'EXACT_DUPLICATE'
                        ? 'bg-rose-950/35 border-rose-500/45 text-rose-100'
                        : 'bg-amber-950/35 border-amber-500/45 text-amber-100'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          duplicateAnalysis.kind === 'EXACT_DUPLICATE'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                      />
                      <div className="space-y-1">
                        <p className="font-bold">
                          {duplicateAnalysis.kind === 'EXACT_DUPLICATE'
                            ? 'Posible registro duplicado (mismo propietario e inmueble)'
                            : duplicateAnalysis.kind === 'SAME_OWNER_OTHER_PROPERTY'
                            ? 'Propietario existente con otro inmueble'
                            : 'Coincidencia parcial detectada'}
                        </p>
                        <p className="opacity-90">{duplicateAnalysis.summary}</p>
                      </div>
                    </div>

                    <div className="bg-[#0B1120]/80 border border-[#1E2D4A] rounded-lg p-2.5 space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-300">
                        Registro(s) coincidente(s) en su alcance:
                      </p>
                      {duplicateAnalysis.matches.slice(0, 3).map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-[#1E2D4A] pt-1.5 first:border-t-0 first:pt-0"
                        >
                          <span>
                            <strong className="text-white">{m.clienteNombre || 'Sin nombre'}</strong> ·{' '}
                            {m.clienteCelular} · {m.distritoPropiedad || 'Sin distrito'}{' '}
                            {m.direccionPropiedad ? `(${m.direccionPropiedad})` : '(Sin dirección)'} ·{' '}
                            <span className="text-sky-300">{m.asistenteNombre}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setViewingCita(m);
                              setViewModalTab('detalle');
                            }}
                            className="text-sky-400 hover:underline font-bold cursor-pointer"
                          >
                            Ver existente
                          </button>
                        </div>
                      ))}
                    </div>

                    {duplicateAnalysis.kind === 'EXACT_DUPLICATE' ? (
                      isAdmin ? (
                        <div className="space-y-2 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer font-bold text-rose-200">
                            <input
                              type="checkbox"
                              checked={adminDuplicateOverride}
                              onChange={(e) => setAdminDuplicateOverride(e.target.checked)}
                              className="rounded accent-rose-500"
                            />
                            Autorizar registro excepcionalmente como Administrador
                          </label>
                          {adminDuplicateOverride && (
                            <input
                              type="text"
                              placeholder="Indique el motivo de la autorización (obligatorio)..."
                              value={adminOverrideMotivo}
                              onChange={(e) => setAdminOverrideMotivo(e.target.value)}
                              className="w-full px-3 py-2 text-xs bg-[#0B1120] border border-rose-500/40 rounded-lg text-white focus:outline-none focus:border-rose-400"
                            />
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-rose-300">
                          Para registrar una segunda propiedad del mismo propietario, especifique una dirección o distrito diferente en el Bloque 2.
                        </p>
                      )
                    ) : (
                      <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-200 pt-1">
                        <input
                          type="checkbox"
                          checked={confirmDifferentProperty}
                          onChange={(e) => setConfirmDifferentProperty(e.target.checked)}
                          className="rounded accent-amber-500"
                        />
                        Confirmo que corresponde a un inmueble distinto y deseo guardar este registro
                      </label>
                    )}
                  </div>
                )}
              </section>

              {/* BLOQUE 2: Datos del inmueble */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-400" />
                    2. Datos del inmueble
                  </h3>
                  <span className="text-xs text-slate-400">Ubicación, tipo y referencia</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_distrito" className="text-xs font-bold text-slate-300">
                        Distrito del inmueble
                      </label>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <div className="relative" id="distrito_autocomplete_wrapper">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                        <MapPin className="w-4 h-4 text-emerald-400" />
                      </span>
                      <input
                        type="text"
                        id="input_distrito"
                        placeholder="Ej. Miraflores, Surco..."
                        value={distritoPropiedad}
                        onChange={(e) => {
                          setDistritoPropiedad(capitalizeWords(e.target.value));
                          setShowDistritos(true);
                        }}
                        onFocus={() => setShowDistritos(true)}
                        onBlur={() => setTimeout(() => setShowDistritos(false), 200)}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white capitalize"
                      />
                      {showDistritos && distritoPropiedad.trim() && (
                        <div className="absolute z-30 w-full bg-[#0B1120] border border-[#2A3B5C] rounded-lg shadow-xl max-h-48 overflow-y-auto mt-1 divide-y divide-[#1E2D4A]">
                          {DISTRITOS_LIMA_CALLAO_PROVINCIAS.filter((d) =>
                            d.toLowerCase().includes(distritoPropiedad.toLowerCase())
                          ).length > 0 ? (
                            DISTRITOS_LIMA_CALLAO_PROVINCIAS.filter((d) =>
                              d.toLowerCase().includes(distritoPropiedad.toLowerCase())
                            )
                              .slice(0, 8)
                              .map((dist) => (
                                <button
                                  key={dist}
                                  type="button"
                                  onMouseDown={() => {
                                    setDistritoPropiedad(dist);
                                    setShowDistritos(false);
                                  }}
                                  className="w-full text-left px-3 py-2 text-sm hover:bg-[#1E2D4A] text-slate-200 cursor-pointer"
                                >
                                  {dist}
                                </button>
                              ))
                          ) : (
                            <div className="px-3 py-2 text-xs text-slate-400">
                              Sin coincidencias en catálogo (puede escribirlo manualmente)
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_tipo_propiedad" className="text-xs font-bold text-slate-300">
                        Tipo de inmueble
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <select
                      id="select_tipo_propiedad"
                      value={tipoPropiedad}
                      onChange={(e) => setTipoPropiedad(e.target.value)}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    >
                      <option value="">Por definir (Departamento)</option>
                      <option value="Departamento">Departamento</option>
                      <option value="Casa">Casa</option>
                      <option value="Local Comercial">Local Comercial</option>
                      <option value="Terreno">Terreno</option>
                      <option value="Oficina">Oficina</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_direccion" className="text-xs font-bold text-slate-300">
                        Dirección o referencia
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                        <MapPin className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        id="input_direccion"
                        placeholder="Ej. Av. Manuel Olguín 325, Dpto. 402"
                        value={direccionPropiedad}
                        onChange={(e) => setDireccionPropiedad(capitalizeWords(e.target.value))}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white capitalize"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-slate-300">Tipo de operación</span>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <div className="flex bg-[#111A2E] p-1 rounded-lg border border-[#2A3B5C]">
                      <button
                        type="button"
                        onClick={() => handleOperationTypeChange(TipoOperacionCita.VENTA)}
                        className={`flex-1 py-2 text-sm font-bold rounded-md cursor-pointer transition-colors ${
                          tipoOperacion === TipoOperacionCita.VENTA
                            ? 'bg-[#004CE6] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Venta
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOperationTypeChange(TipoOperacionCita.ALQUILER)}
                        className={`flex-1 py-2 text-sm font-bold rounded-md cursor-pointer transition-colors ${
                          tipoOperacion === TipoOperacionCita.ALQUILER
                            ? 'bg-[#004CE6] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Alquiler
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_codigo_inmueble" className="text-xs font-bold text-slate-300">
                        Código o referencia de inmueble
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                        <Hash className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        id="input_codigo_inmueble"
                        placeholder="Ej. RMX-2026-014"
                        value={codigoInmueble}
                        onChange={(e) => setCodigoInmueble(e.target.value)}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_enlace_anuncio" className="text-xs font-bold text-slate-300">
                        Enlace del anuncio (portal / aviso)
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                        <Link2 className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        id="input_enlace_anuncio"
                        placeholder="https://urbania.pe/... o enlace de referencia"
                        value={enlaceAnuncio}
                        onChange={(e) => setEnlaceAnuncio(e.target.value)}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* BLOQUE 3: Información de prospección y cita */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-sky-400" />
                    3. Información de prospección y cita
                  </h3>
                  <span className="text-xs text-slate-400">Gestión de contacto y agenda</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_fecha_llamada" className="text-xs font-bold text-slate-300">
                        Fecha de registro
                      </label>
                      <FieldTag kind="automatico" />
                    </div>
                    <input
                      type="date"
                      id="input_fecha_llamada"
                      value={fechaLlamada}
                      disabled
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E]/60 border border-[#1E2D4A] rounded-lg text-slate-400 cursor-not-allowed tabular-nums"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_hora_llamada" className="text-xs font-bold text-slate-300">
                        Hora de registro
                      </label>
                      <FieldTag kind="automatico" />
                    </div>
                    <input
                      type="time"
                      id="input_hora_llamada"
                      value={horaLlamada}
                      disabled
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E]/60 border border-[#1E2D4A] rounded-lg text-slate-400 cursor-not-allowed tabular-nums"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_intentos_contacto" className="text-xs font-bold text-slate-300">
                        Intentos de contacto
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <input
                      type="number"
                      id="input_intentos_contacto"
                      min={0}
                      max={99}
                      value={intentosContacto}
                      onChange={(e) => setIntentosContacto(Math.max(0, Number(e.target.value) || 0))}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col justify-end">
                    <label className="flex items-center gap-2.5 p-2.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg cursor-pointer text-xs font-bold text-slate-200 hover:border-sky-500/50">
                      <input
                        type="checkbox"
                        checked={contactoEfectivo}
                        onChange={(e) => setContactoEfectivo(e.target.checked)}
                        className="rounded accent-emerald-500 w-4 h-4"
                      />
                      Contacto efectivo logrado
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_estado_cita" className="text-xs font-bold text-slate-300">
                        Estado para la cita
                      </label>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <select
                      id="select_estado_cita"
                      value={estadoCita}
                      onChange={(e) => {
                        const val = e.target.value as EstadoCita;
                        setEstadoCita(val);
                        if (val === EstadoCita.REPROGRAMAR) {
                          const todayStr = getLocalDateString();
                          if (!fechaNuevaLlamada || fechaNuevaLlamada < todayStr) {
                            setFechaNuevaLlamada(todayStr);
                          }
                        }
                      }}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    >
                      {ESTADO_CITA_OPCIONES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {estadoCita === EstadoCita.REPROGRAMAR && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="input_fecha_nueva_llamada"
                          className="text-xs font-bold text-amber-300 flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5 text-amber-400" />
                          Fecha próxima llamada
                        </label>
                        <FieldTag kind="obligatorio" />
                      </div>
                      <input
                        type="date"
                        id="input_fecha_nueva_llamada"
                        value={fechaNuevaLlamada}
                        onChange={(e) => setFechaNuevaLlamada(e.target.value)}
                        className="block w-full py-2.5 px-3 text-sm bg-amber-950/30 border border-amber-500/40 rounded-lg focus:outline-none focus:border-amber-400 text-amber-200 font-bold tabular-nums"
                      />
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_fecha_cita" className="text-xs font-bold text-slate-300">
                        Fecha de cita (visita)
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <input
                      type="date"
                      id="input_fecha_cita"
                      value={fechaCita}
                      onChange={(e) => setFechaCita(e.target.value)}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white tabular-nums"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_hora_cita" className="text-xs font-bold text-slate-300">
                        Hora de cita
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <input
                      type="text"
                      id="input_hora_cita"
                      list="hora_cita_sugerencias"
                      value={horaCita}
                      onChange={(e) => {
                        setHoraCita(e.target.value);
                        if (horaCitaError) setHoraCitaError('');
                      }}
                      onBlur={() => {
                        const res = normalizeHoraCitaInput(horaCita);
                        if (res.valid) {
                          setHoraCita(res.normalized);
                          setHoraCitaError('');
                        } else {
                          setHoraCitaError('Formato no válido. Ej.: 10:30, 15:00 o 3:30 pm');
                        }
                      }}
                      placeholder="Ej. 10:30, 15:00 o 3:30 pm"
                      maxLength={12}
                      autoComplete="off"
                      className={`block w-full py-2.5 px-3 text-sm bg-[#111A2E] border rounded-lg focus:outline-none text-white tabular-nums ${
                        horaCitaError
                          ? 'border-rose-500/70 focus:border-rose-400'
                          : 'border-[#2A3B5C] focus:border-sky-400'
                      }`}
                    />
                    <datalist id="hora_cita_sugerencias">
                      {HORAS_CITA_SUGERIDAS.map((slot) => (
                        <option key={slot} value={slot} />
                      ))}
                    </datalist>
                    {horaCitaError && <p className="mt-1 text-xs text-rose-400">{horaCitaError}</p>}
                  </div>
                </div>
              </section>

              {/* BLOQUE 4: Estado de captación */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-sky-400" />
                    4. Estado de captación
                  </h3>
                  <span className="text-xs text-slate-400">
                    Independiente del estado para la cita · Permite avanzar o retroceder
                  </span>
                </div>

                {isCommercialForm && (
                  <div className="p-3 bg-emerald-950/30 border border-emerald-500/30 rounded-lg text-xs text-emerald-200 flex items-start gap-2">
                    <Briefcase className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Modalidad <strong>Comisión sobre cierre</strong>: no genera bono fijo ni ingresa a planilla mensual; las operaciones cerradas se liquidan en el módulo <em>Operaciones</em>.
                    </p>
                  </div>
                )}

                {editingOriginalCita?.estadoCierre === EstadoCierre.LIQUIDADO && (
                  <div className="p-3 bg-blue-950/40 border border-blue-500/35 rounded-lg text-xs text-blue-200 flex items-start gap-2">
                    <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <p>
                      Este registro tiene un bono ya liquidado en planilla. Si modifica su estado de captación, la liquidación histórica pagada se conservará intacta y se notificará para revisión administrativa.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className={isCommercialForm || !isAdmin ? 'sm:col-span-2' : ''}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_estado_cierre" className="text-xs font-bold text-slate-300">
                        Estado de captación
                      </label>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <select
                      id="select_estado_cierre"
                      value={
                        estadoCierre === EstadoCierre.LIQUIDADO
                          ? EstadoCierre.CERRADO
                          : estadoCierre
                      }
                      onChange={(e) => setEstadoCierre(e.target.value as EstadoCierre)}
                      disabled={
                        !canEditCierre ||
                        (!isAdmin && editingOriginalCita?.estadoCierre === EstadoCierre.LIQUIDADO)
                      }
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {ESTADO_CAPTACION_OPCIONES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {!canEditCierre && (
                      <p className="text-xs text-slate-400 mt-1">
                        La edición del estado de captación requiere autorización del administrador.
                      </p>
                    )}
                  </div>

                  {isAdmin && !isCommercialForm && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="input_monto_bono" className="text-xs font-bold text-slate-300">
                          Bono por cierre (S/)
                        </label>
                        <FieldTag kind="automatico" />
                      </div>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400 text-sm font-bold">
                          S/
                        </span>
                        <input
                          type="number"
                          id="input_monto_bono"
                          value={montoBono}
                          disabled
                          className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E]/60 border border-[#1E2D4A] rounded-lg text-slate-300 font-bold cursor-not-allowed tabular-nums"
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Asignado según tipo de operación y configuración vigente.
                      </p>
                    </div>
                  )}

                  {!isCommercialForm &&
                    (estadoCierre === EstadoCierre.CERRADO ||
                      estadoCierre === EstadoCierre.LIQUIDADO) && (
                      <div className="sm:col-span-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="input_fecha_cierre" className="text-xs font-bold text-slate-300">
                            Fecha de cierre
                          </label>
                          <FieldTag kind="obligatorio" />
                        </div>
                        <input
                          type="date"
                          id="input_fecha_cierre"
                          value={fechaCierre}
                          onChange={(e) => setFechaCierre(e.target.value)}
                          disabled={!canEditCierre}
                          className="block w-full sm:max-w-xs py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
                        />
                      </div>
                    )}
                </div>
              </section>

              {/* BLOQUE 5: Motivo de cancelación (condicional) y Observaciones */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-sky-400" />
                    5. Motivo de cancelación y observaciones
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <label htmlFor="select_motivo_cancelacion" className="text-xs font-bold text-slate-300">
                        Motivo de cancelación
                      </label>
                      <FieldTag kind="condicional" />
                    </div>
                    <select
                      id="select_motivo_cancelacion"
                      value={motivoCancelacion}
                      onChange={(e) => setMotivoCancelacion(e.target.value)}
                      disabled={!isMotivoCancelacionEnabled}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="">
                        {isMotivoCancelacionEnabled
                          ? 'Seleccione motivo de cancelación...'
                          : 'Disponible solo en «Cancelada: Descartado»'}
                      </option>
                      {MOTIVOS_CANCELACION_OPCIONES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                      {motivoCancelacion &&
                        !MOTIVOS_CANCELACION_OPCIONES.includes(
                          motivoCancelacion as (typeof MOTIVOS_CANCELACION_OPCIONES)[number]
                        ) && <option value={motivoCancelacion}>{motivoCancelacion}</option>}
                    </select>
                    {!isMotivoCancelacionEnabled && motivoCancelacion && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Valor histórico conservado: «{motivoCancelacion}» (no se eliminará al guardar).
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input_observaciones" className="text-xs font-bold text-slate-300">
                        Observaciones
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <textarea
                      id="input_observaciones"
                      rows={2}
                      placeholder="Notas adicionales del propietario, horario preferido, características del inmueble..."
                      value={notas}
                      onChange={(e) => setNotas(e.target.value)}
                      className="block w-full py-2 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white resize-none"
                    />
                  </div>
                </div>
              </section>

              <div className="flex items-center justify-end gap-3 pt-1">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-4 py-2.5 bg-[#16223B] hover:bg-[#1E2D4A] text-slate-200 rounded-lg font-bold text-sm border border-[#2A3B5C] cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={
                    isSaving ||
                    isBlockedByCrossAssistant ||
                    isBlockedByExactDuplicate ||
                    needsDifferentPropertyCheck ||
                    activeAsistentes.length === 0
                  }
                  className="flex-1 sm:flex-none sm:min-w-[210px] flex items-center justify-center gap-2 bg-[#004CE6] hover:bg-[#003EC2] text-white py-2.5 px-6 rounded-lg font-bold text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  id="submit_cita_btn"
                >
                  <PlusCircle className="w-4 h-4" />
                  {isSaving
                    ? 'Guardando...'
                    : editingId
                    ? 'Guardar cambios'
                    : 'Guardar registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* PESTAÑA REGISTROS (ACTIVOS + PAPELERA SOLO ADMIN) */
        <div className="w-full space-y-4">
          {/* Barra superior de vista Activos / Papelera + acciones de tabla */}
          <div className="bg-[#111A2E] p-4 sm:p-5 rounded-2xl border border-[#1E2D4A] space-y-4" id="filters_panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <Filter className="w-4 h-4 text-sky-400" />
                  Registros de prospección
                </h2>

                {isAdmin && (
                  <div className="flex items-center bg-[#0B1120] p-1 rounded-xl border border-[#1E2D4A] ml-1">
                    <button
                      type="button"
                      onClick={() => setRegistrosView('activos')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        registrosView === 'activos'
                          ? 'bg-[#004CE6] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Activos ({citas.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegistrosView('papelera')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                        registrosView === 'papelera'
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Papelera ({deletedCitas.length})
                    </button>
                  </div>
                )}
              </div>

              {registrosView === 'activos' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setColumnsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] text-slate-200 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    Columnas ({visibleColumns.length})
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setExportMenuOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Exportar Excel
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {exportMenuOpen && (
                      <div className="absolute right-0 mt-1.5 w-56 bg-[#0B1120] border border-[#2A3B5C] rounded-xl shadow-2xl z-30 py-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => handleExportExcel('filtrados')}
                          className="w-full text-left px-3.5 py-2 hover:bg-[#1E2D4A] text-slate-200 flex items-center justify-between cursor-pointer"
                        >
                          <span>Solo registros filtrados</span>
                          <span className="text-sky-400 font-bold tabular-nums">{sortedCitas.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel('todos')}
                          className="w-full text-left px-3.5 py-2 hover:bg-[#1E2D4A] text-slate-200 flex items-center justify-between cursor-pointer"
                        >
                          <span>Todos mis registros</span>
                          <span className="text-emerald-400 font-bold tabular-nums">{citas.length}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Limpiar filtros
                    </button>
                  )}
                </div>
              )}
            </div>

            {registrosView === 'activos' ? (
              <>
                {/* Fila principal de búsqueda y filtros */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-2.5">
                  <div className="relative lg:col-span-4">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                      <Search className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      placeholder="Buscar propietario, teléfono, dirección, distrito, código..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 pr-8 py-2 w-full text-xs sm:text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 placeholder-slate-400 text-white"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="lg:col-span-2">
                      <select
                        value={filterAsistente}
                        onChange={(e) => setFilterAsistente(e.target.value)}
                        aria-label="Filtrar por asistente"
                        className="py-2 px-2.5 w-full text-xs sm:text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                      >
                        <option value="TODOS">Todos los asistentes</option>
                        {asistentes.map((as) => (
                          <option key={as.id} value={as.id}>
                            {as.nombreCompleto}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={isAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}>
                    <select
                      value={filterEstadoCita}
                      onChange={(e) => setFilterEstadoCita(e.target.value)}
                      aria-label="Filtrar por estado para la cita"
                      className="py-2 px-2.5 w-full text-xs sm:text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    >
                      <option value="TODOS">Estado cita: Todos</option>
                      {ESTADO_CITA_OPCIONES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={isAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}>
                    <select
                      value={filterEstadoCierre}
                      onChange={(e) => setFilterEstadoCierre(e.target.value)}
                      aria-label="Filtrar por estado de captación"
                      className="py-2 px-2.5 w-full text-xs sm:text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                    >
                      <option value="TODOS">Captación: Todos</option>
                      {ESTADO_CAPTACION_OPCIONES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters((v) => !v)}
                      className="w-full py-2 px-3 text-xs font-bold bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] rounded-lg text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Más filtros</span>
                      {showAdvancedFilters ? (
                        <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Filtros avanzados colapsables (Distrito, Inmueble, Operación, Fechas, Orden) */}
                {showAdvancedFilters && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-3 border-t border-[#1E2D4A]">
                    <select
                      value={filterDistrito}
                      onChange={(e) => setFilterDistrito(e.target.value)}
                      aria-label="Filtrar por distrito"
                      className="py-2 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="TODOS">Distrito: Todos</option>
                      {distritosDisponibles.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterTipoPropiedad}
                      onChange={(e) => setFilterTipoPropiedad(e.target.value)}
                      aria-label="Filtrar por tipo de inmueble"
                      className="py-2 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="TODOS">Inmueble: Todos</option>
                      {tiposPropiedadDisponibles.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filterOperacion}
                      onChange={(e) => setFilterOperacion(e.target.value)}
                      aria-label="Filtrar por operación"
                      className="py-2 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="TODOS">Operación: Todas</option>
                      <option value={TipoOperacionCita.VENTA}>Venta</option>
                      <option value={TipoOperacionCita.ALQUILER}>Alquiler</option>
                    </select>

                    <select
                      value={filterDateField}
                      onChange={(e) =>
                        setFilterDateField(
                          e.target.value as 'registro' | 'cita' | 'seguimiento' | 'cierre'
                        )
                      }
                      aria-label="Campo de fecha a filtrar"
                      className="py-2 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="registro">Fecha de registro</option>
                      <option value="cita">Fecha de cita</option>
                      <option value="seguimiento">Fecha de seguimiento</option>
                      <option value="cierre">Fecha de cierre</option>
                    </select>

                    <input
                      type="date"
                      value={filterDateFrom}
                      onChange={(e) => setFilterDateFrom(e.target.value)}
                      title="Fecha desde"
                      className="py-2 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />

                    <input
                      type="date"
                      value={filterDateTo}
                      onChange={(e) => setFilterDateTo(e.target.value)}
                      title="Fecha hasta"
                      className="py-2 px-2.5 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white tabular-nums"
                    />
                  </div>
                )}

                {/* Resumen cuantitativo y ordenamiento */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E2D4A] text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-slate-300 tabular-nums">
                      Encontrados: <strong className="text-white">{sortedCitas.length}</strong> de{' '}
                      <strong className="text-slate-200">{citas.length}</strong>
                    </span>
                    {isAdmin && (
                      <>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 tabular-nums">
                          Bonos estimados:{' '}
                          <strong className="text-sky-300">{formatPEN(summaryBonos.estimados)}</strong>
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 tabular-nums">
                          Bonos generados:{' '}
                          <strong className="text-emerald-400">
                            {formatPEN(summaryBonos.generadosTotal)}
                          </strong>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Ordenar:</span>
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(
                          e.target.value as 'reciente' | 'urgente' | 'fechaCita' | 'propietario'
                        )
                      }
                      className="py-1 px-2 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                    >
                      <option value="urgente">Seguimientos urgentes primero</option>
                      <option value="reciente">Registro más reciente</option>
                      <option value="fechaCita">Fecha de cita</option>
                      <option value="propietario">Propietario (A–Z)</option>
                    </select>
                  </div>
                </div>
              </>
            ) : (
              /* Buscador de Papelera (solo Admin) */
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E2D4A]">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar en papelera por propietario, teléfono, distrito o motivo..."
                    value={papeleraSearch}
                    onChange={(e) => setPapeleraSearch(e.target.value)}
                    className="pl-9 pr-3 py-2 w-full text-xs sm:text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white"
                  />
                </div>
                <p className="text-xs text-slate-400">
                  Los registros en papelera no aparecen en estadísticas, calendario ni alertas, y no alteran liquidaciones pagadas.
                </p>
              </div>
            )}
          </div>

          {/* CONTENIDO: PAPELERA VS TABLA ACTIVA */}
          {registrosView === 'papelera' && isAdmin ? (
            <div className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-xl overflow-hidden">
              {filteredDeletedCitas.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Trash2 className="w-8 h-8 text-slate-500 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-200">La papelera está vacía</h3>
                  <p className="text-xs text-slate-400">
                    Los registros eliminados aparecerán aquí para recuperación o depuración definitiva.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-300 border-collapse">
                    <thead className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 font-bold">
                      <tr>
                        <th className="py-3 px-4">Propietario / Teléfono</th>
                        <th className="py-3 px-4">Inmueble / Distrito</th>
                        <th className="py-3 px-4">Asistente</th>
                        <th className="py-3 px-4">Estados</th>
                        <th className="py-3 px-4">Eliminado por / Fecha</th>
                        <th className="py-3 px-4">Motivo</th>
                        <th className="py-3 px-4 text-right sticky right-0 bg-[#0B1120]">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D4A]">
                      {filteredDeletedCitas.map((cita) => {
                        const lockedByPayroll = isCitaLinkedToPaidSettlement(cita);
                        return (
                          <tr key={cita.id} className="hover:bg-[#1E2D4A]/30">
                            <td className="py-3 px-4">
                              <span className="font-bold text-white block">
                                {cita.clienteNombre || 'Sin nombre'}
                              </span>
                              <span className="text-slate-400 tabular-nums">{cita.clienteCelular}</span>
                            </td>
                            <td className="py-3 px-4">
                              <span className="text-emerald-300 font-bold block">
                                {cita.distritoPropiedad || '--'}
                              </span>
                              <span className="text-slate-400 truncate block max-w-[200px]">
                                {cita.direccionPropiedad || cita.tipoPropiedad}
                              </span>
                            </td>
                            <td className="py-3 px-4">{cita.asistenteNombre}</td>
                            <td className="py-3 px-4 space-y-1">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${getEstadoCitaBadge(
                                  cita.estadoCita
                                )}`}
                              >
                                {getEstadoCitaLabel(cita.estadoCita)}
                              </span>
                              <span
                                className={`inline-flex ml-1 px-2 py-0.5 rounded text-[11px] ${getEstadoCaptacionBadge(
                                  cita.estadoCierre
                                )}`}
                              >
                                {getEstadoCaptacionLabel(cita.estadoCierre)}
                              </span>
                            </td>
                            <td className="py-3 px-4 tabular-nums">
                              <span className="text-slate-200 block">{cita.eliminadoPor || '--'}</span>
                              <span className="text-slate-400 text-[11px]">
                                {cita.eliminadoEn
                                  ? new Date(cita.eliminadoEn).toLocaleString('es-PE')
                                  : '--'}
                              </span>
                            </td>
                            <td className="py-3 px-4 max-w-[200px]">
                              <span className="text-slate-300">{cita.motivoEliminacion || '—'}</span>
                            </td>
                            <td className="py-3 px-4 text-right sticky right-0 bg-[#111A2E] border-l border-[#1E2D4A]">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingCita(cita);
                                    setViewModalTab('historial');
                                  }}
                                  className="px-2.5 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Ver
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAttemptRestore(cita)}
                                  className="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ArchiveRestore className="w-3.5 h-3.5" />
                                  Restaurar
                                </button>
                                <button
                                  type="button"
                                  disabled={lockedByPayroll}
                                  title={
                                    lockedByPayroll
                                      ? 'Bloqueado: vinculado a una liquidación pagada'
                                      : 'Eliminar definitivamente'
                                  }
                                  onClick={() => setHardDeleteTarget(cita)}
                                  className="px-2.5 py-1.5 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Definitivo
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            /* TABLA ACTIVA PROFESIONAL CON CABECERA Y ACCIONES FIJAS */
            <div
              className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-xl overflow-hidden"
              id="citas_table_wrapper"
            >
              {sortedCitas.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <Info className="w-8 h-8 text-slate-500 mx-auto" />
                  <h3 className="text-base font-bold text-slate-200">No se encontraron registros</h3>
                  <p className="text-sm text-slate-400 max-w-md mx-auto">
                    {hasActiveFilters
                      ? 'No hay registros que coincidan con los filtros seleccionados.'
                      : 'Aún no se han registrado prospectos en el sistema.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Limpiar filtros
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Vista móvil (< lg): tarjetas completas */}
                  <div className="lg:hidden divide-y divide-[#1E2D4A]">
                    {paginatedCitas.map((cita) => {
                      const alertActive = isReprogramadaAlert(cita);
                      const motivo = getEffectiveMotivoCancelacion(cita);
                      const rowModalidad =
                        cita.modalidadOrigen ||
                        getEffectiveModalidad(asistentes.find((a) => a.id === cita.asistenteId));
                      return (
                        <div key={cita.id} className="p-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white">
                                {cita.clienteNombre || 'Sin nombre registrado'}
                              </p>
                              <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                                {cita.clienteCelular} · {cita.asistenteNombre}
                              </p>
                              {alertActive && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 text-amber-300 text-xs font-bold rounded border border-amber-500/40 mt-1">
                                  <Phone className="w-3 h-3" />
                                  Seguimiento pendiente hoy
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${getEstadoCitaBadge(
                                  cita.estadoCita
                                )}`}
                              >
                                {getEstadoCitaLabel(cita.estadoCita)}
                              </span>
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-xs ${getEstadoCaptacionBadge(
                                  cita.estadoCierre
                                )}`}
                              >
                                {getEstadoCaptacionLabel(cita.estadoCierre)}
                              </span>
                            </div>
                          </div>

                          <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-3 space-y-1 text-xs">
                            <div className="flex justify-between text-slate-300">
                              <span>Registro:</span>
                              <span className="font-bold tabular-nums">
                                {formatToDDMMYYYY(cita.fechaLlamada)} {cita.horaLlamada || ''}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-200">
                              <span>Cita:</span>
                              <span className="font-bold tabular-nums">
                                {cita.fechaCita
                                  ? `${formatToDDMMYYYY(cita.fechaCita)} ${cita.horaCita || ''}`
                                  : 'Sin programar'}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-300">
                              <span>Inmueble:</span>
                              <span className="text-emerald-300 font-bold">
                                {cita.distritoPropiedad || '--'} · {cita.tipoPropiedad} · {cita.tipoOperacion}
                              </span>
                            </div>
                            {motivo && (
                              <div className="flex justify-between text-rose-300 pt-1 border-t border-[#1E2D4A]">
                                <span>Motivo cancelación:</span>
                                <span className="font-bold">{motivo}</span>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-[#1E2D4A]">
                            {onPromoteCitaToOperacion && rowModalidad === 'COMISION_CIERRE' && (
                              <button
                                type="button"
                                onClick={() => onPromoteCitaToOperacion(cita)}
                                className="px-3 py-1.5 bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Briefcase className="w-3.5 h-3.5" />
                                {operaciones.some((o) => o.citaId === cita.id)
                                  ? 'Ver operación'
                                  : 'Operación'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setViewingCita(cita);
                                setViewModalTab('detalle');
                              }}
                              className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Ver
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleEdit(cita)}
                                className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-sky-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                Editar
                              </button>
                            )}
                            {canDelete && (isAdmin || cita.estadoCierre !== EstadoCierre.LIQUIDADO) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSoftDeleteTarget(cita);
                                  setSoftDeleteMotivo('');
                                }}
                                className="px-3 py-1.5 bg-[#0B1120] border border-[#2A3B5C] text-rose-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Eliminar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Vista escritorio (>= lg): tabla full-width con cabecera fija y columna Acciones fija a la derecha */}
                  <div className="hidden lg:block overflow-x-auto max-h-[68vh]">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-20">
                        <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 text-xs font-bold">
                          {visibleColumns.map((col) => (
                            <th
                              key={col.id}
                              className={`py-3 px-3 whitespace-nowrap ${WIDTH_CLASS_MAP[col.width]}`}
                            >
                              {col.label}
                            </th>
                          ))}
                          <th className="py-3 px-3 text-right sticky right-0 z-30 bg-[#0B1120] border-l border-[#1E2D4A] shadow-[-8px_0_12px_-6px_rgba(0,0,0,0.65)] min-w-[175px]">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2D4A]/70 text-xs text-slate-300">
                        {paginatedCitas.map((cita) => {
                          const rowModalidad =
                            cita.modalidadOrigen ||
                            getEffectiveModalidad(
                              asistentes.find((a) => a.id === cita.asistenteId)
                            );
                          const isCommercialRow = rowModalidad === 'COMISION_CIERRE';
                          const linkedOp = operaciones.find((o) => o.citaId === cita.id);
                          const canDeleteRow =
                            canDelete && (isAdmin || cita.estadoCierre !== EstadoCierre.LIQUIDADO);

                          return (
                            <tr
                              key={cita.id}
                              className="group transition-colors hover:bg-[#1E2D4A]/35"
                              id={`cita_row_${cita.id}`}
                            >
                              {visibleColumns.map((col) => (
                                <td
                                  key={col.id}
                                  className={`py-2.5 px-3 align-middle ${WIDTH_CLASS_MAP[col.width]}`}
                                >
                                  {renderCell(cita, col)}
                                </td>
                              ))}

                              {/* Columna Acciones permanente y fija */}
                              <td className="py-2.5 px-3 text-right align-middle sticky right-0 z-10 bg-[#111A2E] group-hover:bg-[#192642] border-l border-[#1E2D4A] shadow-[-8px_0_12px_-6px_rgba(0,0,0,0.65)] whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1">
                                  {onPromoteCitaToOperacion && isCommercialRow && (
                                    <button
                                      type="button"
                                      onClick={() => onPromoteCitaToOperacion(cita)}
                                      title={
                                        linkedOp
                                          ? 'Abrir operación comercial'
                                          : 'Crear operación comercial'
                                      }
                                      className="p-1.5 bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 rounded-lg cursor-pointer"
                                    >
                                      <Briefcase className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setViewingCita(cita);
                                      setViewModalTab('detalle');
                                    }}
                                    title="Ver detalle e historial"
                                    className="px-2 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Ver
                                  </button>

                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={() => handleEdit(cita)}
                                      title="Editar registro"
                                      className="px-2 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                      Editar
                                    </button>
                                  )}

                                  {canDeleteRow && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSoftDeleteTarget(cita);
                                        setSoftDeleteMotivo('');
                                      }}
                                      title="Enviar a papelera"
                                      className="p-1.5 bg-[#0B1120] hover:bg-rose-950/60 border border-[#2A3B5C] hover:border-rose-500/40 text-rose-300 rounded-lg cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Paginación */}
                  <div className="px-4 py-3 bg-[#0B1120] border-t border-[#1E2D4A] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>
                        Mostrando{' '}
                        <strong className="text-white">
                          {(safePage - 1) * pageSize + 1}–
                          {Math.min(safePage * pageSize, sortedCitas.length)}
                        </strong>{' '}
                        de <strong className="text-white">{sortedCitas.length}</strong>
                      </span>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        aria-label="Registros por página"
                        className="py-1 px-2 bg-[#111A2E] border border-[#2A3B5C] rounded text-xs text-white"
                      >
                        <option value={25}>25 / pág.</option>
                        <option value={50}>50 / pág.</option>
                        <option value={100}>100 / pág.</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="p-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2 tabular-nums">
                        Página <strong className="text-white">{safePage}</strong> de {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="p-1.5 bg-[#111A2E] border border-[#2A3B5C] rounded-lg text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL CONFIGURADOR DE COLUMNAS (Sección 5.4) */}
      {columnsModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl max-w-lg w-full border border-[#1E2D4A] shadow-2xl overflow-hidden animate-fade-in">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                  Configurar columnas de Registros
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Elija visibilidad, orden y ancho. La columna «Acciones» siempre permanece visible.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setColumnsModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 max-h-[60vh] overflow-y-auto divide-y divide-[#1E2D4A]">
              {columnsConfig
                .filter((col) => !col.adminOnly || isAdmin)
                .map((col, idx, arr) => (
                  <div
                    key={col.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={col.visible}
                        onChange={() => toggleColumnVisibility(col.id)}
                        className="rounded accent-[#004CE6] w-4 h-4"
                      />
                      <span className={col.visible ? 'text-white font-bold' : 'text-slate-400'}>
                        {col.label}
                      </span>
                    </label>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={col.width}
                        onChange={(e) =>
                          cycleColumnWidth(col.id, e.target.value as ColumnWidthPreset)
                        }
                        className="py-1 px-2 text-[11px] bg-[#0B1120] border border-[#2A3B5C] rounded text-slate-200"
                      >
                        <option value="compacta">Compacta</option>
                        <option value="normal">Normal</option>
                        <option value="amplia">Amplia</option>
                      </select>

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveColumn(col.id, -1)}
                        className="p-1 bg-[#0B1120] border border-[#2A3B5C] rounded text-slate-300 disabled:opacity-30 cursor-pointer"
                        title="Subir columna"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1}
                        onClick={() => moveColumn(col.id, 1)}
                        className="p-1 bg-[#0B1120] border border-[#2A3B5C] rounded text-slate-300 disabled:opacity-30 cursor-pointer"
                        title="Bajar columna"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>

            <div className="px-5 py-3.5 bg-[#0B1120] border-t border-[#1E2D4A] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setColumnsConfig(DEFAULT_COLUMNS)}
                className="text-xs font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer predeterminadas
              </button>
              <button
                type="button"
                onClick={() => setColumnsModalOpen(false)}
                className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL VER REGISTRO + HISTORIAL DE CAMBIOS (Secciones 5.3 y 6) */}
      {viewingCita && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl max-w-2xl w-full border border-[#1E2D4A] shadow-2xl overflow-hidden animate-fade-in max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {viewingCita.clienteNombre || 'Propietario sin nombre'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  {viewingCita.clienteCelular} · {viewingCita.asistenteNombre} ·{' '}
                  {viewingCita.distritoPropiedad || 'Sin distrito'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingCita(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Selector de pestaña interna: Detalle vs Historial */}
            <div className="px-5 pt-3 bg-[#0B1120] border-b border-[#1E2D4A] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewModalTab('detalle')}
                  className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    viewModalTab === 'detalle'
                      ? 'border-[#004CE6] text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Detalle del registro
                </button>
                <button
                  type="button"
                  onClick={() => setViewModalTab('historial')}
                  className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    viewModalTab === 'historial'
                      ? 'border-[#004CE6] text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-sky-400" />
                  Historial de cambios ({viewingCita.historialCambios?.length || 0})
                </button>
              </div>

              {viewModalTab === 'historial' && (
                <button
                  type="button"
                  onClick={() => exportHistorialCitaToExcel(viewingCita)}
                  className="mb-1.5 px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Exportar Excel
                </button>
              )}
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              {viewModalTab === 'detalle' ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded font-bold ${getEstadoCitaBadge(
                        viewingCita.estadoCita
                      )}`}
                    >
                      Estado cita: {getEstadoCitaLabel(viewingCita.estadoCita)}
                    </span>
                    <span
                      className={`inline-flex px-2.5 py-1 rounded ${getEstadoCaptacionBadge(
                        viewingCita.estadoCierre
                      )}`}
                    >
                      Captación: {getEstadoCaptacionLabel(viewingCita.estadoCierre)}
                    </span>
                    {viewingCita.eliminado && (
                      <span className="inline-flex px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">
                        En papelera
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl p-4">
                    <div>
                      <span className="text-slate-400 block">Colaborador responsable</span>
                      <strong className="text-white">{viewingCita.asistenteNombre}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Teléfono de contacto</span>
                      <strong className="text-white tabular-nums">{viewingCita.clienteCelular}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Distrito / Inmueble</span>
                      <strong className="text-emerald-300">
                        {viewingCita.distritoPropiedad || '--'} · {viewingCita.tipoPropiedad} ({viewingCita.tipoOperacion})
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Código de inmueble</span>
                      <strong className="text-white">{viewingCita.codigoInmueble || '—'}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 block">Dirección o referencia</span>
                      <strong className="text-slate-200">
                        {viewingCita.direccionPropiedad || 'No registrada'}
                      </strong>
                      {viewingCita.direccionPropiedad && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            `${viewingCita.direccionPropiedad}, ${viewingCita.distritoPropiedad || 'Lima'}, Perú`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 inline-flex items-center gap-1 text-sky-400 hover:underline"
                        >
                          Ver en mapa <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {getSafeHttpUrl(viewingCita.enlaceAnuncio) && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-400 block">Enlace del anuncio</span>
                        <a
                          href={getSafeHttpUrl(viewingCita.enlaceAnuncio)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline break-all"
                        >
                          {viewingCita.enlaceAnuncio}
                        </a>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-400 block">Fecha / Hora de registro</span>
                      <strong className="text-white tabular-nums">
                        {formatToDDMMYYYY(viewingCita.fechaLlamada)} {viewingCita.horaLlamada || ''}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Fecha / Hora de cita</span>
                      <strong className="text-white tabular-nums">
                        {viewingCita.fechaCita
                          ? `${formatToDDMMYYYY(viewingCita.fechaCita)} ${viewingCita.horaCita || ''}`
                          : 'Sin programar'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Próximo seguimiento</span>
                      <strong className="text-amber-300 tabular-nums">
                        {viewingCita.fechaNuevaLlamada
                          ? formatToDDMMYYYY(viewingCita.fechaNuevaLlamada)
                          : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Fecha de cierre</span>
                      <strong className="text-emerald-300 tabular-nums">
                        {viewingCita.fechaCierre ? formatToDDMMYYYY(viewingCita.fechaCierre) : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Intentos / Contacto efectivo</span>
                      <strong className="text-slate-200 tabular-nums">
                        {typeof viewingCita.intentosContacto === 'number'
                          ? `${viewingCita.intentosContacto} intento(s)`
                          : 'Sin registro'}{' '}
                        · {viewingCita.contactoEfectivo ? 'Efectivo' : 'No confirmado'}
                      </strong>
                    </div>
                    {isAdmin && viewingCita.modalidadOrigen !== 'COMISION_CIERRE' && (
                      <div>
                        <span className="text-slate-400 block">Bono configurado</span>
                        <strong className="text-sky-300 tabular-nums">
                          {formatPEN(viewingCita.montoBono)}
                        </strong>
                      </div>
                    )}
                    <div className="sm:col-span-2 border-t border-[#1E2D4A] pt-2.5">
                      <span className="text-slate-400 block">Motivo de cancelación</span>
                      <strong className="text-rose-200">
                        {getEffectiveMotivoCancelacion(viewingCita) || 'Ninguno'}
                      </strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 block">Observaciones</span>
                      <p className="text-slate-200 whitespace-pre-wrap mt-0.5">
                        {viewingCita.notas &&
                        viewingCita.notas.trim() !== getEffectiveMotivoCancelacion(viewingCita)
                          ? viewingCita.notas
                          : 'Sin observaciones registradas.'}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                /* HISTORIAL DE CAMBIOS (solo lectura, no editable manualmente) */
                <div className="space-y-2.5">
                  <p className="text-[11px] text-slate-400">
                    Registro automático de trazabilidad. Los eventos se registran a partir de la activación de esta funcionalidad y no pueden editarse manualmente.
                  </p>
                  {!viewingCita.historialCambios || viewingCita.historialCambios.length === 0 ? (
                    <div className="p-6 bg-[#0B1120] border border-[#1E2D4A] rounded-xl text-center text-slate-400">
                      Este registro histórico aún no cuenta con eventos posteriores registrados en el historial automático.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {[...viewingCita.historialCambios]
                        .sort((a, b) => b.fecha.localeCompare(a.fecha))
                        .map((entry) => (
                          <div
                            key={entry.id}
                            className="p-3 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-bold">
                                  {entry.accion}
                                </span>
                                <span className="font-bold text-white">{entry.usuario}</span>
                                <span className="text-[10px] text-slate-400">({entry.rol})</span>
                              </div>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {new Date(entry.fecha).toLocaleString('es-PE')}
                              </span>
                            </div>
                            {entry.campo && (
                              <p className="text-slate-300">
                                <strong className="text-slate-200">{entry.campo}:</strong>{' '}
                                <span className="text-rose-300 line-through">
                                  {entry.valorAnterior || '--'}
                                </span>{' '}
                                → <span className="text-emerald-300 font-bold">{entry.valorNuevo || '--'}</span>
                              </p>
                            )}
                            {entry.detalle && <p className="text-slate-300">{entry.detalle}</p>}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#0B1120] border-t border-[#1E2D4A] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && !viewingCita.eliminado && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingCita;
                        setViewingCita(null);
                        setSoftDeleteTarget(target);
                        setSoftDeleteMotivo('');
                      }}
                      className="px-3 py-2 bg-amber-600/15 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Enviar a papelera
                    </button>
                    {onHardDeleteCita && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = viewingCita;
                          setViewingCita(null);
                          setHardDeleteTarget(target);
                        }}
                        className="px-3 py-2 bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Eliminar definitivamente
                      </button>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canEdit && !viewingCita.eliminado && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingCita;
                      setViewingCita(null);
                      handleEdit(target);
                    }}
                    className="px-3.5 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    Editar registro
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingCita(null)}
                  className="px-3.5 py-2 bg-[#16223B] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMACIÓN DE ENVÍO A PAPELERA (Soft Delete) */}
      {softDeleteTarget && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl max-w-md w-full border border-[#1E2D4A] shadow-2xl overflow-hidden animate-fade-in">
            <div className="p-5 space-y-3">
              <div className="w-10 h-10 bg-rose-500/15 border border-rose-500/35 rounded-xl flex items-center justify-center text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-white text-sm">Enviar registro a la papelera</h4>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  El registro de{' '}
                  <strong className="text-white">
                    {softDeleteTarget.clienteNombre || softDeleteTarget.clienteCelular}
                  </strong>{' '}
                  dejará de mostrarse en Registros, Calendario y estadísticas. El administrador podrá restaurarlo en cualquier momento desde la Papelera.
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Motivo de eliminación (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Registro ingresado por error, prueba, propietario duplicado..."
                  value={softDeleteMotivo}
                  onChange={(e) => setSoftDeleteMotivo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0B1120] border border-[#2A3B5C] rounded-lg text-white focus:outline-none focus:border-rose-400"
                />
              </div>
            </div>
            <div className="bg-[#0B1120] px-5 py-3.5 border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSoftDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-bold text-slate-200 bg-[#16223B] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSoftDelete}
                className="px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
              >
                Enviar a papelera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ADVERTENCIA AL RESTAURAR DUPLICADO */}
      {restoreWarning && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl max-w-md w-full border border-amber-500/40 shadow-2xl overflow-hidden">
            <div className="p-5 space-y-2.5">
              <h4 className="font-bold text-amber-300 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Coincidencia detectada al restaurar
              </h4>
              <p className="text-xs text-slate-200 leading-relaxed">{restoreWarning.msg}</p>
            </div>
            <div className="bg-[#0B1120] px-5 py-3.5 border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreWarning(null)}
                className="px-3.5 py-2 text-xs font-bold text-slate-200 bg-[#16223B] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (onRestoreCita) await onRestoreCita(restoreWarning.cita);
                    setRestoreWarning(null);
                    setSuccessMsg('Registro restaurado desde la papelera.');
                    setTimeout(() => setSuccessMsg(''), 3500);
                  } catch (err: any) {
                    setRestoreWarning(null);
                    setErrorMsg(err?.message || 'No se pudo restaurar el registro.');
                  }
                }}
                className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
              >
                Restaurar igualmente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ELIMINACIÓN DEFINITIVA DESDE PAPELERA (SOLO ADMIN) */}
      {hardDeleteTarget && isAdmin && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#111A2E] rounded-2xl max-w-md w-full border border-rose-500/40 shadow-2xl overflow-hidden">
            <div className="p-5 space-y-2.5">
              <h4 className="font-bold text-rose-300 text-sm flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" />
                Confirmar eliminación definitiva
              </h4>
              <p className="text-xs text-slate-200 leading-relaxed">
                Esta acción eliminará permanentemente el registro de{' '}
                <strong className="text-white">
                  {hardDeleteTarget.clienteNombre || hardDeleteTarget.clienteCelular}
                </strong>{' '}
                y su historial. Esta operación no se puede deshacer.
              </p>
            </div>
            <div className="bg-[#0B1120] px-5 py-3.5 border-t border-[#1E2D4A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHardDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-bold text-slate-200 bg-[#16223B] border border-[#2A3B5C] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (onHardDeleteCita) await onHardDeleteCita(hardDeleteTarget);
                    setHardDeleteTarget(null);
                    setSuccessMsg('Registro eliminado definitivamente.');
                    setTimeout(() => setSuccessMsg(''), 3500);
                  } catch (err: any) {
                    setHardDeleteTarget(null);
                    setErrorMsg(err?.message || 'No se pudo eliminar definitivamente el registro.');
                  }
                }}
                className="px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
              >
                Eliminar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
