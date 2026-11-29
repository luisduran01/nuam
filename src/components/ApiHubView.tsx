import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  KeyRound,
  LogOut,
  Moon,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sun,
  Terminal,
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
  status: number;
  latencyMs: number;
  timestamp: string;
}

interface ApiHubViewProps {
  session: AuthSession;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
}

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

const BACKEND_PORTAL_URL =
  ((import.meta.env.VITE_BACKEND_URL as string | undefined) || '').trim() ||
  'https://nuam.vercel.app/';

const METHOD_TEXT_STYLES: Record<ApiEndpointSpec['method'], string> = {
  GET: 'text-emerald-700 dark:text-emerald-400',
  POST: 'text-amber-700 dark:text-amber-400',
  PUT: 'text-sky-700 dark:text-sky-400',
  DELETE: 'text-red-700 dark:text-red-400',
};

export const ApiHubView: React.FC<ApiHubViewProps> = ({
  session,
  darkMode,
  onToggleDarkMode,
  onLogout,
}) => {
  const [endpoints, setEndpoints] = useState<ApiEndpointSpec[]>(FALLBACK_ENDPOINTS);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpointSpec>(FALLBACK_ENDPOINTS[0]);
  const [requestPath, setRequestPath] = useState<string>(FALLBACK_ENDPOINTS[0].path);
  const [requestBody, setRequestBody] = useState<string>('');
  const [inspectorTab, setInspectorTab] = useState<'json' | 'snippets'>('json');

  // In-memory JWT token strictly for testing protected API routes in this console
  const [apiToken, setApiToken] = useState<string>(() => session.accessToken);
  const [tokenOwnerLabel, setTokenOwnerLabel] = useState<string>(
    () => `${session.user.email} · ${session.user.role.toUpperCase()}`
  );
  const [tokenEmail, setTokenEmail] = useState('');
  const [tokenPassword, setTokenPassword] = useState('');
  const [issuingToken, setIssuingToken] = useState(false);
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
  const [history, setHistory] = useState<RequestHistoryItem[]>([]);
  const [executing, setExecuting] = useState(false);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseLatencyMs, setResponseLatencyMs] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState<string>('');
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [copiedFetch, setCopiedFetch] = useState(false);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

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

  const handleSelectEndpoint = (ep: ApiEndpointSpec) => {
    setSelectedEndpoint(ep);
    setRequestPath(ep.path);
    setRequestBody(ep.sampleBody ? JSON.stringify(ep.sampleBody, null, 2) : '');
    setResponseStatus(null);
    setResponseLatencyMs(null);
    setResponseBody('');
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
      setTokenPassword('');
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Error al emitir token JWT.');
    } finally {
      setIssuingToken(false);
    }
  };

  const handleExecuteRequest = useCallback(async () => {
    setExecuting(true);
    setResponseBody('');
    setInspectorTab('json');
    const targetPath = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const start = performance.now();
    try {
      const headers: Record<string, string> = {};
      if (selectedEndpoint.method !== 'GET' && selectedEndpoint.method !== 'DELETE') {
        headers['Content-Type'] = 'application/json';
      }
      if (apiToken.trim()) {
        headers.Authorization = `Bearer ${apiToken.trim()}`;
      }

      const init: RequestInit = {
        method: selectedEndpoint.method,
        headers,
      };
      if (selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') {
        init.body = requestBody.trim() || '{}';
      }

      const res = await fetch(getApiUrl(targetPath), init);
      const elapsed = Math.max(1, Math.round(performance.now() - start));
      setResponseStatus(res.status);
      setResponseLatencyMs(elapsed);
      setLatencySamples((prev) => [...prev.slice(-11), elapsed]);
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          method: selectedEndpoint.method,
          path: targetPath,
          status: res.status,
          latencyMs: elapsed,
          timestamp: new Date().toLocaleTimeString('es-CL', { hour12: false }),
        },
        ...prev.slice(0, 4),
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
  }, [apiToken, requestBody, requestPath, selectedEndpoint.method]);

  const curlSnippet = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const path = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const parts = [`curl -X ${selectedEndpoint.method} "${origin}${path}"`];
    if (apiToken) {
      parts.push(`  -H "Authorization: Bearer ${apiToken.slice(0, 18)}..."`);
    }
    if (selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') {
      parts.push(`  -H "Content-Type: application/json"`);
      parts.push(`  -d '${(requestBody || '{}').replace(/\s+/g, ' ').trim()}'`);
    }
    return parts.join(' \\\n');
  }, [selectedEndpoint.method, requestPath, apiToken, requestBody]);

  const fetchSnippet = useMemo(() => {
    const path = requestPath.startsWith('/') ? requestPath : `/${requestPath}`;
    const lines = [
      `const res = await fetch('${path}', {`,
      `  method: '${selectedEndpoint.method}',`,
      `  headers: {`,
      ...(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT'
        ? [`    'Content-Type': 'application/json',`]
        : []),
      ...(apiToken ? [`    Authorization: 'Bearer ' + token,`] : []),
      `  },`,
      ...(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT'
        ? [`  body: JSON.stringify(${(requestBody || '{}').replace(/\s+/g, ' ').trim()}),`]
        : []),
      `});`,
      `const data = await res.json();`,
    ];
    return lines.join('\n');
  }, [selectedEndpoint.method, requestPath, apiToken, requestBody]);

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

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-petrol-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <motion.div
          style={{ scaleX: scrollScaleX, transformOrigin: 'left' }}
          className="fixed top-0 inset-x-0 h-[2.5px] z-50 bg-gradient-to-r from-slate-900 via-amber-600 to-slate-700 dark:from-amber-400 dark:via-amber-500 dark:to-slate-500 pointer-events-none"
          aria-hidden="true"
        />

        {/* Strict 3-Zone Architectural Header */}
        <header className="sticky top-0 z-40 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-petrol-950/90 backdrop-blur-md">
          <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="font-display font-bold text-xl tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2.5 group"
            >
              <motion.span
                whileHover={{ rotate: -4, scale: 1.06 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-display font-extrabold text-sm flex items-center justify-center"
              >
                N
              </motion.span>
              <span className="transition-colors group-hover:text-amber-700 dark:group-hover:text-amber-400">
                NUAM
              </span>
            </a>

            <nav
              aria-label="Navegación de APIs"
              className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-600 dark:text-slate-300"
            >
              <a
                href="#consola"
                className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Consola API
              </a>
              <a
                href="#autenticacion"
                className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Token JWT
              </a>
              <a
                href="#catalogo"
                className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Catálogo REST
              </a>
              <a
                href="#arquitectura"
                className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Topología
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <a
                href={BACKEND_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold tracking-wide transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <span>Portal Login (Backend)</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </header>

        <main id="top" className="flex-1">
          {/* Hero & Live API Gateway Topology */}
          <section
            id="arquitectura"
            className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800"
          >
            <div className="absolute inset-0 nuam-hero-grid pointer-events-none" aria-hidden="true" />
            <div
              className="nuam-hero-aurora absolute -top-24 -left-24 w-96 h-96 rounded-full bg-amber-200/30 dark:bg-amber-500/10 blur-3xl pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="nuam-hero-aurora absolute -bottom-24 right-1/4 w-96 h-96 rounded-full bg-slate-300/35 dark:bg-slate-800/30 blur-3xl pointer-events-none"
              style={{ animationDelay: '-4s' }}
              aria-hidden="true"
            />

            <div className="relative max-w-[1360px] mx-auto px-4 sm:px-8 py-10 lg:py-14 space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-7 flex flex-col justify-between gap-6"
                >
                  <div>
                    <div className="text-xs font-mono font-semibold tracking-wide text-amber-700 dark:text-amber-400 mb-2.5">
                      NUAM Frontend API Gateway · REST · JWT · DJ1948
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold text-slate-900 dark:text-white tracking-[-0.03em] leading-[1.12] max-w-2xl">
                      Interfaces de Servicio y{' '}
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">
                        Consola REST Regional
                      </span>
                    </h1>
                    <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-prose">
                      Explora, autentica e invoca todos los endpoints de NUAM en tiempo real para
                      Santiago, Lima y Bogotá desde una mesa de ingeniería unificada.
                    </p>
                  </div>

                  {/* Workspace Quick Toolbar */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void loadCatalogAndHealth()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Verificar /api/health</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadDj1948TemplateCsv}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-white active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Plantilla CSV DJ1948</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleDarkMode}
                      aria-label="Alternar modo de color"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-200 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                      <span>{darkMode ? 'Modo Claro' : 'Modo Oscuro'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold text-red-700 dark:text-red-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Cerrar Sesión</span>
                    </button>
                  </div>
                </motion.div>

                {/* Animated SVG API Routing + Live Latency Sparkline Card */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0F172A] text-slate-100 p-6 flex flex-col justify-between shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                    <span className="font-mono text-xs text-amber-400">
                      Enrutamiento API en Vivo
                    </span>
                    <span className="font-mono text-xs text-emerald-400 tabular-nums">
                      {healthState.status}
                      {healthState.latencyMs !== null ? ` · ${healthState.latencyMs} ms` : ''}
                    </span>
                  </div>

                  <div className="py-3">
                    <svg
                      viewBox="0 0 380 148"
                      className="w-full h-auto"
                      role="img"
                      aria-label="Flujo de peticiones REST hacia servicios NUAM"
                    >
                      <defs>
                        <linearGradient id="apiCopperStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#D97706" />
                          <stop offset="100%" stopColor="#FDE68A" />
                        </linearGradient>
                        <path id="apiRouteTop" d="M 118 26 C 175 26, 190 74, 240 74" />
                        <path id="apiRouteMid" d="M 118 74 L 240 74" />
                        <path id="apiRouteBot" d="M 118 122 C 175 122, 190 74, 240 74" />
                      </defs>

                      <use href="#apiRouteTop" fill="none" stroke="url(#apiCopperStroke)" strokeWidth="1.7" className="nuam-flow-dash" />
                      <use href="#apiRouteMid" fill="none" stroke="url(#apiCopperStroke)" strokeWidth="1.7" className="nuam-flow-dash" />
                      <use href="#apiRouteBot" fill="none" stroke="url(#apiCopperStroke)" strokeWidth="1.7" className="nuam-flow-dash" />

                      <circle r="3.5" fill="#FDE68A">
                        <animateMotion dur="2.0s" repeatCount="indefinite"><mpath href="#apiRouteTop" /></animateMotion>
                      </circle>
                      <circle r="3.5" fill="#F59E0B">
                        <animateMotion dur="1.6s" repeatCount="indefinite"><mpath href="#apiRouteMid" /></animateMotion>
                      </circle>
                      <circle r="3.5" fill="#FDE68A">
                        <animateMotion dur="2.3s" repeatCount="indefinite"><mpath href="#apiRouteBot" /></animateMotion>
                      </circle>

                      <rect x="8" y="10" width="110" height="32" rx="7" fill="#1E293B" stroke="#475569" strokeWidth="1.1" />
                      <text x="63" y="30" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        /api/qualifications
                      </text>

                      <rect x="8" y="58" width="110" height="32" rx="7" fill="#1E293B" stroke="#D97706" strokeWidth="1.2" />
                      <text x="63" y="78" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        /api/dj1948/*
                      </text>

                      <rect x="8" y="106" width="110" height="32" rx="7" fill="#1E293B" stroke="#475569" strokeWidth="1.1" />
                      <text x="63" y="126" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        /api/auth/*
                      </text>

                      <rect x="240" y="38" width="132" height="72" rx="10" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.4" />
                      <text x="306" y="67" textAnchor="middle" fill="#FDE68A" fontSize="12" fontWeight="700" fontFamily="Manrope, sans-serif">
                        API GATEWAY
                      </text>
                      <text x="306" y="86" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                        JSON · JWT · CSV
                      </text>
                    </svg>
                  </div>

                  {/* Real Latency Sparkline */}
                  <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-4 text-xs text-slate-300 font-mono tabular-nums">
                    <div className="min-w-0">
                      <div className="truncate text-slate-400">{healthState.engine}</div>
                      <div className="text-[11px] text-amber-400 mt-0.5">{endpoints.length} rutas activas</div>
                    </div>
                    <svg viewBox="0 0 160 34" className="w-36 h-8 shrink-0" aria-label="Historial de latencia">
                      <path
                        d={sparklinePath}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </motion.div>
              </div>

              {/* 4-Column Flush Architectural Metric Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Disponibilidad
                  </div>
                  <div className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {healthState.status}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {healthState.latencyMs !== null ? `Latencia ${healthState.latencyMs} ms` : 'Verificando'}
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Rutas Publicadas
                  </div>
                  <div className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {endpoints.length}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    REST JSON · Descarga CSV
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Autorización Bearer
                  </div>
                  <div className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {apiToken ? 'JWT Activo' : 'Sin token'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {apiToken ? tokenOwnerLabel : 'Solicita un token abajo'}
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Pruebas en Sesión
                  </div>
                  <div className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {history.length}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {responseLatencyMs !== null ? `Última respuesta ${responseLatencyMs} ms` : 'Listo para ejecutar'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Bearer Token Minting Section */}
          <section
            id="autenticacion"
            className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-10"
          >
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="max-w-xl">
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold text-amber-700 dark:text-amber-400">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Autorización de Consola API</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1">
                    Emisor de Token Bearer para Pruebas REST
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Tu sesión ya cuenta con un token Bearer activo en memoria. Si deseas renovarlo o
                    probar otro credencial corporativo, invoca POST /api/auth/login aquí.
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
                    className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white min-w-[200px]"
                  />
                  <input
                    type="password"
                    required
                    value={tokenPassword}
                    onChange={(e) => setTokenPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-label="Contraseña para token API"
                    className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white w-36"
                  />
                  <button
                    type="submit"
                    disabled={issuingToken}
                    className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                  >
                    {issuingToken ? 'Emitiendo...' : 'Renovar Token JWT'}
                  </button>
                  {apiToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setApiToken('');
                        setTokenOwnerLabel('');
                      }}
                      className="h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      Limpiar Token
                    </button>
                  )}
                </form>
              </div>

              {tokenError && (
                <div className="mt-3 text-xs text-red-700 dark:text-red-300 font-medium">
                  {tokenError}
                </div>
              )}
              {apiToken && (
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Bearer activo: {tokenOwnerLabel}</span>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 truncate max-w-md">
                    {apiToken.slice(0, 34)}...
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Interactive API Console & Endpoint Tester */}
          <section
            id="consola"
            className="max-w-[1360px] mx-auto px-4 sm:px-8 py-10 space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400">
                  Explorador Interactivo
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em] mt-1">
                  Consola de Peticiones en Vivo
                </h2>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar ruta o módulo..."
                  className="h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white w-60"
                />
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="apiCategoryPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{cat}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Endpoint Selector List */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Endpoints ({filteredEndpoints.length})</span>
                  <span className="font-mono text-[11px]">REST JSON</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[560px] overflow-y-auto">
                  {filteredEndpoints.map((ep) => {
                    const isSelected = selectedEndpoint.id === ep.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => handleSelectEndpoint(ep)}
                        className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                          isSelected
                            ? 'bg-slate-100/90 dark:bg-slate-800/85'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`font-mono text-[11px] font-bold w-11 shrink-0 ${METHOD_TEXT_STYLES[ep.method]}`}
                            >
                              {ep.method}
                            </span>
                            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {ep.path}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {ep.description}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 shrink-0 pt-0.5">
                          {ep.auth}
                        </span>
                      </button>
                    );
                  })}
                  {filteredEndpoints.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No hay endpoints que coincidan con el filtro aplicado.
                    </div>
                  )}
                </div>
              </div>

              {/* Right Live Request Runner & Response Inspector */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <span className={`font-mono text-xs font-bold ${METHOD_TEXT_STYLES[selectedEndpoint.method]}`}>
                      {selectedEndpoint.method}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-display font-bold text-base text-slate-900 dark:text-white">
                      {selectedEndpoint.category}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Autorización: {selectedEndpoint.auth}
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedEndpoint.description}
                </p>

                <div className="flex flex-col sm:flex-row gap-2.5">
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
                    className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleExecuteRequest()}
                    disabled={executing}
                    className="h-10 px-5 rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{executing ? 'Ejecutando...' : 'Ejecutar Petición'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(curlSnippet, setCopiedCurl)}
                    className="h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-white inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {copiedCurl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCurl ? 'Copiado' : 'cURL'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(fetchSnippet, setCopiedFetch)}
                    className="h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-white inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {copiedFetch ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Code2 className="w-3.5 h-3.5" />}
                    <span>{copiedFetch ? 'Copiado' : 'Fetch JS'}</span>
                  </button>
                </div>

                {(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 font-mono">
                      Payload JSON (Request Body)
                    </label>
                    <textarea
                      rows={5}
                      value={requestBody}
                      onChange={(e) => setRequestBody(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>
                )}

                {/* Response Console */}
                <div className="rounded-xl border border-slate-800 bg-[#0F172A] text-slate-100 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-amber-400">
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Inspector</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectorTab('json')}
                          className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                            inspectorTab === 'json'
                              ? 'bg-slate-800 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectorTab('snippets')}
                          className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                            inspectorTab === 'snippets'
                              ? 'bg-slate-800 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Snippets
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 tabular-nums">
                      {responseStatus !== null && (
                        <span
                          className={
                            responseStatus >= 200 && responseStatus < 300
                              ? 'text-emerald-400 font-semibold'
                              : 'text-amber-400 font-semibold'
                          }
                        >
                          HTTP {responseStatus}
                        </span>
                      )}
                      {responseLatencyMs !== null && (
                        <span className="text-slate-400">{responseLatencyMs} ms</span>
                      )}
                      {responseBody && (
                        <button
                          type="button"
                          onClick={() => void handleCopyText(responseBody, setCopiedResponse)}
                          className="text-amber-400 hover:text-white cursor-pointer inline-flex items-center gap-1"
                        >
                          {copiedResponse ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedResponse ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.pre
                      key={`${selectedEndpoint.id}-${inspectorTab}-${responseStatus ?? 'idle'}`}
                      initial={{ opacity: 0.45 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16 }}
                      className="p-4 font-mono text-xs leading-relaxed overflow-x-auto max-h-80 text-slate-200"
                    >
                      {inspectorTab === 'snippets'
                        ? `${curlSnippet}\n\n--- JavaScript Fetch ---\n${fetchSnippet}`
                        : responseBody ||
                          '// Presiona "Ejecutar Petición" (o Ctrl/Cmd + Enter) para invocar el endpoint.\n' +
                            curlSnippet}
                    </motion.pre>
                  </AnimatePresence>
                </div>

                {/* Recent Request History Strip */}
                {history.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Historial reciente en sesión
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                      {history.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            const matched = endpoints.find((ep) => ep.path === item.path);
                            if (matched) handleSelectEndpoint(matched);
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-3 text-xs font-mono hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`font-bold ${METHOD_TEXT_STYLES[item.method]}`}>{item.method}</span>
                            <span className="text-slate-800 dark:text-slate-200 truncate">{item.path}</span>
                          </div>
                          <div className="flex items-center gap-3 tabular-nums shrink-0 text-[11px]">
                            <span className={item.status >= 200 && item.status < 300 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                              HTTP {item.status}
                            </span>
                            <span className="text-slate-400">{item.latencyMs} ms</span>
                            <span className="text-slate-400">{item.timestamp}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Complete REST API Reference Table */}
          <section
            id="catalogo"
            className="max-w-[1360px] mx-auto px-4 sm:px-8 pb-16"
          >
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Code2 className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Matriz Completa de Endpoints REST
                  </h3>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5" />
                    <span>JSON / CSV</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    <span>Django & Express</span>
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Método</th>
                      <th className="py-3 px-4">Ruta</th>
                      <th className="py-3 px-4">Módulo</th>
                      <th className="py-3 px-4">Autorización</th>
                      <th className="py-3 px-4">Descripción</th>
                      <th className="py-3 px-5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {endpoints.map((ep) => (
                      <tr
                        key={ep.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-5 whitespace-nowrap">
                          <span className={`font-mono text-xs font-bold ${METHOD_TEXT_STYLES[ep.method]}`}>
                            {ep.method}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {ep.path}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {ep.category}
                        </td>
                        <td className="py-3 px-4 font-mono text-amber-700 dark:text-amber-400 whitespace-nowrap">
                          {ep.auth}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-md">
                          {ep.description}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectEndpoint(ep);
                              document.getElementById('consola')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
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
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-petrol-950 py-6">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div>
              © 2026 NUAM API Gateway · Endpoints REST Santiago (CL), Lima (PE) y Colombia (CO).
            </div>
            <div className="flex items-center gap-5">
              <a
                href="/api/health"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-700 dark:hover:text-amber-400"
              >
                /api/health
              </a>
              <a
                href="/api/endpoints"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-700 dark:hover:text-amber-400"
              >
                /api/endpoints
              </a>
              <a
                href={BACKEND_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-700 dark:hover:text-amber-400 font-semibold"
              >
                Portal Login (Backend) ↗
              </a>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
};
