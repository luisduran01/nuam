import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FileCode2,
  Gauge,
  KeyRound,
  Layers,
  LogOut,
  Moon,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from 'motion/react';
import { downloadDj1948TemplateCsv, getApiUrl } from '../lib/api.ts';
import type { AuthSession } from '../types/nuam.ts';

export interface ApiEndpointSpec {
  id: string;
  category: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  auth: string;
  description: string;
  sampleBody?: Record<string, unknown>;
}

interface RequestHistoryItem {
  id: string;
  method: ApiEndpointSpec['method'];
  path: string;
  body?: string;
  status: number;
  latencyMs: number;
  timestamp: string;
}

interface CustomHeaderRow {
  id: string;
  key: string;
  value: string;
}

interface BenchmarkSummary {
  runs: number;
  successCount: number;
  minMs: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  samples: number[];
}

interface WorkflowStepSpec {
  id: string;
  title: string;
  method: ApiEndpointSpec['method'];
  path: string;
  body?: Record<string, unknown>;
}

interface WorkflowRecipe {
  id: string;
  title: string;
  subtitle: string;
  steps: WorkflowStepSpec[];
}

interface WorkflowStepResult {
  stepId: string;
  status: 'pending' | 'running' | 'ok' | 'error';
  httpStatus?: number;
  latencyMs?: number;
  responseText?: string;
}

interface ApiHubViewProps {
  session: AuthSession;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
  onSessionRefreshed?: (session: AuthSession) => void;
  embedded?: boolean;
}

const API_HISTORY_KEY = 'nuam_api_history';
const BACKEND_PORTAL_URL =
  ((import.meta.env.VITE_BACKEND_URL as string | undefined) || '').trim() || '/backend-portal';

const WORKFLOW_RECIPES: WorkflowRecipe[] = [
  {
    id: 'tax-fx-flow',
    title: 'Validación Tributaria + FX Regional',
    subtitle: 'Valida RUT Módulo 11, convierte capital CLP a USD y consulta vencimientos SII/SUNAT/DIAN.',
    steps: [
      {
        id: 'step-tax',
        title: 'Validar RUT Emisor',
        method: 'POST',
        path: '/api/qualifications/validate-tax-id',
        body: {
          mercado: 'CL',
          rutEmisor: '97.004.000-5',
          factor8: 0.273972,
          factor10: 0.145,
          factor15: 0.05,
        },
      },
      {
        id: 'step-fx',
        title: 'Convertir CLP → USD',
        method: 'POST',
        path: '/api/fx/convert',
        body: { amount: 185000000, from: 'CLP', to: 'USD' },
      },
      {
        id: 'step-deadlines',
        title: 'Consultar Vencimientos',
        method: 'GET',
        path: '/api/compliance/deadlines',
      },
    ],
  },
  {
    id: 'dj1948-merkle-flow',
    title: 'Pre-validación DJ1948 + Auditoría Merkle',
    subtitle: 'Simula ingestión CSV DJ1948 fila a fila, verifica hashes SHA-256 y detecta anomalías.',
    steps: [
      {
        id: 'step-csv',
        title: 'Pre-validar CSV DJ1948',
        method: 'POST',
        path: '/api/dj1948/validate-preview',
        body: {
          ejercicio: 2025,
          content:
            'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO\nBanco de Chile;97.004.000-5;CL;2025;Dividendos Ordinarios;120000000;0.273972;0.145;0.05;VIGENTE',
        },
      },
      {
        id: 'step-merkle',
        title: 'Verificar Integridad SHA-256',
        method: 'GET',
        path: '/api/audit/verify',
      },
      {
        id: 'step-anomalies',
        title: 'Escanear Anomalías',
        method: 'GET',
        path: '/api/compliance/anomalies',
      },
    ],
  },
  {
    id: 'gateway-rbac-flow',
    title: 'Diagnóstico Gateway + RBAC + Resumen',
    subtitle: 'Comprueba salud del servidor, inspecciona permisos JWT activos y obtiene KPIs consolidados.',
    steps: [
      {
        id: 'step-health',
        title: 'Salud del Gateway',
        method: 'GET',
        path: '/api/health',
      },
      {
        id: 'step-me',
        title: 'Perfil y Permisos JWT',
        method: 'GET',
        path: '/api/auth/me',
      },
      {
        id: 'step-summary',
        title: 'Resumen Ejecutivo',
        method: 'GET',
        path: '/api/dashboard/summary',
      },
    ],
  },
];

const FALLBACK_ENDPOINTS: ApiEndpointSpec[] = [
  {
    id: 'health',
    category: 'Salud',
    method: 'GET',
    path: '/api/health',
    auth: 'Público',
    description: 'Verifica disponibilidad, motor activo y marca temporal del servidor API.',
  },
  {
    id: 'openapi',
    category: 'Salud',
    method: 'GET',
    path: '/api/openapi.json',
    auth: 'Público',
    description: 'Especificación OpenAPI 3.0.3 descargable para integración con Postman, Swagger o SDKs.',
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
    description: 'Emite tokens JWT HS256 mediante credenciales corporativas o token Supabase.',
    sampleBody: { email: 'correo@institucion.com', password: '' },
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
    id: 'dj-batches',
    category: 'DJ1948',
    method: 'GET',
    path: '/api/dj1948/batches',
    auth: 'Bearer JWT',
    description: 'Historial de lotes procesados de Declaración Jurada 1948.',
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
];

const METHOD_TEXT_STYLES: Record<ApiEndpointSpec['method'], string> = {
  GET: 'text-celeste-600 dark:text-celeste-300',
  POST: 'text-rosegold-600 dark:text-rosegold-300',
  PUT: 'text-galaxy-700 dark:text-galaxy-300',
  DELETE: 'text-crimson-600 dark:text-crimson-400',
};

const PERMISSION_LABELS: Array<{ key: keyof AuthSession['permissions']; label: string }> = [
  { key: 'viewDashboard', label: 'Lectura API y Resúmenes' },
  { key: 'createQualification', label: 'Crear Calificaciones' },
  { key: 'editQualification', label: 'Editar Calificaciones' },
  { key: 'deleteQualification', label: 'Eliminar Calificaciones' },
  { key: 'uploadDj1948', label: 'Carga Masiva DJ1948' },
  { key: 'presentDj1948', label: 'Emitir Folio DJ1948' },
  { key: 'exportReports', label: 'Exportar Reportes y Auditoría' },
  { key: 'manageUsers', label: 'Administrar Usuarios RBAC' },
];

function loadStoredHistory(): RequestHistoryItem[] {
  try {
    const raw = sessionStorage.getItem(API_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RequestHistoryItem[]) : [];
  } catch {
    return [];
  }
}

function toPascalCase(input: string): string {
  const clean = input
    .replace(/^\/?api\//i, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim();
  if (!clean) return 'ApiResponse';
  return (
    clean
      .split(/\s+/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join('') + 'Response'
  );
}

function inferTypeScriptFromJson(rawJson: string, rootName: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return '// Ejecuta una petición con respuesta JSON válida para generar interfaces TypeScript.';
  }

  const extraInterfaces: string[] = [];
  const usedNames = new Set<string>([rootName]);

  const uniqueName = (hint: string): string => {
    const base = hint.charAt(0).toUpperCase() + hint.slice(1).replace(/[^a-zA-Z0-9]/g, '');
    let candidate = base || 'NestedItem';
    let counter = 2;
    while (usedNames.has(candidate)) {
      candidate = `${base || 'NestedItem'}${counter}`;
      counter += 1;
    }
    usedNames.add(candidate);
    return candidate;
  };

  const inferType = (val: unknown, keyHint: string, depth: number): string => {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (val.length === 0) return 'unknown[]';
      const first = val[0];
      if (first && typeof first === 'object' && !Array.isArray(first) && depth < 3) {
        const ifaceName = uniqueName(`${keyHint}Item`);
        buildInterface(first as Record<string, unknown>, ifaceName, depth + 1);
        return `${ifaceName}[]`;
      }
      const elemTypes = Array.from(new Set(val.slice(0, 5).map((item) => inferType(item, keyHint, depth + 1))));
      return elemTypes.length === 1 ? `${elemTypes[0]}[]` : `Array<${elemTypes.join(' | ')}>`;
    }
    if (typeof val === 'object') {
      if (depth >= 3) return 'Record<string, unknown>';
      const ifaceName = uniqueName(keyHint);
      buildInterface(val as Record<string, unknown>, ifaceName, depth + 1);
      return ifaceName;
    }
    if (typeof val === 'string') return 'string';
    if (typeof val === 'number') return 'number';
    if (typeof val === 'boolean') return 'boolean';
    return 'unknown';
  };

  const buildInterface = (obj: Record<string, unknown>, name: string, depth: number) => {
    const entries = Object.entries(obj);
    if (entries.length === 0) {
      extraInterfaces.push(`export interface ${name} {\n  [key: string]: unknown;\n}`);
      return;
    }
    const lines = entries.map(([k, v]) => {
      const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : `'${k}'`;
      const tsType = inferType(v, k, depth);
      return `  ${safeKey}: ${tsType};`;
    });
    extraInterfaces.push(`export interface ${name} {\n${lines.join('\n')}\n}`);
  };

  if (Array.isArray(parsed)) {
    if (parsed.length > 0 && parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])) {
      const itemName = `${rootName}Item`;
      usedNames.add(itemName);
      buildInterface(parsed[0] as Record<string, unknown>, itemName, 0);
      return `${extraInterfaces.reverse().join('\n\n')}\n\nexport type ${rootName} = ${itemName}[];`;
    }
    return `export type ${rootName} = ${inferType(parsed, rootName, 0)};`;
  }

  if (parsed && typeof parsed === 'object') {
    buildInterface(parsed as Record<string, unknown>, rootName, 0);
    return extraInterfaces.reverse().join('\n\n');
  }

  return `export type ${rootName} = ${typeof parsed};`;
}

