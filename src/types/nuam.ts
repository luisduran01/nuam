export type UserRole = 'admin' | 'operador' | 'consultor' | 'cliente';
export type MarketCode = 'CL' | 'PE' | 'CO' | 'REGIONAL';
export type QualificationMarket = 'CL' | 'PE' | 'CO';
export type QualificationStatus = 'VIGENTE' | 'BORRADOR' | 'PRESENTADO';
export type BatchStatus = 'EXITOSO' | 'CON_ERRORES' | 'PROCESANDO';
export type CurrencyCode = 'CLP' | 'PEN' | 'COP' | 'USD';

export interface NuamUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  market: MarketCode;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface TaxQualification {
  id: string;
  emisor: string;
  rutEmisor: string;
  mercado: QualificationMarket;
  ejercicio: number;
  tipoRenta: string;
  montoBruto: number;
  factor8: number;
  factor10: number;
  factor15: number;
  estado: QualificationStatus;
  ownerId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface QualificationRevision {
  id: string;
  qualificationId: string;
  changedBy: string;
  changedAt: string;
  summary: string;
  changes: Array<{
    field: string;
    from: string;
    to: string;
  }>;
}

export interface BatchRowDetail {
  lineNumber: number;
  emisor: string;
  rutEmisor: string;
  mercado: string;
  ejercicio: number;
  tipoRenta: string;
  montoBruto: number;
  factor8: number;
  factor10: number;
  factor15: number;
  estado: string;
  valid: boolean;
  errors: string[];
}

export interface Dj1948Batch {
  id: string;
  displayId: number;
  fileName: string;
  ejercicio: number;
  processType: string;
  processedCount: number;
  successCount: number;
  errorCount: number;
  estado: BatchStatus;
  ownerId: string;
  uploadedByName: string;
  createdAt: string;
  details?: BatchRowDetail[];
}

export interface AuditLog {
  id: string;
  action: string;
  module: string;
  userName: string;
  userId: string;
  ipAddress: string;
  hashCode: string;
  detail: string;
  createdAt: string;
}

export interface RoleDefinition {
  role: UserRole;
  label: string;
  description: string;
  permissions: {
    viewDashboard: boolean;
    createQualification: boolean;
    editQualification: boolean;
    deleteQualification: boolean;
    uploadDj1948: boolean;
    presentDj1948: boolean;
    exportReports: boolean;
    manageUsers: boolean;
  };
}

export interface DashboardSummary {
  totalCalificaciones: number;
  vigentes: number;
  borrador: number;
  presentadas: number;
  cargasDj1948: number;
  yoyGrowthPct: number;
  totalMontoBruto: number;
  byMarket: Array<{
    market: QualificationMarket;
    label: string;
    count: number;
    montoTotal: number;
  }>;
  byYear: Array<{
    year: number;
    vigentes: number;
    borrador: number;
    presentadas: number;
  }>;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: NuamUser;
  permissions: RoleDefinition['permissions'];
}

export interface TaxIdValidationResult {
  valid: boolean;
  market: QualificationMarket;
  normalized: string;
  authority: string;
  message: string;
  factorSum: number;
  factorWarning: string | null;
}

export interface TaxAnomaly {
  id: string;
  qualificationId: string;
  emisor: string;
  mercado: QualificationMarket;
  severity: 'CRITICO' | 'ADVERTENCIA' | 'INFO';
  code: string;
  message: string;
}

export interface ComplianceDeadline {
  id: string;
  market: QualificationMarket;
  authority: string;
  formCode: string;
  title: string;
  dueDate: string;
  daysRemaining: number;
  status: 'URGENTE' | 'PROXIMO' | 'AL_DIA';
}

export interface WebhookConfig {
  id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  secretHint: string;
  lastTriggeredAt: string | null;
  lastStatus: number | null;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  marketScope: MarketCode;
  permissionScope: 'READ_ONLY' | 'OPERATIONS' | 'ADMIN';
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  active: boolean;
}

export interface ActiveJwtSession {
  tokenId: string;
  userId: string;
  userEmail: string;
  userName: string;
  role: UserRole;
  market: MarketCode;
  issuedAt: string;
  current: boolean;
}

export interface FxRateTable {
  base: 'USD';
  updatedAt: string;
  ratesToUsd: Record<CurrencyCode, number>;
}

export interface FxConversionResult {
  amount: number;
  from: CurrencyCode;
  to: CurrencyCode;
  converted: number;
  rateUsed: number;
  usdEquivalent: number;
}

export interface CsvPreviewRow {
  lineNumber: number;
  emisor: string;
  rutEmisor: string;
  mercado: string;
  ejercicio: number;
  montoBruto: number;
  factorSum: number;
  valid: boolean;
  errors: string[];
}

export interface CsvPreviewResult {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: CsvPreviewRow[];
}

export interface AuditIntegrityReport {
  verified: boolean;
  totalEntries: number;
  validHashes: number;
  checkedAt: string;
  merkleRoot: string;
}
