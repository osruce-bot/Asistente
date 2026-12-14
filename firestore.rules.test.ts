/**
 * Firestore Security Rules — Dirty Dozen Test Specification
 * Run with Firebase Emulator Suite + @firebase/rules-unit-testing when Java/Emulator is available.
 * Each test case maps 1:1 to security_spec.md invariants DD-01..DD-12.
 */

export interface RulesAttackCase {
  id: string;
  description: string;
  actor: {
    uid: string;
    email: string;
    email_verified: boolean;
    role: 'ADMIN' | 'ASISTENTE_BASICO' | 'ASISTENTE_COMERCIAL' | 'INACTIVE';
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: RulesAttackCase[] = [
  {
    id: 'DD-01',
    description: 'Unverified admin email spoof cannot read config_general',
    actor: { uid: 'spoof-1', email: 'osruce@gmail.com', email_verified: false, role: 'ADMIN' },
    operation: 'get',
    path: 'config_general/remax_expo',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Active assistant cannot escalate own role in perfiles_acceso or admins',
    actor: { uid: 'asist-1', email: 'a1@remax.pe', email_verified: true, role: 'ASISTENTE_COMERCIAL' },
    operation: 'update',
    path: 'perfiles_acceso/asist-1',
    payload: { role: 'ADMIN' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Deactivated assistant cannot create new citas',
    actor: { uid: 'asist-off', email: 'off@remax.pe', email_verified: true, role: 'INACTIVE' },
    operation: 'create',
    path: 'citas/cita-unauth',
    payload: { id: 'cita-unauth', ownerId: 'remax_expo' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Active assistant cannot list asistentes collection (PII isolation)',
    actor: { uid: 'asist-1', email: 'a1@remax.pe', email_verified: true, role: 'ASISTENTE_BASICO' },
    operation: 'list',
    path: 'asistentes',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Active assistant cannot read BASICO_BONOS planilla liquidaciones or config_general',
    actor: { uid: 'asist-1', email: 'a1@remax.pe', email_verified: true, role: 'ASISTENTE_BASICO' },
    operation: 'get',
    path: 'liquidaciones/liq-as1-2026-12',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Active assistant cannot read another assistant citas',
    actor: { uid: 'asist-1', email: 'a1@remax.pe', email_verified: true, role: 'ASISTENTE_COMERCIAL' },
    operation: 'get',
    path: 'citas/cita-of-asist-2',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Active assistant cannot enumerate telefonos_registrados',
    actor: { uid: 'asist-1', email: 'a1@remax.pe', email_verified: true, role: 'ASISTENTE_COMERCIAL' },
    operation: 'list',
    path: 'telefonos_registrados',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'BASICO_BONOS assistant cannot access operaciones_comerciales',
    actor: { uid: 'asist-basico', email: 'b1@remax.pe', email_verified: true, role: 'ASISTENTE_BASICO' },
    operation: 'list',
    path: 'operaciones_comerciales',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'COMISION_CIERRE assistant cannot write datos_economicos_operacion',
    actor: { uid: 'asist-com', email: 'c1@remax.pe', email_verified: true, role: 'ASISTENTE_COMERCIAL' },
    operation: 'update',
    path: 'datos_economicos_operacion/op-1',
    payload: { comisionAsistente: 99999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'COMISION_CIERRE assistant cannot self-validate RxH or mark liquidacion PAGADA',
    actor: { uid: 'asist-com', email: 'c1@remax.pe', email_verified: true, role: 'ASISTENTE_COMERCIAL' },
    operation: 'update',
    path: 'liquidaciones_comerciales/liqcom-op-1',
    payload: { rxhEstado: 'VALIDADO', estadoLiquidacion: 'PAGADA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Admin cannot overwrite montoAPagar or datos_economicos once estado is PAGADA',
    actor: { uid: 'admin-1', email: 'osruce@gmail.com', email_verified: true, role: 'ADMIN' },
    operation: 'update',
    path: 'datos_economicos_operacion/op-paid',
    payload: { comisionAsistente: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Shadow field injection on citas and tampering/deletion on audit_logs are denied',
    actor: { uid: 'admin-1', email: 'osruce@gmail.com', email_verified: true, role: 'ADMIN' },
    operation: 'delete',
    path: 'audit_logs/audit-1',
    expected: 'PERMISSION_DENIED',
  },
];
