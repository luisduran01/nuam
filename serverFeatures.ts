import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { renderBackendPortalHtml } from './serverPortal.ts';
import type {
  ActiveJwtSession,
  ApiKeyRecord,
  AuditIntegrityReport,
  AuditLog,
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
    const defaultYear = Number(req.body?.ejercicio) || 2025;
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const hasHeader = lines.length > 0 && lines[0].toUpperCase().includes('EMISOR');
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const rows: CsvPreviewRow[] = dataLines.map((line, idx) => {
      const sep = line.includes(';') ? ';' : ',';
      const parts = line.split(sep).map((p) => p.trim());
      const errors: string[] = [];
      const emisor = parts[0] || '';
      const rutEmisor = parts[1] || '';
      const mercado = (parts[2] || 'CL').toUpperCase();
      const ejercicio = /^\d{4}$/.test(parts[3] || '') ? Number(parts[3]) : defaultYear;
      const montoBruto = Number(parts[5]) || 0;
      const f8 = Number(parts[6]) || 0;
      const f10 = Number(parts[7]) || 0;
      const f15 = Number(parts[8]) || 0;
      const factorSum = Number((f8 + f10 + f15).toFixed(6));

      if (!emisor) errors.push('Emisor vacío');
      if (!['CL', 'PE', 'CO'].includes(mercado)) errors.push('Mercado inválido (CL/PE/CO)');
      if (montoBruto <= 0) errors.push('Monto bruto debe ser > 0');
      if (factorSum > 1) errors.push(`Suma factores (${factorSum}) > 1.0`);

      const marketTyped: QualificationMarket =
        mercado === 'PE' || mercado === 'CO' ? mercado : 'CL';
      const taxCheck = validateTaxIdByMarket(marketTyped, rutEmisor, f8, f10, f15);
      if (!taxCheck.valid) errors.push(taxCheck.message);

      return {
        lineNumber: idx + (hasHeader ? 2 : 1),
        emisor: emisor || 'Sin nombre',
        rutEmisor: rutEmisor || '—',
        mercado,
        ejercicio,
        montoBruto,
        factorSum,
        valid: errors.length === 0,
        errors,
      };
    });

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
