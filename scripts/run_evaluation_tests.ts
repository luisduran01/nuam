import assert from 'node:assert/strict';

const BASE_URL = (process.env.TEST_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const SEED_PASSWORD = process.env.NUAM_SEED_PASSWORD || 'nuam2026';

interface TestResult {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

const results: TestResult[] = [];

async function runTest(
  id: string,
  category: string,
  name: string,
  fn: () => Promise<string>
): Promise<void> {
  const start = performance.now();
  try {
    const detail = await fn();
    results.push({
      id,
      category,
      name,
      passed: true,
      durationMs: Number((performance.now() - start).toFixed(1)),
      detail,
    });
  } catch (err) {
    results.push({
      id,
      category,
      name,
      passed: false,
      durationMs: Number((performance.now() - start).toFixed(1)),
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function apiJson<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  const text = await res.text();
  let parsed: T;
  try {
    parsed = JSON.parse(text) as T;
  } catch {
    parsed = { raw: text } as unknown as T;
  }
  return { status: res.status, data: parsed };
}

async function loginAs(email: string, password = SEED_PASSWORD) {
  const { status, data } = await apiJson<{
    accessToken?: string;
    refreshToken?: string;
    user?: { id: string; email: string; role: string };
    error?: string;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return { status, data };
}

async function main() {
  let adminToken = '';
  let operatorToken = '';
  let consultantToken = '';
  let createdUserId = '';
  let createdQualId = '';
  let createdBatchId = '';
  let createdWebhookId = '';
  let createdApiKeyId = '';

  // 1. Infrastructure & Contracts
  await runTest('TC-01', 'Infraestructura', 'Health Check y estado del Gateway Express', async () => {
    const { status, data } = await apiJson<{ status: string; engine: string }>('/api/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
    return `HTTP 200 · engine=${data.engine}`;
  });

  await runTest('TC-02', 'Contratos API', 'Esquema OpenAPI 3.0.3 y catálogo /api/endpoints', async () => {
    const spec = await apiJson<{ openapi: string; paths: Record<string, unknown> }>('/api/openapi.json');
    const catalog = await apiJson<{ service: string; total: number; endpoints: Array<{ method: string; path: string }> }>('/api/endpoints');
    assert.equal(spec.status, 200);
    assert.equal(spec.data.openapi, '3.0.3');
    assert.ok(Object.keys(spec.data.paths).length >= 15);
    assert.equal(catalog.status, 200);
    assert.ok(Array.isArray(catalog.data.endpoints) && catalog.data.endpoints.length >= 20);
    return `OpenAPI ${spec.data.openapi} (${Object.keys(spec.data.paths).length} paths) + Catálogo ${catalog.data.service} (${catalog.data.endpoints.length} endpoints)`;
  });

  await runTest('TC-03', 'Backend Web', 'Renderizado HTML SSR /backend-portal con paleta corporativa', async () => {
    const res = await fetch(`${BASE_URL}/backend-portal`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /NUAM/i);
    assert.match(html, /<html/i);
    return `HTTP 200 · ${html.length} bytes HTML`;
  });

  // 2. Authentication & Security
  await runTest('TC-04', 'Seguridad & Auth', 'Acceso no autenticado a /api/qualifications bloqueado (401)', async () => {
    const { status } = await apiJson('/api/qualifications');
    assert.equal(status, 401);
    return 'HTTP 401 Unauthorized confirmado';
  });

  await runTest('TC-05', 'Seguridad & Auth', 'Rechazo de credenciales inválidas en /api/auth/login (401)', async () => {
    const res = await loginAs('admin@nuam.com', 'clave_incorrecta_999');
    assert.equal(res.status, 401);
    return 'HTTP 401 Credenciales inválidas rechazadas';
  });

  await runTest('TC-06', 'Seguridad & Auth', 'Autenticación JWT multi-rol (Admin, Operador, Consultor)', async () => {
    const adm = await loginAs('admin@nuam.com');
    const opr = await loginAs('operador@nuam.com');
    const con = await loginAs('consultor@nuam.com');
    assert.equal(adm.status, 200);
    assert.equal(opr.status, 200);
    assert.equal(con.status, 200);
    assert.ok(adm.data.accessToken && opr.data.accessToken && con.data.accessToken);
    adminToken = adm.data.accessToken;
    operatorToken = opr.data.accessToken;
    consultantToken = con.data.accessToken;
    return 'Tokens JWT emitidos correctamente para 3 roles';
  });

  await runTest('TC-07', 'Seguridad RBAC', 'Consultor bloqueado al intentar crear usuario (403) o calificación (403)', async () => {
    const uRes = await apiJson(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          email: 'unauthorized.test@nuam.com',
          fullName: 'Test Unauthorized',
          role: 'consultor',
        }),
      },
      consultantToken
    );
    const qRes = await apiJson(
      '/api/qualifications',
      {
        method: 'POST',
        body: JSON.stringify({ emisor: 'Test', rutEmisor: '97.004.000-5' }),
      },
      consultantToken
    );
    assert.equal(uRes.status, 403);
    assert.equal(qRes.status, 403);
    return 'HTTP 403 Forbidden aplicado en ambos endpoints protegidos';
  });

  // 3. Users CRUD + Persistence + Inactive Login Lock
  await runTest('TC-08', 'Usuarios & Persistencia', 'Crear usuario, actualizar parcialmente (PUT) y bloquear login si está inactivo', async () => {
    const uniqueEmail = `qa.auditor.${Date.now()}@nuam.com`;
    const created = await apiJson<{ id: string; email: string; active: boolean }>(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          email: uniqueEmail,
          fullName: 'Auditor QA Automatizado',
          role: 'operador',
          market: 'CL',
          password: 'QaPassword2026!',
        }),
      },
      adminToken
    );
    assert.equal(created.status, 201);
    createdUserId = created.data.id;

    // Login active
    const activeLogin = await loginAs(uniqueEmail, 'QaPassword2026!');
    assert.equal(activeLogin.status, 200);

    // Partial PUT deactivate
    const updated = await apiJson<{ active: boolean; market: string }>(
      `/api/users/${createdUserId}`,
      {
        method: 'PUT',
        body: JSON.stringify({ active: false, market: 'PE' }),
      },
      adminToken
    );
    assert.equal(updated.status, 200);
    assert.equal(updated.data.active, false);
    assert.equal(updated.data.market, 'PE');

    // Login disabled account must fail 403
    const disabledLogin = await loginAs(uniqueEmail, 'QaPassword2026!');
    assert.equal(disabledLogin.status, 403);

    // Cleanup user
    const deleted = await apiJson(`/api/users/${createdUserId}`, { method: 'DELETE' }, adminToken);
    assert.equal(deleted.status, 200);
    return `Ciclo completo POST(201)->LOGIN(200)->PUT(200)->BLOCKED(403)->DELETE(200)`;
  });

  // 4. Tax ID Algorithmic Validation & Boundary Tests
  await runTest('TC-09', 'Motor Tributario', 'Validación algorítmica RUT Módulo 11 (CL), RUC (PE), NIT (CO) y casos límite de factores', async () => {
    const rutOk = await apiJson<{ valid: boolean; factorWarning: string | null }>(
      '/api/qualifications/validate-tax-id',
      {
        method: 'POST',
        body: JSON.stringify({
          mercado: 'CL',
          rutEmisor: '97.004.000-5',
          factor8: 0.273972,
          factor10: 0.145,
          factor15: 0.05,
        }),
      }
    );
    const rutBad = await apiJson<{ valid: boolean; factorWarning: string | null }>(
      '/api/qualifications/validate-tax-id',
      {
        method: 'POST',
        body: JSON.stringify({
          mercado: 'CL',
          rutEmisor: '97.004.000-9',
          factor8: 0.7,
          factor10: 0.5,
          factor15: 0.1,
        }),
      }
    );
    const rucOk = await apiJson<{ valid: boolean }>('/api/qualifications/validate-tax-id', {
      method: 'POST',
      body: JSON.stringify({ mercado: 'PE', rutEmisor: '20100028698' }),
    });
    const nitOk = await apiJson<{ valid: boolean }>('/api/qualifications/validate-tax-id', {
      method: 'POST',
      body: JSON.stringify({ mercado: 'CO', rutEmisor: '899.999.082-3' }),
    });

    assert.equal(rutOk.data.valid, true);
    assert.equal(rutOk.data.factorWarning, null);
    assert.equal(rutBad.data.valid, false);
    assert.ok(rutBad.data.factorWarning && rutBad.data.factorWarning.includes('1.000000'));
    assert.equal(rucOk.data.valid, true);
    assert.equal(nitOk.data.valid, true);
    return 'RUT válido/inválido + alerta tope factor > 1.0 + RUC SUNAT + NIT DIAN verificados';
  });

  // 5. Qualifications CRUD + History + Clone + Bulk
  await runTest('TC-10', 'Calificaciones', 'CRUD calificación, historial de revisiones, clonación anual y acción masiva', async () => {
    const created = await apiJson<{ id: string; emisor: string; estado: string }>(
      '/api/qualifications',
      {
        method: 'POST',
        body: JSON.stringify({
          emisor: 'Empresas QA NUAM S.A.',
          rutEmisor: '96.790.240-3',
          mercado: 'CL',
          ejercicio: 2025,
          tipoRenta: 'Dividendos Ordinarios DJ1948',
          montoBruto: 45000000,
          factor8: 0.2,
          factor10: 0.1,
          factor15: 0.05,
          estado: 'BORRADOR',
        }),
      },
      operatorToken
    );
    assert.equal(created.status, 201);
    createdQualId = created.data.id;

    const bulk = await apiJson<{ updatedCount: number; status: string }>(
      '/api/qualifications/bulk-action',
      {
        method: 'POST',
        body: JSON.stringify({ ids: [createdQualId], action: 'APPROVE' }),
      },
      operatorToken
    );
    assert.equal(bulk.status, 200);
    assert.equal(bulk.data.updatedCount, 1);
    assert.equal(bulk.data.status, 'VIGENTE');

    const hist = await apiJson<Array<{ summary: string }>>(
      `/api/qualifications/${createdQualId}/history`,
      {},
      operatorToken
    );
    assert.equal(hist.status, 200);
    assert.ok(hist.data.length >= 1);

    const cloned = await apiJson<{ id: string; ejercicio: number; estado: string }>(
      `/api/qualifications/${createdQualId}/duplicate`,
      { method: 'POST' },
      operatorToken
    );
    assert.equal(cloned.status, 201);
    assert.equal(cloned.data.ejercicio, 2026);
    assert.equal(cloned.data.estado, 'BORRADOR');

    // Cleanup both with admin
    await apiJson(`/api/qualifications/${createdQualId}`, { method: 'DELETE' }, adminToken);
    await apiJson(`/api/qualifications/${cloned.data.id}`, { method: 'DELETE' }, adminToken);
    return 'POST(201)->BULK_APPROVE(VIGENTE)->HISTORY->CLONE(2026)->DELETE(200)';
  });

  // 6. DJ1948 CSV Pre-validation & Batch Upload
  await runTest('TC-11', 'DJ1948 Masivo', 'Pre-validación CSV con filas mixtas (válidas/inválidas) y carga de lote', async () => {
    const csvSample = [
      'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO',
      'Banco de Chile Test;97.004.000-5;CL;2025;Dividendos Ordinarios;50000000;0.25;0.1;0.05;VIGENTE',
      'Emisor Invalido;12.345.678-0;CL;2025;Dividendos;-100;0.8;0.5;0.1;BORRADOR',
    ].join('\n');

    const preview = await apiJson<{ totalRows: number; validRows: number; invalidRows: number }>(
      '/api/dj1948/validate-preview',
      {
        method: 'POST',
        body: JSON.stringify({ content: csvSample, ejercicio: 2025 }),
      },
      operatorToken
    );
    assert.equal(preview.status, 200);
    assert.equal(preview.data.totalRows, 2);
    assert.equal(preview.data.validRows, 1);
    assert.equal(preview.data.invalidRows, 1);

    const upload = await apiJson<{ id: string; processedCount: number; successCount: number }>(
      '/api/dj1948/batches/upload',
      {
        method: 'POST',
        body: JSON.stringify({
          fileName: 'QA_DJ1948_2025.csv',
          ejercicio: 2025,
          processType: 'Declaración Jurada 1948',
          content: csvSample.split('\n').slice(0, 2).join('\n'),
        }),
      },
      operatorToken
    );
    assert.equal(upload.status, 201);
    assert.equal(upload.data.successCount, 1);
    createdBatchId = upload.data.id;

    await apiJson(`/api/dj1948/batches/${createdBatchId}`, { method: 'DELETE' }, adminToken);
    return `Preview(2 filas: 1 OK / 1 err) + Upload(1 exitoso) + Delete cleanup`;
  });

  // 7. FX Conversion & Compliance
  await runTest('TC-12', 'FX & Cumplimiento', 'Conversión multi-moneda FX (CLP->USD) y escáner de anomalías/plazos', async () => {
    const fx = await apiJson<{ converted: number; rateUsed: number; from: string; to: string }>(
      '/api/fx/convert',
      {
        method: 'POST',
        body: JSON.stringify({ amount: 1000000, from: 'CLP', to: 'USD' }),
      }
    );
    const anomalies = await apiJson<Array<{ code: string }>>('/api/compliance/anomalies', {}, adminToken);
    const deadlines = await apiJson<Array<{ formCode: string }>>('/api/compliance/deadlines');

    assert.equal(fx.status, 200);
    assert.ok(fx.data.converted > 0 && fx.data.rateUsed > 0);
    assert.equal(anomalies.status, 200);
    assert.ok(Array.isArray(anomalies.data));
    assert.equal(deadlines.status, 200);
    assert.ok(deadlines.data.length >= 3);
    return `1,000,000 CLP = ${fx.data.converted} USD · ${anomalies.data.length} anomalías detectadas · ${deadlines.data.length} vencimientos`;
  });

  // 8. Governance: Webhooks, API Keys & Audit SHA-256 Merkle Integrity
  await runTest('TC-13', 'Gobierno & Auditoría', 'Webhooks, emisión de API Key y verificación de cadena SHA-256 / Merkle Root', async () => {
    const wh = await apiJson<{ id: string }>('/api/webhooks', {
      method: 'POST',
      body: JSON.stringify({
        name: 'QA Webhook SII',
        url: 'https://hooks.nuam.internal/qa',
        events: ['dj1948.presented'],
      }),
    }, adminToken);
    assert.equal(wh.status, 201);
    createdWebhookId = wh.data.id;

    const whTest = await apiJson<{ lastStatus: number }>(
      `/api/webhooks/${createdWebhookId}/test`,
      { method: 'POST' },
      adminToken
    );
    assert.equal(whTest.status, 200);
    assert.equal(whTest.data.lastStatus, 200);

    const key = await apiJson<{ record: { id: string }; rawKey: string }>(
      '/api/api-keys',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'QA Key', marketScope: 'REGIONAL', permissionScope: 'READ_ONLY' }),
      },
      adminToken
    );
    assert.equal(key.status, 201);
    assert.match(key.data.rawKey, /^nuam_read_/);
    createdApiKeyId = key.data.record.id;

    const audit = await apiJson<{ verified: boolean; totalEntries: number; validHashes: number; merkleRoot: string }>(
      '/api/audit/verify',
      {},
      adminToken
    );
    assert.equal(audit.status, 200);
    assert.equal(audit.data.verified, true);
    assert.equal(audit.data.validHashes, audit.data.totalEntries);
    assert.match(audit.data.merkleRoot, /^#[A-F0-9]{16}$/);

    await apiJson(`/api/webhooks/${createdWebhookId}`, { method: 'DELETE' }, adminToken);
    await apiJson(`/api/api-keys/${createdApiKeyId}`, { method: 'DELETE' }, adminToken);
    return `Merkle Root ${audit.data.merkleRoot} verificado (${audit.data.validHashes}/${audit.data.totalEntries} hashes válidos)`;
  });

  // 9. AI Assistant Validation & Response
  await runTest('TC-14', 'Asistente IA', 'Validación entrada vacía (400) y consulta contextual segura /api/ai/assistant', async () => {
    const emptyRes = await apiJson(
      '/api/ai/assistant',
      { method: 'POST', body: JSON.stringify({ message: '   ' }) },
      consultantToken
    );
    assert.equal(emptyRes.status, 400);

    const okRes = await apiJson<{ response: string }>(
      '/api/ai/assistant',
      { method: 'POST', body: JSON.stringify({ message: 'Resume las calificaciones tributarias recientes.' }) },
      consultantToken
    );
    assert.equal(okRes.status, 200);
    assert.ok(okRes.data.response && okRes.data.response.length > 20);
    return `Validación 400 + respuesta contextual (${okRes.data.response.length} caracteres)`;
  });

  // 10. Parallel Concurrency / Stress Check
  await runTest('TC-15', 'Estrés & Concurrencia', '20 solicitudes paralelas simultáneas (Summary + Rates + Health + Audit Verify)', async () => {
    const requests = Array.from({ length: 20 }, (_, i) => {
      const mod = i % 4;
      if (mod === 0) return apiJson('/api/health');
      if (mod === 1) return apiJson('/api/fx/rates');
      if (mod === 2) return apiJson('/api/dashboard/summary', {}, adminToken);
      return apiJson('/api/audit/verify', {}, adminToken);
    });
    const responses = await Promise.all(requests);
    const okCount = responses.filter((r) => r.status === 200).length;
    assert.equal(okCount, 20);
    return `20/20 peticiones concurrentes respondieron HTTP 200`;
  });

  // Output summary
  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const totalMs = results.reduce((acc, r) => acc + r.durationMs, 0).toFixed(1);

  console.log('\n=== NUAM EVALUACION 3 — SUITE AUTOMATIZADA DE PRUEBAS ===');
  console.log(`Target: ${BASE_URL} | Ejecutados: ${results.length} | Aprobados: ${passed} | Fallidos: ${failed} | Tiempo acumulado: ${totalMs} ms\n`);
  for (const r of results) {
    const badge = r.passed ? 'PASS' : 'FAIL';
    console.log(`[${badge}] ${r.id} (${r.category}) — ${r.name} [${r.durationMs} ms]`);
    console.log(`       -> ${r.detail}`);
  }
  console.log('');

  if (failed > 0) {
    process.exit(1);
  }
}

void main();
