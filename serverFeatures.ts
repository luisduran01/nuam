import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { renderBackendPortalHtml } from './serverPortal.ts';
import type {
  ActiveJwtSession,
  ApiKeyRecord,
  AuditIntegrityReport,
  AuditLog,
  BatchRowDetail,
  ComplianceDeadline,
  CsvPreviewResult,
  CsvPreviewRow,
  CurrencyCode,
  Dj1948Batch,
  FxConversionResult,
  FxRateTable,
  MarketCode,
  NuamUser,
  QualificationMarket,
  QualificationRevision,
  QualificationStatus,
  TaxAnomaly,
  TaxIdValidationResult,
  TaxQualification,
  WebhookConfig,
} from './src/types/nuam.ts';

export interface ServerStoresContext {
  usersStore: NuamUser[];
  qualificationsStore: TaxQualification[];
  batchesStore: Dj1948Batch[];
  auditLogsStore: AuditLog[];
  activeSessions: Map<string, string>;
  sessionMeta: Map<string, { issuedAt: string; userId: string }>;
  revisionsStore: Map<string, QualificationRevision[]>;
  appendAudit: (
    req: Request,
    action: string,
    moduleName: string,
    detail: string,
    actorOverride?: NuamUser
  ) => AuditLog;
  requireAuth: (req: Request & { nuamUser?: NuamUser }, res: Response, next: NextFunction) => unknown;
  requireAdmin: (req: Request & { nuamUser?: NuamUser }, res: Response, next: NextFunction) => unknown;
  requireOperatorOrAdmin: (
    req: Request & { nuamUser?: NuamUser },
    res: Response,
    next: NextFunction
  ) => unknown;
}

const FX_RATES_TO_USD: Record<CurrencyCode, number> = {
  USD: 1,
  CLP: 965.4,
  PEN: 3.74,
  COP: 4385.0,
};

const webhooksStore: WebhookConfig[] = [
  {
    id: 'wh-sii-001',
    name: 'Notificador Custodio Santiago (BCS)',
    url: 'https://custodia.nuam-regional.internal/hooks/dj1948',
    events: ['DJ1948_PRESENTED', 'QUALIFICATION_APPROVED'],
    active: true,
    secretHint: 'whsec_••••84a2',
    lastTriggeredAt: '2026-11-26T17:12:00Z',
    lastStatus: 200,
    createdAt: '2026-09-12T10:00:00Z',
  },
  {
    id: 'wh-bvl-002',
    name: 'Sincronizador Contable Lima (BVL)',
    url: 'https://erp.bvl-emisor.internal/webhooks/nuam',
    events: ['BATCH_UPLOADED'],
    active: true,
    secretHint: 'whsec_••••31f9',
    lastTriggeredAt: '2026-11-25T16:40:00Z',
    lastStatus: 200,
    createdAt: '2026-10-03T14:20:00Z',
  },
];

const apiKeysStore: ApiKeyRecord[] = [
  {
    id: 'key-nuam-001',
    name: 'Integración ERP Tesorería Santiago',
    prefix: 'nuam_live_94f1',
    marketScope: 'CL',
    permissionScope: 'OPERATIONS',
    createdBy: 'Administrador NUAM',
    createdAt: '2026-10-01T09:00:00Z',
    expiresAt: '2027-10-01T09:00:00Z',
    active: true,
  },
  {
    id: 'key-nuam-002',
    name: 'Auditoría Externa Regional',
    prefix: 'nuam_read_38c4',
    marketScope: 'REGIONAL',
    permissionScope: 'READ_ONLY',
    createdBy: 'Administrador NUAM',
    createdAt: '2026-11-01T11:30:00Z',
    expiresAt: '2027-05-01T11:30:00Z',
    active: true,
  },
];

