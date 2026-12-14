/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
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
  Coins,
  Building2,
  ClipboardCheck,
  Briefcase,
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
} from '../types';
import { formatPEN } from '../utils/currency';
import { formatToDDMMYYYY, getLocalDateString } from '../utils/date';
import { capitalizeWords } from '../utils/string';
import {
  getEffectiveModalidad,
  getModalidadShortLabel,
  normalizePhoneNumber,
} from '../utils/commercial';

const DISTRITOS_LIMA_CALLAO_PROVINCIAS = Array.from(
  new Set([
    // Lima Metropolitana
    'Ancón', 'Ate', 'Barranco', 'Breña', 'Carabayllo', 'Chaclacayo', 'Chorrillos', 'Cieneguilla', 'Comas',
    'El Agustino', 'Independencia', 'Jesús María', 'La Molina', 'La Victoria', 'Lima (Cercado)', 'Lince',
    'Los Olivos', 'Lurigancho-Chosica', 'Lurín', 'Magdalena del Mar', 'Miraflores', 'Pachacámac', 'Pucusana',
    'Pueblo Libre', 'Puente Piedra', 'Punta Hermosa', 'Punta Negra', 'Rímac', 'San Bartolo', 'San Borja',
    'San Isidro', 'San Juan de Lurigancho', 'San Juan de Miraflores', 'San Luis', 'San Martín de Porres',
    'San Miguel', 'Santa Anita', 'Santa María del Mar', 'Santa Rosa', 'Santiago de Surco', 'Surquillo',
    'Villa El Salvador', 'Villa María del Triunfo',
    // Callao
    'Bellavista', 'Callao (Cercado)', 'Carmen de la Legua Reynoso', 'La Perla', 'La Punta', 'Mi Perú', 'Ventanilla',
    // Cañete
    'San Vicente de Cañete', 'Asia', 'Chilca', 'Mala', 'Lunahuaná', 'Cerro Azul', 'Coayllo', 'Imperial', 'Nuevo Imperial',
    'Pacarán', 'Quilmaná', 'San Antonio', 'San Luis', 'Santa Cruz de Flores', 'Zúñiga',
    // Huaura (Huacho)
    'Huacho', 'Ambar', 'Carquín', 'Checras', 'Hualmay', 'Huaura', 'Leoncio Prado', 'Paccho', 'Santa María', 'Sayán', 'Végueta',
    // Huaral
    'Huaral', 'Atavillos Alto', 'Atavillos Bajo', 'Aucos', 'Chancay', 'Ihuarí', 'Lampián', 'Pacaraos', 'San Miguel de Acos',
    'Santa Cruz de Andamarca', 'Sumbal', '27 de Noviembre',
    // Huarochirí
    'Matucana', 'Antioquía', 'Callahuanca', 'Carampoma', 'Chicla', 'Cuenca', 'Huachupampa', 'Huanza', 'Huarochirí',
    'Lahuaytambo', 'Langa', 'Laraos', 'Mariatana', 'Ricardo Palma', 'San Andrés de Tudela', 'San Antonio de Chaclla',
    'San Bartolomé', 'San Damián', 'San Juan de Iris', 'San Juan de Tantaranche', 'San Lorenzo de Quinti',
    'San Mateo', 'San Mateo de Otao', 'San Pedro de Casta', 'San Pedro de Huancayre', 'Sangallaya', 'Santa Cruz de Cocachacra',
    'Santa Eulalia', 'Santiago de Anchucaya', 'Santiago de Tuna', 'Santo Domingo de los Olleros', 'Surco',
    // Barranca
    'Barranca', 'Paramonga', 'Pativilca', 'Supe', 'Supe Puerto',
    // Canta
    'Canta', 'Arahuay', 'Huamantanga', 'Huaros', 'Lachaqui', 'San Buenaventura', 'Santa Rosa de Quives',
    // Yauyos
    'Yauyos', 'Alis', 'Ayauca', 'Ayaví', 'Cacra', 'Carania', 'Catahuasi', 'Chupamarca', 'Colonia', 'Hongos', 'Huacrapampa',
    'Huampara', 'Huancaya', 'Huangáscar', 'Huantán', 'Laraos', 'Lincha', 'Madean', 'Omas', 'Putinja', 'Quinches',
    'Quinquera', 'San Joaquín', 'San Pedro de Pilas', 'Tanta', 'Tauripampa', 'Tomas', 'Vitis', 'Viñac',
    // Oyón
    'Oyón', 'Andajes', 'Caujul', 'Cochamarca', 'Naván', 'Pachangara',
    // Cajatambo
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
    if (hours < 1 || hours > 12) {
      return { valid: false, normalized: raw };
    }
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

const getCitaLabel = (status: EstadoCita) => {
  switch (status) {
    case EstadoCita.PROSPECTO:
      return 'Prospecto';
    case EstadoCita.REPROGRAMAR:
      return 'Reprogramar';
    case EstadoCita.AGENDADA:
      return 'Agendada';
    case EstadoCita.REALIZADA:
      return 'Exitosa';
    case EstadoCita.CANCELADA:
      return 'Cancelada';
    default:
      return status;
  }
};

const getCitaBadge = (status: EstadoCita) => {
  switch (status) {
    case EstadoCita.PROSPECTO:
      return 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/35';
    case EstadoCita.REPROGRAMAR:
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/40 font-bold';
    case EstadoCita.AGENDADA:
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/35';
    case EstadoCita.REALIZADA:
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    case EstadoCita.CANCELADA:
      return 'bg-rose-500/15 text-rose-300 border border-rose-500/35';
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/30';
  }
};

const getCierreLabel = (status: EstadoCierre) => {
  switch (status) {
    case EstadoCierre.CAPTACION_EN_TRAMITE:
      return 'Captación en trámite';
    case EstadoCierre.PENDIENTE:
      return 'Pendiente';
    case EstadoCierre.EN_SEGUIMIENTO:
      return 'En seguimiento';
    case EstadoCierre.DESCARTADO:
      return 'Descartado';
    case EstadoCierre.CERRADO:
      return 'Cerrado';
    case EstadoCierre.LIQUIDADO:
      return 'Liquidado';
    default:
      return status;
  }
};

const getCierreBadge = (status: EstadoCierre) => {
  switch (status) {
    case EstadoCierre.CAPTACION_EN_TRAMITE:
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/35 font-bold';
    case EstadoCierre.PENDIENTE:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/35';
    case EstadoCierre.EN_SEGUIMIENTO:
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/35';
    case EstadoCierre.DESCARTADO:
      return 'bg-rose-500/15 text-rose-300 border border-rose-500/35';
    case EstadoCierre.CERRADO:
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-bold';
    case EstadoCierre.LIQUIDADO:
      return 'bg-blue-600/25 text-blue-200 border border-blue-400/40 font-bold';
    default:
      return 'bg-slate-500/15 text-slate-300 border border-slate-500/30';
  }
};

function FieldTag({ kind }: { kind: 'obligatorio' | 'opcional' | 'automatico' }) {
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
  return (
    <span className="text-[11px] font-normal text-slate-400 bg-[#16223B] border border-[#2A3B5C] px-1.5 py-0.5 rounded">
      Opcional
    </span>
  );
}

interface CitasManagerProps {
  citas: Cita[];
  asistentes: Asistente[];
  config: ConfigGeneral;
  onSaveCita: (cita: Cita) => void | Promise<void>;
  onDeleteCita: (id: string) => void | Promise<void>;
  isSyncing: boolean;
  userRole?: 'admin' | 'asistente' | null;
  userModalidad?: ModalidadColaborador;
  currentAsistenteId?: string;
  currentAuthUid?: string;
  permisosAsistente?: PermisosAsistente;
  onSaveAsistente?: (asistente: Asistente) => void;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  operaciones?: OperacionComercial[];
  onCheckGlobalDuplicatePhone?: (phone: string, excludeCitaId?: string) => Promise<boolean>;
  onPromoteCitaToOperacion?: (cita: Cita) => void;
}

const NEUTRAL_DUPLICATE_PHONE_MSG =
  'Este número ya se encuentra registrado en el sistema; solicite revisión administrativa.';

export default function CitasManager({
  citas,
  asistentes,
  config,
  onSaveCita,
  onDeleteCita,
  userRole = 'admin',
  userModalidad = 'BASICO_BONOS',
  currentAsistenteId,
  currentAuthUid,
  permisosAsistente = DEFAULT_PERMISOS_ASISTENTE,
  activeTab = 'citas',
  setActiveTab,
  operaciones = [],
  onCheckGlobalDuplicatePhone,
  onPromoteCitaToOperacion,
}: CitasManagerProps) {
  const isAdmin = userRole === 'admin';
  const canEdit = isAdmin || permisosAsistente.puedeEditarRegistros;
  const canDelete = isAdmin || permisosAsistente.puedeEliminarRegistros;
  const canEditCierre = isAdmin || permisosAsistente.puedeCambiarEstadoCierre;

  // Estado del formulario de registro/edición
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
  const [estadoCita, setEstadoCita] = useState<EstadoCita | ''>('');
  const [estadoCierre, setEstadoCierre] = useState<EstadoCierre | ''>('');
  const [fechaCierre, setFechaCierre] = useState('');
  const [montoBono, setMontoBono] = useState<number>(config.bonoVentaPredeterminado);
  const [notas, setNotas] = useState('');

  const [fechaLlamada, setFechaLlamada] = useState(getLocalDateString());
  const [horaLlamada, setHoraLlamada] = useState(() => {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  });
  const [fechaNuevaLlamada, setFechaNuevaLlamada] = useState('');
  const [distritoPropiedad, setDistritoPropiedad] = useState('');
  const [showDistritos, setShowDistritos] = useState(false);

  // Validación global asíncrona de teléfono (índice telefonos_registrados sin PII)
  const [isGlobalDuplicatePhone, setIsGlobalDuplicatePhone] = useState(false);
  const [checkingGlobalPhone, setCheckingGlobalPhone] = useState(false);

  const activeAsistentes = React.useMemo(
    () => (asistentes || []).filter((as) => as.activo),
    [asistentes]
  );

  const selectedAsistenteObj = React.useMemo(
    () => (asistentes || []).find((as) => as.id === asistenteId),
    [asistentes, asistenteId]
  );

  const effectiveFormModalidad: ModalidadColaborador = React.useMemo(() => {
    if (!isAdmin) return userModalidad;
    if (selectedAsistenteObj) return getEffectiveModalidad(selectedAsistenteObj);
    return 'BASICO_BONOS';
  }, [isAdmin, userModalidad, selectedAsistenteObj]);

  const isCommercialForm = effectiveFormModalidad === 'COMISION_CIERRE';

  const isLocalDuplicatePhone = React.useMemo(() => {
    const norm = normalizePhoneNumber(clienteCelular);
    if (norm.length < 7) return false;
    return (citas || []).some(
      (c) => c && normalizePhoneNumber(c.clienteCelular || '') === norm && c.id !== editingId
    );
  }, [clienteCelular, citas, editingId]);

  React.useEffect(() => {
    const norm = normalizePhoneNumber(clienteCelular);
    if (!onCheckGlobalDuplicatePhone || norm.length < 7 || isLocalDuplicatePhone) {
      setIsGlobalDuplicatePhone(false);
      setCheckingGlobalPhone(false);
      return;
    }

    // Si estamos editando y el número no cambió respecto al registro original, no bloquear
    if (editingId) {
      const originalCita = citas.find((c) => c.id === editingId);
      if (originalCita && normalizePhoneNumber(originalCita.clienteCelular) === norm) {
        setIsGlobalDuplicatePhone(false);
        setCheckingGlobalPhone(false);
        return;
      }
    }

    let cancelled = false;
    setCheckingGlobalPhone(true);
    const timer = setTimeout(async () => {
      try {
        const exists = await onCheckGlobalDuplicatePhone(clienteCelular, editingId || undefined);
        if (!cancelled) {
          setIsGlobalDuplicatePhone(exists);
        }
      } catch {
        if (!cancelled) setIsGlobalDuplicatePhone(false);
      } finally {
        if (!cancelled) setCheckingGlobalPhone(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [clienteCelular, editingId, citas, isLocalDuplicatePhone, onCheckGlobalDuplicatePhone]);

  const isCelularRepetido = isLocalDuplicatePhone || isGlobalDuplicatePhone;

  // Búsqueda y filtros de Registros
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAsistente, setFilterAsistente] = useState('TODOS');
  const [filterEstadoCita, setFilterEstadoCita] = useState('TODOS');
  const [filterEstadoCierre, setFilterEstadoCierre] = useState('TODOS');

  // Mensajes y modales
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [viewingCita, setViewingCita] = useState<Cita | null>(null);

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
    setEstadoCita(cita.estadoCita || '');
    setEstadoCierre(cita.estadoCierre || '');
    setFechaCierre(cita.fechaCierre || '');
    setMontoBono(cita.montoBono ?? (config?.bonoVentaPredeterminado || 150));
    setNotas(cita.notas || '');
    setFechaLlamada(cita.fechaLlamada || getLocalDateString());
    setHoraLlamada(
      cita.horaLlamada ||
        (() => {
          const d = new Date();
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        })()
    );
    const todayStr = getLocalDateString();
    const isReprog = cita.estadoCita === EstadoCita.REPROGRAMAR;
    let initialFechaNueva = cita.fechaNuevaLlamada || '';
    if (isReprog && (!initialFechaNueva || initialFechaNueva < todayStr)) {
      initialFechaNueva = todayStr;
    }
    setFechaNuevaLlamada(initialFechaNueva);
    setDistritoPropiedad(cita.distritoPropiedad || '');
    setErrorMsg('');
    setSuccessMsg('');

    if (setActiveTab) {
      setActiveTab('registrar');
    }

    setTimeout(() => {
      const formElement = document.getElementById('cita_form_container');
      if (formElement) {
        formElement.scrollIntoView({ behavior: 'smooth' });
      }
    }, 100);
  };

  // Auto-seleccionar el colaborador autenticado o si existe exactamente uno activo
  React.useEffect(() => {
    if (!isAdmin && currentAsistenteId) {
      setAsistenteId(currentAsistenteId);
      return;
    }
    if (!editingId && !asistenteId && activeAsistentes.length === 1) {
      setAsistenteId(activeAsistentes[0].id);
    }
  }, [activeAsistentes, editingId, asistenteId, isAdmin, currentAsistenteId]);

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
    setEstadoCita('');
    setEstadoCierre('');
    setFechaCierre('');
    setMontoBono(config.bonoVentaPredeterminado);
    setNotas('');
    setFechaLlamada(getLocalDateString());
    setHoraLlamada(() => {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    });
    setFechaNuevaLlamada('');
    setDistritoPropiedad('');
    setIsGlobalDuplicatePhone(false);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const finalAsistenteId = !isAdmin && currentAsistenteId ? currentAsistenteId : asistenteId;
    if (!finalAsistenteId) {
      setErrorMsg('Seleccione el colaborador responsable antes de guardar el prospecto.');
      return;
    }
    if (!clienteCelular.trim()) {
      setErrorMsg('Ingrese el número de celular de contacto del cliente.');
      return;
    }

    const cleanCelular = clienteCelular.trim();
    const normCelular = normalizePhoneNumber(cleanCelular);
    const isLocalDup = citas.some(
      (c) => normalizePhoneNumber(c.clienteCelular) === normCelular && c.id !== editingId
    );
    if (isLocalDup) {
      setErrorMsg(NEUTRAL_DUPLICATE_PHONE_MSG);
      return;
    }

    // Validación global contra telefonos_registrados/{hash} antes de persistir
    if (onCheckGlobalDuplicatePhone) {
      const originalCita = editingId ? citas.find((c) => c.id === editingId) : undefined;
      const changedPhone =
        !originalCita || normalizePhoneNumber(originalCita.clienteCelular) !== normCelular;
      if (changedPhone) {
        const existsGlobally = await onCheckGlobalDuplicatePhone(
          cleanCelular,
          editingId || undefined
        );
        if (existsGlobally) {
          setIsGlobalDuplicatePhone(true);
          setErrorMsg(NEUTRAL_DUPLICATE_PHONE_MSG);
          return;
        }
      }
    }

    if (!fechaLlamada) {
      setErrorMsg('No se ha establecido la fecha de registro del prospecto.');
      return;
    }
    if (!distritoPropiedad.trim()) {
      setErrorMsg('Seleccione o escriba el distrito del inmueble.');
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

    const finalEstadoCita = (estadoCita || EstadoCita.PROSPECTO) as EstadoCita;
    const finalEstadoCierre = canEditCierre
      ? ((estadoCierre || EstadoCierre.PENDIENTE) as EstadoCierre)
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

    // En modalidad COMISION_CIERRE nunca se asigna montoBono (siempre 0)
    const computedMontoBono =
      modalidadOrigen === 'COMISION_CIERRE'
        ? 0
        : editingId
        ? Number(montoBono)
        : tipoOperacion === TipoOperacionCita.VENTA
        ? config.bonoVentaPredeterminado || 150
        : config.bonoAlquilerPredeterminado || 80;

    const compiledCita: Cita = {
      id: editingId || Math.random().toString(36).substring(2, 11),
      asistenteId: finalAsistenteId,
      asistenteNombre: selectedAsistente.nombreCompleto,
      asistenteAuthUid: selectedAsistente.authUid || currentAuthUid || existingCita?.asistenteAuthUid,
      modalidadOrigen,
      operacionComercialId: existingCita?.operacionComercialId,
      fechaCita,
      horaCita: finalHoraCita,
      clienteNombre: clienteNombre.trim(),
      clienteCelular: cleanCelular,
      direccionPropiedad: direccionPropiedad.trim(),
      tipoPropiedad: tipoPropiedad || 'Departamento',
      tipoOperacion,
      estadoCita: finalEstadoCita,
      estadoCierre: finalEstadoCierre,
      fechaCierre:
        finalEstadoCierre === EstadoCierre.CERRADO || finalEstadoCierre === EstadoCierre.LIQUIDADO
          ? fechaCierre || getLocalDateString()
          : '',
      montoBono: computedMontoBono,
      notas: notas.trim(),
      fechaLlamada: fechaLlamada.trim(),
      horaLlamada: horaLlamada.trim(),
      fechaNuevaLlamada: finalFechaNuevaLlamada,
      distritoPropiedad: distritoPropiedad.trim(),
    };

    await onSaveCita(compiledCita);
    setSuccessMsg(
      editingId ? 'Registro actualizado correctamente.' : 'Nuevo prospecto registrado con éxito.'
    );
    resetForm();

    if (setActiveTab) {
      setTimeout(() => {
        setActiveTab('citas');
      }, 1200);
    }

    setTimeout(() => {
      setSuccessMsg('');
    }, 4000);
  };

  const handleDelete = (id: string) => {
    if (!canDelete) return;
    onDeleteCita(id);
    setDeleteConfirmId(null);
    setSuccessMsg('Registro eliminado correctamente.');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    filterAsistente !== 'TODOS' ||
    filterEstadoCita !== 'TODOS' ||
    filterEstadoCierre !== 'TODOS';

  const handleClearFilters = () => {
    setSearchTerm('');
    setFilterAsistente('TODOS');
    setFilterEstadoCita('TODOS');
    setFilterEstadoCierre('TODOS');
  };

  // Filtrado de registros
  const filteredCitas = (citas || []).filter((cita) => {
    if (!cita) return false;
    const term = (searchTerm || '').trim().toLowerCase();
    const matchesSearch =
      !term ||
      (cita.clienteNombre || '').toLowerCase().includes(term) ||
      (cita.asistenteNombre || '').toLowerCase().includes(term) ||
      (cita.direccionPropiedad || '').toLowerCase().includes(term) ||
      (cita.distritoPropiedad || '').toLowerCase().includes(term) ||
      (cita.clienteCelular || '').includes(term);

    const matchesAsistente = filterAsistente === 'TODOS' || cita.asistenteId === filterAsistente;
    const matchesEstadoCita = filterEstadoCita === 'TODOS' || cita.estadoCita === filterEstadoCita;
    const matchesEstadoCierre =
      filterEstadoCierre === 'TODOS' || cita.estadoCierre === filterEstadoCierre;

    return matchesSearch && matchesAsistente && matchesEstadoCita && matchesEstadoCierre;
  });

  const isReprogramadaAlert = (cita: Cita) => {
    if (cita.estadoCita !== EstadoCita.REPROGRAMAR) return false;
    const todayStr = getLocalDateString();
    return !cita.fechaNuevaLlamada || cita.fechaNuevaLlamada <= todayStr;
  };

  const sortedCitas = React.useMemo(() => {
    return [...filteredCitas].sort((a, b) => {
      const alertA = isReprogramadaAlert(a) ? 1 : 0;
      const alertB = isReprogramadaAlert(b) ? 1 : 0;
      if (alertA !== alertB) {
        return alertB - alertA;
      }
      const dateA = a.fechaLlamada || '';
      const dateB = b.fechaLlamada || '';
      if (dateA !== dateB) {
        return dateB.localeCompare(dateA);
      }
      return b.id.localeCompare(a.id);
    });
  }, [filteredCitas]);

  // Totales separados: bonos generados (cerrados/liquidados) vs bonos estimados (activos sin cierre)
  const summaryBonos = React.useMemo(() => {
    let generadosPendientes = 0;
    let generadosLiquidados = 0;
    let estimados = 0;

    filteredCitas.forEach((c) => {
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

  return (
    <div className="space-y-6" id="citas_manager_root">
      {/* Mensajes de estado */}
      {errorMsg && (
        <div
          className="p-4 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-start gap-2.5 text-rose-200 animate-fade-in"
          id="error_alert"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
          <div className="text-sm font-bold">{errorMsg}</div>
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
        /* FORMULARIO ORGANIZADO EN 4 BLOQUES */
        <div className="max-w-3xl mx-auto w-full space-y-6">
          <div
            className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-xl overflow-hidden"
            id="cita_form_container"
          >
            <div className="px-6 py-4 bg-[#0B1120] border-b border-[#1E2D4A] flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-sky-400" />
                  {editingId ? 'Editar registro de prospecto' : 'Nuevo registro de prospecto'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Complete los bloques en orden. El sistema valida duplicados de celular automáticamente.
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

            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
              {/* Aviso claro si no existen colaboradores activos */}
              {activeAsistentes.length === 0 && (
                <div className="p-4 bg-amber-950/30 border border-amber-500/40 rounded-xl flex items-start gap-3 text-amber-200">
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm space-y-1">
                    <p className="font-bold">No hay colaboradores activos disponibles</p>
                    <p className="text-amber-200/80">
                      {userRole === 'admin'
                        ? 'Para asignar un nuevo prospecto, registre o reactive al menos un colaborador en el módulo Recursos Humanos.'
                        : 'Solicite al administrador que registre o active un colaborador en Recursos Humanos para poder guardar nuevos prospectos.'}
                    </p>
                  </div>
                </div>
              )}

              {/* BLOQUE 1: Datos del contacto */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <User className="w-4 h-4 text-sky-400" />
                    1. Datos del contacto
                  </h3>
                  <span className="text-xs text-slate-400">Responsable y propietario</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Colaborador */}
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

                  {/* Celular */}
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
                          isCelularRepetido
                            ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-950/20'
                            : 'border-[#2A3B5C] focus:border-sky-400'
                        }`}
                      />
                    </div>
                    {checkingGlobalPhone && !isCelularRepetido && (
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Verificando disponibilidad del número...
                      </p>
                    )}
                    {isCelularRepetido && (
                      <div className="mt-2 p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-lg text-rose-200 text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>{NEUTRAL_DUPLICATE_PHONE_MSG}</span>
                      </div>
                    )}
                  </div>

                  {/* Nombre del propietario */}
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
                        disabled={isCelularRepetido}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed capitalize"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* BLOQUE 2: Información del inmueble */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-400" />
                    2. Información del inmueble
                  </h3>
                  <span className="text-xs text-slate-400">Ubicación y tipo</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Distrito */}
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
                        onFocus={() => !isCelularRepetido && setShowDistritos(true)}
                        onBlur={() => setTimeout(() => setShowDistritos(false), 200)}
                        disabled={isCelularRepetido}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed capitalize"
                      />
                      {!isCelularRepetido && showDistritos && distritoPropiedad.trim() && (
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

                  {/* Tipo de inmueble */}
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
                      disabled={isCelularRepetido}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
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

                  {/* Dirección */}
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
                        placeholder="Ej. Av. Manuel Olguín 325"
                        value={direccionPropiedad}
                        onChange={(e) => setDireccionPropiedad(capitalizeWords(e.target.value))}
                        disabled={isCelularRepetido}
                        className="block w-full pl-9 pr-3 py-2.5 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed capitalize"
                      />
                    </div>
                  </div>

                  {/* Operación */}
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-slate-300">Tipo de operación</span>
                      <FieldTag kind="obligatorio" />
                    </div>
                    <div className="flex bg-[#111A2E] p-1 rounded-lg border border-[#2A3B5C] max-w-xs">
                      <button
                        type="button"
                        onClick={() => !isCelularRepetido && handleOperationTypeChange(TipoOperacionCita.VENTA)}
                        disabled={isCelularRepetido}
                        className={`flex-1 py-2 text-sm font-bold rounded-md cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          tipoOperacion === TipoOperacionCita.VENTA
                            ? 'bg-[#004CE6] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Venta
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          !isCelularRepetido && handleOperationTypeChange(TipoOperacionCita.ALQUILER)
                        }
                        disabled={isCelularRepetido}
                        className={`flex-1 py-2 text-sm font-bold rounded-md cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          tipoOperacion === TipoOperacionCita.ALQUILER
                            ? 'bg-[#004CE6] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Alquiler
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* BLOQUE 3: Seguimiento y cita */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-sky-400" />
                    3. Seguimiento y cita
                  </h3>
                  <span className="text-xs text-slate-400">Agenda y motivo</span>
                </div>

                {/* Registro automático */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                </div>

                {/* Fecha y hora de visita */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      disabled={isCelularRepetido}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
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
                      disabled={isCelularRepetido}
                      className={`block w-full py-2.5 px-3 text-sm bg-[#111A2E] border rounded-lg focus:outline-none text-white disabled:opacity-50 disabled:cursor-not-allowed tabular-nums ${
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
                    {horaCitaError && (
                      <p className="mt-1 text-xs text-rose-400">{horaCitaError}</p>
                    )}
                  </div>
                </div>

                {/* Estado de la cita y re-llamada */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_estado_cita" className="text-xs font-bold text-slate-300">
                        Estado de la cita
                      </label>
                      <FieldTag kind="opcional" />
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
                      disabled={isCelularRepetido}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="">Prospecto (por defecto)</option>
                      <option value={EstadoCita.PROSPECTO}>Prospecto: por contactar</option>
                      <option value={EstadoCita.REPROGRAMAR}>Reprogramar: llamada pospuesta</option>
                      <option value={EstadoCita.AGENDADA}>Agendada: cita confirmada</option>
                      <option value={EstadoCita.REALIZADA}>Exitosa: cita realizada</option>
                      <option value={EstadoCita.CANCELADA}>Cancelada: descartado</option>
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
                        disabled={isCelularRepetido}
                        className="block w-full py-2.5 px-3 text-sm bg-amber-950/30 border border-amber-500/40 rounded-lg focus:outline-none focus:border-amber-400 text-amber-200 font-bold disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
                      />
                    </div>
                  )}

                  <div className={estadoCita === EstadoCita.REPROGRAMAR ? 'sm:col-span-2' : ''}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_notas" className="text-xs font-bold text-slate-300">
                        Motivo o detalle de seguimiento
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <select
                      id="select_notas"
                      value={notas}
                      onChange={(e) => setNotas(e.target.value)}
                      disabled={isCelularRepetido}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="">Seleccione un motivo...</option>
                      <option value="Agente Inmobiliario">Agente Inmobiliario</option>
                      <option value="Malas experiencias">Malas experiencias</option>
                      <option value="No contesta / Reagendar">No contesta / Reagendar</option>
                      <option value="No desea exclusividad">No desea exclusividad</option>
                      <option value="Solo trato directo">Solo trato directo</option>
                      <option value="Tiene exclusiva (otra agencia)">Tiene exclusiva (otra agencia)</option>
                      <option value="Trabaja en abierto (multiagente)">Trabaja en abierto (multiagente)</option>
                      <option value="Ya vendido / Alquilado">Ya vendido / Alquilado</option>
                    </select>
                  </div>
                </div>
              </section>

              {/* BLOQUE 4: Captación y bono (o Captación y seguimiento en modalidad comercial) */}
              <section className="p-4 sm:p-5 bg-[#0B1120] border border-[#1E2D4A] rounded-xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2D4A] pb-2.5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-sky-400" />
                    {isCommercialForm ? '4. Captación y seguimiento' : '4. Captación y bono'}
                  </h3>
                  <span className="text-xs text-slate-400">
                    {isCommercialForm ? 'Modalidad comercial' : 'Estado comercial'}
                  </span>
                </div>

                {isCommercialForm && (
                  <div className="p-3 bg-emerald-950/30 border border-emerald-500/30 rounded-lg text-xs text-emerald-200 flex items-start gap-2">
                    <Briefcase className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Este registro corresponde a <strong>Comisión sobre cierre</strong>. No genera bono fijo ni ingresa a planilla mensual; al captarse pasa al módulo <em>Operaciones inmobiliarias</em>.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Estado de cierre */}
                  <div className={isCommercialForm || !isAdmin ? 'sm:col-span-2' : ''}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="select_estado_cierre" className="text-xs font-bold text-slate-300">
                        Estado del cierre
                      </label>
                      <FieldTag kind="opcional" />
                    </div>
                    <select
                      id="select_estado_cierre"
                      value={estadoCierre}
                      onChange={(e) => setEstadoCierre(e.target.value as EstadoCierre)}
                      disabled={!canEditCierre || isCelularRepetido}
                      className="block w-full py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="">Pendiente (por defecto)</option>
                      <option value={EstadoCierre.CAPTACION_EN_TRAMITE}>
                        Captación en trámite: proceso en curso
                      </option>
                      <option value={EstadoCierre.PENDIENTE}>
                        Pendiente: captado, falta cierre
                      </option>
                      <option value={EstadoCierre.EN_SEGUIMIENTO}>
                        En seguimiento: propiedad en promoción
                      </option>
                      <option value={EstadoCierre.DESCARTADO}>
                        Descartado: no procede
                      </option>
                      {!isCommercialForm && (
                        <>
                          <option value={EstadoCierre.CERRADO}>
                            Cerrado: genera bono por cierre
                          </option>
                          <option value={EstadoCierre.LIQUIDADO}>
                            Liquidado: bono pagado en planilla
                          </option>
                        </>
                      )}
                    </select>
                    {!canEditCierre && (
                      <p className="text-xs text-slate-400 mt-1">
                        El control de cierre está reservado al administrador.
                      </p>
                    )}
                  </div>

                  {/* Bono por cierre: visible únicamente para Admin en modalidad BASICO_BONOS */}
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
                        Se asigna automáticamente según el tipo de operación y la configuración vigente.
                      </p>
                    </div>
                  )}

                  {!isCommercialForm &&
                    (estadoCierre === EstadoCierre.CERRADO ||
                      estadoCierre === EstadoCierre.LIQUIDADO) && (
                      <div className="sm:col-span-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="input_fecha_cierre" className="text-xs font-bold text-slate-300">
                            Fecha del cierre comercial
                          </label>
                          <FieldTag kind="obligatorio" />
                        </div>
                        <input
                          type="date"
                          id="input_fecha_cierre"
                          value={fechaCierre}
                          onChange={(e) => setFechaCierre(e.target.value)}
                          disabled={!canEditCierre || isCelularRepetido}
                          className="block w-full sm:max-w-xs py-2.5 px-3 text-sm bg-[#111A2E] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
                        />
                      </div>
                    )}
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
                  disabled={isCelularRepetido || activeAsistentes.length === 0}
                  className="flex-1 sm:flex-none sm:min-w-[200px] flex items-center justify-center gap-2 bg-[#004CE6] hover:bg-[#003EC2] text-white py-2.5 px-6 rounded-lg font-bold text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  id="submit_cita_btn"
                >
                  <PlusCircle className="w-4 h-4" />
                  {editingId ? 'Guardar cambios' : 'Guardar registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* VISTA DE REGISTROS */
        <div className="w-full space-y-5">
          {/* Panel de búsqueda, filtros y resumen de bonos */}
          <div className="bg-[#111A2E] p-4 sm:p-5 rounded-2xl border border-[#1E2D4A] space-y-4" id="filters_panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Filter className="w-4 h-4 text-sky-400" />
                Búsqueda y filtros de registros
              </h2>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#16223B] hover:bg-[#1E2D4A] text-sky-300 border border-[#2A3B5C] rounded-lg text-xs font-bold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Limpiar filtros
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Buscador */}
              <div className="relative lg:col-span-2">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Buscar por cliente, colaborador, dirección, distrito o celular..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(capitalizeWords(e.target.value))}
                  className="pl-9 pr-8 py-2.5 w-full text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 placeholder-slate-400 text-white"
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

              {/* Filtro Colaborador (solo Administrador) */}
              {isAdmin && (
                <div>
                  <select
                    value={filterAsistente}
                    onChange={(e) => setFilterAsistente(e.target.value)}
                    className="py-2.5 px-3 w-full text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                  >
                    <option value="TODOS">Todos los colaboradores</option>
                    {asistentes.map((as) => (
                      <option key={as.id} value={as.id}>
                        {as.nombreCompleto}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Filtro Estado Cita */}
              <div>
                <select
                  value={filterEstadoCita}
                  onChange={(e) => setFilterEstadoCita(e.target.value)}
                  className="py-2.5 px-3 w-full text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                >
                  <option value="TODOS">Todos los estados de cita</option>
                  <option value={EstadoCita.PROSPECTO}>Prospecto</option>
                  <option value={EstadoCita.REPROGRAMAR}>Reprogramar</option>
                  <option value={EstadoCita.AGENDADA}>Agendada</option>
                  <option value={EstadoCita.REALIZADA}>Exitosa</option>
                  <option value={EstadoCita.CANCELADA}>Cancelada</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-center">
              <div className="lg:col-span-2">
                <select
                  value={filterEstadoCierre}
                  onChange={(e) => setFilterEstadoCierre(e.target.value)}
                  className="py-2.5 px-3 w-full text-sm bg-[#0B1120] border border-[#2A3B5C] rounded-lg focus:outline-none focus:border-sky-400 text-white"
                >
                  <option value="TODOS">Todos los estados de cierre</option>
                  <option value={EstadoCierre.CAPTACION_EN_TRAMITE}>Captación en trámite</option>
                  <option value={EstadoCierre.PENDIENTE}>Pendiente de cierre</option>
                  <option value={EstadoCierre.EN_SEGUIMIENTO}>En seguimiento</option>
                  <option value={EstadoCierre.DESCARTADO}>Descartado</option>
                  <option value={EstadoCierre.CERRADO}>Cerrado</option>
                  <option value={EstadoCierre.LIQUIDADO}>Liquidado</option>
                </select>
              </div>

              {/* Resumen cuantitativo: montos de bonos visibles únicamente para Administrador */}
              <div className={`lg:col-span-2 grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-1'} gap-2 text-xs`}>
                <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg px-3 py-2">
                  <span className="text-slate-400 block">Registros encontrados</span>
                  <span className="text-sm font-bold text-white tabular-nums">{filteredCitas.length}</span>
                </div>
                {isAdmin && (
                  <>
                    <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg px-3 py-2">
                      <span className="text-slate-400 block">Bonos estimados</span>
                      <span className="text-sm font-bold text-sky-300 tabular-nums">
                        {formatPEN(summaryBonos.estimados)}
                      </span>
                    </div>
                    <div className="bg-[#0B1120] border border-emerald-500/30 rounded-lg px-3 py-2">
                      <span className="text-emerald-300 block">Bonos generados</span>
                      <span className="text-sm font-bold text-emerald-400 tabular-nums">
                        {formatPEN(summaryBonos.generadosTotal)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Contenedor de listado */}
          <div
            className="bg-[#111A2E] rounded-2xl border border-[#1E2D4A] shadow-xl overflow-hidden"
            id="citas_table_wrapper"
          >
            {filteredCitas.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Info className="w-8 h-8 text-slate-500 mx-auto" />
                <h3 className="text-base font-bold text-slate-200">No se encontraron registros</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  {hasActiveFilters
                    ? 'No hay registros que coincidan con los filtros aplicados.'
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
                {/* Vista móvil y tablet (< lg): tarjetas adaptables sin desborde */}
                <div className="lg:hidden divide-y divide-[#1E2D4A]">
                  {sortedCitas.map((cita) => {
                    const alertActive = isReprogramadaAlert(cita);
                    const isGenerated =
                      cita.estadoCierre === EstadoCierre.CERRADO ||
                      cita.estadoCierre === EstadoCierre.LIQUIDADO;
                    const isDiscarded =
                      cita.estadoCierre === EstadoCierre.DESCARTADO ||
                      cita.estadoCita === EstadoCita.CANCELADA;

                    return (
                      <div key={cita.id} className="p-4 space-y-3">
                        {/* Cabecera móvil: Cliente + badges de estado */}
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white">
                              {cita.clienteNombre || 'Sin nombre registrado'}
                            </p>
                            <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                              {cita.clienteCelular} · {cita.asistenteNombre}
                            </p>
                            {alertActive && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 text-amber-300 text-xs font-bold rounded border border-amber-500/40 animate-pulse mt-1.5">
                                <Phone className="w-3 h-3 text-amber-400" />
                                ¡VOLVER A LLAMAR HOY!
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded text-xs font-bold ${getCitaBadge(
                                cita.estadoCita
                              )}`}
                            >
                              {getCitaLabel(cita.estadoCita)}
                            </span>
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded text-xs ${getCierreBadge(
                                cita.estadoCierre
                              )}`}
                            >
                              {getCierreLabel(cita.estadoCierre)}
                            </span>
                          </div>
                        </div>

                        {/* Bloque fechas */}
                        <div className="bg-[#0B1120] border border-[#1E2D4A] rounded-lg p-3 space-y-1.5 text-xs">
                          <div className="flex justify-between text-slate-300">
                            <span>Llamada:</span>
                            <span className="font-bold tabular-nums">
                              {formatToDDMMYYYY(cita.fechaLlamada)}{' '}
                              {cita.horaLlamada ? `(${cita.horaLlamada})` : ''}
                            </span>
                          </div>
                          {cita.estadoCita === EstadoCita.REPROGRAMAR && cita.fechaNuevaLlamada && (
                            <div
                              className={`text-amber-300 font-bold text-xs flex items-center justify-between p-1.5 rounded border border-amber-500/40 ${
                                alertActive
                                  ? 'animate-pulse bg-amber-900/80 border-amber-400 text-amber-200'
                                  : 'bg-amber-950/60'
                              }`}
                            >
                              <span>Re-Llamar:</span>
                              <span className="tabular-nums">{formatToDDMMYYYY(cita.fechaNuevaLlamada)}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-slate-200">
                            <span>Cita:</span>
                            <span className="font-bold tabular-nums">
                              {cita.fechaCita
                                ? `${formatToDDMMYYYY(cita.fechaCita)} ${cita.horaCita || ''}`
                                : 'Sin programar'}
                            </span>
                          </div>
                        </div>

                        {/* Inmueble + Bono (solo admin) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-slate-300 min-w-0">
                            <span className="text-emerald-300 font-bold">
                              {cita.distritoPropiedad || 'Distrito por definir'}
                            </span>
                            <span className="text-slate-400">
                              {' '}
                              · {cita.tipoPropiedad} · {cita.tipoOperacion}
                            </span>
                            {cita.direccionPropiedad && (
                              <p className="text-slate-400 truncate mt-0.5">{cita.direccionPropiedad}</p>
                            )}
                          </div>
                          {isAdmin && (
                            <div className="text-right">
                              {cita.modalidadOrigen === 'COMISION_CIERRE' ? (
                                <span className="inline-flex px-2 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-500/30 font-bold text-[11px]">
                                  Comisión s/ cierre
                                </span>
                              ) : (
                                <>
                                  <span className="text-xs text-slate-400 block">
                                    {isGenerated
                                      ? 'Bono generado'
                                      : isDiscarded
                                      ? 'No aplica'
                                      : 'Bono estimado'}
                                  </span>
                                  <span
                                    className={`text-sm font-bold tabular-nums ${
                                      isGenerated
                                        ? 'text-emerald-400'
                                        : isDiscarded
                                        ? 'text-slate-500 line-through'
                                        : 'text-sky-300'
                                    }`}
                                  >
                                    {formatPEN(cita.montoBono)}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Acciones identificables */}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-[#1E2D4A]">
                          {onPromoteCitaToOperacion &&
                            (cita.modalidadOrigen === 'COMISION_CIERRE' ||
                              getEffectiveModalidad(
                                asistentes.find((a) => a.id === cita.asistenteId)
                              ) === 'COMISION_CIERRE') && (
                              <button
                                type="button"
                                onClick={() => onPromoteCitaToOperacion(cita)}
                                className="px-3 py-1.5 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Briefcase className="w-3.5 h-3.5" />
                                {operaciones.some((o) => o.citaId === cita.id)
                                  ? 'Ver operación'
                                  : 'Crear operación'}
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setViewingCita(cita)}
                            className="px-3 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Ver
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleEdit(cita)}
                              className="px-3 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" />
                              Editar
                            </button>
                          )}

                          {canDelete &&
                            (deleteConfirmId === cita.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(cita.id)}
                                  className="px-3 py-1.5 text-xs font-bold bg-rose-600 text-white rounded-lg cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="px-3 py-1.5 text-xs font-bold bg-[#1E2D4A] text-slate-300 rounded-lg cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(cita.id)}
                                className="px-3 py-1.5 bg-[#0B1120] hover:bg-rose-950/40 border border-[#2A3B5C] hover:border-rose-500/40 text-rose-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Eliminar
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Vista escritorio (>= lg): tabla limpia con tipografía Play */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#0B1120] border-b border-[#1E2D4A] text-slate-300 text-xs font-bold">
                        <th className="py-3.5 px-4">Colaborador</th>
                        <th className="py-3.5 px-4">Llamada / Cita</th>
                        <th className="py-3.5 px-4">Cliente / Contacto</th>
                        <th className="py-3.5 px-4">Dirección / Distrito</th>
                        <th className="py-3.5 px-4">Motivo</th>
                        <th className="py-3.5 px-4">Estado cita</th>
                        <th className="py-3.5 px-4">{isAdmin ? 'Bono / Cierre' : 'Seguimiento'}</th>
                        <th className="py-3.5 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D4A]/70 text-sm text-slate-300">
                      {sortedCitas.map((cita) => {
                        const alertActive = isReprogramadaAlert(cita);
                        const isGenerated =
                          cita.estadoCierre === EstadoCierre.CERRADO ||
                          cita.estadoCierre === EstadoCierre.LIQUIDADO;
                        const isDiscarded =
                          cita.estadoCierre === EstadoCierre.DESCARTADO ||
                          cita.estadoCita === EstadoCita.CANCELADA;
                        const rowModalidad: ModalidadColaborador =
                          cita.modalidadOrigen ||
                          getEffectiveModalidad(
                            asistentes.find((a) => a.id === cita.asistenteId)
                          );
                        const isCommercialRow = rowModalidad === 'COMISION_CIERRE';
                        const linkedOp = operaciones.find((o) => o.citaId === cita.id);

                        return (
                          <tr
                            key={cita.id}
                            className="transition-colors hover:bg-[#1E2D4A]/35"
                            id={`cita_row_${cita.id}`}
                          >
                            {/* Colaborador */}
                            <td className="py-3.5 px-4">
                              <span className="font-bold text-white text-sm block">
                                {cita.asistenteNombre}
                              </span>
                              {isAdmin && (
                                <span
                                  className={`inline-flex mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    isCommercialRow
                                      ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/35'
                                      : 'bg-sky-950/40 text-sky-300 border-sky-500/30'
                                  }`}
                                >
                                  {getModalidadShortLabel(rowModalidad)}
                                </span>
                              )}
                            </td>

                            {/* Llamada / Cita */}
                            <td className="py-3.5 px-4 tabular-nums">
                              <div className="text-slate-300 text-xs flex items-center gap-1 mb-1">
                                <span className="font-bold text-slate-200">Llamada:</span>{' '}
                                {formatToDDMMYYYY(cita.fechaLlamada)}{' '}
                                {cita.horaLlamada ? `(${cita.horaLlamada})` : ''}
                              </div>
                              {cita.estadoCita === EstadoCita.REPROGRAMAR && cita.fechaNuevaLlamada && (
                                <div
                                  className={`text-amber-300 font-bold text-xs flex items-center gap-1 mb-1 p-1 px-2 rounded border border-amber-500/40 ${
                                    alertActive
                                      ? 'animate-pulse bg-amber-900/90 border-amber-400 text-amber-200'
                                      : 'bg-amber-950/80'
                                  }`}
                                >
                                  <span className="font-bold text-amber-400">Re-Llamar:</span>{' '}
                                  {formatToDDMMYYYY(cita.fechaNuevaLlamada)}
                                </div>
                              )}
                              <div className="text-white font-bold text-sm flex items-center gap-1">
                                <span className="text-slate-400 text-xs font-normal">Cita:</span>{' '}
                                {cita.fechaCita ? (
                                  formatToDDMMYYYY(cita.fechaCita)
                                ) : (
                                  <span className="text-slate-500 font-normal italic text-xs">
                                    Sin programar
                                  </span>
                                )}
                              </div>
                              {cita.horaCita && (
                                <div className="text-xs text-slate-400 pl-8">{cita.horaCita}</div>
                              )}
                            </td>

                            {/* Cliente / Contacto */}
                            <td className="py-3.5 px-4">
                              <div className="flex flex-col gap-1">
                                {cita.clienteNombre ? (
                                  <span className="font-bold text-white text-sm block">
                                    {cita.clienteNombre}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 italic text-xs block">
                                    Sin nombre
                                  </span>
                                )}
                                <span className="text-xs text-slate-300 tabular-nums">
                                  {cita.clienteCelular}
                                </span>
                                {alertActive && (
                                  <span className="inline-flex w-max items-center gap-1 px-2 py-1 bg-amber-500/20 text-amber-300 text-xs font-bold rounded border border-amber-500/40 animate-pulse mt-1">
                                    <Phone className="w-3 h-3 text-amber-400" />
                                    ¡VOLVER A LLAMAR HOY!
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Dirección / Distrito */}
                            <td className="py-3.5 px-4 max-w-xs">
                              {cita.direccionPropiedad ? (
                                <span
                                  className="text-slate-100 text-sm block truncate"
                                  title={cita.direccionPropiedad}
                                >
                                  {cita.direccionPropiedad}
                                </span>
                              ) : (
                                <span className="text-slate-500 text-xs italic block truncate">
                                  Sin dirección
                                </span>
                              )}
                              <div className="flex flex-wrap gap-1.5 mt-1 items-center">
                                {cita.distritoPropiedad && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-950/50 text-emerald-300 text-xs font-bold rounded border border-emerald-500/30">
                                    <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                                    {cita.distritoPropiedad}
                                  </span>
                                )}
                                <span className="text-xs text-slate-400">
                                  {cita.tipoPropiedad} · {cita.tipoOperacion}
                                </span>
                              </div>
                            </td>

                            {/* Motivo */}
                            <td className="py-3.5 px-4">
                              {cita.notas ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#0B1120] text-slate-200 text-xs border border-[#2A3B5C]">
                                  {cita.notas}
                                </span>
                              ) : (
                                <span className="text-slate-500 italic text-xs">Sin especificar</span>
                              )}
                            </td>

                            {/* Estado Cita */}
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex px-2.5 py-1 rounded text-xs font-bold ${getCitaBadge(
                                  cita.estadoCita
                                )}`}
                              >
                                {getCitaLabel(cita.estadoCita)}
                              </span>
                            </td>

                            {/* Bono / Cierre (montos visibles solo para Admin en BASICO_BONOS) */}
                            <td className="py-3.5 px-4">
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex px-2.5 py-1 rounded text-xs ${getCierreBadge(
                                    cita.estadoCierre
                                  )}`}
                                >
                                  {getCierreLabel(cita.estadoCierre)}
                                </span>
                                {isAdmin && !isCommercialRow && (
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`text-sm font-bold tabular-nums ${
                                        isGenerated
                                          ? 'text-emerald-400'
                                          : isDiscarded
                                          ? 'text-slate-500 line-through'
                                          : 'text-sky-300'
                                      }`}
                                    >
                                      {formatPEN(cita.montoBono)}
                                    </span>
                                    <span className="text-xs text-slate-400">
                                      {isGenerated
                                        ? 'Generado'
                                        : isDiscarded
                                        ? 'No aplica'
                                        : 'Estimado'}
                                    </span>
                                  </div>
                                )}
                                {isCommercialRow && (
                                  <div className="text-[11px] text-emerald-300 font-bold">
                                    {linkedOp
                                      ? `Op. ${linkedOp.inmuebleCodigo}`
                                      : 'Comisión s/ cierre'}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Acciones */}
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {onPromoteCitaToOperacion && isCommercialRow && (
                                  <button
                                    type="button"
                                    onClick={() => onPromoteCitaToOperacion(cita)}
                                    className="px-2.5 py-1.5 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    title="Gestionar en Operaciones inmobiliarias"
                                  >
                                    <Briefcase className="w-3.5 h-3.5" />
                                    {linkedOp ? 'Operación' : 'A operación'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setViewingCita(cita)}
                                  className="px-2.5 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Ver detalles del registro"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Ver
                                </button>

                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleEdit(cita)}
                                    className="px-2.5 py-1.5 bg-[#0B1120] hover:bg-[#1E2D4A] border border-[#2A3B5C] text-sky-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    title="Editar registro"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                    Editar
                                  </button>
                                )}

                                {canDelete &&
                                  (deleteConfirmId === cita.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDelete(cita.id)}
                                        className="px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white rounded-lg cursor-pointer"
                                      >
                                        Sí
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteConfirmId(null)}
                                        className="px-2.5 py-1.5 text-xs font-bold bg-[#1E2D4A] text-slate-300 rounded-lg cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirmId(cita.id)}
                                      className="px-2.5 py-1.5 bg-[#0B1120] hover:bg-rose-950/40 border border-[#2A3B5C] hover:border-rose-500/40 text-slate-300 hover:text-rose-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                      title="Eliminar registro"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Eliminar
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
              </>
            )}
          </div>

          {/* Nota operativa (solo Admin) */}
          {isAdmin && (
            <div className="p-4 bg-[#111A2E] border border-[#1E2D4A] rounded-2xl flex gap-3 text-xs sm:text-sm text-slate-300">
              <Coins className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white">Criterio de bonos vs. comisión comercial</p>
                <p className="mt-0.5 text-slate-400">
                  En modalidad <strong>Básico + bonos</strong>, únicamente las citas con cierre concretado («Cerrado» o «Liquidado») generan bono efectivo para planilla. En modalidad <strong>Comisión sobre cierre</strong>, el seguimiento y liquidación se gestionan en <em>Operaciones inmobiliarias</em>.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Visor de Detalles (Solo Lectura) */}
      {viewingCita && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#111A2E] w-full max-w-2xl rounded-2xl shadow-2xl border border-[#1E2D4A] overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#0B1120] px-5 py-4 text-white flex justify-between items-center shrink-0 border-b border-[#1E2D4A]">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#16223B] rounded-xl text-sky-400">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Detalle del registro</h3>
                  <p className="text-xs text-slate-400">Consulta completa del historial del prospecto</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingCita(null)}
                className="p-1.5 hover:bg-[#1E2D4A] rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Cerrar visor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto text-sm text-slate-300">
              <div className={`grid grid-cols-2 ${isAdmin ? 'sm:grid-cols-3' : ''} gap-3 bg-[#0B1120] p-4 rounded-xl border border-[#1E2D4A]`}>
                <div>
                  <span className="text-xs font-bold text-slate-400 block mb-1">Estado de cita</span>
                  <span
                    className={`inline-flex px-2.5 py-1 rounded text-xs font-bold ${getCitaBadge(
                      viewingCita.estadoCita
                    )}`}
                  >
                    {getCitaLabel(viewingCita.estadoCita)}
                  </span>
                </div>

                <div>
                  <span className="text-xs font-bold text-slate-400 block mb-1">Estado de cierre</span>
                  <span
                    className={`inline-flex px-2.5 py-1 rounded text-xs ${getCierreBadge(
                      viewingCita.estadoCierre
                    )}`}
                  >
                    {getCierreLabel(viewingCita.estadoCierre)}
                  </span>
                </div>

                {isAdmin && (
                  <div>
                    <span className="text-xs font-bold text-slate-400 block mb-1">
                      {viewingCita.modalidadOrigen === 'COMISION_CIERRE'
                        ? 'Modalidad'
                        : viewingCita.estadoCierre === EstadoCierre.CERRADO ||
                          viewingCita.estadoCierre === EstadoCierre.LIQUIDADO
                        ? 'Bono generado'
                        : 'Bono estimado'}
                    </span>
                    {viewingCita.modalidadOrigen === 'COMISION_CIERRE' ? (
                      <span className="font-bold text-emerald-400 text-sm block">
                        Comisión s/ cierre
                      </span>
                    ) : (
                      <span className="font-bold text-sky-400 text-base block tabular-nums">
                        {formatPEN(viewingCita.montoBono)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 border-b border-[#1E2D4A] pb-1.5">
                  <User className="w-4 h-4 text-sky-400" />
                  Contacto y colaborador
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0B1120]/70 p-3.5 rounded-xl border border-[#1E2D4A]">
                  <div>
                    <span className="text-xs text-slate-400 block">Nombre del cliente</span>
                    <span className="text-sm font-bold text-white block">
                      {viewingCita.clienteNombre || 'No registrado'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Celular de contacto</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-sm font-bold tabular-nums text-white">
                        {viewingCita.clienteCelular || 'Sin teléfono'}
                      </span>
                      {viewingCita.clienteCelular && (
                        <a
                          href={`https://wa.me/51${viewingCita.clienteCelular.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 bg-emerald-950/50 hover:bg-emerald-900/60 px-2 py-0.5 rounded border border-emerald-500/30 transition-colors"
                        >
                          WhatsApp
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-xs text-slate-400 block">Colaborador responsable</span>
                    <span className="text-sm font-bold text-slate-200">
                      {asistentes.find((a) => a.id === viewingCita.asistenteId)?.nombreCompleto ||
                        viewingCita.asistenteNombre ||
                        'No asignado'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 border-b border-[#1E2D4A] pb-1.5">
                  <MapPin className="w-4 h-4 text-sky-400" />
                  Inmueble y operación
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0B1120]/70 p-3.5 rounded-xl border border-[#1E2D4A]">
                  <div>
                    <span className="text-xs text-slate-400 block">Distrito</span>
                    <span className="text-sm font-bold text-white block">
                      {viewingCita.distritoPropiedad || 'No especificado'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Tipo y operación</span>
                    <span className="text-sm font-bold text-white block">
                      {viewingCita.tipoPropiedad} ·{' '}
                      <span className="text-sky-400">{viewingCita.tipoOperacion}</span>
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-xs text-slate-400 block">Dirección</span>
                    <span className="text-sm text-slate-200 block">
                      {viewingCita.direccionPropiedad || 'Sin dirección especificada'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 border-b border-[#1E2D4A] pb-1.5">
                  <Calendar className="w-4 h-4 text-sky-400" />
                  Fechas de gestión
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#0B1120]/70 p-3.5 rounded-xl border border-[#1E2D4A]">
                  <div>
                    <span className="text-xs text-slate-400 block">Fecha de llamada</span>
                    <span className="text-xs font-bold text-slate-200 block tabular-nums mt-0.5">
                      {viewingCita.fechaLlamada ? formatToDDMMYYYY(viewingCita.fechaLlamada) : 'Sin fecha'}{' '}
                      {viewingCita.horaLlamada ? `(${viewingCita.horaLlamada})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Fecha de cita</span>
                    <span className="text-xs font-bold text-slate-200 block tabular-nums mt-0.5">
                      {viewingCita.fechaCita
                        ? `${formatToDDMMYYYY(viewingCita.fechaCita)} ${
                            viewingCita.horaCita ? `(${viewingCita.horaCita})` : ''
                          }`
                        : 'Sin cita agendada'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Próxima re-llamada</span>
                    <span className="text-xs font-bold text-slate-200 block tabular-nums mt-0.5">
                      {viewingCita.fechaNuevaLlamada
                        ? formatToDDMMYYYY(viewingCita.fechaNuevaLlamada)
                        : 'No requerida'}
                    </span>
                  </div>
                  {viewingCita.fechaCierre && (
                    <div className="sm:col-span-3 pt-2 border-t border-[#1E2D4A]">
                      <span className="text-xs text-slate-400 block">Fecha de cierre comercial</span>
                      <span className="text-xs font-bold text-emerald-400 tabular-nums">
                        {formatToDDMMYYYY(viewingCita.fechaCierre)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 border-b border-[#1E2D4A] pb-1.5">
                  <FileText className="w-4 h-4 text-sky-400" />
                  Motivo de seguimiento
                </h4>
                <div className="bg-[#0B1120]/70 p-3.5 rounded-xl border border-[#1E2D4A]">
                  {viewingCita.notas ? (
                    <span className="inline-block bg-[#16223B] px-3 py-1 rounded-lg border border-[#2A3B5C] text-xs font-bold text-slate-200">
                      {viewingCita.notas}
                    </span>
                  ) : (
                    <span className="text-slate-500 italic text-xs">
                      Sin motivo u observaciones registradas.
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="px-5 py-4 bg-[#0B1120] border-t border-[#1E2D4A] flex justify-between items-center shrink-0">
              <span className="text-xs text-slate-400 tabular-nums">
                Registro #{viewingCita.id.slice(0, 8)}
              </span>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const toEdit = viewingCita;
                      setViewingCita(null);
                      handleEdit(toEdit);
                    }}
                    className="px-3.5 py-2 bg-[#16223B] border border-[#2A3B5C] hover:bg-[#1E2D4A] text-slate-200 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Edit className="w-3.5 h-3.5 text-sky-400" />
                    Editar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingCita(null)}
                  className="px-4 py-2 bg-[#004CE6] hover:bg-[#003EC2] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
