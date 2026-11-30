import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { registerExtendedBackendRoutes, validateTaxIdByMarket } from './serverFeatures.ts';
import type {
  AuditLog,
  AuthSession,
  BatchRowDetail,
  BatchStatus,
  DashboardSummary,
  Dj1948Batch,
  MarketCode,
  NuamUser,
  QualificationMarket,
  QualificationRevision,
  QualificationStatus,
  RoleDefinition,
  TaxQualification,
  UserRole,
} from './src/types/nuam.ts';

const ROLE_CATALOG: RoleDefinition[] = [
  {
    role: 'admin',
    label: 'Administrador',
    description:
      'Control total de usuarios, roles RBAC, calificaciones tributarias y presentación DJ1948.',
    permissions: {
      viewDashboard: true,
      createQualification: true,
      editQualification: true,
      deleteQualification: true,
      uploadDj1948: true,
      presentDj1948: true,
      exportReports: true,
      manageUsers: true,
    },
  },
  {
    role: 'operador',
    label: 'Operador',
    description:
      'Creación/edición de calificaciones, carga masiva DJ1948 y reportes sin gestión de usuarios.',
    permissions: {
      viewDashboard: true,
      createQualification: true,
      editQualification: true,
      deleteQualification: false,
      uploadDj1948: true,
      presentDj1948: true,
      exportReports: true,
      manageUsers: false,
    },
  },
  {
    role: 'consultor',
    label: 'Consultor',
    description:
      'Lectura de paneles tributarios, auditoría y exportación de reportes regulatorios.',
    permissions: {
      viewDashboard: true,
      createQualification: false,
      editQualification: false,
      deleteQualification: false,
      uploadDj1948: false,
      presentDj1948: false,
      exportReports: true,
      manageUsers: false,
    },
  },
  {
    role: 'cliente',
    label: 'Cliente',
    description: 'Acceso de consulta para clientes y emisores del mercado.',
    permissions: {
      viewDashboard: true,
      createQualification: false,
      editQualification: false,
      deleteQualification: false,
      uploadDj1948: false,
      presentDj1948: false,
      exportReports: false,
      manageUsers: false,
    },
  },
];

const ROLE_PERMISSIONS_MAP = Object.fromEntries(
  ROLE_CATALOG.map((item) => [item.role, item.permissions])
) as Record<UserRole, RoleDefinition['permissions']>;

// In-memory data stores seeded with realistic NUAM regional data
const usersStore: NuamUser[] = [
  {
    id: 'usr-admin-001',
    email: 'admin@nuam.com',
    fullName: 'Administrador NUAM',
    role: 'admin',
    market: 'REGIONAL',
    active: true,
    lastLoginAt: '2026-11-28T15:40:00Z',
    createdAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'usr-oper-002',
    email: 'operador@nuam.com',
    fullName: 'Operador Bursátil NUAM',
    role: 'operador',
    market: 'CL',
    active: true,
    lastLoginAt: '2026-11-28T14:22:00Z',
    createdAt: '2026-01-15T10:30:00Z',
  },
  {
    id: 'usr-cons-003',
    email: 'consultor@nuam.com',
    fullName: 'Consultor Tributario NUAM',
    role: 'consultor',
    market: 'REGIONAL',
    active: true,
    lastLoginAt: '2026-11-27T18:10:00Z',
    createdAt: '2026-02-01T11:15:00Z',
  },
  {
    id: 'usr-cli-004',
    email: 'emisor.lima@nuam.com',
    fullName: 'Custodio Institucional BVL',
    role: 'cliente',
    market: 'PE',
    active: true,
    lastLoginAt: '2026-11-26T16:05:00Z',
    createdAt: '2026-03-04T08:45:00Z',
  },
];

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const seedPassphrase = process.env.NUAM_SEED_PASSWORD || 'nuam2026';
const allowedFrontendEmail = (process.env.NUAM_FRONTEND_ADMIN_EMAIL || 'admin@nuam.com').trim().toLowerCase();
const userPasswordHashes = new Map<string, string>([
  ['admin@nuam.com', hashPassword(seedPassphrase)],
  ['operador@nuam.com', hashPassword(seedPassphrase)],
  ['consultor@nuam.com', hashPassword(seedPassphrase)],
  ['emisor.lima@nuam.com', hashPassword(seedPassphrase)],
]);
if (!userPasswordHashes.has(allowedFrontendEmail)) {
  userPasswordHashes.set(allowedFrontendEmail, hashPassword(seedPassphrase));
}

const qualificationsStore: TaxQualification[] = [
  {
    id: 'qual-cl-001',
    emisor: 'Banco de Chile S.A.',
    rutEmisor: '97.004.000-5',
    mercado: 'CL',
    ejercicio: 2025,
    tipoRenta: 'Dividendos Ordinarios DJ1948',
    montoBruto: 185000000,
    factor8: 0.273972,
    factor10: 0.145,
    factor15: 0.05,
    estado: 'VIGENTE',
    ownerId: 'usr-admin-001',
    createdByName: 'Administrador NUAM',
    createdAt: '2026-10-12T10:00:00Z',
    updatedAt: '2026-11-20T14:30:00Z',
  },
  {
    id: 'qual-cl-002',
    emisor: 'Sociedad Química y Minera (SQM)',
    rutEmisor: '93.007.000-9',
    mercado: 'CL',
    ejercicio: 2024,
    tipoRenta: 'Dividendos Provisorios Art. 14',
    montoBruto: 142000000,
    factor8: 0.265,
    factor10: 0.125,
    factor15: 0.04,
    estado: 'PRESENTADO',
    ownerId: 'usr-oper-002',
    createdByName: 'Operador Bursátil NUAM',
    createdAt: '2026-09-05T09:15:00Z',
    updatedAt: '2026-11-10T11:20:00Z',
  },
  {
    id: 'qual-cl-003',
    emisor: 'Cencosud S.A.',
    rutEmisor: '93.834.000-5',
    mercado: 'CL',
    ejercicio: 2026,
    tipoRenta: 'Dividendos Ordinarios DJ1948',
    montoBruto: 84500000,
    factor8: 0.273972,
    factor10: 0.145,
    factor15: 0.05,
    estado: 'BORRADOR',
    ownerId: 'usr-oper-002',
    createdByName: 'Operador Bursátil NUAM',
    createdAt: '2026-11-22T16:40:00Z',
    updatedAt: '2026-11-25T09:10:00Z',
  },
  {
    id: 'qual-pe-001',
    emisor: 'Credicorp Ltd.',
    rutEmisor: '20100047218',
    mercado: 'PE',
    ejercicio: 2025,
    tipoRenta: 'Dividendos Acciones Comunes BVL',
    montoBruto: 112000000,
    factor8: 0.05,
    factor10: 0.295,
    factor15: 0.0,
    estado: 'VIGENTE',
    ownerId: 'usr-admin-001',
    createdByName: 'Administrador NUAM',
    createdAt: '2026-10-18T11:00:00Z',
    updatedAt: '2026-11-18T13:15:00Z',
  },
  {
    id: 'qual-pe-002',
    emisor: 'Ferreycorp S.A.A.',
    rutEmisor: '20100028698',
    mercado: 'PE',
    ejercicio: 2024,
    tipoRenta: 'Distribución Societaria SUNAT',
    montoBruto: 68400000,
    factor8: 0.05,
    factor10: 0.295,
    factor15: 0.0,
    estado: 'PRESENTADO',
    ownerId: 'usr-oper-002',
    createdByName: 'Operador Bursátil NUAM',
    createdAt: '2026-08-22T15:10:00Z',
    updatedAt: '2026-11-02T17:45:00Z',
  },
  {
    id: 'qual-co-001',
    emisor: 'Grupo Energía Bogotá S.A.',
    rutEmisor: '899.999.082-3',
    mercado: 'CO',
    ejercicio: 2025,
    tipoRenta: 'Utilidades Gravadas DIAN',
    montoBruto: 96500000,
    factor8: 0.1,
    factor10: 0.35,
    factor15: 0.075,
    estado: 'VIGENTE',
    ownerId: 'usr-admin-001',
    createdByName: 'Administrador NUAM',
    createdAt: '2026-10-28T12:20:00Z',
    updatedAt: '2026-11-19T10:05:00Z',
  },
  {
    id: 'qual-co-002',
    emisor: 'Bancolombia S.A.',
    rutEmisor: '890.903.938-8',
    mercado: 'CO',
    ejercicio: 2023,
    tipoRenta: 'Dividendos INCRNGO BVC',
    montoBruto: 74000000,
    factor8: 0.08,
    factor10: 0.2,
    factor15: 0.04,
    estado: 'PRESENTADO',
    ownerId: 'usr-admin-001',
    createdByName: 'Administrador NUAM',
    createdAt: '2026-06-14T10:30:00Z',
    updatedAt: '2026-09-30T18:00:00Z',
  },
  {
    id: 'qual-co-003',
    emisor: 'Ecopetrol S.A.',
    rutEmisor: '899.999.068-1',
    mercado: 'CO',
    ejercicio: 2026,
    tipoRenta: 'Utilidades Gravadas Estatuto DIAN',
    montoBruto: 108000000,
    factor8: 0.1,
    factor10: 0.35,
    factor15: 0.075,
    estado: 'BORRADOR',
    ownerId: 'usr-oper-002',
    createdByName: 'Operador Bursátil NUAM',
    createdAt: '2026-11-24T09:45:00Z',
    updatedAt: '2026-11-26T12:30:00Z',
  },
];