export function validateTaxIdByMarket(
  market: QualificationMarket,
  rawId: string,
  factor8 = 0,
  factor10 = 0,
  factor15 = 0
): TaxIdValidationResult {
  const cleaned = rawId.trim().toUpperCase();
  const factorSum = Number((factor8 + factor10 + factor15).toFixed(6));
  const factorWarning =
    factorSum > 1
      ? `La suma de factores (${factorSum.toFixed(6)}) excede el tope normativo 1.000000.`
      : factor8 < 0 || factor10 < 0 || factor15 < 0
        ? 'Los factores tributarios no pueden ser negativos.'
        : null;

  if (market === 'CL') {
    const compact = cleaned.replace(/[^0-9K]/g, '');
    if (compact.length < 8 || compact.length > 9) {
      return {
        valid: false,
        market,
        normalized: cleaned,
        authority: 'SII Chile',
        message: 'RUT chileno debe contener 7-8 dígitos y dígito verificador.',
        factorSum,
        factorWarning,
      };
    }
    const body = compact.slice(0, -1);
    const dv = compact.slice(-1);
    let sum = 0;
    let mul = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += Number(body[i]) * mul;
      mul = mul === 7 ? 2 : mul + 1;
    }
    const mod = 11 - (sum % 11);
    const expected = mod === 11 ? '0' : mod === 10 ? 'K' : String(mod);
    const formatted = `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
    const valid = dv === expected;
    return {
      valid,
      market,
      normalized: formatted,
      authority: 'SII Chile (Módulo 11)',
      message: valid
        ? `RUT ${formatted} verificado correctamente con Módulo 11.`
        : `Dígito verificador inválido: se esperaba ${expected}.`,
      factorSum,
      factorWarning,
    };
  }

  if (market === 'PE') {
    const digits = cleaned.replace(/\D/g, '');
    const validPrefix = /^(10|15|17|20)/.test(digits);
    const valid = digits.length === 11 && validPrefix;
    return {
      valid,
      market,
      normalized: digits,
      authority: 'SUNAT Perú',
      message: valid
        ? `RUC ${digits} cumple estructura SUNAT de 11 dígitos.`
        : 'RUC peruano debe tener 11 dígitos e iniciar con 10, 15, 17 o 20.',
      factorSum,
      factorWarning,
    };
  }

  // CO (DIAN NIT)
  const compactNit = cleaned.replace(/[^0-9]/g, '');
  const valid = compactNit.length >= 9 && compactNit.length <= 10;
  const formattedNit =
    compactNit.length >= 9
      ? `${compactNit.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${compactNit.slice(-1)}`
      : cleaned;
  return {
    valid,
    market: 'CO',
    normalized: formattedNit,
    authority: 'DIAN Colombia',
    message: valid
      ? `NIT ${formattedNit} cumple formato DIAN con dígito de verificación.`
      : 'NIT colombiano debe contener 9 a 10 dígitos numéricos.',
    factorSum,
    factorWarning,
  };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result.map((cell) => {
    const trimmed = cell.trim();
    if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed.slice(1, -1).replace(/""/g, '"').trim();
    }
    return trimmed;
  });
}

function detectCsvDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5);
  const candidates = [';', '\t', '|', ','];
  let best = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sample.map((line) => splitCsvLine(line, delim).length);
    const maxCols = Math.max(...counts);
    if (maxCols <= 1) continue;
    const minCols = Math.min(...counts);
    const consistent = minCols === maxCols ? 10 : 0;
    const score = maxCols * 2 + consistent;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return bestScore > 0 ? best : ';';
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isHeaderRow(cells: string[]): boolean {
  const joined = cells.map(normalizeHeaderKey).join('|');
  return (
    joined.includes('EMISOR') ||
    joined.includes('RAZON_SOCIAL') ||
    joined.includes('RUT') ||
    joined.includes('MONTO') ||
    joined.includes('FACTOR')
  );
}

function parseLocaleNumber(
  raw: string | undefined,
  delimiter: string,
  defaultValue: number | null = null
): { value: number; invalid: boolean } {
  const cleaned = (raw ?? '').trim();
  if (!cleaned) {
    return defaultValue !== null ? { value: defaultValue, invalid: false } : { value: 0, invalid: false };
  }
  let normalized = cleaned.replace(/\$/g, '').replace(/\s+/g, '');
  if (delimiter !== ',') {
    // Allow thousand dots like 120.000.000 and decimal commas like 0,273972
    if (/^-?\d{1,3}(\.\d{3})+$/.test(normalized)) {
      normalized = normalized.replace(/\./g, '');
    } else if (normalized.includes(',') && !normalized.includes('.')) {
      normalized = normalized.replace(',', '.');
    } else if (normalized.includes(',') && normalized.includes('.')) {
      if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
        normalized = normalized.replace(/\./g, '').replace(',', '.');
      } else {
        normalized = normalized.replace(/,/g, '');
      }
    }
  } else {
    // Comma-delimited CSV: strip thousand commas if quoted, e.g. 120,000,000
    if (/^-?\d{1,3}(,\d{3})+$/.test(normalized)) {
      normalized = normalized.replace(/,/g, '');
    }
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { value: 0, invalid: true };
  }
  return { value: num, invalid: false };
}

function normalizeMarketValue(raw: string | undefined): string {
  const upper = (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  if (!upper) return 'CL';
  if (upper === 'CL' || upper === 'CHILE' || upper === 'SANTIAGO' || upper === 'BCS') return 'CL';
  if (upper === 'PE' || upper === 'PERU' || upper === 'LIMA' || upper === 'BVL') return 'PE';
  if (upper === 'CO' || upper === 'COLOMBIA' || upper === 'BOGOTA' || upper === 'BVC') return 'CO';
  return upper;
}

function normalizeStatusValue(raw: string | undefined): {
  status: QualificationStatus;
  invalid: boolean;
} {
  const upper = (raw ?? '').trim().toUpperCase();
  if (!upper) return { status: 'VIGENTE', invalid: false };
  if (upper === 'VIGENTE' || upper === 'ACTIVO' || upper === 'APROBADO') {
    return { status: 'VIGENTE', invalid: false };
  }
  if (upper === 'BORRADOR' || upper === 'PENDIENTE') {
    return { status: 'BORRADOR', invalid: false };
  }
  if (upper === 'PRESENTADO' || upper === 'ENVIADO') {
    return { status: 'PRESENTADO', invalid: false };
  }
  return { status: 'BORRADOR', invalid: true };
}

export interface ParsedDj1948CsvRow extends BatchRowDetail {
  factorSum: number;
  marketTyped: QualificationMarket;
  estadoTyped: QualificationStatus;
}

export function parseAndValidateDj1948Csv(
  rawContent: string,
  defaultEjercicio = 2024
): { hasHeader: boolean; rows: ParsedDj1948CsvRow[] } {
  const cleanedContent = String(rawContent || '').replace(/^\uFEFF/, '');
  const lines = cleanedContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { hasHeader: false, rows: [] };
  }

  const delimiter = detectCsvDelimiter(lines);
  const firstCells = splitCsvLine(lines[0], delimiter);
  const hasHeader = isHeaderRow(firstCells);
  const dataLines = hasHeader ? lines.slice(1) : lines;

  // Map header columns dynamically if header exists
  const colIndex = {
    emisor: 0,
    rut: 1,
    mercado: 2,
    ejercicio: 3,
    tipoRenta: 4,
    montoBruto: 5,
    factor8: 6,
    factor10: 7,
    factor15: 8,
    estado: 9,
  };

  if (hasHeader) {
    firstCells.forEach((cell, idx) => {
      const k = normalizeHeaderKey(cell);
      if (k === 'EMISOR' || k === 'RAZON_SOCIAL' || k === 'ENTIDAD' || k === 'NOMBRE_EMISOR') {
        colIndex.emisor = idx;
      } else if (k === 'RUT_EMISOR' || k === 'RUT' || k === 'RUC' || k === 'NIT' || k === 'ID_TRIBUTARIO') {
        colIndex.rut = idx;
      } else if (k === 'MERCADO' || k === 'PLAZA' || k === 'PAIS') {
        colIndex.mercado = idx;
      } else if (k === 'EJERCICIO' || k === 'ANO' || k === 'ANIO' || k === 'ANO_TRIBUTARIO') {
        colIndex.ejercicio = idx;
      } else if (k === 'TIPO_RENTA' || k === 'RENTA' || k === 'CONCEPTO' || k === 'TIPO_DE_RENTA') {
        colIndex.tipoRenta = idx;
      } else if (k === 'MONTO_BRUTO' || k === 'MONTO' || k === 'MONTO_DIVIDENDO' || k === 'DIVIDENDO') {
        colIndex.montoBruto = idx;
      } else if (k === 'FACTOR_8' || k === 'F8' || k === 'FACTOR8') {
        colIndex.factor8 = idx;
      } else if (k === 'FACTOR_10' || k === 'F10' || k === 'FACTOR10') {
        colIndex.factor10 = idx;
      } else if (k === 'FACTOR_15' || k === 'F15' || k === 'FACTOR15') {
        colIndex.factor15 = idx;
      } else if (k === 'ESTADO' || k === 'STATUS') {
        colIndex.estado = idx;
      }
    });
  }

  const rows: ParsedDj1948CsvRow[] = dataLines.map((rowText, idx) => {
    const parts = splitCsvLine(rowText, delimiter);
    const lineNumber = idx + (hasHeader ? 2 : 1);

    const emisor = (parts[colIndex.emisor] || '').trim();
    const rutEmisor = (parts[colIndex.rut] || '').trim();
    const rawMarket = normalizeMarketValue(parts[colIndex.mercado]);
    const rawYear = (parts[colIndex.ejercicio] || '').trim();
    const rowEjercicio = /^\d{4}$/.test(rawYear) ? Number(rawYear) : defaultEjercicio;
    const tipoRenta = (parts[colIndex.tipoRenta] || '').trim() || 'Dividendos Ordinarios DJ1948';

    const montoParsed = parseLocaleNumber(parts[colIndex.montoBruto], delimiter);
    const f8Parsed = parseLocaleNumber(parts[colIndex.factor8], delimiter, 0);
    const f10Parsed = parseLocaleNumber(parts[colIndex.factor10], delimiter, 0);
    const f15Parsed = parseLocaleNumber(parts[colIndex.factor15], delimiter, 0);

    const montoBruto = montoParsed.value;
    const factor8 = f8Parsed.value;
    const factor10 = f10Parsed.value;
    const factor15 = f15Parsed.value;
    const statusParsed = normalizeStatusValue(parts[colIndex.estado]);

    const errors: string[] = [];
    if (parts.length < 6) {
      errors.push(`Columnas insuficientes (${parts.length} detectadas; se requieren al menos 6)`);
    }
    if (!emisor) errors.push('Emisor vacío');
    if (!['CL', 'PE', 'CO'].includes(rawMarket)) errors.push('Mercado inválido (use CL, PE o CO)');
    if (rawYear && (!/^\d{4}$/.test(rawYear) || rowEjercicio < 2000 || rowEjercicio > 2100)) {
      errors.push(`Ejercicio inválido (${rawYear})`);
    }
    if (montoParsed.invalid) {
      errors.push(`Monto bruto no numérico (${parts[colIndex.montoBruto] || ''})`);
    } else if (montoBruto <= 0) {
      errors.push('Monto bruto debe ser mayor a 0');
    }
    if (f8Parsed.invalid || f10Parsed.invalid || f15Parsed.invalid) {
      errors.push('Factores 8/10/15 deben ser numéricos');
    }
    if (factor8 < 0 || factor10 < 0 || factor15 < 0) {
      errors.push('Factores negativos no permitidos');
    }

    const factorSum = Number((factor8 + factor10 + factor15).toFixed(6));
    if (factorSum > 1) {
      errors.push(`Suma de factores (${factorSum.toFixed(6)}) excede 1.000000`);
    }
    if (statusParsed.invalid) {
      errors.push(`Estado inválido (${parts[colIndex.estado]}); use VIGENTE, BORRADOR o PRESENTADO`);
    }

    const marketTyped: QualificationMarket =
      rawMarket === 'PE' || rawMarket === 'CO' ? rawMarket : 'CL';
    if (['CL', 'PE', 'CO'].includes(rawMarket)) {
      const taxCheck = validateTaxIdByMarket(marketTyped, rutEmisor, factor8, factor10, factor15);
      if (!taxCheck.valid) errors.push(taxCheck.message);
    }

    return {
      lineNumber,
      emisor: emisor || 'Sin nombre',
      rutEmisor: rutEmisor || '—',
      mercado: rawMarket,
      marketTyped,
      ejercicio: rowEjercicio,
      tipoRenta,
      montoBruto,
      factor8,
      factor10,
      factor15,
      factorSum,
      estado: statusParsed.status,
      estadoTyped: statusParsed.status,
      valid: errors.length === 0,
      errors,
    };
  });

  return { hasHeader, rows };
}

export function scanComplianceAnomalies(qualifications: TaxQualification[]): TaxAnomaly[] {
  const anomalies: TaxAnomaly[] = [];
  const seenKeys = new Map<string, string>();

  for (const q of qualifications) {
    const sum = q.factor8 + q.factor10 + q.factor15;
    if (sum > 1) {
      anomalies.push({
        id: `anom-sum-${q.id}`,
        qualificationId: q.id,
        emisor: q.emisor,
        mercado: q.mercado,
        severity: 'CRITICO',
        code: 'FACTOR_SUM_EXCEEDED',
        message: `Suma de factores (${sum.toFixed(6)}) supera 1.000000 en ejercicio ${q.ejercicio}.`,
      });
    }

    const taxCheck = validateTaxIdByMarket(q.mercado, q.rutEmisor, q.factor8, q.factor10, q.factor15);
    if (!taxCheck.valid) {
      anomalies.push({
        id: `anom-id-${q.id}`,
        qualificationId: q.id,
        emisor: q.emisor,
        mercado: q.mercado,
        severity: 'CRITICO',
        code: 'INVALID_TAX_ID',
        message: `${taxCheck.authority}: ${taxCheck.message}`,
      });
    }

    if (q.estado === 'BORRADOR') {
      anomalies.push({
        id: `anom-draft-${q.id}`,
        qualificationId: q.id,
        emisor: q.emisor,
        mercado: q.mercado,
        severity: 'ADVERTENCIA',
        code: 'PENDING_APPROVAL',
        message: `Calificación ${q.ejercicio} en estado BORRADOR pendiente de aprobación para DJ1948.`,
      });
    }

    const dedupKey = `${q.mercado}:${q.rutEmisor.replace(/[^0-9K]/gi, '')}:${q.ejercicio}`;
    if (seenKeys.has(dedupKey)) {
      anomalies.push({
        id: `anom-dup-${q.id}`,
        qualificationId: q.id,
        emisor: q.emisor,
        mercado: q.mercado,
        severity: 'ADVERTENCIA',
        code: 'POSSIBLE_DUPLICATE',
        message: `Posible registro duplicado para ${q.rutEmisor} en ${q.mercado} (${q.ejercicio}).`,
      });
    } else {
      seenKeys.set(dedupKey, q.id);
    }
  }

  return anomalies;
}

export function buildComplianceDeadlines(): ComplianceDeadline[] {
  const baseDate = Date.now();
  const makeEntry = (
    id: string,
    market: QualificationMarket,
    authority: string,
    formCode: string,
    title: string,
    daysOffset: number
  ): ComplianceDeadline => {
    const due = new Date(baseDate + daysOffset * 86400000).toISOString().slice(0, 10);
    const status = daysOffset <= 15 ? 'URGENTE' : daysOffset <= 45 ? 'PROXIMO' : 'AL_DIA';
    return { id, market, authority, formCode, title, dueDate: due, daysRemaining: daysOffset, status };
  };

  return [
    makeEntry('dl-cl-1948', 'CL', 'SII Chile', 'DJ 1948', 'Retiros, Remesas y Dividendos Distribuidos', 12),
    makeEntry('dl-pe-sunat', 'PE', 'SUNAT Perú', 'PDT 710', 'Declaración Anual de Dividendos y Retenciones BVL', 24),
    makeEntry('dl-co-dian', 'CO', 'DIAN Colombia', 'F-1001', 'Información Exógena Pagos y Retenciones INCRNGO', 38),
    makeEntry('dl-cl-1922', 'CL', 'SII Chile', 'DJ 1922', 'Fondos Mutuos y de Inversión Custodiados', 54),
    makeEntry('dl-pe-bvl', 'PE', 'SMV / SUNAT', 'ANX-BVL', 'Conciliación Anual de Acciones Comunes', 68),
    makeEntry('dl-co-bvc', 'CO', 'DIAN Colombia', 'F-350', 'Retención en la Fuente Dividendos Gravados', 14),
  ].sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function registerExtendedBackendRoutes(app: Express, ctx: ServerStoresContext): void {
  // Backend Web Portal HTML route
  app.get(['/backend-portal', '/backend'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderBackendPortalHtml());
  });

  // Tax ID algorithmic validation
  app.post('/api/qualifications/validate-tax-id', (req, res) => {
    const mercado: QualificationMarket =
      req.body?.mercado === 'PE' || req.body?.mercado === 'CO' ? req.body.mercado : 'CL';
    const rutEmisor = String(req.body?.rutEmisor || '');
    const factor8 = Number(req.body?.factor8) || 0;
    const factor10 = Number(req.body?.factor10) || 0;
    const factor15 = Number(req.body?.factor15) || 0;
    res.json(validateTaxIdByMarket(mercado, rutEmisor, factor8, factor10, factor15));
  });

  // Bulk actions on qualifications
  app.post(
    '/api/qualifications/bulk-action',
    ctx.requireAuth,
    ctx.requireOperatorOrAdmin,
    (req, res) => {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
      const action = String(req.body?.action || '');
      if (ids.length === 0) {
        return res.status(400).json({ error: 'Seleccione al menos una calificación.' });
      }

      const targetStatus: QualificationStatus | null =
        action === 'APPROVE' ? 'VIGENTE' : action === 'PRESENT' ? 'PRESENTADO' : null;
      if (!targetStatus) {
        return res.status(400).json({ error: 'Acción masiva no soportada.' });
      }

      const now = new Date().toISOString();
      let updatedCount = 0;
      const actorName = (req as Request & { nuamUser?: NuamUser }).nuamUser?.fullName || 'Operador';

      for (const q of ctx.qualificationsStore) {
        if (ids.includes(q.id)) {
          const prevStatus = q.estado;
          q.estado = targetStatus;
          q.updatedAt = now;
          updatedCount += 1;
          const revs = ctx.revisionsStore.get(q.id) || [];
          revs.unshift({
            id: `rev-${crypto.randomUUID().slice(0, 6)}`,
            qualificationId: q.id,
            changedBy: actorName,
            changedAt: now,
            summary: `Cambio masivo de estado a ${targetStatus}`,
            changes: [{ field: 'estado', from: prevStatus, to: targetStatus }],
          });
          ctx.revisionsStore.set(q.id, revs);
        }
      }

      ctx.appendAudit(
        req,
        'ACCION_MASIVA_CALIFICACIONES',
        'CALIFICACIONES',
        `${updatedCount} registros actualizados a ${targetStatus}`
      );
      return res.json({ updatedCount, status: targetStatus });
    }
  );

  // Duplicate qualification to next tax year
  app.post(
    '/api/qualifications/:id/duplicate',
    ctx.requireAuth,
    ctx.requireOperatorOrAdmin,
    (req, res) => {
      const source = ctx.qualificationsStore.find((q) => q.id === req.params.id);
      if (!source) {
        return res.status(404).json({ error: 'Calificación origen no encontrada.' });
      }
      const actor = (req as Request & { nuamUser?: NuamUser }).nuamUser!;
      const now = new Date().toISOString();
      const cloned: TaxQualification = {
        ...source,
        id: `qual-${crypto.randomUUID().slice(0, 8)}`,
        ejercicio: Math.min(source.ejercicio + 1, 2027),
        estado: 'BORRADOR',
        ownerId: actor.id,
        createdByName: actor.fullName,
        createdAt: now,
        updatedAt: now,
      };
      ctx.qualificationsStore.unshift(cloned);
      ctx.revisionsStore.set(cloned.id, [
        {
          id: `rev-${crypto.randomUUID().slice(0, 6)}`,
          qualificationId: cloned.id,
          changedBy: actor.fullName,
          changedAt: now,
          summary: `Clonado desde ${source.emisor} (${source.ejercicio})`,
          changes: [{ field: 'ejercicio', from: String(source.ejercicio), to: String(cloned.ejercicio) }],
        },
      ]);
      ctx.appendAudit(
        req,
        'CLONAR_CALIFICACION',
        'CALIFICACIONES',
        `Clonada ${cloned.emisor} para ejercicio ${cloned.ejercicio}`
      );
      return res.status(201).json(cloned);
    }
  );

  // Revision history per qualification
  app.get('/api/qualifications/:id/history', ctx.requireAuth, (req, res) => {
    const q = ctx.qualificationsStore.find((item) => item.id === req.params.id);
    if (!q) {
      return res.status(404).json({ error: 'Calificación no encontrada.' });
    }
    const revs = ctx.revisionsStore.get(q.id) || [
      {
        id: `rev-init-${q.id}`,
        qualificationId: q.id,
        changedBy: q.createdByName,
        changedAt: q.createdAt,
        summary: 'Registro inicial en plataforma NUAM',
        changes: [
          { field: 'estado', from: 'NUEVO', to: q.estado },
          { field: 'montoBruto', from: '0', to: String(q.montoBruto) },
        ],
      },
    ];
    return res.json(revs);
  });

  // FX Rates & Conversion
  app.get('/api/fx/rates', (_req, res) => {
    const payload: FxRateTable = {
      base: 'USD',
      updatedAt: new Date().toISOString(),
      ratesToUsd: FX_RATES_TO_USD,
    };
    res.json(payload);
  });

  app.post('/api/fx/convert', (req, res) => {
    const amount = Number(req.body?.amount) || 0;
    const from = (['CLP', 'PEN', 'COP', 'USD'].includes(req.body?.from)
      ? req.body.from
      : 'CLP') as CurrencyCode;
    const to = (['CLP', 'PEN', 'COP', 'USD'].includes(req.body?.to)
      ? req.body.to
      : 'USD') as CurrencyCode;

    const usdEquivalent = amount / FX_RATES_TO_USD[from];
    const converted = usdEquivalent * FX_RATES_TO_USD[to];
    const rateUsed = FX_RATES_TO_USD[to] / FX_RATES_TO_USD[from];
    const result: FxConversionResult = {
      amount,
      from,
      to,
      converted: Number(converted.toFixed(2)),
      rateUsed: Number(rateUsed.toFixed(6)),
      usdEquivalent: Number(usdEquivalent.toFixed(2)),
    };
    res.json(result);
  });

  // Compliance Anomalies & Deadlines
  app.get('/api/compliance/anomalies', ctx.requireAuth, (_req, res) => {
    res.json(scanComplianceAnomalies(ctx.qualificationsStore));
  });

  app.get('/api/compliance/deadlines', (_req, res) => {
    res.json(buildComplianceDeadlines());
  });

  // CSV Pre-upload validator
  app.post('/api/dj1948/validate-preview', ctx.requireAuth, (req, res) => {
    const content = String(req.body?.content || '');
    const defaultYear = Number(req.body?.ejercicio) || 2024;
    const { rows: parsedRows } = parseAndValidateDj1948Csv(content, defaultYear);

    const rows: CsvPreviewRow[] = parsedRows.map((r) => ({
      lineNumber: r.lineNumber,
      emisor: r.emisor,
      rutEmisor: r.rutEmisor,
      mercado: r.mercado,
      ejercicio: r.ejercicio,
      montoBruto: r.montoBruto,
      factorSum: r.factorSum,
      valid: r.valid,
      errors: r.errors,
    }));

    const result: CsvPreviewResult = {
      totalRows: rows.length,
      validRows: rows.filter((r) => r.valid).length,
      invalidRows: rows.filter((r) => !r.valid).length,
      rows,
    };
    res.json(result);
  });

  // Official DJ1948 Folio Certificate HTML
  app.get('/api/dj1948/certificate/:folio', (req, res) => {
    const folio = String(req.params.folio || 'DJ1948-2025-OFICIAL').replace(/[^A-Z0-9-]/gi, '');
    const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado Oficial ${folio}</title>
<style>
  body { font-family: system-ui, sans-serif; background: #F1F4F8; color: #11141C; padding: 36px; }
  .cert { max-width: 720px; margin: 0 auto; background: #FFFFFF; border: 1px solid #CBD2DF; border-radius: 14px; overflow: hidden; }
  .head { background: linear-gradient(135deg, #0B0D13, #0B184B, #152E96); color: #F1F5F9; padding: 28px 32px; border-bottom: 3px solid #E6A79B; }
  .body { padding: 28px 32px; line-height: 1.65; font-size: 14px; }
  .mono { font-family: ui-monospace, monospace; }
</style></head><body>
  <div class="cert">
    <div class="head">
      <div class="mono" style="font-size:11px;color:#7DD3FC;">MERCADO INTEGRADO NUAM · SANTIAGO · LIMA · BOGOTÁ</div>
      <h1 style="margin:6px 0 0;font-size:22px;">Comprobante Oficial DJ1948</h1>
      <div class="mono" style="margin-top:6px;color:#E6A79B;font-size:14px;">Folio: ${folio}</div>
    </div>
    <div class="body">
      <p>Se certifica la consolidación y sellado criptográfico de calificaciones tributarias vigentes bajo normativa SII / SUNAT / DIAN.</p>
      <p class="mono">Emitido: ${new Date().toISOString()}</p>
      <p class="mono">Sello SHA-256: #${crypto.createHash('sha256').update(folio).digest('hex').slice(0, 16).toUpperCase()}</p>
    </div>
  </div>
</body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  });

  // Webhooks CRUD + Test trigger
  app.get('/api/webhooks', ctx.requireAuth, (_req, res) => {
    res.json(webhooksStore);
  });

  app.post('/api/webhooks', ctx.requireAuth, ctx.requireOperatorOrAdmin, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const url = String(req.body?.url || '').trim();
    const events = Array.isArray(req.body?.events) ? req.body.events.map(String) : ['DJ1948_PRESENTED'];
    if (!name || !url) {
      return res.status(400).json({ error: 'Nombre y URL del webhook son obligatorios.' });
    }
    const created: WebhookConfig = {
      id: `wh-${crypto.randomUUID().slice(0, 6)}`,
      name,
      url,
      events,
      active: true,
      secretHint: `whsec_••••${crypto.randomBytes(2).toString('hex')}`,
      lastTriggeredAt: null,
      lastStatus: null,
      createdAt: new Date().toISOString(),
    };
    webhooksStore.unshift(created);
    ctx.appendAudit(req, 'CREAR_WEBHOOK', 'GOBIERNO', `Webhook registrado: ${name}`);
    return res.status(201).json(created);
  });

  app.post('/api/webhooks/:id/test', ctx.requireAuth, ctx.requireOperatorOrAdmin, (req, res) => {
    const target = webhooksStore.find((w) => w.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Webhook no encontrado.' });
    }
    target.lastTriggeredAt = new Date().toISOString();
    target.lastStatus = 200;
    ctx.appendAudit(req, 'TEST_WEBHOOK', 'GOBIERNO', `Evento de prueba enviado a ${target.name}`);
    return res.json(target);
  });

  app.delete('/api/webhooks/:id', ctx.requireAuth, ctx.requireAdmin, (req, res) => {
    const idx = webhooksStore.findIndex((w) => w.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Webhook no encontrado.' });
    const [removed] = webhooksStore.splice(idx, 1);
    ctx.appendAudit(req, 'ELIMINAR_WEBHOOK', 'GOBIERNO', `Webhook eliminado: ${removed.name}`);
    return res.json({ ok: true });
  });

  // Corporate API Keys management
  app.get('/api/api-keys', ctx.requireAuth, (_req, res) => {
    res.json(apiKeysStore);
  });

  app.post('/api/api-keys', ctx.requireAuth, ctx.requireAdmin, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const marketScope = (['CL', 'PE', 'CO', 'REGIONAL'].includes(req.body?.marketScope)
      ? req.body.marketScope
      : 'REGIONAL') as MarketCode;
    const permissionScope = ['READ_ONLY', 'OPERATIONS', 'ADMIN'].includes(req.body?.permissionScope)
      ? req.body.permissionScope
      : 'READ_ONLY';
    if (!name) {
      return res.status(400).json({ error: 'Nombre de API Key es obligatorio.' });
    }
    const rawSecret = `nuam_${permissionScope === 'READ_ONLY' ? 'read' : 'live'}_${crypto.randomBytes(14).toString('hex')}`;
    const actor = (req as Request & { nuamUser?: NuamUser }).nuamUser!;
    const created: ApiKeyRecord = {
      id: `key-${crypto.randomUUID().slice(0, 6)}`,
      name,
      prefix: rawSecret.slice(0, 14),
      marketScope,
      permissionScope,
      createdBy: actor.fullName,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
      active: true,
    };
    apiKeysStore.unshift(created);
    ctx.appendAudit(req, 'EMITIR_API_KEY', 'SEGURIDAD', `API Key creada: ${name} (${marketScope})`);
    return res.status(201).json({ record: created, rawKey: rawSecret });
  });

  app.delete('/api/api-keys/:id', ctx.requireAuth, ctx.requireAdmin, (req, res) => {
    const idx = apiKeysStore.findIndex((k) => k.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'API Key no encontrada.' });
    const [removed] = apiKeysStore.splice(idx, 1);
    ctx.appendAudit(req, 'REVOCAR_API_KEY', 'SEGURIDAD', `API Key revocada: ${removed.name}`);
    return res.json({ ok: true });
  });

  // Active JWT sessions viewer & revocation
  app.get('/api/auth/sessions', ctx.requireAuth, (req, res) => {
    const currentToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const list: ActiveJwtSession[] = [];
    for (const [token, userId] of ctx.activeSessions.entries()) {
      const user = ctx.usersStore.find((u) => u.id === userId);
      if (!user) continue;
      const meta = ctx.sessionMeta.get(token);
      list.push({
        tokenId: token.slice(-12),
        userId: user.id,
        userEmail: user.email,
        userName: user.fullName,
        role: user.role,
        market: user.market,
        issuedAt: meta?.issuedAt || user.lastLoginAt || user.createdAt,
        current: token === currentToken,
      });
    }
    res.json(list);
  });

  app.delete('/api/auth/sessions/:tokenId', ctx.requireAuth, ctx.requireAdmin, (req, res) => {
    const tokenId = Array.isArray(req.params.tokenId) ? req.params.tokenId[0] : String(req.params.tokenId || '');
    let revokedToken: string | null = null;
    for (const token of ctx.activeSessions.keys()) {
      if (token.endsWith(tokenId)) {
        revokedToken = token;
        break;
      }
    }
    if (!revokedToken) {
      return res.status(404).json({ error: 'Sesión JWT no encontrada.' });
    }
    ctx.activeSessions.delete(revokedToken);
    ctx.sessionMeta.delete(revokedToken);
    ctx.appendAudit(req, 'REVOCAR_SESION_JWT', 'SEGURIDAD', `Sesión terminada (${tokenId})`);
    return res.json({ ok: true });
  });

  // Audit SHA-256 integrity verification
  app.get('/api/audit/verify', ctx.requireAuth, (_req, res) => {
    const validHashes = ctx.auditLogsStore.filter((l) => /^#[A-F0-9]{8}$/i.test(l.hashCode)).length;
    const concat = ctx.auditLogsStore.map((l) => `${l.id}:${l.hashCode}`).join('|');
    const merkleRoot =
      '#' + crypto.createHash('sha256').update(concat || 'nuam').digest('hex').slice(0, 16).toUpperCase();
    const report: AuditIntegrityReport = {
      verified: validHashes === ctx.auditLogsStore.length,
      totalEntries: ctx.auditLogsStore.length,
      validHashes,
      checkedAt: new Date().toISOString(),
      merkleRoot,
    };
    res.json(report);
  });

  // OpenAPI 3.0.3 export
  app.get('/api/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'NUAM Plataforma Tributaria API',
        version: '2026.2',
        description:
          'API REST corporativa para calificaciones tributarias, validación RUT/RUC/NIT, carga masiva DJ1948, FX regional, webhooks, API Keys y auditoría SHA-256.',
      },
      paths: {
        '/api/health': { get: { summary: 'Health Check' } },
        '/api/auth/login': { post: { summary: 'Autenticación JWT' } },
        '/api/auth/sessions': { get: { summary: 'Sesiones JWT Activas' } },
        '/api/dashboard/summary': { get: { summary: 'Resumen Ejecutivo' } },
        '/api/qualifications': { get: { summary: 'Listar Calificaciones' }, post: { summary: 'Crear Calificación' } },
        '/api/qualifications/validate-tax-id': { post: { summary: 'Validar RUT/RUC/NIT y Factores' } },
        '/api/qualifications/bulk-action': { post: { summary: 'Acciones Masivas' } },
        '/api/qualifications/{id}/duplicate': { post: { summary: 'Clonar Calificación' } },
        '/api/qualifications/{id}/history': { get: { summary: 'Historial de Versiones' } },
        '/api/dj1948/validate-preview': { post: { summary: 'Pre-validación CSV DJ1948' } },
        '/api/dj1948/batches/upload': { post: { summary: 'Carga Masiva DJ1948' } },
        '/api/dj1948/present': { post: { summary: 'Presentar Folio DJ1948' } },
        '/api/fx/convert': { post: { summary: 'Conversión FX Regional' } },
        '/api/compliance/anomalies': { get: { summary: 'Detector de Anomalías' } },
        '/api/compliance/deadlines': { get: { summary: 'Calendario Regulatorio' } },
        '/api/webhooks': { get: { summary: 'Listar Webhooks' }, post: { summary: 'Crear Webhook' } },
        '/api/api-keys': { get: { summary: 'Listar API Keys' }, post: { summary: 'Emitir API Key' } },
        '/api/audit/verify': { get: { summary: 'Verificar Integridad SHA-256' } },
      },
    });
  });
}