export const ApiHubView: React.FC<ApiHubViewProps> = ({
  session,
  darkMode,
  onToggleDarkMode,
  onLogout,
  onSessionRefreshed,
  embedded = false,
}) => {
  const [endpoints, setEndpoints] = useState<ApiEndpointSpec[]>(FALLBACK_ENDPOINTS);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpointSpec>(FALLBACK_ENDPOINTS[0]);
  const [requestPath, setRequestPath] = useState<string>(FALLBACK_ENDPOINTS[0].path);
  const [requestBody, setRequestBody] = useState<string>('');
  const [customHeaders, setCustomHeaders] = useState<CustomHeaderRow[]>([
    { id: 'hdr-1', key: 'X-Nuam-Client', value: 'api-studio-frontend' },
  ]);
  const [showHeadersPanel, setShowHeadersPanel] = useState(false);

  const [inspectorTab, setInspectorTab] = useState<'json' | 'typescript' | 'snippets' | 'headers'>(
    'json'
  );
  const [responseFilter, setResponseFilter] = useState('');

  // In-memory JWT token strictly for testing protected API routes in this console
  const [apiToken, setApiToken] = useState<string>(() => session.accessToken);
  const [tokenOwnerLabel, setTokenOwnerLabel] = useState<string>(
    () => `${session.user.email} · ${session.user.role.toUpperCase()}`
  );
  const [activePermissions, setActivePermissions] = useState<AuthSession['permissions']>(
    () => session.permissions
  );
  const [activeMarketScope, setActiveMarketScope] = useState<string>(() => session.user.market);
  const [tokenEmail, setTokenEmail] = useState('');
  const [tokenPassword, setTokenPassword] = useState('');
  const [issuingToken, setIssuingToken] = useState(false);
  const [verifyingMe, setVerifyingMe] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [healthState, setHealthState] = useState<{
    status: string;
    engine: string;
    latencyMs: number | null;
    checkedAt: string;
  }>({
    status: 'Verificando',
    engine: 'NUAM API Gateway',
    latencyMs: null,
    checkedAt: '',
  });

  const [latencySamples, setLatencySamples] = useState<number[]>([18, 22, 16, 19, 15]);
  const [history, setHistory] = useState<RequestHistoryItem[]>(() => loadStoredHistory());
  const [executing, setExecuting] = useState(false);
  const [benchmarking, setBenchmarking] = useState(false);
  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkSummary | null>(null);

  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseLatencyMs, setResponseLatencyMs] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState<string>('');
  const [responseHeadersList, setResponseHeadersList] = useState<Array<[string, string]>>([]);

  // E2E Workflows state
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(WORKFLOW_RECIPES[0].id);
  const [workflowRunning, setWorkflowRunning] = useState(false);
  const [workflowResults, setWorkflowResults] = useState<Record<string, WorkflowStepResult>>({});

  const [copiedCurl, setCopiedCurl] = useState(false);
  const [copiedFetch, setCopiedFetch] = useState(false);
  const [copiedInspector, setCopiedInspector] = useState(false);

  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  useEffect(() => {
    try {
      sessionStorage.setItem(API_HISTORY_KEY, JSON.stringify(history.slice(0, 8)));
    } catch {
      // Ignore storage access restrictions
    }
  }, [history]);

  const loadCatalogAndHealth = useCallback(async () => {
    const start = performance.now();
    try {
      const [healthRes, catalogRes] = await Promise.all([
        fetch(getApiUrl('/api/health')),
        fetch(getApiUrl('/api/endpoints')),
      ]);
      const latency = Math.max(1, Math.round(performance.now() - start));
      if (healthRes.ok) {
        const healthJson = (await healthRes.json()) as { status?: string; engine?: string };
        setHealthState({
          status: healthJson.status === 'ok' ? 'Operativo' : 'Degradado',
          engine: healthJson.engine || 'NUAM API Gateway',
          latencyMs: latency,
          checkedAt: new Date().toLocaleTimeString('es-CL', { hour12: false }),
        });
        setLatencySamples((prev) => [...prev.slice(-11), latency]);
      }
      if (catalogRes.ok) {
        const catalogJson = (await catalogRes.json()) as { endpoints?: ApiEndpointSpec[] };
        if (Array.isArray(catalogJson.endpoints) && catalogJson.endpoints.length > 0) {
          setEndpoints(catalogJson.endpoints);
        }
      }
    } catch {
      setHealthState((prev) => ({
        ...prev,
        status: 'Sin conexión',
        latencyMs: null,
      }));
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndHealth();
  }, [loadCatalogAndHealth]);

  const categories = useMemo(() => {
    const set = new Set<string>(endpoints.map((e) => e.category));
    return ['Todos', ...Array.from(set)];
  }, [endpoints]);

  const filteredEndpoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (selectedCategory !== 'Todos' && ep.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q) ||
        ep.category.toLowerCase().includes(q)
      );
    });
  }, [endpoints, selectedCategory, searchQuery]);

  const activeWorkflow = useMemo(
    () => WORKFLOW_RECIPES.find((w) => w.id === selectedWorkflowId) || WORKFLOW_RECIPES[0],
    [selectedWorkflowId]
  );

  const handleSelectEndpoint = (ep: ApiEndpointSpec) => {
    setSelectedEndpoint(ep);
    setRequestPath(ep.path);
    setRequestBody(ep.sampleBody ? JSON.stringify(ep.sampleBody, null, 2) : '');
    setResponseStatus(null);
    setResponseLatencyMs(null);
    setResponseBody('');
    setResponseHeadersList([]);
    setBenchmarkResult(null);
  };

  const handleVerifyActiveToken = async () => {
    if (!apiToken.trim()) {
      setTokenError('No hay un token Bearer activo para verificar.');
      return;
    }
    setVerifyingMe(true);
    setTokenError(null);
    try {
      const res = await fetch(getApiUrl('/api/auth/me'), {
        headers: { Authorization: `Bearer ${apiToken.trim()}` },
      });
      const data = (await res.json()) as {
        user?: AuthSession['user'];
        permissions?: AuthSession['permissions'];
        error?: string;
      };
      if (!res.ok || !data.user || !data.permissions) {
        throw new Error(data.error || `Error ${res.status}`);
      }
      setTokenOwnerLabel(`${data.user.email} · ${data.user.role.toUpperCase()}`);
      setActivePermissions(data.permissions);
      setActiveMarketScope(data.user.market);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'No fue posible validar el token JWT.');
    } finally {
      setVerifyingMe(false);
    }
  };

  const handleIssueToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssuingToken(true);
    setTokenError(null);
    try {
      const res = await fetch(getApiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: tokenEmail.trim(),
          password: tokenPassword,
        }),
      });
      const data = (await res.json()) as Partial<AuthSession> & { error?: string };
      if (!res.ok || !data.accessToken) {
        throw new Error(data.error || `Error ${res.status}`);
      }
      setApiToken(data.accessToken);
      setTokenOwnerLabel(
        `${data.user?.email || tokenEmail} · ${(data.user?.role || 'user').toUpperCase()}`
      );
      if (data.permissions) setActivePermissions(data.permissions);
      if (data.user?.market) setActiveMarketScope(data.user.market);
      if (data.user && data.permissions && data.refreshToken && data.expiresIn) {
        onSessionRefreshed?.(data as AuthSession);
      }
      setTokenPassword('');
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Error al emitir token JWT.');
    } finally {
      setIssuingToken(false);
    }
  };

  const buildRequestHeaders = useCallback(
    (method: ApiEndpointSpec['method']): Record<string, string> => {
      const headers: Record<string, string> = {};
      if (method !== 'GET' && method !== 'DELETE') {
        headers['Content-Type'] = 'application/json';
      }
      for (const row of customHeaders) {
        const k = row.key.trim();
        const v = row.value.trim();
        if (k && v) {
          headers[k] = v;
        }
      }
      if (apiToken.trim()) {
        headers.Authorization = `Bearer ${apiToken.trim()}`;
      }
      return headers;
    },
    [apiToken, customHeaders]
  );

  const runRequest = useCallback(
    async (method: ApiEndpointSpec['method'], rawPath: string, bodyText: string) => {
      setExecuting(true);
      setResponseBody('');
      setResponseHeadersList([]);
      setBenchmarkResult(null);
      const targetPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
      const start = performance.now();
      try {
        const headers = buildRequestHeaders(method);
        const init: RequestInit = { method, headers };
        if (method === 'POST' || method === 'PUT') {
          init.body = bodyText.trim() || '{}';
        }

        const res = await fetch(getApiUrl(targetPath), init);
        const elapsed = Math.max(1, Math.round(performance.now() - start));
        setResponseStatus(res.status);
        setResponseLatencyMs(elapsed);
        setResponseHeadersList(Array.from(res.headers.entries()));
        setLatencySamples((prev) => [...prev.slice(-11), elapsed]);
        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
            method,
            path: targetPath,
            body: method === 'POST' || method === 'PUT' ? bodyText : undefined,
            status: res.status,
            latencyMs: elapsed,
            timestamp: new Date().toLocaleTimeString('es-CL', { hour12: false }),
          },
          ...prev.slice(0, 7),
        ]);

        const rawText = await res.text();
        try {
          const parsed = JSON.parse(rawText);
          setResponseBody(JSON.stringify(parsed, null, 2));
          if (targetPath === '/api/auth/login' && res.ok && parsed?.accessToken) {
            setApiToken(String(parsed.accessToken));
            setTokenOwnerLabel(
              `${parsed.user?.email || 'JWT'} · ${String(parsed.user?.role || '').toUpperCase()}`
            );
            if (parsed.permissions) setActivePermissions(parsed.permissions);
            if (parsed.user?.market) setActiveMarketScope(String(parsed.user.market));
          }
        } catch {
          setResponseBody(rawText || '(Respuesta vacía)');
        }
      } catch (err) {
        setResponseStatus(0);
        setResponseBody(
          JSON.stringify(
            { error: err instanceof Error ? err.message : 'Fallo de red ejecutando petición.' },
            null,
            2
          )
        );
      } finally {
        setExecuting(false);
      }
    },
    [buildRequestHeaders]
  );

  const handleExecuteRequest = useCallback(async () => {
    await runRequest(selectedEndpoint.method, requestPath, requestBody);
  }, [runRequest, selectedEndpoint.method, requestPath, requestBody]);

  const handleRunBenchmark = async () => {
    setBenchmarking(true);
    setBenchmarkResult(null);
    const targetPath = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const samples: number[] = [];
    let successCount = 0;
    let lastText = '';
    let lastStatus = 0;

    try {
      for (let i = 0; i < 5; i++) {
        const headers = buildRequestHeaders(selectedEndpoint.method);
        const init: RequestInit = { method: selectedEndpoint.method, headers };
        if (selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') {
          init.body = requestBody.trim() || '{}';
        }
        const t0 = performance.now();
        const res = await fetch(getApiUrl(targetPath), init);
        const ms = Math.max(1, Math.round(performance.now() - t0));
        samples.push(ms);
        lastStatus = res.status;
        if (res.ok) successCount += 1;
        if (i === 4) {
          lastText = await res.text();
          setResponseHeadersList(Array.from(res.headers.entries()));
        } else {
          await res.arrayBuffer();
        }
      }

      const sorted = [...samples].sort((a, b) => a - b);
      const avgMs = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
      const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));

      setBenchmarkResult({
        runs: 5,
        successCount,
        minMs: sorted[0],
        avgMs,
        p95Ms: sorted[p95Idx],
        maxMs: sorted[sorted.length - 1],
        samples,
      });
      setLatencySamples((prev) => [...prev.slice(-7), ...samples].slice(-12));
      setResponseStatus(lastStatus);
      setResponseLatencyMs(avgMs);
      try {
        setResponseBody(JSON.stringify(JSON.parse(lastText), null, 2));
      } catch {
        setResponseBody(lastText);
      }
    } catch (err) {
      setResponseBody(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Error ejecutando benchmark.' },
          null,
          2
        )
      );
    } finally {
      setBenchmarking(false);
    }
  };

  const handleRunWorkflow = async () => {
    setWorkflowRunning(true);
    const initial: Record<string, WorkflowStepResult> = {};
    for (const s of activeWorkflow.steps) {
      initial[s.id] = { stepId: s.id, status: 'pending' };
    }
    setWorkflowResults(initial);

    for (const step of activeWorkflow.steps) {
      setWorkflowResults((prev) => ({
        ...prev,
        [step.id]: { stepId: step.id, status: 'running' },
      }));
      const start = performance.now();
      try {
        const headers = buildRequestHeaders(step.method);
        const init: RequestInit = { method: step.method, headers };
        if (step.body) {
          init.body = JSON.stringify(step.body);
        }
        const res = await fetch(getApiUrl(step.path), init);
        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        const rawText = await res.text();
        let pretty = rawText;
        try {
          pretty = JSON.stringify(JSON.parse(rawText), null, 2);
        } catch {
          // Keep raw
        }
        setLatencySamples((prev) => [...prev.slice(-11), latencyMs]);
        setWorkflowResults((prev) => ({
          ...prev,
          [step.id]: {
            stepId: step.id,
            status: res.ok ? 'ok' : 'error',
            httpStatus: res.status,
            latencyMs,
            responseText: pretty,
          },
        }));
      } catch (err) {
        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        setWorkflowResults((prev) => ({
          ...prev,
          [step.id]: {
            stepId: step.id,
            status: 'error',
            httpStatus: 0,
            latencyMs,
            responseText: JSON.stringify(
              { error: err instanceof Error ? err.message : 'Fallo de red' },
              null,
              2
            ),
          },
        }));
      }
    }
    setWorkflowRunning(false);
  };

  const handleLoadWorkflowStepInConsole = (step: WorkflowStepSpec) => {
    const res = workflowResults[step.id];
    const matched = endpoints.find((ep) => ep.path === step.path && ep.method === step.method) || {
      id: `wf-${step.id}`,
      category: 'Flujo E2E',
      method: step.method,
      path: step.path,
      auth: 'Bearer JWT',
      description: step.title,
      sampleBody: step.body,
    };
    setSelectedEndpoint(matched);
    setRequestPath(step.path);
    setRequestBody(step.body ? JSON.stringify(step.body, null, 2) : '');
    if (res?.responseText) {
      setResponseBody(res.responseText);
      setResponseStatus(res.httpStatus ?? null);
      setResponseLatencyMs(res.latencyMs ?? null);
      setInspectorTab('json');
    }
    document.getElementById('consola')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleReplayHistoryItem = (item: RequestHistoryItem) => {
    const matched = endpoints.find((ep) => ep.path === item.path && ep.method === item.method) || {
      id: `replay-${item.id}`,
      category: 'Replay',
      method: item.method,
      path: item.path,
      auth: 'Bearer JWT',
      description: 'Re-ejecución desde historial reciente.',
    };
    setSelectedEndpoint(matched);
    setRequestPath(item.path);
    setRequestBody(item.body ?? '');
    void runRequest(item.method, item.path, item.body ?? '');
  };

  const curlSnippet = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const path = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const parts = [`curl -X ${selectedEndpoint.method} "${origin}${path}"`];
    if (apiToken) {
      parts.push(`  -H "Authorization: Bearer ${apiToken.slice(0, 18)}..."`);
    }
    for (const row of customHeaders) {
      if (row.key.trim() && row.value.trim()) {
        parts.push(`  -H "${row.key.trim()}: ${row.value.trim()}"`);
      }
    }
    if (selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') {
      parts.push(`  -H "Content-Type: application/json"`);
      parts.push(`  -d '${(requestBody || '{}').replace(/\s+/g, ' ').trim()}'`);
    }
    return parts.join(' \\\n');
  }, [selectedEndpoint.method, requestPath, apiToken, customHeaders, requestBody]);

  const fetchSnippet = useMemo(() => {
    const path = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const extraHeaderLines = customHeaders
      .filter((r) => r.key.trim() && r.value.trim())
      .map((r) => `    '${r.key.trim()}': '${r.value.trim()}',`);
    const lines = [
      `const res = await fetch('${path}', {`,
      `  method: '${selectedEndpoint.method}',`,
      `  headers: {`,
      ...(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT'
        ? [`    'Content-Type': 'application/json',`]
        : []),
      ...extraHeaderLines,
      ...(apiToken ? [`    Authorization: 'Bearer ' + token,`] : []),
      `  },`,
      ...(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT'
        ? [`  body: JSON.stringify(${(requestBody || '{}').replace(/\s+/g, ' ').trim()}),`]
        : []),
      `});`,
      `const data = await res.json();`,
    ];
    return lines.join('\n');
  }, [selectedEndpoint.method, requestPath, apiToken, customHeaders, requestBody]);

  const pythonSnippet = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const path = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const hasBody = selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT';
    return [
      `import requests`,
      `res = requests.${selectedEndpoint.method.toLowerCase()}(`,
      `    "${origin}${path}",`,
      ...(apiToken ? [`    headers={"Authorization": f"Bearer {token}"},`] : []),
      ...(hasBody ? [`    json=${(requestBody || '{}').replace(/\s+/g, ' ').trim()},`] : []),
      `)`,
      `print(res.status_code, res.json())`,
    ].join('\n');
  }, [selectedEndpoint.method, requestPath, apiToken, requestBody]);

  const httpieSnippet = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const path = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const authPart = apiToken ? ` "Authorization:Bearer ${apiToken.slice(0, 14)}..."` : '';
    return `http ${selectedEndpoint.method} "${origin}${path}"${authPart}`;
  }, [selectedEndpoint.method, requestPath, apiToken]);

  const generatedTypeScript = useMemo(
    () => inferTypeScriptFromJson(responseBody, toPascalCase(requestPath)),
    [responseBody, requestPath]
  );

  const filteredJsonBody = useMemo(() => {
    if (!responseBody) return '';
    const q = responseFilter.trim().toLowerCase();
    if (!q) return responseBody;
    const matched = responseBody
      .split('\n')
      .filter((line) => line.toLowerCase().includes(q));
    return matched.length > 0
      ? matched.join('\n')
      : `Sin coincidencias para "${responseFilter.trim()}" en la respuesta JSON.`;
  }, [responseBody, responseFilter]);

  const inspectorOutputText = useMemo(() => {
    if (inspectorTab === 'typescript') return generatedTypeScript;
    if (inspectorTab === 'snippets') {
      return `# cURL\n${curlSnippet}\n\n# JavaScript Fetch\n${fetchSnippet}\n\n# Python requests\n${pythonSnippet}\n\n# HTTPie\n${httpieSnippet}`;
    }
    if (inspectorTab === 'headers') {
      if (responseHeadersList.length === 0) {
        return 'Ejecuta una petición para inspeccionar los encabezados HTTP de respuesta.';
      }
      return responseHeadersList.map(([k, v]) => `${k}: ${v}`).join('\n');
    }
    return (
      filteredJsonBody ||
      'Presiona "Ejecutar Petición" (o Ctrl/Cmd + Enter) para invocar el endpoint.\n\n' +
        curlSnippet
    );
  }, [
    inspectorTab,
    generatedTypeScript,
    curlSnippet,
    fetchSnippet,
    pythonSnippet,
    httpieSnippet,
    responseHeadersList,
    filteredJsonBody,
  ]);

  const sparklinePath = useMemo(() => {
    if (latencySamples.length < 2) return 'M 0 24 L 160 24';
    const maxVal = Math.max(...latencySamples, 30);
    const minVal = Math.min(...latencySamples, 0);
    const span = Math.max(10, maxVal - minVal);
    return latencySamples
      .map((val, idx) => {
        const x = (idx / (latencySamples.length - 1)) * 160;
        const y = 30 - ((val - minVal) / span) * 24;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [latencySamples]);

  const handleCopyText = async (text: string, setter: (val: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const innerContent = (
    <>
      {/* Hero & Live API Studio Overview */}
      <section
        id="arquitectura"
        className={`relative overflow-hidden ${
          embedded
            ? 'rounded-2xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 mb-8'
            : 'border-b border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0B0F17]'
        }`}
      >
        <div
          className={`relative ${embedded ? 'p-6 lg:p-8' : 'max-w-[1360px] mx-auto px-4 sm:px-8 py-10 lg:py-12'} space-y-8`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 flex flex-col justify-between gap-6"
            >
              <div>
                <div className="text-xs font-mono font-semibold text-celeste-600 dark:text-celeste-300 mb-2.5">
                  NUAM API Studio · Solo Endpoints REST · OpenAPI 3.0 · JWT HS256
                </div>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[40px] font-extrabold text-graphite-900 dark:text-white tracking-[-0.03em] leading-[1.1] max-w-2xl">
                  Consola API Gateway y{' '}
                  <span className="text-celeste-600 dark:text-celeste-300">
                    Flujos E2E en Vivo
                  </span>
                </h1>
                <p className="mt-3.5 text-sm sm:text-base text-graphite-600 dark:text-graphite-300 leading-relaxed max-w-prose">
                  Entorno frontend dedicado exclusivamente al consumo de APIs: encadena flujos
                  multi-paso, mide latencia por ráfaga, inspecciona tu matriz RBAC y genera tipos
                  TypeScript desde respuestas reales.
                </p>
              </div>

              {/* Workspace Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void loadCatalogAndHealth()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Verificar /api/health</span>
                </button>
                <a
                  href={getApiUrl('/api/openapi.json')}
                  download="nuam-openapi-3.0.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-celeste-300 dark:border-celeste-500/40 bg-celeste-50 dark:bg-celeste-950/30 hover:bg-celeste-100/70 text-xs font-semibold text-celeste-700 dark:text-celeste-300 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>OpenAPI 3.0</span>
                </a>
                <button
                  type="button"
                  onClick={downloadDj1948TemplateCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-semibold text-graphite-800 dark:text-white active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                  <span>CSV DJ1948</span>
                </button>
                {!embedded && (
                  <>
                    <a
                      href={BACKEND_PORTAL_URL}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-semibold text-graphite-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Abrir Portal Backend</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
                    </a>
                    <button
                      type="button"
                      onClick={onToggleDarkMode}
                      aria-label="Alternar modo de color"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-medium text-graphite-700 dark:text-graphite-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {darkMode ? (
                        <Sun className="w-3.5 h-3.5 text-rosegold-300" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-celeste-600" />
                      )}
                      <span>{darkMode ? 'Claro' : 'Oscuro'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-crimson-200 dark:border-crimson-700/50 bg-white dark:bg-graphite-900 hover:bg-crimson-50 dark:hover:bg-crimson-950/40 text-xs font-semibold text-crimson-600 dark:text-crimson-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Salir</span>
                    </button>
                  </>
                )}
              </div>
            </motion.div>

            {/* Right Column: Live Latency & Active Contract Card */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 rounded-xl border border-graphite-800 bg-[#0B0F17] text-slate-100 p-6 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-graphite-800">
                <span className="font-mono text-xs text-celeste-300">
                  Monitor HTTP en Vivo
                </span>
                <span className="font-mono text-xs text-slate-200 tabular-nums">
                  {healthState.status}
                  {healthState.latencyMs !== null ? ` · ${healthState.latencyMs} ms` : ''}
                </span>
              </div>

              <div className="py-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-graphite-400">Sesión Bearer activa</span>
                  <span className="font-mono text-xs text-rosegold-300 truncate">
                    {apiToken ? tokenOwnerLabel : 'Sin token activo'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-graphite-400">Alcance de mercado</span>
                  <span className="font-mono text-xs text-white">{activeMarketScope}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-graphite-400">Motor activo</span>
                  <span className="font-mono text-xs text-celeste-300 truncate">
                    {healthState.engine}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-graphite-800 flex items-center justify-between gap-4 text-xs text-graphite-300 font-mono tabular-nums">
                <div className="min-w-0">
                  <div className="text-slate-300">{endpoints.length} endpoints REST</div>
                  <div className="text-[11px] text-graphite-400 mt-0.5">
                    {healthState.checkedAt ? `Verificado ${healthState.checkedAt}` : 'Sincronizado'}
                  </div>
                </div>
                <svg viewBox="0 0 160 34" className="w-36 h-8 shrink-0" aria-label="Curva de latencia">
                  <path
                    d={sparklinePath}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </motion.div>
          </div>

          {/* 4-Column Flush Architectural Metric Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-graphite-200 dark:border-graphite-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-graphite-200 dark:divide-graphite-800 bg-[#F8FAFC] dark:bg-[#0E131D]">
            <div className="p-4">
              <div className="text-xs font-medium text-graphite-500 dark:text-graphite-300">
                Disponibilidad
              </div>
              <div className="font-mono text-xl font-bold text-celeste-600 dark:text-celeste-300 mt-1 tabular-nums">
                {healthState.status}
              </div>
              <div className="text-xs text-graphite-500 dark:text-graphite-400 mt-0.5 tabular-nums">
                {healthState.latencyMs !== null ? `Latencia ${healthState.latencyMs} ms` : 'Verificando'}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs font-medium text-graphite-500 dark:text-graphite-300">
                Rutas Publicadas
              </div>
              <div className="font-mono text-xl font-bold text-graphite-900 dark:text-white mt-1 tabular-nums">
                {endpoints.length}
              </div>
              <div className="text-xs text-graphite-500 dark:text-graphite-400 mt-0.5">
                REST JSON · OpenAPI 3.0 · CSV
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs font-medium text-graphite-500 dark:text-graphite-300">
                Autorización Bearer
              </div>
              <div className="font-mono text-xl font-bold text-rosegold-600 dark:text-rosegold-300 mt-1">
                {apiToken ? 'JWT Activo' : 'Sin token'}
              </div>
              <div className="text-xs text-graphite-500 dark:text-graphite-400 mt-0.5 truncate">
                {apiToken ? tokenOwnerLabel : 'Solicita un token abajo'}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs font-medium text-graphite-500 dark:text-graphite-300">
                Ejecuciones en Sesión
              </div>
              <div className="font-mono text-xl font-bold text-graphite-900 dark:text-white mt-1 tabular-nums">
                {history.length}
              </div>
              <div className="text-xs text-graphite-500 dark:text-graphite-400 mt-0.5 tabular-nums">
                {responseLatencyMs !== null ? `Última respuesta ${responseLatencyMs} ms` : 'Listo para ejecutar'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INNOVATION 1: Multi-Step Automated E2E API Workflows */}
      <section
        id="flujos"
        className={embedded ? 'mb-8' : 'max-w-[1360px] mx-auto px-4 sm:px-8 pt-10'}
      >
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-graphite-100 dark:border-graphite-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-celeste-600 dark:text-celeste-300">
                <Layers className="w-3.5 h-3.5" />
                <span>Orquestador de Flujos API</span>
              </div>
              <h2 className="font-display text-xl font-bold text-graphite-900 dark:text-white mt-1">
                Flujos E2E Encadenados
              </h2>
              <p className="text-xs text-graphite-600 dark:text-graphite-300 mt-1">
                Ejecuta secuencias completas de validación normativa, conversión FX y auditoría con un
                clic e inspecciona el JSON de cada etapa.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleRunWorkflow()}
              disabled={workflowRunning}
              className="h-10 px-4 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 text-xs font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{workflowRunning ? 'Ejecutando Cadena...' : 'Ejecutar Flujo E2E'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F1F4F8] dark:bg-[#090C12] border border-graphite-200 dark:border-graphite-800 w-fit">
            {WORKFLOW_RECIPES.map((wf) => {
              const active = wf.id === activeWorkflow.id;
              return (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => {
                    setSelectedWorkflowId(wf.id);
                    setWorkflowResults({});
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#171E2E] text-graphite-900 dark:text-white font-semibold shadow-xs'
                      : 'text-graphite-600 dark:text-graphite-300 hover:text-graphite-900 dark:hover:text-white'
                  }`}
                >
                  {wf.title}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-graphite-500 dark:text-graphite-300">{activeWorkflow.subtitle}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activeWorkflow.steps.map((step, index) => {
              const stepRes = workflowResults[step.id];
              const statusText =
                stepRes?.status === 'running'
                  ? 'Ejecutando...'
                  : stepRes?.status === 'ok'
                    ? `HTTP ${stepRes.httpStatus} · ${stepRes.latencyMs} ms`
                    : stepRes?.status === 'error'
                      ? `Error HTTP ${stepRes.httpStatus ?? 0}`
                      : 'Pendiente';

              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleLoadWorkflowStepInConsole(step)}
                  className="text-left p-4 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-[#F8FAFC] dark:bg-[#090C12] hover:border-celeste-400 dark:hover:border-celeste-500/60 transition-colors cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-graphite-500 dark:text-graphite-400 tabular-nums">
                        Paso 0{index + 1}
                      </span>
                      <span
                        className={`tabular-nums font-semibold ${
                          stepRes?.status === 'ok'
                            ? 'text-celeste-600 dark:text-celeste-300'
                            : stepRes?.status === 'error'
                              ? 'text-crimson-600 dark:text-crimson-400'
                              : 'text-graphite-500 dark:text-graphite-400'
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-graphite-900 dark:text-white">
                      {step.title}
                    </div>
                    <div className="font-mono text-[11px] text-graphite-600 dark:text-graphite-300 truncate">
                      <span className={`font-bold mr-1.5 ${METHOD_TEXT_STYLES[step.method]}`}>
                        {step.method}
                      </span>
                      {step.path}
                    </div>
                  </div>
                  <div className="text-[11px] font-medium text-celeste-600 dark:text-celeste-300">
                    Cargar en inspector →
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive API Console & Endpoint Tester + Benchmark x5 + TS Generator */}
      <section
        id="consola"
        className={embedded ? 'mb-8 space-y-6' : 'max-w-[1360px] mx-auto px-4 sm:px-8 py-10 space-y-6'}
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-semibold text-celeste-600 dark:text-celeste-300">
              Explorador Interactivo
            </div>
            <h2 className="font-display text-2xl font-bold text-graphite-900 dark:text-white tracking-[-0.02em] mt-1">
              Consola de Peticiones, Benchmark y Generador SDK
            </h2>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar ruta o módulo..."
              className="h-9 pl-8 pr-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#0E131D] text-xs text-graphite-900 dark:text-white w-64"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0E131D] border border-graphite-200 dark:border-graphite-800 w-fit">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white dark:text-graphite-950 font-semibold'
                    : 'text-graphite-600 dark:text-graphite-300 hover:text-graphite-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="apiCategoryPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-graphite-900 dark:bg-celeste-400 shadow-xs"
                  />
                )}
                <span className="relative z-10">{cat}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Endpoint Selector List */}
          <div className="lg:col-span-5 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] overflow-hidden">
            <div className="px-4 py-3 border-b border-graphite-100 dark:border-graphite-800 flex items-center justify-between text-xs font-semibold text-graphite-500 dark:text-graphite-300">
              <span>Endpoints ({filteredEndpoints.length})</span>
              <span className="font-mono text-[11px] text-celeste-600 dark:text-celeste-300">
                REST JSON
              </span>
            </div>
            <div className="divide-y divide-graphite-100 dark:divide-graphite-800 max-h-[640px] overflow-y-auto">
              {filteredEndpoints.map((ep) => {
                const isSelected = selectedEndpoint.id === ep.id;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => handleSelectEndpoint(ep)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'bg-celeste-50/70 dark:bg-celeste-950/30'
                        : 'hover:bg-graphite-50 dark:hover:bg-graphite-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-mono text-[11px] font-bold w-11 shrink-0 ${METHOD_TEXT_STYLES[ep.method]}`}
                        >
                          {ep.method}
                        </span>
                        <span className="font-mono text-xs font-semibold text-graphite-900 dark:text-white truncate">
                          {ep.path}
                        </span>
                      </div>
                      <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1 line-clamp-2 leading-relaxed">
                        {ep.description}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-graphite-400 dark:text-graphite-400 shrink-0 pt-0.5">
                      {ep.auth}
                    </span>
                  </button>
                );
              })}
              {filteredEndpoints.length === 0 && (
                <div className="p-8 text-center text-xs text-graphite-400">
                  No hay endpoints que coincidan con el filtro aplicado.
                </div>
              )}
            </div>
          </div>

          {/* Right Live Request Runner & Response Inspector */}
          <div className="lg:col-span-7 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-graphite-100 dark:border-graphite-800">
              <div className="flex items-center gap-2.5">
                <span className={`font-mono text-xs font-bold ${METHOD_TEXT_STYLES[selectedEndpoint.method]}`}>
                  {selectedEndpoint.method}
                </span>
                <span aria-hidden="true" className="text-graphite-300 dark:text-graphite-700">·</span>
                <span className="font-display font-bold text-base text-graphite-900 dark:text-white">
                  {selectedEndpoint.category}
                </span>
              </div>
              <div className="text-xs text-graphite-500 dark:text-graphite-300 font-mono">
                Autorización: {selectedEndpoint.auth}
              </div>
            </div>

            <p className="text-xs text-graphite-600 dark:text-graphite-300 leading-relaxed">
              {selectedEndpoint.description}
            </p>

            {/* Request Runner Bar */}
            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              <input
                type="text"
                value={requestPath}
                onChange={(e) => setRequestPath(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    void handleExecuteRequest();
                  }
                }}
                aria-label="Ruta del endpoint"
                className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] font-mono text-xs text-graphite-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleExecuteRequest()}
                disabled={executing || benchmarking}
                className="h-10 px-4 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{executing ? 'Ejecutando...' : 'Ejecutar'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRunBenchmark()}
                disabled={executing || benchmarking}
                title="Ejecuta 5 peticiones consecutivas para medir latencia Min / Avg / P95 / Max"
                className="h-10 px-3.5 rounded-lg border border-celeste-300 dark:border-celeste-500/40 bg-celeste-50 dark:bg-celeste-950/30 hover:bg-celeste-100/70 text-xs font-semibold text-celeste-700 dark:text-celeste-300 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{benchmarking ? 'Midiendo...' : 'Benchmark x5'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowHeadersPanel((v) => !v)}
                className="h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#090C12] text-xs font-medium text-graphite-800 dark:text-white inline-flex items-center justify-center gap-1.5 hover:bg-graphite-50 dark:hover:bg-graphite-800 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Headers ({customHeaders.filter((h) => h.key.trim()).length})</span>
              </button>
            </div>

            {/* Quick Snippet Buttons */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => void handleCopyText(curlSnippet, setCopiedCurl)}
                className="px-2.5 py-1 rounded-md border border-graphite-200 dark:border-graphite-700 text-graphite-700 dark:text-graphite-300 hover:bg-graphite-50 dark:hover:bg-graphite-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCurl ? <Check className="w-3 h-3 text-celeste-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCurl ? 'cURL copiado' : 'Copiar cURL'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyText(fetchSnippet, setCopiedFetch)}
                className="px-2.5 py-1 rounded-md border border-graphite-200 dark:border-graphite-700 text-graphite-700 dark:text-graphite-300 hover:bg-graphite-50 dark:hover:bg-graphite-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedFetch ? <Check className="w-3 h-3 text-celeste-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedFetch ? 'Fetch copiado' : 'Copiar Fetch'}</span>
              </button>
            </div>

            {/* Custom HTTP Headers Panel */}
            {showHeadersPanel && (
              <div className="p-3.5 rounded-lg border border-graphite-200 dark:border-graphite-800 bg-[#F8FAFC] dark:bg-[#090C12] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-semibold text-graphite-600 dark:text-graphite-300">
                    Encabezados HTTP Personalizados
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomHeaders((prev) => [
                        ...prev,
                        { id: `hdr-${Date.now()}`, key: '', value: '' },
                      ])
                    }
                    className="text-[11px] font-semibold text-celeste-600 dark:text-celeste-300 inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Agregar Header</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {customHeaders.map((row) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.key}
                        onChange={(e) =>
                          setCustomHeaders((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r))
                          )
                        }
                        placeholder="Header-Name"
                        className="flex-1 h-8 px-2.5 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#0E131D] font-mono text-[11px] text-graphite-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) =>
                          setCustomHeaders((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r))
                          )
                        }
                        placeholder="valor"
                        className="flex-1 h-8 px-2.5 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-[#0E131D] font-mono text-[11px] text-graphite-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCustomHeaders((prev) => prev.filter((r) => r.id !== row.id))
                        }
                        aria-label="Eliminar header"
                        className="p-1.5 text-graphite-400 hover:text-crimson-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Benchmark Result Strip */}
            {benchmarkResult && (
              <div className="grid grid-cols-2 sm:grid-cols-5 border border-celeste-200 dark:border-celeste-800/60 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-celeste-200 dark:divide-celeste-800/60 bg-celeste-50/60 dark:bg-celeste-950/20 text-xs font-mono tabular-nums">
                <div className="p-2.5">
                  <div className="text-[10px] text-graphite-500 dark:text-graphite-400">Éxito</div>
                  <div className="font-bold text-celeste-700 dark:text-celeste-300 mt-0.5">
                    {benchmarkResult.successCount}/{benchmarkResult.runs} OK
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] text-graphite-500 dark:text-graphite-400">Mín</div>
                  <div className="font-bold text-graphite-900 dark:text-white mt-0.5">
                    {benchmarkResult.minMs} ms
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] text-graphite-500 dark:text-graphite-400">Promedio</div>
                  <div className="font-bold text-graphite-900 dark:text-white mt-0.5">
                    {benchmarkResult.avgMs} ms
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] text-graphite-500 dark:text-graphite-400">P95</div>
                  <div className="font-bold text-graphite-900 dark:text-white mt-0.5">
                    {benchmarkResult.p95Ms} ms
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] text-graphite-500 dark:text-graphite-400">Máx</div>
                  <div className="font-bold text-graphite-900 dark:text-white mt-0.5">
                    {benchmarkResult.maxMs} ms
                  </div>
                </div>
              </div>
            )}

            {(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') && (
              <div>
                <div className="text-[11px] font-mono font-semibold text-graphite-500 dark:text-graphite-300 mb-1.5">
                  Cuerpo de Petición (JSON)
                </div>
                <textarea
                  rows={5}
                  value={requestBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  className="w-full p-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] font-mono text-xs text-graphite-900 dark:text-white"
                />
              </div>
            )}

            {/* 4-Tab Live Response & TypeScript SDK Inspector */}
            <div className="rounded-xl border border-graphite-800 bg-[#0B0F17] text-slate-100 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-graphite-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-rosegold-300">
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Inspector</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'json', label: 'JSON' },
                        { id: 'typescript', label: 'TypeScript' },
                        { id: 'snippets', label: 'Snippets' },
                        { id: 'headers', label: 'Headers' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setInspectorTab(tab.id)}
                        className={`px-2 py-0.5 rounded text-[11px] cursor-pointer whitespace-nowrap ${
                          inspectorTab === tab.id
                            ? 'bg-celeste-500 text-graphite-950 font-semibold'
                            : 'text-graphite-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 tabular-nums">
                  {responseStatus !== null && (
                    <span
                      className={
                        responseStatus >= 200 && responseStatus < 300
                          ? 'text-celeste-300 font-semibold'
                          : 'text-crimson-400 font-semibold'
                      }
                    >
                      HTTP {responseStatus}
                    </span>
                  )}
                  {responseLatencyMs !== null && (
                    <span className="text-graphite-400">{responseLatencyMs} ms</span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyText(inspectorOutputText, setCopiedInspector)}
                    className="text-rosegold-300 hover:text-white cursor-pointer inline-flex items-center gap-1"
                  >
                    {copiedInspector ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedInspector ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>

              {inspectorTab === 'json' && responseBody && (
                <div className="px-4 py-2 border-b border-graphite-800/80 bg-[#0E131D] flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-graphite-400 shrink-0" />
                  <input
                    type="text"
                    value={responseFilter}
                    onChange={(e) => setResponseFilter(e.target.value)}
                    placeholder="Filtrar líneas dentro de la respuesta JSON..."
                    className="w-full bg-transparent text-[11px] font-mono text-slate-200 placeholder:text-graphite-500 focus:outline-none"
                  />
                  {responseFilter && (
                    <button
                      type="button"
                      onClick={() => setResponseFilter('')}
                      className="text-[11px] font-mono text-celeste-300 hover:underline cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              )}

              <AnimatePresence mode="wait">
                <motion.pre
                  key={`${selectedEndpoint.id}-${inspectorTab}-${responseStatus ?? 'idle'}-${responseFilter}`}
                  initial={{ opacity: 0.45 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.14 }}
                  className="p-4 font-mono text-xs leading-relaxed overflow-x-auto max-h-80 text-graphite-200"
                >
                  {inspectorOutputText}
                </motion.pre>
              </AnimatePresence>
            </div>

            {/* Recent Request History Strip with 1-Click Replay */}
            {history.length > 0 && (
              <div className="pt-2 border-t border-graphite-100 dark:border-graphite-800 space-y-2">
                <div className="text-[11px] font-mono text-graphite-500 dark:text-graphite-400">
                  Historial reciente en sesión
                </div>
                <div className="divide-y divide-graphite-100 dark:divide-graphite-800 rounded-lg border border-graphite-200 dark:border-graphite-800">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="w-full px-3 py-2 flex items-center justify-between gap-3 text-xs font-mono hover:bg-graphite-50 dark:hover:bg-graphite-800/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const matched = endpoints.find((ep) => ep.path === item.path);
                          if (matched) handleSelectEndpoint(matched);
                        }}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer flex-1"
                      >
                        <span className={`font-bold ${METHOD_TEXT_STYLES[item.method]}`}>
                          {item.method}
                        </span>
                        <span className="text-graphite-800 dark:text-graphite-200 truncate">
                          {item.path}
                        </span>
                      </button>
                      <div className="flex items-center gap-3 tabular-nums shrink-0 text-[11px]">
                        <span
                          className={
                            item.status >= 200 && item.status < 300
                              ? 'text-celeste-600 dark:text-celeste-300'
                              : 'text-crimson-600 dark:text-crimson-400'
                          }
                        >
                          HTTP {item.status}
                        </span>
                        <span className="text-graphite-400">{item.latencyMs} ms</span>
                        <span className="text-graphite-400 hidden sm:inline">{item.timestamp}</span>
                        <button
                          type="button"
                          onClick={() => handleReplayHistoryItem(item)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-celeste-300 dark:border-celeste-500/40 text-celeste-700 dark:text-celeste-300 hover:bg-celeste-50 dark:hover:bg-celeste-950/30 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Replay</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* INNOVATION 4: JWT Token Issuer & Live RBAC Permissions Decoder */}
      <section
        id="autenticacion"
        className={embedded ? 'mb-8' : 'max-w-[1360px] mx-auto px-4 sm:px-8 pb-10'}
      >
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-rosegold-600 dark:text-rosegold-300">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Autorización JWT y Matriz RBAC</span>
              </div>
              <h2 className="font-display text-xl font-bold text-graphite-900 dark:text-white mt-1">
                Token Bearer y Permisos Verificados en Servidor
              </h2>
              <p className="text-xs text-graphite-600 dark:text-graphite-300 mt-1 leading-relaxed">
                Inspecciona los permisos concedidos al token actual mediante GET /api/auth/me o
                emite un nuevo Bearer JWT para probar otro rol corporativo.
              </p>
            </div>

            <form
              onSubmit={handleIssueToken}
              className="flex flex-wrap items-center gap-2.5 flex-1 justify-end"
            >
              <input
                type="email"
                required
                value={tokenEmail}
                onChange={(e) => setTokenEmail(e.target.value)}
                placeholder="correo@institucion.com"
                aria-label="Correo para token API"
                className="h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] text-xs font-mono text-graphite-900 dark:text-white min-w-[200px]"
              />
              <input
                type="password"
                required
                value={tokenPassword}
                onChange={(e) => setTokenPassword(e.target.value)}
                placeholder="••••••••"
                aria-label="Contraseña para token API"
                className="h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] text-xs font-mono text-graphite-900 dark:text-white w-36"
              />
              <button
                type="submit"
                disabled={issuingToken}
                className="h-10 px-4 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                {issuingToken ? 'Emitiendo...' : 'Emitir Token JWT'}
              </button>
              <button
                type="button"
                onClick={() => void handleVerifyActiveToken()}
                disabled={verifyingMe || !apiToken}
                className="h-10 px-3.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-50 dark:hover:bg-graphite-800 cursor-pointer whitespace-nowrap"
              >
                {verifyingMe ? 'Validando...' : 'Validar /api/auth/me'}
              </button>
              {apiToken && (
                <button
                  type="button"
                  onClick={() => {
                    setApiToken('');
                    setTokenOwnerLabel('');
                  }}
                  className="h-10 px-3.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-600 dark:text-graphite-300 hover:bg-graphite-50 dark:hover:bg-graphite-800 cursor-pointer whitespace-nowrap"
                >
                  Limpiar
                </button>
              )}
            </form>
          </div>

          {tokenError && (
            <div className="text-xs text-crimson-600 dark:text-crimson-400 font-medium">
              {tokenError}
            </div>
          )}

          <div className="pt-4 border-t border-graphite-100 dark:border-graphite-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-celeste-600 dark:text-celeste-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {apiToken
                    ? `Bearer activo: ${tokenOwnerLabel} · Mercado ${activeMarketScope}`
                    : 'Sin token Bearer en consola'}
                </span>
              </span>
              {apiToken && (
                <span className="text-graphite-500 dark:text-graphite-400 truncate max-w-md">
                  {apiToken.slice(0, 34)}...
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {PERMISSION_LABELS.map((perm) => {
                const granted = activePermissions[perm.key];
                return (
                  <div
                    key={perm.key}
                    className="px-3 py-2 rounded-lg border border-graphite-200 dark:border-graphite-800 bg-[#F8FAFC] dark:bg-[#090C12] flex items-center justify-between gap-2"
                  >
                    <span className="text-graphite-700 dark:text-graphite-300 truncate">
                      {perm.label}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold shrink-0 ${
                        granted
                          ? 'text-celeste-600 dark:text-celeste-300'
                          : 'text-graphite-400 dark:text-graphite-500'
                      }`}
                    >
                      {granted ? 'Sí' : 'No'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Complete REST API Reference Table */}
      <section
        id="catalogo"
        className={embedded ? '' : 'max-w-[1360px] mx-auto px-4 sm:px-8 pb-16'}
      >
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] overflow-hidden">
          <div className="px-6 py-4 border-b border-graphite-100 dark:border-graphite-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Code2 className="w-4 h-4 text-celeste-600 dark:text-celeste-300" />
              <h3 className="font-display font-bold text-base text-graphite-900 dark:text-white">
                Matriz Completa de Endpoints REST
              </h3>
            </div>
            <div className="flex items-center gap-4 text-xs text-graphite-500 dark:text-graphite-300 font-mono">
              <span className="inline-flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-celeste-500" />
                <span>JSON / OpenAPI / CSV</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-rosegold-400" />
                <span>Express Gateway</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-graphite-100 dark:border-graphite-800 text-[11px] font-mono text-graphite-500 dark:text-graphite-300">
                  <th className="py-3 px-5">Método</th>
                  <th className="py-3 px-4">Ruta</th>
                  <th className="py-3 px-4">Módulo</th>
                  <th className="py-3 px-4">Autorización</th>
                  <th className="py-3 px-4">Descripción</th>
                  <th className="py-3 px-5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
                {endpoints.map((ep) => (
                  <tr
                    key={ep.id}
                    className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <span className={`font-mono text-xs font-bold ${METHOD_TEXT_STYLES[ep.method]}`}>
                        {ep.method}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-graphite-900 dark:text-white whitespace-nowrap">
                      {ep.path}
                    </td>
                    <td className="py-3 px-4 text-graphite-600 dark:text-graphite-300 whitespace-nowrap">
                      {ep.category}
                    </td>
                    <td className="py-3 px-4 font-mono text-rosegold-600 dark:text-rosegold-300 whitespace-nowrap">
                      {ep.auth}
                    </td>
                    <td className="py-3 px-4 text-graphite-600 dark:text-graphite-300 max-w-md">
                      {ep.description}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectEndpoint(ep);
                          document.getElementById('consola')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="text-xs font-semibold text-celeste-600 dark:text-celeste-300 hover:underline cursor-pointer"
                      >
                        Probar →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );

  if (embedded) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="space-y-4">{innerContent}</div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#090C12] text-graphite-900 dark:text-slate-100 flex flex-col">
        <motion.div
          style={{ scaleX: scrollScaleX, transformOrigin: 'left' }}
          className="fixed top-0 inset-x-0 h-[2.5px] z-50 bg-gradient-to-r from-celeste-500 via-galaxy-700 to-rosegold-400 pointer-events-none"
          aria-hidden="true"
        />

        {/* Strict 3-Zone Architectural Header */}
        <header className="sticky top-0 z-40 h-16 border-b border-graphite-200 dark:border-graphite-800 bg-white/90 dark:bg-[#0E131D]/90 backdrop-blur-md">
          <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="font-display font-extrabold text-xl tracking-tight text-graphite-900 dark:text-white whitespace-nowrap shrink-0"
            >
              NUAM API
            </a>

            <nav
              aria-label="Navegación de APIs"
              className="hidden md:flex items-center gap-7 text-[13px] font-medium text-graphite-600 dark:text-graphite-300"
            >
              <a
                href="#flujos"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Flujos E2E
              </a>
              <a
                href="#consola"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Consola API
              </a>
              <a
                href="#autenticacion"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Token &amp; RBAC
              </a>
              <a
                href="#catalogo"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Catálogo REST
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <a
                href={BACKEND_PORTAL_URL}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0"
              >
                <span>Portal Backend</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </header>

        <main id="top" className="flex-1">
          {innerContent}
        </main>

        <footer className="border-t border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] py-6">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-graphite-500 dark:text-graphite-400">
            <div>
              © 2026 NUAM API Studio · Consola REST para Santiago (CL), Lima (PE) y Colombia (CO).
            </div>
            <div className="flex items-center gap-5">
              <a
                href="/api/health"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-celeste-600 dark:hover:text-celeste-300"
              >
                /api/health
              </a>
              <a
                href="/api/openapi.json"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-celeste-600 dark:hover:text-celeste-300"
              >
                /api/openapi.json
              </a>
              <a
                href={BACKEND_PORTAL_URL}
                className="hover:text-celeste-600 dark:hover:text-celeste-300 font-semibold"
              >
                Ir al Portal Backend ↗
              </a>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
};