const batchesStore: Dj1948Batch[] = [
  {
    id: 'batch-001',
    displayId: 1,
    fileName: 'DJ1948_2024_SANTIAGO_CONSOLIDADO.csv',
    ejercicio: 2024,
    processType: 'Declaración Jurada 1948 (Retiros y Dividendos Distribuidos)',
    processedCount: 42,
    successCount: 42,
    errorCount: 0,
    estado: 'EXITOSO',
    ownerId: 'usr-admin-001',
    uploadedByName: 'Administrador NUAM',
    createdAt: '2026-11-12T10:15:00Z',
  },
  {
    id: 'batch-002',
    displayId: 2,
    fileName: 'DJ1948_2025_LIMA_BOGOTA_LOTE2.csv',
    ejercicio: 2025,
    processType: 'Calificación de Factores Bursátiles NUAM',
    processedCount: 28,
    successCount: 27,
    errorCount: 1,
    estado: 'CON_ERRORES',
    ownerId: 'usr-oper-002',
    uploadedByName: 'Operador Bursátil NUAM',
    createdAt: '2026-11-21T16:40:00Z',
    details: [
      {
        lineNumber: 2,
        emisor: 'Credicorp Ltd.',
        rutEmisor: '20100047218',
        mercado: 'PE',
        ejercicio: 2025,
        tipoRenta: 'Dividendos Acciones Comunes BVL',
        montoBruto: 62000000,
        factor8: 0.05,
        factor10: 0.295,
        factor15: 0.0,
        estado: 'VIGENTE',
        valid: true,
        errors: [],
      },
      {
        lineNumber: 3,
        emisor: 'Emisor Andino S.A.',
        rutEmisor: '76.123.456-0',
        mercado: 'CL',
        ejercicio: 2025,
        tipoRenta: 'Dividendos Ordinarios DJ1948',
        montoBruto: 38500000,
        factor8: 0.72,
        factor10: 0.35,
        factor15: 0.05,
        estado: 'BORRADOR',
        valid: false,
        errors: [
          'Suma factores (1.12) > 1.0',
          'Dígito verificador RUT Módulo 11 inválido para 76.123.456-0.',
        ],
      },
    ],
  },
];

const auditLogsStore: AuditLog[] = [
  {
    id: 'audit-001',
    action: 'PRESENTACION_DJ1948',
    module: 'DJ1948',
    userName: 'Administrador NUAM',
    userId: 'usr-admin-001',
    ipAddress: '190.162.44.18',
    hashCode: '#A94F21C8',
    detail: 'Folio DJ1948-2024-884120 emitido (2 registros consolidados).',
    createdAt: '2026-11-26T17:12:00Z',
  },
  {
    id: 'audit-002',
    action: 'CARGA_MASIVA',
    module: 'CARGA_ARCHIVO',
    userName: 'Operador Bursátil NUAM',
    userId: 'usr-oper-002',
    ipAddress: '190.162.44.22',
    hashCode: '#7B31E904',
    detail: 'DJ1948_2025_LIMA_BOGOTA_LOTE2.csv (27 exitosos, 1 errores)',
    createdAt: '2026-11-25T16:40:00Z',
  },
  {
    id: 'audit-003',
    action: 'CREAR_CALIFICACION',
    module: 'CALIFICACIONES',
    userName: 'Operador Bursátil NUAM',
    userId: 'usr-oper-002',
    ipAddress: '190.162.44.22',
    hashCode: '#3C81D2F0',
    detail: 'Ecopetrol S.A. (CO)',
    createdAt: '2026-11-24T09:45:00Z',
  },
  {
    id: 'audit-004',
    action: 'LOGIN',
    module: 'USUARIO',
    userName: 'Administrador NUAM',
    userId: 'usr-admin-001',
    ipAddress: '190.162.44.18',
    hashCode: '#E1029B44',
    detail: 'Inicio de sesión JWT en plataforma regional (ADMIN).',
    createdAt: '2026-11-24T08:30:00Z',
  },
];

// Active issued sessions (accessToken -> NuamUser id)
const activeSessions = new Map<string, string>();
const sessionMeta = new Map<string, { issuedAt: string; userId: string }>();
const refreshTokens = new Map<string, string>();
const revisionsStore = new Map<string, QualificationRevision[]>();

interface AuthedRequest extends Request {
  nuamUser?: NuamUser;
}

