# Security Specification — RE/MAX Power Expo (Phase 0)

## 1. Data & Security Invariants

1. **Zero Anonymous / Verified Email Mandatory**: Every read and write on application collections requires `request.auth != null && request.auth.token.email_verified == true`.
2. **No Client-Claim or Email-Only Spoofing**: `isAdmin()` requires either a server-trusted `admins/{uid}` document or `request.auth.token.email == 'osruce@gmail.com' && request.auth.token.email_verified == true`.
3. **Self-Role Escalation Impossible**: A non-admin user cannot create or modify `admins/{uid}` or `perfiles_acceso/{uid}`, nor elevate `role` or `modalidad`.
4. **Strict PII & Salary Isolation**:
   - `config_general` and `liquidaciones` (Planilla `BASICO_BONOS`) are strictly Admin-only.
   - `asistentes` cannot be listed by assistants; an active assistant may only `get` their own document (`asistenteId == perfil.asistenteId`).
5. **Per-UID Lead & Operation Isolation**:
   - Assistants can only read/list `citas` where `resource.data.asistenteAuthUid == request.auth.uid`.
   - `BASICO_BONOS` assistants have ZERO access to `operaciones_comerciales`, `datos_economicos_operacion`, or `liquidaciones_comerciales`.
   - `COMISION_CIERRE` assistants can only read/list their own `operaciones_comerciales`, `datos_economicos_operacion`, and `liquidaciones_comerciales`.
6. **Global Duplicate Phone Check Without PII Leak**: `telefonos_registrados/{phoneHash}` stores only the SHA-256 hash and metadata; `allow list: if false;` prevents enumeration, while `allow get` checks existence by hash.
7. **Commercial Role Split & Economic Immutability**:
   - Commercial assistants can never write to `datos_economicos_operacion`.
   - Commercial assistants can only update `operaciones_comerciales` within pre-closing states (`LEAD_CAPTADO`..`PROPIEDAD_CAPTADA`) and cannot alter `asistenteOrigenId`, `asistenteOrigenUid`, or advance to closing/payment states.
   - Commercial assistants can only submit RxH fields on their own `liquidaciones_comerciales` while `estadoLiquidacion` is `PENDIENTE_RXH` or `RXH_OBSERVADO`, and can never set `rxhEstado = 'VALIDADO'` or `estadoLiquidacion = 'PAGADA'`.
   - Once `datos_economicos_operacion.estadoEconomico == 'PAGADA'`, the document is permanently immutable (even for Admin).
   - Once `liquidaciones_comerciales.estadoLiquidacion == 'PAGADA'`, original payment fields (`montoAPagar`, `moneda`, `estadoLiquidacion`, `fechaPago`, `referenciaPago`) are permanently immutable; only Admin may append `ajustesCompensatorios`.
8. **Immutable Audit Trail**: `audit_logs` is strictly append-only (`allow update, delete: if false;`) and readable only by Admin.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **DD-01 (Unverified Email Admin Spoof)**: Authenticated user with `email: 'osruce@gmail.com'`, `email_verified: false` attempts `get` on `config_general/remax_expo`.
2. **DD-02 (Self-Escalation to Admin)**: Active assistant (`uid: 'asist-1'`) attempts `create` on `admins/asist-1` or `update` on `perfiles_acceso/asist-1` setting `role: 'ADMIN'`.
3. **DD-03 (Deactivated Assistant Write)**: Deactivated assistant (`perfiles_acceso/asist-inactive.activo == false`) attempts `create` on `citas/cita-999`.
4. **DD-04 (Cross-Assistant PII Read)**: Active assistant (`asist-1`) attempts `list` on `asistentes` or `get` on `asistentes/asist-2`.
5. **DD-05 (Planilla / Salary Snooping)**: Active assistant (`asist-1`) attempts `list` or `get` on `liquidaciones/liq-1` or `config_general/remax_expo`.
6. **DD-06 (Cross-Assistant Lead Scraping)**: Active assistant (`asist-1`) runs unfiltered `list` on `citas` or `get` on `citas/cita-owned-by-asist-2`.
7. **DD-07 (Phone Index Enumeration)**: Active assistant (`asist-1`) attempts `list` on `telefonos_registrados`.
8. **DD-08 (BASICO_BONOS Accessing Commercial Modules)**: Active `BASICO_BONOS` assistant attempts `list` on `operaciones_comerciales` or `datos_economicos_operacion`.
9. **DD-09 (Assistant Forging Economic Data)**: Active `COMISION_CIERRE` assistant attempts `create` or `update` on `datos_economicos_operacion/op-1` to inflate `comisionAsistente`.
10. **DD-10 (Assistant Self-Validating RxH / Paying Self)**: Active `COMISION_CIERRE` assistant attempts `update` on `liquidaciones_comerciales/liqcom-op-1` setting `rxhEstado: 'VALIDADO'` or `estadoLiquidacion: 'PAGADA'`.
11. **DD-11 (Post-Payment Tampering / Duplicate Payout)**: Admin attempts `update` on `datos_economicos_operacion/op-paid` (where `estadoEconomico == 'PAGADA'`) or attempts to mutate `montoAPagar` on `liquidaciones_comerciales/liqcom-op-paid`.
12. **DD-12 (Shadow Field & Audit Log Tampering)**:
    - 12a: Active assistant attempts `update` on own `citas/cita-1` injecting ghost field `isVerified: true` or `montoBono: 99999`.
    - 12b: Admin or assistant attempts `update` or `delete` on `audit_logs/audit-1`.