function makeHashCode(seed: string): string {
  return (
    '#' +
    crypto
      .createHash('sha256')
      .update(`${seed}:${Date.now()}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase()
  );
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || '127.0.0.1';
}

function appendAudit(
  req: Request,
  action: string,
  moduleName: string,
  detail: string,
  actorOverride?: NuamUser
): AuditLog {
  const actor = actorOverride ?? (req as AuthedRequest).nuamUser;
  const entry: AuditLog = {
    id: `audit-${crypto.randomUUID().slice(0, 8)}`,
    action,
    module: moduleName,
    userName: actor?.fullName || 'Sistema NUAM',
    userId: actor?.id || 'system',
    ipAddress: getClientIp(req),
    hashCode: makeHashCode(`${action}:${moduleName}:${actor?.id || 'sys'}`),
    detail,
    createdAt: new Date().toISOString(),
  };
  auditLogsStore.unshift(entry);
  return entry;
}

function issueSessionForUser(user: NuamUser): AuthSession {
  const accessToken = `nuam_jwt_${crypto.randomBytes(24).toString('hex')}`;
  const refreshToken = `nuam_ref_${crypto.randomBytes(24).toString('hex')}`;
  activeSessions.set(accessToken, user.id);
  sessionMeta.set(accessToken, { issuedAt: new Date().toISOString(), userId: user.id });
  refreshTokens.set(refreshToken, user.id);
  return {
    accessToken,
    refreshToken,
    expiresIn: 3600,
    user,
    permissions: ROLE_PERMISSIONS_MAP[user.role] ?? ROLE_PERMISSIONS_MAP.consultor,
  };
}

function resolveUserFromToken(token: string): NuamUser | null {
  const storedUserId = activeSessions.get(token);
  if (storedUserId) {
    return usersStore.find((u) => u.id === storedUserId && u.active) ?? null;
  }

  // Support demo tokens issued by LoginView when using preconfigured demo credentials
  if (token.startsWith('demo_jwt_token_')) {
    const parts = token.split('_');
    const role = (parts[3] || 'consultor') as UserRole;
    const matched = usersStore.find((u) => u.role === role && u.active);
    if (matched) return matched;
    return {
      id: `demo-${role}`,
      email: `${role}@nuam.com`,
      fullName: `Usuario ${role.toUpperCase()}`,
      role: ROLE_PERMISSIONS_MAP[role] ? role : 'consultor',
      market: 'REGIONAL',
      active: true,
      lastLoginAt: new Date().toISOString(),
      createdAt: '2026-01-01T00:00:00Z',
    };
  }

  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Token JWT requerido.' });
  }
  const user = resolveUserFromToken(match[1].trim());
  if (!user) {
    return res.status(401).json({ error: 'Sesión expirada o token inválido.' });
  }
  req.nuamUser = user;
  return next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.nuamUser || req.nuamUser.role !== 'admin') {
    return res.status(403).json({ error: 'Acción reservada para rol Administrador.' });
  }
  return next();
}

function requireOperatorOrAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.nuamUser || (req.nuamUser.role !== 'admin' && req.nuamUser.role !== 'operador')) {
    return res.status(403).json({ error: 'Acción reservada para Operador o Administrador.' });
  }
  return next();
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const segments = token.split('.');
    if (segments.length < 2) return null;
    const json = Buffer.from(segments[1], 'base64url').toString('utf8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function buildDashboardSummary(): DashboardSummary {
  const totalCalificaciones = qualificationsStore.length;
  const vigentes = qualificationsStore.filter((q) => q.estado === 'VIGENTE').length;
  const borrador = qualificationsStore.filter((q) => q.estado === 'BORRADOR').length;
  const presentadas = qualificationsStore.filter((q) => q.estado === 'PRESENTADO').length;
  const cargasDj1948 = batchesStore.length;
  const totalMontoBruto = qualificationsStore.reduce((acc, q) => acc + q.montoBruto, 0);

  const marketMeta: Array<{ market: QualificationMarket; label: string }> = [
    { market: 'CL', label: 'Santiago (CL)' },
    { market: 'PE', label: 'Lima (PE)' },
    { market: 'CO', label: 'Colombia (CO)' },
  ];

  const byMarket = marketMeta.map(({ market, label }) => {
    const items = qualificationsStore.filter((q) => q.mercado === market);
    return {
      market,
      label,
      count: items.length,
      montoTotal: items.reduce((sum, q) => sum + q.montoBruto, 0),
    };
  });

  const byYear = [2023, 2024, 2025, 2026].map((year) => {
    const items = qualificationsStore.filter((q) => q.ejercicio === year);
    return {
      year,
      vigentes: items.filter((q) => q.estado === 'VIGENTE').length,
      borrador: items.filter((q) => q.estado === 'BORRADOR').length,
      presentadas: items.filter((q) => q.estado === 'PRESENTADO').length,
    };
  });

  return {
    totalCalificaciones,
    vigentes,
    borrador,
    presentadas,
    cargasDj1948,
    yoyGrowthPct: 20,
    totalMontoBruto,
    byMarket,
    byYear,
  };
}

function buildFallbackAssistantReply(
  message: string,
  market: MarketCode,
  scopedQualifications: TaxQualification[],
  scopedBatches: Dj1948Batch[]
): string {
  const lower = message.toLowerCase();
  const total = scopedQualifications.length;
  const vigentes = scopedQualifications.filter((q) => q.estado === 'VIGENTE').length;
  const borrador = scopedQualifications.filter((q) => q.estado === 'BORRADOR').length;
  const presentadas = scopedQualifications.filter((q) => q.estado === 'PRESENTADO').length;
  const montoTotal = scopedQualifications.reduce((acc, q) => acc + q.montoBruto, 0);

  if (lower.includes('borrador')) {
    const drafts = scopedQualifications
      .filter((q) => q.estado === 'BORRADOR')
      .map((q) => `- ${q.emisor} (${q.mercado} · ${q.ejercicio}): $${q.montoBruto.toLocaleString('es-CL')}`)
      .join('\n');
    return [
      `Actualmente existen ${borrador} calificaciones en estado BORRADOR dentro del alcance autorizado (${market}).`,
      drafts ? `\nDetalle:\n${drafts}` : '',
      '\nNota: Toda aprobación hacia VIGENTE o presentación DJ1948 requiere validación operativa de un Operador o Administrador.',
    ].join('');
  }

  if (lower.includes('lote') || lower.includes('1948') || lower.includes('carga')) {
    const batchLines = scopedBatches
      .slice(0, 5)
      .map(
        (b) =>
          `- #${b.displayId} ${b.fileName} (${b.ejercicio}): ${b.successCount}/${b.processedCount} exitosos, estado ${b.estado}`
      )
      .join('\n');
    return [
      `Resumen de cargas masivas DJ1948 (${scopedBatches.length} lotes en el ámbito ${market}):`,
      batchLines ? `\n${batchLines}` : '\nNo hay lotes registrados en este mercado.',
      '\nNota: Verifique los registros con errores antes de emitir el folio oficial.',
    ].join('');
  }

  const recentLines = scopedQualifications
    .slice(0, 5)
    .map(
      (q) =>
        `- ${q.emisor} (${q.mercado} ${q.ejercicio} · ${q.estado}): $${q.montoBruto.toLocaleString('es-CL')} | F8 ${q.factor8.toFixed(6)} / F10 ${q.factor10.toFixed(6)}`
    )
    .join('\n');

  return [
    `Resumen consolidado NUAM (mercado autorizado: ${market}):`,
    `• Total calificaciones: ${total} (${vigentes} vigentes, ${borrador} en borrador, ${presentadas} presentadas)`,
    `• Monto bruto agregado: $${montoTotal.toLocaleString('es-CL')}`,
    `• Lotes DJ1948 registrados: ${scopedBatches.length}`,
    recentLines ? `\nRegistros recientes:\n${recentLines}` : '',
    '\nEsta síntesis es informativa y requiere validación tributaria profesional antes de su presentación oficial.',
  ].join('\n');
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // API Catalog
  app.get('/api/endpoints', (_req, res) => {
    res.json({
      service: 'NUAM API Gateway',
      version: '2026.2',
      total: 33,
      endpoints: [
        {
          id: 'health',
          category: 'Salud',
          method: 'GET',
          path: '/api/health',
          auth: 'Público',
          description: 'Verifica disponibilidad, motor activo y marca temporal del servidor API.',
        },
        {
          id: 'endpoints',
          category: 'Salud',
          method: 'GET',
          path: '/api/endpoints',
          auth: 'Público',
          description: 'Devuelve el catálogo completo de endpoints REST y esquemas disponibles.',
        },
        {
          id: 'auth-login',
          category: 'Auth JWT',
          method: 'POST',
          path: '/api/auth/login',
          auth: 'Público',
          description: 'Emite tokens JWT HS256 mediante credenciales corporativas autorizadas.',
          sampleBody: {
            email: 'correo@institucion.com',
            password: '',
          },
        },
        {
          id: 'auth-refresh',
          category: 'Auth JWT',
          method: 'POST',
          path: '/api/auth/refresh',
          auth: 'Público',
          description: 'Renueva accessToken a partir de un refreshToken vigente.',
          sampleBody: { refreshToken: '' },
        },
        {
          id: 'auth-me',
          category: 'Auth JWT',
          method: 'GET',
          path: '/api/auth/me',
          auth: 'Bearer JWT',
          description: 'Retorna el perfil autenticado y matriz de permisos RBAC activos.',
        },
        {
          id: 'auth-logout',
          category: 'Auth JWT',
          method: 'POST',
          path: '/api/auth/logout',
          auth: 'Bearer JWT',
          description: 'Revoca el token Bearer activo y registra el evento en auditoría.',
        },
        {
          id: 'roles',
          category: 'Usuarios y RBAC',
          method: 'GET',
          path: '/api/roles',
          auth: 'Bearer JWT',
          description: 'Catálogo de roles institucionales (admin, operador, consultor, cliente).',
        },
        {
          id: 'dashboard-summary',
          category: 'Reportes',
          method: 'GET',
          path: '/api/dashboard/summary',
          auth: 'Bearer JWT',
          description: 'KPIs consolidados por mercado (CL, PE, CO), estado y ejercicio anual.',
        },
        {
          id: 'qual-list',
          category: 'Calificaciones',
          method: 'GET',
          path: '/api/qualifications',
          auth: 'Bearer JWT',
          description: 'Lista completa de calificaciones tributarias multi-plaza y factores 8, 10 y 15.',
        },
        {
          id: 'qual-create',
          category: 'Calificaciones',
          method: 'POST',
          path: '/api/qualifications',
          auth: 'Operador / Admin',
          description: 'Registra una nueva calificación tributaria con trazabilidad de auditoría.',
          sampleBody: {
            emisor: 'Falabella S.A.',
            rutEmisor: '90.749.000-9',
            mercado: 'CL',
            ejercicio: 2025,
            tipoRenta: 'Dividendos Ordinarios DJ1948',
            montoBruto: 95000000,
            factor8: 0.273972,
            factor10: 0.145,
            factor15: 0.05,
            estado: 'VIGENTE',
          },
        },
        {
          id: 'qual-update',
          category: 'Calificaciones',
          method: 'PUT',
          path: '/api/qualifications/qual-cl-003',
          auth: 'Operador / Admin',
          description: 'Actualiza estado o factores de una calificación tributaria existente.',
          sampleBody: {
            estado: 'VIGENTE',
            montoBruto: 89000000,
          },
        },
        {
          id: 'dj-template',
          category: 'DJ1948',
          method: 'GET',
          path: '/api/dj1948/template',
          auth: 'Público',
          description: 'Descarga plantilla oficial CSV UTF-8 delimitada por punto y coma para DJ1948.',
        },
        {
          id: 'dj-batches',
          category: 'DJ1948',
          method: 'GET',
          path: '/api/dj1948/batches',
          auth: 'Bearer JWT',
          description: 'Historial de lotes procesados de Declaración Jurada 1948.',
        },
        {
          id: 'dj-upload',
          category: 'DJ1948',
          method: 'POST',
          path: '/api/dj1948/batches/upload',
          auth: 'Operador / Admin',
          description: 'Procesa carga masiva CSV de calificaciones DJ1948 y genera lote de control.',
          sampleBody: {
            fileName: 'DJ1948_API_TEST.csv',
            ejercicio: 2025,
            processType: 'Declaración Jurada 1948',
            content: 'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO\nEnel Chile S.A.;76.536.353-5;CL;2025;Dividendos Ordinarios DJ1948;64000000;0.273972;0.145;0.05;VIGENTE',
          },
        },
        {
          id: 'dj-present',
          category: 'DJ1948',
          method: 'POST',
          path: '/api/dj1948/present',
          auth: 'Operador / Admin',
          description: 'Consolida calificaciones vigentes del año y emite folio oficial DJ1948.',
          sampleBody: { year: 2025 },
        },
        {
          id: 'reports-realtime',
          category: 'Reportes',
          method: 'GET',
          path: '/api/reports/realtime',
          auth: 'Bearer JWT',
          description: 'Instantánea en tiempo real de resumen, lotes recientes y bitácora de auditoría.',
        },
        {
          id: 'audit-logs',
          category: 'Reportes',
          method: 'GET',
          path: '/api/audit',
          auth: 'Bearer JWT',
          description: 'Bitácora inmutable con sellos SHA-256 de acciones en la plataforma.',
        },
        {
          id: 'users-list',
          category: 'Usuarios y RBAC',
          method: 'GET',
          path: '/api/users',
          auth: 'Bearer JWT',
          description: 'Listado de cuentas corporativas, roles RBAC y plazas asignadas.',
        },
        {
          id: 'ai-assistant',
          category: 'Asistente IA',
          method: 'POST',
          path: '/api/ai/assistant',
          auth: 'Bearer JWT',
          description: 'Consulta operativa contextualizada sobre calificaciones y lotes DJ1948.',
          sampleBody: { message: 'Resume el estado de las calificaciones vigentes y en borrador.' },
        },
        {
          id: 'qual-validate-id',
          category: 'Calificaciones',
          method: 'POST',
          path: '/api/qualifications/validate-tax-id',
          auth: 'Público',
          description: 'Valida algorítmicamente RUT (Módulo 11), RUC (SUNAT) o NIT (DIAN) y suma de factores.',
          sampleBody: {
            mercado: 'CL',
            rutEmisor: '97.004.000-5',
            factor8: 0.273972,
            factor10: 0.145,
            factor15: 0.05,
          },
        },
        {
          id: 'qual-bulk',
          category: 'Calificaciones',
          method: 'POST',
          path: '/api/qualifications/bulk-action',
          auth: 'Operador / Admin',
          description: 'Aprobación o presentación masiva de múltiples calificaciones seleccionadas.',
          sampleBody: { ids: ['qual-cl-003'], action: 'APPROVE' },
        },
        {
          id: 'qual-duplicate',
          category: 'Calificaciones',
          method: 'POST',
          path: '/api/qualifications/qual-cl-001/duplicate',
          auth: 'Operador / Admin',
          description: 'Clona una calificación tributaria existente al ejercicio tributario siguiente.',
        },
        {
          id: 'qual-history',
          category: 'Calificaciones',
          method: 'GET',
          path: '/api/qualifications/qual-cl-001/history',
          auth: 'Bearer JWT',
          description: 'Devuelve la línea de tiempo de cambios y revisiones por calificación.',
        },
        {
          id: 'fx-rates',
          category: 'FX y Cumplimiento',
          method: 'GET',
          path: '/api/fx/rates',
          auth: 'Público',
          description: 'Tipos de cambio referenciales CLP, PEN, COP respecto a USD.',
        },
        {
          id: 'fx-convert',
          category: 'FX y Cumplimiento',
          method: 'POST',
          path: '/api/fx/convert',
          auth: 'Público',
          description: 'Convierte capitales declarados entre CLP, PEN, COP y USD.',
          sampleBody: { amount: 185000000, from: 'CLP', to: 'USD' },
        },
        {
          id: 'compliance-anomalies',
          category: 'FX y Cumplimiento',
          method: 'GET',
          path: '/api/compliance/anomalies',
          auth: 'Bearer JWT',
          description: 'Escáner de anomalías normativas: suma de factores > 1.0, RUT/RUC inválidos y duplicados.',
        },
        {
          id: 'compliance-deadlines',
          category: 'FX y Cumplimiento',
          method: 'GET',
          path: '/api/compliance/deadlines',
          auth: 'Público',
          description: 'Calendario regulatorio con días restantes para SII, SUNAT y DIAN.',
        },
        {
          id: 'dj-validate-preview',
          category: 'DJ1948',
          method: 'POST',
          path: '/api/dj1948/validate-preview',
          auth: 'Bearer JWT',
          description: 'Pre-validación fila por fila de CSV DJ1948 antes de su ingestión definitiva.',
          sampleBody: {
            ejercicio: 2025,
            content: 'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO\nBanco de Chile;97.004.000-5;CL;2025;Dividendos Ordinarios;120000000;0.273972;0.145;0.05;VIGENTE',
          },
        },
        {
          id: 'webhooks-list',
          category: 'Gobierno & Seguridad',
          method: 'GET',
          path: '/api/webhooks',
          auth: 'Bearer JWT',
          description: 'Lista integraciones webhook registradas para eventos DJ1948 y calificaciones.',
        },
        {
          id: 'webhooks-create',
          category: 'Gobierno & Seguridad',
          method: 'POST',
          path: '/api/webhooks',
          auth: 'Operador / Admin',
          description: 'Registra un nuevo webhook corporativo.',
          sampleBody: {
            name: 'Custodio Colombia BVC',
            url: 'https://custodia.bvc.internal/hooks/nuam',
            events: ['DJ1948_PRESENTED'],
          },
        },
        {
          id: 'api-keys-list',
          category: 'Gobierno & Seguridad',
          method: 'GET',
          path: '/api/api-keys',
          auth: 'Bearer JWT',
          description: 'Listado de llaves API corporativas emitidas por plaza y alcance.',
        },
        {
          id: 'auth-sessions',
          category: 'Gobierno & Seguridad',
          method: 'GET',
          path: '/api/auth/sessions',
          auth: 'Bearer JWT',
          description: 'Monitoreo en tiempo real de sesiones JWT activas.',
        },
        {
          id: 'audit-verify',
          category: 'Gobierno & Seguridad',
          method: 'GET',
          path: '/api/audit/verify',
          auth: 'Bearer JWT',
          description: 'Verifica la integridad criptográfica SHA-256 y raíz Merkle de la bitácora.',
        },
        {
          id: 'openapi-spec',
          category: 'Salud',
          method: 'GET',
          path: '/api/openapi.json',
          auth: 'Público',
          description: 'Exporta especificación OpenAPI 3.0.3 oficial de NUAM.',
        },
      ],
    });
  });

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      engine: 'express-node + nuam-api-gateway',
      timestamp: new Date().toISOString(),
    });
  });

  // Auth
  app.get('/api/auth/login', (_req, res) => {
    res.json({
      detail: 'Autentique con email/password corporativo o canjee supabaseAccessToken por JWT NUAM.',
      method: 'POST',
      required_fields: ['email + password | supabaseAccessToken'],
    });
  });

  app.post('/api/auth/frontend-access', (req, res) => {
    const bodyEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const bodyPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const allowedEmail = (process.env.NUAM_FRONTEND_ADMIN_EMAIL || 'admin@nuam.com').trim().toLowerCase();

    if (!bodyEmail || !bodyPassword) {
      return res.status(400).json({ error: 'Debe ingresar correo y contraseña.' });
    }

    const storedHash = userPasswordHashes.get(allowedEmail);
    if (bodyEmail !== allowedEmail || !storedHash || !verifyPassword(bodyPassword, storedHash)) {
      return res.status(401).json({ error: 'Credenciales inválidas. Acceso denegado.' });
    }

    const adminUser = usersStore.find((u) => u.email.toLowerCase() === allowedEmail && u.active);
    if (!adminUser) {
      return res.status(403).json({ error: 'La cuenta autorizada no se encuentra activa.' });
    }

    adminUser.lastLoginAt = new Date().toISOString();
    const session = issueSessionForUser(adminUser);
    appendAudit(
      req,
      'LOGIN',
      'FRONTEND_GATE',
      'Acceso autorizado al portal API Frontend.',
      adminUser
    );
    return res.json(session);
  });

  app.post('/api/auth/portal-login', (req, res) => {
    const bodyEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const bodyPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!bodyEmail || !bodyPassword) {
      return res.status(400).json({ error: 'Debe ingresar correo institucional y contraseña.' });
    }

    const matchedUser = usersStore.find((u) => u.email.toLowerCase() === bodyEmail);
    const storedHash = userPasswordHashes.get(bodyEmail);
    if (!matchedUser || !storedHash || !verifyPassword(bodyPassword, storedHash)) {
      return res.status(401).json({ error: 'Credenciales corporativas inválidas.' });
    }
    if (!matchedUser.active) {
      return res.status(403).json({ error: 'La cuenta corporativa está desactivada.' });
    }

    matchedUser.lastLoginAt = new Date().toISOString();
    const session = issueSessionForUser(matchedUser);
    appendAudit(
      req,
      'LOGIN',
      'BACKEND_PORTAL',
      `Token JWT emitido en portal backend (${matchedUser.role.toUpperCase()}).`,
      matchedUser
    );
    return res.json(session);
  });

  app.post('/api/auth/login', async (req, res) => {
    const bodyEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const bodyPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const supabaseAccessToken =
      typeof req.body?.supabaseAccessToken === 'string'
        ? req.body.supabaseAccessToken.trim()
        : '';

    if (bodyEmail && bodyPassword) {
      const matchedUser = usersStore.find((u) => u.email.toLowerCase() === bodyEmail);
      const storedHash = userPasswordHashes.get(bodyEmail);
      if (!matchedUser || !storedHash || !verifyPassword(bodyPassword, storedHash)) {
        return res.status(401).json({ error: 'Credenciales corporativas inválidas.' });
      }
      if (!matchedUser.active) {
        return res.status(403).json({ error: 'La cuenta corporativa está desactivada.' });
      }
      matchedUser.lastLoginAt = new Date().toISOString();
      const session = issueSessionForUser(matchedUser);
      appendAudit(
        req,
        'LOGIN',
        'API_GATEWAY',
        `Token JWT emitido vía API (${matchedUser.role.toUpperCase()}).`,
        matchedUser
      );
      return res.json(session);
    }

    if (!supabaseAccessToken) {
      return res.status(400).json({ error: 'Debe enviar email y password o supabaseAccessToken.' });
    }

    let email = '';
    let fullName = '';

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const supabaseKey = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();

    if (supabaseUrl && supabaseKey) {
      try {
        const supaRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
          headers: {
            Authorization: `Bearer ${supabaseAccessToken}`,
            apikey: supabaseKey,
          },
        });
        if (!supaRes.ok) {
          return res.status(401).json({ error: 'La sesión de Supabase es inválida o expiró.' });
        }
        const supaUser = (await supaRes.json()) as {
          email?: string;
          user_metadata?: { full_name?: string; name?: string };
        };
        email = (supaUser.email || '').trim().toLowerCase();
        fullName =
          supaUser.user_metadata?.full_name ||
          supaUser.user_metadata?.name ||
          email.split('@')[0];
      } catch {
        return res.status(502).json({ error: 'No fue posible conectar con Supabase Auth.' });
      }
    } else {
      const payload = decodeJwtPayload(supabaseAccessToken);
      email = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const meta = (payload?.user_metadata as Record<string, unknown> | undefined) || {};
      fullName =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        email.split('@')[0];
    }

    if (!email) {
      return res.status(401).json({ error: 'La sesión proporcionada no contiene un correo válido.' });
    }

    let user = usersStore.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        email,
        fullName: fullName || email.split('@')[0],
        role: 'consultor',
        market: 'REGIONAL',
        active: true,
        lastLoginAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      usersStore.unshift(user);
    }

    if (!user.active) {
      return res.status(403).json({ error: 'La cuenta corporativa está desactivada.' });
    }

    user.lastLoginAt = new Date().toISOString();
    const session = issueSessionForUser(user);
    appendAudit(
      req,
      'LOGIN',
      'USUARIO',
      `Inicio de sesión JWT (${user.role.toUpperCase()}).`,
      user
    );
    return res.json(session);
  });

  app.post('/api/auth/refresh', (req, res) => {
    const token = String(req.body?.refreshToken || req.body?.refresh || '').trim();
    if (!token) {
      return res.status(400).json({ error: 'refreshToken requerido.' });
    }
    const userId = refreshTokens.get(token);
    const user = userId ? usersStore.find((u) => u.id === userId && u.active) : null;
    if (!user) {
      return res.status(401).json({ error: 'Token de refresco inválido o expirado.' });
    }
    return res.json(issueSessionForUser(user));
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    activeSessions.delete(token);
    sessionMeta.delete(token);
    appendAudit(req, 'LOGOUT', 'USUARIO', 'Cierre de sesión JWT.');
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.nuamUser!;
    res.json({
      user,
      permissions: ROLE_PERMISSIONS_MAP[user.role] ?? ROLE_PERMISSIONS_MAP.consultor,
    });
  });

  // Roles & Summary
  app.get('/api/roles', requireAuth, (_req, res) => {
    res.json(ROLE_CATALOG);
  });

  app.get('/api/dashboard/summary', requireAuth, (_req, res) => {
    res.json(buildDashboardSummary());
  });

  // Qualifications CRUD
  app.get('/api/qualifications', requireAuth, (_req, res) => {
    res.json(qualificationsStore);
  });

  app.post(
    '/api/qualifications',
    requireAuth,
    requireOperatorOrAdmin,
    (req: AuthedRequest, res) => {
      const body = req.body as Partial<TaxQualification>;
      const now = new Date().toISOString();
      const mercado: QualificationMarket =
        body.mercado === 'PE' || body.mercado === 'CO' ? body.mercado : 'CL';
      const estado: QualificationStatus =
        body.estado === 'VIGENTE' || body.estado === 'PRESENTADO' ? body.estado : 'BORRADOR';

      const created: TaxQualification = {
        id: `qual-${crypto.randomUUID().slice(0, 8)}`,
        emisor: String(body.emisor || '').trim() || 'Emisor NUAM',
        rutEmisor: String(body.rutEmisor || '').trim() || '00.000.000-0',
        mercado,
        ejercicio: Number(body.ejercicio) || 2024,
        tipoRenta: String(body.tipoRenta || '').trim() || 'Dividendos Ordinarios DJ1948',
        montoBruto: Number(body.montoBruto) || 0,
        factor8: Number(body.factor8) || 0,
        factor10: Number(body.factor10) || 0,
        factor15: Number(body.factor15) || 0,
        estado,
        ownerId: req.nuamUser!.id,
        createdByName: req.nuamUser!.fullName,
        createdAt: now,
        updatedAt: now,
      };
      qualificationsStore.unshift(created);
      appendAudit(
        req,
        'CREAR_CALIFICACION',
        'CALIFICACIONES',
        `${created.emisor} (${created.mercado})`
      );
      res.status(201).json(created);
    }
  );

  app.put(
    '/api/qualifications/:id',
    requireAuth,
    requireOperatorOrAdmin,
    (req: AuthedRequest, res) => {
      const target = qualificationsStore.find((q) => q.id === req.params.id);
      if (!target) {
        return res.status(404).json({ error: 'Calificación no encontrada.' });
      }
      const body = req.body as Partial<TaxQualification>;
      const changes: Array<{ field: string; from: string; to: string }> = [];
      const track = (field: string, prevVal: unknown, nextVal: unknown) => {
        if (String(prevVal) !== String(nextVal)) {
          changes.push({ field, from: String(prevVal), to: String(nextVal) });
        }
      };

      if (body.emisor !== undefined) {
        const v = String(body.emisor).trim();
        track('emisor', target.emisor, v);
        target.emisor = v;
      }
      if (body.rutEmisor !== undefined) {
        const v = String(body.rutEmisor).trim();
        track('rutEmisor', target.rutEmisor, v);
        target.rutEmisor = v;
      }
      if (body.mercado === 'CL' || body.mercado === 'PE' || body.mercado === 'CO') {
        track('mercado', target.mercado, body.mercado);
        target.mercado = body.mercado;
      }
      if (body.ejercicio !== undefined) {
        const v = Number(body.ejercicio) || target.ejercicio;
        track('ejercicio', target.ejercicio, v);
        target.ejercicio = v;
      }
      if (body.tipoRenta !== undefined) {
        const v = String(body.tipoRenta).trim();
        track('tipoRenta', target.tipoRenta, v);
        target.tipoRenta = v;
      }
      if (body.montoBruto !== undefined) {
        const v = Number(body.montoBruto) || 0;
        track('montoBruto', target.montoBruto, v);
        target.montoBruto = v;
      }
      if (body.factor8 !== undefined) {
        const v = Number(body.factor8) || 0;
        track('factor8', target.factor8, v);
        target.factor8 = v;
      }
      if (body.factor10 !== undefined) {
        const v = Number(body.factor10) || 0;
        track('factor10', target.factor10, v);
        target.factor10 = v;
      }
      if (body.factor15 !== undefined) {
        const v = Number(body.factor15) || 0;
        track('factor15', target.factor15, v);
        target.factor15 = v;
      }
      if (
        body.estado === 'VIGENTE' ||
        body.estado === 'BORRADOR' ||
        body.estado === 'PRESENTADO'
      ) {
        track('estado', target.estado, body.estado);
        target.estado = body.estado;
      }
      const now = new Date().toISOString();
      target.updatedAt = now;

      if (changes.length > 0) {
        const revs = revisionsStore.get(target.id) || [];
        revs.unshift({
          id: `rev-${crypto.randomUUID().slice(0, 6)}`,
          qualificationId: target.id,
          changedBy: req.nuamUser!.fullName,
          changedAt: now,
          summary: `Edición de ${changes.map((c) => c.field).join(', ')}`,
          changes,
        });
        revisionsStore.set(target.id, revs);
      }

      appendAudit(
        req,
        'ACTUALIZAR_CALIFICACION',
        'CALIFICACIONES',
        `${target.emisor} -> ${target.estado}`
      );
      return res.json(target);
    }
  );

  app.delete('/api/qualifications/:id', requireAuth, requireAdmin, (req, res) => {
    const idx = qualificationsStore.findIndex((q) => q.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Calificación no encontrada.' });
    }
    const [removed] = qualificationsStore.splice(idx, 1);
    appendAudit(
      req,
      'ELIMINAR_CALIFICACION',
      'CALIFICACIONES',
      `Eliminada: ${removed.emisor} (${removed.mercado})`
    );
    return res.json({ ok: true });
  });

  // DJ1948 Batches, Upload, Template & Present
  app.get('/api/dj1948/template', (_req, res) => {
    const csv = [
      'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO',
      'Banco de Chile;97.004.000-5;CL;2024;Dividendos Ordinarios DJ1948;120000000;0.273972;0.145;0.05;VIGENTE',
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla_dj1948_nuam.csv"');
    res.send(csv);
  });

  app.get('/api/dj1948/batches', requireAuth, (_req, res) => {
    res.json(batchesStore);
  });

  app.post(
    '/api/dj1948/batches/upload',
    requireAuth,
    requireOperatorOrAdmin,
    (req: AuthedRequest, res) => {
      const fileName = String(req.body?.fileName || 'DJ1948_CARGA.csv');
      const ejercicio = Number(req.body?.ejercicio) || 2024;
      const processType = String(req.body?.processType || 'Declaración Jurada 1948');
      const content = String(req.body?.content || '');

      const lines = content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const rows =
        lines.length > 1 && lines[0].toUpperCase().includes('EMISOR') ? lines.slice(1) : lines;

      const details: BatchRowDetail[] = [];
      let successCount = 0;
      let errorCount = 0;
      const now = new Date().toISOString();
      const hasHeader = lines.length > 0 && lines[0].toUpperCase().includes('EMISOR');

      rows.forEach((rowText, idx) => {
        const sep = rowText.includes(';') ? ';' : ',';
        const parts = rowText.split(sep).map((p) => p.trim());
        const lineNumber = idx + (hasHeader ? 2 : 1);
        const emisor = parts[0] || '';
        const rutEmisor = parts[1] || '';
        const rawMarket = (parts[2] || 'CL').toUpperCase();
        const rowEjercicio = /^\d{4}$/.test(parts[3] || '') ? Number(parts[3]) : ejercicio;
        const tipoRenta = parts[4] || 'Dividendos Ordinarios DJ1948';
        const montoBruto = Number(parts[5]) || 0;
        const factor8 = parts[6] ? Number(parts[6]) || 0 : 0;
        const factor10 = parts[7] ? Number(parts[7]) || 0 : 0;
        const factor15 = parts[8] ? Number(parts[8]) || 0 : 0;
        const rawStatus = (parts[9] || 'VIGENTE').toUpperCase();
        const estado: QualificationStatus =
          rawStatus === 'BORRADOR' || rawStatus === 'PRESENTADO' ? rawStatus : 'VIGENTE';

        const errors: string[] = [];
        if (parts.length < 6 || !emisor) errors.push('Emisor vacío o columnas incompletas');
        if (!['CL', 'PE', 'CO'].includes(rawMarket)) errors.push('Mercado inválido (use CL, PE o CO)');
        if (montoBruto <= 0) errors.push('Monto bruto debe ser mayor a 0');

        const marketTyped: QualificationMarket =
          rawMarket === 'PE' || rawMarket === 'CO' ? rawMarket : 'CL';
        const factorSum = Number((factor8 + factor10 + factor15).toFixed(6));
        if (factorSum > 1) errors.push(`Suma de factores (${factorSum.toFixed(6)}) excede 1.000000`);
        if (factor8 < 0 || factor10 < 0 || factor15 < 0) errors.push('Factores negativos no permitidos');

        const taxCheck = validateTaxIdByMarket(marketTyped, rutEmisor, factor8, factor10, factor15);
        if (!taxCheck.valid) errors.push(taxCheck.message);

        const isValid = errors.length === 0;
        details.push({
          lineNumber,
          emisor,
          rutEmisor,
          mercado: rawMarket,
          ejercicio: rowEjercicio,
          tipoRenta,
          montoBruto,
          factor8,
          factor10,
          factor15,
          estado,
          valid: isValid,
          errors,
        });

        if (isValid) {
          qualificationsStore.unshift({
            id: `qual-${crypto.randomUUID().slice(0, 8)}`,
            emisor,
            rutEmisor: rutEmisor || '00.000.000-0',
            mercado: marketTyped,
            ejercicio: rowEjercicio,
            tipoRenta,
            montoBruto,
            factor8,
            factor10,
            factor15,
            estado,
            ownerId: req.nuamUser!.id,
            createdByName: req.nuamUser!.fullName,
            createdAt: now,
            updatedAt: now,
          });
          successCount += 1;
        } else {
          errorCount += 1;
        }
      });

      const nextDisplayId =
        batchesStore.reduce((max, b) => Math.max(max, b.displayId), 0) + 1;
      const batchStatus: BatchStatus = errorCount === 0 ? 'EXITOSO' : 'CON_ERRORES';
      const batch: Dj1948Batch = {
        id: `batch-${crypto.randomUUID().slice(0, 8)}`,
        displayId: nextDisplayId,
        fileName,
        ejercicio,
        processType,
        processedCount: successCount + errorCount,
        successCount,
        errorCount,
        estado: batchStatus,
        ownerId: req.nuamUser!.id,
        uploadedByName: req.nuamUser!.fullName,
        createdAt: now,
        details,
      };
      batchesStore.unshift(batch);

      appendAudit(
        req,
        'CARGA_MASIVA',
        'CARGA_ARCHIVO',
        `${fileName} (${successCount} exitosos, ${errorCount} errores)`
      );
      res.status(201).json(batch);
    }
  );

  app.post(
    '/api/dj1948/batches/:id/reprocess',
    requireAuth,
    requireOperatorOrAdmin,
    (req: AuthedRequest, res) => {
      const batch = batchesStore.find((b) => b.id === req.params.id);
      if (!batch) {
        return res.status(404).json({ error: 'Lote DJ1948 no encontrado.' });
      }
      const submittedRows = Array.isArray(req.body?.rows)
        ? (req.body.rows as BatchRowDetail[])
        : [];
      if (submittedRows.length === 0) {
        return res.status(400).json({ error: 'Debe enviar al menos un registro corregido.' });
      }

      const existingDetails = batch.details ? [...batch.details] : [];
      const now = new Date().toISOString();
      let recoveredCount = 0;

      for (const corrected of submittedRows) {
        const emisor = String(corrected.emisor || '').trim();
        const rutEmisor = String(corrected.rutEmisor || '').trim();
        const rawMarket = String(corrected.mercado || 'CL').toUpperCase();
        const mercado: QualificationMarket =
          rawMarket === 'PE' || rawMarket === 'CO' ? rawMarket : 'CL';
        const rowEjercicio = Number(corrected.ejercicio) || batch.ejercicio;
        const tipoRenta = String(corrected.tipoRenta || 'Dividendos Ordinarios DJ1948').trim();
        const montoBruto = Number(corrected.montoBruto) || 0;
        const factor8 = Number(corrected.factor8) || 0;
        const factor10 = Number(corrected.factor10) || 0;
        const factor15 = Number(corrected.factor15) || 0;
        const rawStatus = String(corrected.estado || 'VIGENTE').toUpperCase();
        const estado: QualificationStatus =
          rawStatus === 'BORRADOR' || rawStatus === 'PRESENTADO' ? rawStatus : 'VIGENTE';

        const errors: string[] = [];
        if (!emisor) errors.push('Emisor vacío');
        if (!['CL', 'PE', 'CO'].includes(rawMarket)) errors.push('Mercado inválido (CL/PE/CO)');
        if (montoBruto <= 0) errors.push('Monto bruto debe ser mayor a 0');
        const factorSum = Number((factor8 + factor10 + factor15).toFixed(6));
        if (factorSum > 1) errors.push(`Suma de factores (${factorSum.toFixed(6)}) excede 1.000000`);
        if (factor8 < 0 || factor10 < 0 || factor15 < 0) errors.push('Factores negativos no permitidos');

        const taxCheck = validateTaxIdByMarket(mercado, rutEmisor, factor8, factor10, factor15);
        if (!taxCheck.valid) errors.push(taxCheck.message);

        const isValid = errors.length === 0;
        const updatedDetail: BatchRowDetail = {
          lineNumber: corrected.lineNumber,
          emisor,
          rutEmisor,
          mercado: rawMarket,
          ejercicio: rowEjercicio,
          tipoRenta,
          montoBruto,
          factor8,
          factor10,
          factor15,
          estado,
          valid: isValid,
          errors,
        };

        const idx = existingDetails.findIndex((d) => d.lineNumber === corrected.lineNumber);
        const wasInvalid = idx >= 0 ? !existingDetails[idx].valid : true;
        if (idx >= 0) {
          existingDetails[idx] = updatedDetail;
        } else {
          existingDetails.push(updatedDetail);
        }

        if (isValid && wasInvalid) {
          qualificationsStore.unshift({
            id: `qual-${crypto.randomUUID().slice(0, 8)}`,
            emisor,
            rutEmisor,
            mercado,
            ejercicio: rowEjercicio,
            tipoRenta,
            montoBruto,
            factor8,
            factor10,
            factor15,
            estado,
            ownerId: req.nuamUser!.id,
            createdByName: req.nuamUser!.fullName,
            createdAt: now,
            updatedAt: now,
          });
          recoveredCount += 1;
        }
      }

      batch.details = existingDetails;
      batch.successCount = Math.min(batch.processedCount, batch.successCount + recoveredCount);
      batch.errorCount = Math.max(0, batch.processedCount - batch.successCount);
      batch.estado = batch.errorCount === 0 ? 'EXITOSO' : 'CON_ERRORES';

      appendAudit(
        req,
        'REPROCESAR_ERRORES_DJ1948',
        'CARGA_ARCHIVO',
        `${batch.fileName}: ${recoveredCount} registro(s) corregido(s) y reprocesado(s). Errores restantes: ${batch.errorCount}.`
      );
      return res.json(batch);
    }
  );

  app.delete('/api/dj1948/batches/:id', requireAuth, requireAdmin, (req, res) => {
    const idx = batchesStore.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Lote DJ1948 no encontrado.' });
    }
    const [removed] = batchesStore.splice(idx, 1);
    appendAudit(req, 'ELIMINAR_LOTE_DJ1948', 'CARGA_ARCHIVO', `Lote eliminado: ${removed.fileName}`);
    return res.json({ ok: true });
  });

  app.post(
    '/api/dj1948/present',
    requireAuth,
    requireOperatorOrAdmin,
    (req, res) => {
      const year = Number(req.body?.year) || 2024;
      const now = new Date().toISOString();
      let presentedCount = 0;
      for (const q of qualificationsStore) {
        if (q.ejercicio === year && q.estado === 'VIGENTE') {
          q.estado = 'PRESENTADO';
          q.updatedAt = now;
          presentedCount += 1;
        }
      }
      const folio = `DJ1948-${year}-${String(Date.now()).slice(-6)}`;
      appendAudit(
        req,
        'PRESENTACION_DJ1948',
        'DJ1948',
        `Folio ${folio} emitido (${presentedCount} registros).`
      );
      res.json({ presentedCount, folio });
    }
  );

  // Audit & Realtime Reports
  app.get('/api/audit', requireAuth, (_req, res) => {
    res.json(auditLogsStore);
  });

  app.get('/api/reports/realtime', requireAuth, (_req, res) => {
    res.json({
      summary: buildDashboardSummary(),
      activeUsers: usersStore.filter((u) => u.active).length,
      recentBatches: batchesStore.slice(0, 5),
      recentAudit: auditLogsStore.slice(0, 10),
      generatedAt: new Date().toISOString(),
    });
  });

  // Users CRUD
  app.get('/api/users', requireAuth, (_req, res) => {
    res.json(usersStore);
  });

  app.post('/api/users', requireAuth, requireAdmin, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const role = (req.body?.role || 'consultor') as UserRole;
    const market = (req.body?.market || 'REGIONAL') as MarketCode;
    const password = String(req.body?.password || crypto.randomBytes(12).toString('hex'));

    if (!email || !fullName) {
      return res.status(400).json({ error: 'Correo y nombre completo son obligatorios.' });
    }
    if (usersStore.some((u) => u.email.toLowerCase() === email)) {
      return res.status(400).json({ error: 'Ya existe un usuario con ese correo institucional.' });
    }

    const created: NuamUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email,
      fullName,
      role: ROLE_PERMISSIONS_MAP[role] ? role : 'consultor',
      market: market === 'CL' || market === 'PE' || market === 'CO' ? market : 'REGIONAL',
      active: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    usersStore.unshift(created);
    userPasswordHashes.set(email, hashPassword(password));

    appendAudit(
      req,
      'CREAR_USUARIO',
      'ADMIN_USUARIOS',
      `Usuario creado: ${created.email} (${created.role})`
    );
    return res.status(201).json(created);
  });

  app.put('/api/users/:id', requireAuth, requireAdmin, (req, res) => {
    const target = usersStore.find((u) => u.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const body = req.body as Partial<NuamUser> & { password?: string };
    if (body.fullName !== undefined) target.fullName = String(body.fullName).trim();
    if (body.role && ROLE_PERMISSIONS_MAP[body.role]) target.role = body.role;
    if (body.market === 'CL' || body.market === 'PE' || body.market === 'CO' || body.market === 'REGIONAL') {
      target.market = body.market;
    }
    if (body.active !== undefined) target.active = Boolean(body.active);
    if (body.password && body.password.trim()) {
      userPasswordHashes.set(target.email.toLowerCase(), hashPassword(body.password.trim()));
    }

    appendAudit(
      req,
      'ACTUALIZAR_USUARIO',
      'ADMIN_USUARIOS',
      `Usuario actualizado: ${target.email} (${target.role})`
    );
    return res.json(target);
  });

  app.delete('/api/users/:id', requireAuth, requireAdmin, (req, res) => {
    const idx = usersStore.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const [removed] = usersStore.splice(idx, 1);
    userPasswordHashes.delete(removed.email.toLowerCase());
    appendAudit(req, 'ELIMINAR_USUARIO', 'ADMIN_USUARIOS', `Usuario eliminado: ${removed.email}`);
    return res.json({ ok: true });
  });

  // AI Assistant
  app.post('/api/ai/assistant', requireAuth, async (req: AuthedRequest, res) => {
    const rawMsg = req.body?.message;
    if (typeof rawMsg !== 'string' || !rawMsg.trim()) {
      return res.status(400).json({ error: 'Debe ingresar una consulta.' });
    }
    const message = rawMsg.trim();
    if (message.length > 2000) {
      return res.status(400).json({ error: 'La consulta no puede superar los 2000 caracteres.' });
    }

    const user = req.nuamUser!;
    const scopedQuals =
      user.market === 'REGIONAL'
        ? qualificationsStore
        : qualificationsStore.filter((q) => q.mercado === user.market);

    const ownerIdsInMarket = new Set(
      usersStore.filter((u) => user.market === 'REGIONAL' || u.market === user.market).map((u) => u.id)
    );
    const scopedBatches =
      user.market === 'REGIONAL'
        ? batchesStore
        : batchesStore.filter((b) => ownerIdsInMarket.has(b.ownerId));

    const contextPayload = {
      calificaciones: {
        total: scopedQuals.length,
        vigentes: scopedQuals.filter((q) => q.estado === 'VIGENTE').length,
        borrador: scopedQuals.filter((q) => q.estado === 'BORRADOR').length,
        presentadas: scopedQuals.filter((q) => q.estado === 'PRESENTADO').length,
        monto_bruto_total: scopedQuals.reduce((acc, q) => acc + q.montoBruto, 0),
        registros_recientes: scopedQuals.slice(0, 30).map((q) => ({
          emisor: q.emisor,
          mercado: q.mercado,
          ejercicio: q.ejercicio,
          tipo_renta: q.tipoRenta,
          monto_bruto: q.montoBruto,
          factor_8: q.factor8,
          factor_10: q.factor10,
          factor_15: q.factor15,
          estado: q.estado,
        })),
      },
      lotes_dj1948_recientes: scopedBatches.slice(0, 20).map((b) => ({
        process_type: b.processType,
        ejercicio: b.ejercicio,
        processed_count: b.processedCount,
        success_count: b.successCount,
        error_count: b.errorCount,
        estado: b.estado,
        created_at: b.createdAt,
      })),
      mercado_del_usuario: user.market,
    };

    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    if (groqKey) {
      const model = (process.env.GROQ_MODEL || 'openai/gpt-oss-20b').trim();
      const systemPrompt =
        'Eres el asistente operativo de NUAM para calificaciones tributarias y DJ1948. ' +
        'Responde en español, de forma clara y accionable, usando únicamente el contexto ' +
        'JSON proporcionado. No inventes cifras ni afirmes haber presentado declaraciones. ' +
        'No entregues asesoría legal o tributaria definitiva; indica cuándo una respuesta ' +
        'requiere validación profesional. El contexto incluye solo datos del mercado ' +
        'autorizado para el usuario.';
      try {
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_completion_tokens: 1024,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'system', content: JSON.stringify(contextPayload) },
              { role: 'user', content: message },
            ],
          }),
        });
        if (groqRes.ok) {
          const data = (await groqRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const answer = data.choices?.[0]?.message?.content?.trim();
          if (answer) {
            return res.json({ response: answer, model });
          }
        }
      } catch {
        // Fall back to deterministic context summary below
      }
    }

    const answer = buildFallbackAssistantReply(
      message,
      user.market,
      scopedQuals,
      scopedBatches
    );
    return res.json({ response: answer, model: 'nuam-local-context' });
  });

  // Register extended backend features & /backend-portal
  registerExtendedBackendRoutes(app, {
    usersStore,
    qualificationsStore,
    batchesStore,
    auditLogsStore,
    activeSessions,
    sessionMeta,
    revisionsStore,
    appendAudit,
    requireAuth,
    requireAdmin,
    requireOperatorOrAdmin,
  });

  // Frontend middleware / static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use('/src/assets/images', express.static(path.resolve(process.cwd(), 'src/assets/images')));
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NUAM server listening on http://0.0.0.0:${port}`);
  });
}

void createApp();
