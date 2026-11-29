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

const METHOD_STYLES: Record<ApiEndpointSpec['method'], string> = {
  GET: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70',
  POST: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/70',
  PUT: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70',
  DELETE: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800/70',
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
    engine: 'express-node + nuam-api-gateway',
    latencyMs: null,
    checkedAt: '',
  });

  const [executing, setExecuting] = useState(false);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseLatencyMs, setResponseLatencyMs] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState<string>('');
  const [copiedCurl, setCopiedCurl] = useState(false);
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
          engine: healthJson.engine || 'NUAM API',
          latencyMs: latency,
          checkedAt: new Date().toLocaleTimeString('es-CL', { hour12: false }),
        });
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
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Error al emitir token JWT.');
    } finally {
      setIssuingToken(false);
    }
  };

  const handleExecuteRequest = async () => {
    setExecuting(true);
    setResponseBody('');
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
  };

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

  const handleCopyCurl = async () => {
    try {
      await navigator.clipboard.writeText(curlSnippet);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleCopyResponse = async () => {
    if (!responseBody) return;
    try {
      await navigator.clipboard.writeText(responseBody);
      setCopiedResponse(true);
      setTimeout(() => setCopiedResponse(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#FBF9F5] dark:bg-petrol-950 text-[#1C1917] dark:text-slate-100 flex flex-col">
        <motion.div
          style={{ scaleX: scrollScaleX, transformOrigin: 'left' }}
          className="fixed top-0 inset-x-0 h-[2.5px] z-50 bg-gradient-to-r from-[#A85A3C] via-rosegold-400 to-[#8C6F3D] pointer-events-none"
          aria-hidden="true"
        />

        {/* Strict 3-Zone Architectural Header */}
        <header className="sticky top-0 z-40 h-16 border-b border-[#E7DFD3] dark:border-petrol-800 bg-white/90 dark:bg-petrol-950/90 backdrop-blur-md">
          <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="font-display font-semibold text-xl tracking-tight text-[#1C1917] dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2.5 group"
            >
              <motion.span
                whileHover={{ rotate: -4, scale: 1.06 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="w-8 h-8 rounded-lg bg-[#1C1917] dark:bg-rosegold-300 text-[#FBF9F5] dark:text-petrol-950 font-display font-bold text-base flex items-center justify-center shadow-xs"
              >
                N
              </motion.span>
              <span className="transition-colors group-hover:text-[#A85A3C] dark:group-hover:text-rosegold-300">
                NUAM
              </span>
            </a>

            <nav
              aria-label="Navegación de APIs"
              className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#57534E] dark:text-petrol-200"
            >
              <a
                href="#consola"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Consola API
              </a>
              <a
                href="#autenticacion"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Token JWT
              </a>
              <a
                href="#catalogo"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Catálogo REST
              </a>
              <a
                href="#arquitectura"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Topología
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <a
                href={BACKEND_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1C1917] hover:bg-[#2E2A27] dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-[#FBF9F5] dark:text-petrol-950 text-xs font-semibold tracking-wide transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 shadow-xs"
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
            className="relative overflow-hidden border-b border-[#E7DFD3] dark:border-petrol-800"
          >
            <div className="absolute inset-0 nuam-hero-grid pointer-events-none opacity-40" aria-hidden="true" />
            <div
              className="nuam-hero-aurora absolute -top-24 -left-24 w-96 h-96 rounded-full bg-rosegold-200/35 dark:bg-rosegold-400/10 blur-3xl pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="nuam-hero-aurora absolute -bottom-24 right-1/4 w-96 h-96 rounded-full bg-peach-200/30 dark:bg-petrol-700/20 blur-3xl pointer-events-none"
              style={{ animationDelay: '-4s' }}
              aria-hidden="true"
            />

            <div className="relative max-w-[1360px] mx-auto px-4 sm:px-8 py-10 lg:py-14 space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-7 flex flex-col justify-between gap-6"
                >
                  <div>
                    <div className="text-xs font-mono font-semibold tracking-wider text-[#A85A3C] dark:text-rosegold-300 mb-2.5 uppercase">
                      NUAM Frontend API Gateway · REST + JWT + DJ1948
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-medium text-[#1C1917] dark:text-white tracking-[-0.03em] leading-[1.14] max-w-2xl">
                      Interfaces de Servicio y{' '}
                      <span className="italic font-normal text-[#A85A3C] dark:text-rosegold-300">
                        Consola REST Regional
                      </span>
                    </h1>
                    <p className="mt-4 text-sm sm:text-base text-[#57534E] dark:text-petrol-100/80 leading-relaxed max-w-prose">
                      El frontend expone directamente todos los endpoints REST de NUAM para inspección,
                      emisión de tokens JWT y pruebas en vivo. El acceso corporativo, paneles de
                      operación y administración residen en el backend Django.
                    </p>
                  </div>

                  {/* Workspace Quick Toolbar */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void loadCatalogAndHealth()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1C1917] hover:bg-[#2E2A27] dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-petrol-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Verificar /api/health</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadDj1948TemplateCsv}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-white dark:bg-petrol-900 hover:bg-diamond-50 dark:hover:bg-petrol-800 text-xs font-semibold text-[#1C1917] dark:text-white active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#A85A3C] dark:text-rosegold-300" />
                      <span>Plantilla CSV DJ1948</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleDarkMode}
                      aria-label="Alternar modo de color"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-white dark:bg-petrol-900 hover:bg-diamond-50 dark:hover:bg-petrol-800 text-xs font-medium text-[#57534E] dark:text-petrol-100 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {darkMode ? <Sun className="w-3.5 h-3.5 text-rosegold-300" /> : <Moon className="w-3.5 h-3.5" />}
                      <span>{darkMode ? 'Modo Claro' : 'Modo Oscuro'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-petrol-900 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold text-red-700 dark:text-red-300 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Cerrar Sesión</span>
                    </button>
                  </div>
                </motion.div>

                {/* Animated SVG API Routing Diagram */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-5 rounded-2xl border border-[#352F2B] dark:border-petrol-800 bg-[#1C1917] dark:bg-petrol-900 text-[#FBF9F5] p-6 flex flex-col justify-between shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <span className="font-mono text-xs text-[#DC9F83] uppercase tracking-wider">
                      Enrutamiento API en Vivo
                    </span>
                    <span className="font-mono text-xs text-emerald-300 tabular-nums">
                      {healthState.status}
                      {healthState.latencyMs !== null ? ` · ${healthState.latencyMs} ms` : ''}
                    </span>
                  </div>

                  <div className="py-4">
                    <svg
                      viewBox="0 0 380 156"
                      className="w-full h-auto"
                      role="img"
                      aria-label="Flujo de peticiones REST hacia servicios NUAM"
                    >
                      <defs>
                        <linearGradient id="apiWarmStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#DC9F83" />
                          <stop offset="100%" stopColor="#F5DDD1" />
                        </linearGradient>
                        <path id="apiRouteTop" d="M 118 28 C 175 28, 190 78, 240 78" />
                        <path id="apiRouteMid" d="M 118 78 L 240 78" />
                        <path id="apiRouteBot" d="M 118 128 C 175 128, 190 78, 240 78" />
                      </defs>

                      <use
                        href="#apiRouteTop"
                        fill="none"
                        stroke="url(#apiWarmStroke)"
                        strokeWidth="1.8"
                        className="nuam-flow-dash"
                      />
                      <use
                        href="#apiRouteMid"
                        fill="none"
                        stroke="url(#apiWarmStroke)"
                        strokeWidth="1.8"
                        className="nuam-flow-dash"
                      />
                      <use
                        href="#apiRouteBot"
                        fill="none"
                        stroke="url(#apiWarmStroke)"
                        strokeWidth="1.8"
                        className="nuam-flow-dash"
                      />

                      <circle r="3.5" fill="#F5DDD1">
                        <animateMotion dur="2.1s" repeatCount="indefinite">
                          <mpath href="#apiRouteTop" />
                        </animateMotion>
                      </circle>
                      <circle r="3.5" fill="#DC9F83">
                        <animateMotion dur="1.7s" repeatCount="indefinite">
                          <mpath href="#apiRouteMid" />
                        </animateMotion>
                      </circle>
                      <circle r="3.5" fill="#F5DDD1">
                        <animateMotion dur="2.4s" repeatCount="indefinite">
                          <mpath href="#apiRouteBot" />
                        </animateMotion>
                      </circle>

                      <rect x="8" y="12" width="110" height="32" rx="8" fill="#2A2521" stroke="#A85A3C" strokeWidth="1.2" />
                      <text x="63" y="32" textAnchor="middle" fill="#FBF9F5" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        /api/qualifications
                      </text>

                      <rect x="8" y="62" width="110" height="32" rx="8" fill="#2A2521" stroke="#8C6F3D" strokeWidth="1.2" />
                      <text x="63" y="82" textAnchor="middle" fill="#FBF9F5" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        /api/dj1948/*
                      </text>

                      <rect x="8" y="112" width="110" height="32" rx="8" fill="#2A2521" stroke="#A85A3C" strokeWidth="1.2" />
                      <text x="63" y="132" textAnchor="middle" fill="#FBF9F5" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        /api/auth/*
                      </text>

                      <rect x="240" y="42" width="132" height="72" rx="12" fill="#29221E" stroke="#DC9F83" strokeWidth="1.5" />
                      <text x="306" y="71" textAnchor="middle" fill="#F5DDD1" fontSize="12" fontWeight="700" fontFamily="Manrope, sans-serif">
                        API GATEWAY
                      </text>
                      <text x="306" y="90" textAnchor="middle" fill="#D6D3D1" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                        JSON · JWT · CSV
                      </text>
                    </svg>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-[#D6D3D1] font-mono tabular-nums">
                    <span>{healthState.engine}</span>
                    <span>{endpoints.length} endpoints</span>
                  </div>
                </motion.div>
              </div>

              {/* 4-Column API Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E7DFD3] dark:border-petrol-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E7DFD3] dark:divide-petrol-800 bg-white dark:bg-petrol-900 shadow-xs">
                <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16 }} className="p-4">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#8C6F3D] dark:text-rosegold-300">
                    Disponibilidad
                  </div>
                  <div className="font-mono text-xl font-bold text-[#1C1917] dark:text-white mt-1 tabular-nums">
                    {healthState.status}
                  </div>
                  <div className="text-xs text-[#57534E] dark:text-petrol-200/75 mt-0.5 tabular-nums">
                    {healthState.latencyMs !== null ? `Latencia ${healthState.latencyMs} ms` : 'Ping continuo'}
                  </div>
                </motion.div>

                <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16 }} className="p-4">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#A85A3C] dark:text-rosegold-300">
                    Rutas Publicadas
                  </div>
                  <div className="font-mono text-xl font-bold text-[#1C1917] dark:text-white mt-1 tabular-nums">
                    {endpoints.length}
                  </div>
                  <div className="text-xs text-[#57534E] dark:text-petrol-200/75 mt-0.5">
                    REST JSON + descarga CSV
                  </div>
                </motion.div>

                <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16 }} className="p-4">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#3F5B46] dark:text-emerald-300">
                    Seguridad de Acceso
                  </div>
                  <div className="font-mono text-xl font-bold text-[#1C1917] dark:text-white mt-1">
                    Bearer JWT
                  </div>
                  <div className="text-xs text-[#57534E] dark:text-petrol-200/75 mt-0.5">
                    {apiToken ? `Token activo (${tokenOwnerLabel})` : 'Sin token en consola'}
                  </div>
                </motion.div>

                <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16 }} className="p-4">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#57534E] dark:text-petrol-200">
                    Portal Operativo
                  </div>
                  <div className="font-mono text-xl font-bold text-[#1C1917] dark:text-white mt-1">
                    Django Backend
                  </div>
                  <div className="text-xs text-[#57534E] dark:text-petrol-200/75 mt-0.5">
                    Login, Panel y /admin/
                  </div>
                </motion.div>
              </div>
            </div>
          </section>

          {/* Interactive Bearer Token Minting Section for API Testing */}
          <section
            id="autenticacion"
            className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-10"
          >
            <div className="rounded-2xl border border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-900 p-6 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="max-w-xl">
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#A85A3C] dark:text-rosegold-300 uppercase">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Autorización de Consola API</span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-[#1C1917] dark:text-white mt-1">
                    Emisor de Token Bearer para Pruebas REST
                  </h2>
                  <p className="text-xs text-[#57534E] dark:text-petrol-200/80 mt-1 leading-relaxed">
                    Obtén un JWT temporal en memoria mediante POST /api/auth/login para probar rutas
                    protegidas como /api/qualifications, /api/users o /api/reports/realtime.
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
                    className="h-10 px-3 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-[#FBF9F5] dark:bg-petrol-950 text-xs font-mono text-[#1C1917] dark:text-white min-w-[190px]"
                  />
                  <input
                    type="password"
                    required
                    value={tokenPassword}
                    onChange={(e) => setTokenPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-label="Contraseña para token API"
                    className="h-10 px-3 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-[#FBF9F5] dark:bg-petrol-950 text-xs font-mono text-[#1C1917] dark:text-white w-36"
                  />
                  <button
                    type="submit"
                    disabled={issuingToken}
                    className="h-10 px-4 rounded-lg bg-[#1C1917] hover:bg-[#2E2A27] dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-petrol-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                  >
                    {issuingToken ? 'Emitiendo...' : 'Obtener Token JWT'}
                  </button>
                  {apiToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setApiToken('');
                        setTokenOwnerLabel('');
                      }}
                      className="h-10 px-3.5 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 text-xs font-medium text-[#57534E] dark:text-petrol-200 hover:bg-diamond-50 dark:hover:bg-petrol-800 cursor-pointer"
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
                <div className="mt-4 pt-3 border-t border-[#EFE9E0] dark:border-petrol-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Bearer activo: {tokenOwnerLabel}</span>
                  </span>
                  <span className="text-[#57534E] dark:text-petrol-200/75 truncate max-w-md">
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
                <div className="text-xs font-mono font-semibold text-[#A85A3C] dark:text-rosegold-300 uppercase">
                  Explorador Interactivo
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-white tracking-[-0.02em] mt-1">
                  Consola de Peticiones en Vivo
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8A8175] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar ruta o módulo..."
                    className="h-9 pl-8 pr-3 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-white dark:bg-petrol-900 text-xs text-[#1C1917] dark:text-white w-56"
                  />
                </div>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#F4EFE6] dark:bg-petrol-900 border border-[#E7DFD3] dark:border-petrol-800 w-fit">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedCategory === cat
                      ? 'bg-white dark:bg-petrol-800 text-[#1C1917] dark:text-white shadow-xs font-semibold'
                      : 'text-[#57534E] dark:text-petrol-200 hover:text-[#1C1917] dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Endpoint Selector List */}
              <div className="lg:col-span-5 rounded-2xl border border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-[#EFE9E0] dark:border-petrol-800 flex items-center justify-between text-xs font-semibold text-[#57534E] dark:text-petrol-200">
                  <span>Endpoints ({filteredEndpoints.length})</span>
                  <span className="font-mono text-[11px]">REST JSON</span>
                </div>
                <div className="divide-y divide-[#EFE9E0] dark:divide-petrol-800 max-h-[560px] overflow-y-auto">
                  {filteredEndpoints.map((ep, idx) => {
                    const isSelected = selectedEndpoint.id === ep.id;
                    return (
                      <motion.button
                        key={ep.id}
                        type="button"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: Math.min(idx * 0.02, 0.2) }}
                        onClick={() => handleSelectEndpoint(ep)}
                        className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                          isSelected
                            ? 'bg-[#F4EFE6]/80 dark:bg-petrol-800/80'
                            : 'hover:bg-[#FBF9F5] dark:hover:bg-petrol-800/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${METHOD_STYLES[ep.method]}`}
                            >
                              {ep.method}
                            </span>
                            <span className="font-mono text-xs font-semibold text-[#1C1917] dark:text-white truncate">
                              {ep.path}
                            </span>
                          </div>
                          <p className="text-xs text-[#57534E] dark:text-petrol-200/75 mt-1.5 line-clamp-2 leading-relaxed">
                            {ep.description}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] text-[#8A8175] dark:text-petrol-300 shrink-0 pt-0.5">
                          {ep.auth}
                        </span>
                      </motion.button>
                    );
                  })}
                  {filteredEndpoints.length === 0 && (
                    <div className="p-8 text-center text-xs text-[#8A8175]">
                      No hay endpoints que coincidan con el filtro aplicado.
                    </div>
                  )}
                </div>
              </div>

              {/* Right Live Request Runner & Response Inspector */}
              <div className="lg:col-span-7 rounded-2xl border border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-900 p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFE9E0] dark:border-petrol-800">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`px-2.5 py-1 rounded-md border font-mono text-xs font-bold ${METHOD_STYLES[selectedEndpoint.method]}`}
                    >
                      {selectedEndpoint.method}
                    </span>
                    <span className="font-display font-semibold text-base text-[#1C1917] dark:text-white">
                      {selectedEndpoint.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-petrol-200 font-mono">
                    <span>Auth: {selectedEndpoint.auth}</span>
                  </div>
                </div>

                <p className="text-xs text-[#57534E] dark:text-petrol-200/80 leading-relaxed">
                  {selectedEndpoint.description}
                </p>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={requestPath}
                    onChange={(e) => setRequestPath(e.target.value)}
                    aria-label="Ruta del endpoint"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-[#FBF9F5] dark:bg-petrol-950 font-mono text-xs text-[#1C1917] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleExecuteRequest()}
                    disabled={executing}
                    className="h-10 px-5 rounded-lg bg-[#A85A3C] hover:bg-[#8E4A30] dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-petrol-950 text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{executing ? 'Ejecutando...' : 'Ejecutar Petición'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyCurl()}
                    className="h-10 px-3.5 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-white dark:bg-petrol-950 text-xs font-medium text-[#1C1917] dark:text-white inline-flex items-center justify-center gap-1.5 hover:bg-[#FBF9F5] dark:hover:bg-petrol-800 cursor-pointer shrink-0"
                  >
                    {copiedCurl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCurl ? 'Copiado' : 'cURL'}</span>
                  </button>
                </div>

                {(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] dark:text-petrol-100 mb-1.5 font-mono">
                      Payload JSON (Request Body)
                    </label>
                    <textarea
                      rows={6}
                      value={requestBody}
                      onChange={(e) => setRequestBody(e.target.value)}
                      className="w-full p-3 rounded-xl border border-[#E7DFD3] dark:border-petrol-700 bg-[#FBF9F5] dark:bg-petrol-950 font-mono text-xs text-[#1C1917] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#A85A3C]"
                    />
                  </div>
                )}

                {/* Response Console */}
                <div className="rounded-xl border border-[#352F2B] dark:border-petrol-800 bg-[#1C1917] dark:bg-petrol-950 text-[#FBF9F5] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs font-mono">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-[#DC9F83]" />
                      <span>Respuesta del Servidor</span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      {responseStatus !== null && (
                        <span
                          className={
                            responseStatus >= 200 && responseStatus < 300
                              ? 'text-emerald-300 font-semibold'
                              : 'text-amber-300 font-semibold'
                          }
                        >
                          HTTP {responseStatus}
                        </span>
                      )}
                      {responseLatencyMs !== null && (
                        <span className="text-[#D6D3D1]">{responseLatencyMs} ms</span>
                      )}
                      {responseBody && (
                        <button
                          type="button"
                          onClick={() => void handleCopyResponse()}
                          className="text-[#DC9F83] hover:text-white cursor-pointer inline-flex items-center gap-1"
                        >
                          {copiedResponse ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedResponse ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.pre
                      key={`${selectedEndpoint.id}-${responseStatus ?? 'idle'}`}
                      initial={{ opacity: 0.4 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16 }}
                      className="p-4 font-mono text-xs leading-relaxed overflow-x-auto max-h-80 text-[#EDE5D8]"
                    >
                      {responseBody ||
                        '// Presiona "Ejecutar Petición" para invocar el endpoint en tiempo real.\n' +
                          curlSnippet}
                    </motion.pre>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </section>

          {/* Complete REST API Reference Table */}
          <section
            id="catalogo"
            className="max-w-[1360px] mx-auto px-4 sm:px-8 pb-16"
          >
            <div className="rounded-2xl border border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-[#EFE9E0] dark:border-petrol-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Code2 className="w-4 h-4 text-[#A85A3C] dark:text-rosegold-300" />
                  <h3 className="font-display font-semibold text-base text-[#1C1917] dark:text-white">
                    Matriz Completa de Endpoints REST
                  </h3>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#57534E] dark:text-petrol-200 font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5" />
                    <span>JSON / CSV</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    <span>Compatible Django & Express</span>
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EFE9E0] dark:border-petrol-800 text-[11px] font-mono uppercase text-[#8A8175] dark:text-petrol-300">
                      <th className="py-3 px-5">Método</th>
                      <th className="py-3 px-4">Ruta</th>
                      <th className="py-3 px-4">Módulo</th>
                      <th className="py-3 px-4">Autorización</th>
                      <th className="py-3 px-4">Descripción</th>
                      <th className="py-3 px-5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9E0] dark:divide-petrol-800">
                    {endpoints.map((ep) => (
                      <tr
                        key={ep.id}
                        className="hover:bg-[#FBF9F5] dark:hover:bg-petrol-800/40 transition-colors"
                      >
                        <td className="py-3 px-5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${METHOD_STYLES[ep.method]}`}
                          >
                            {ep.method}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#1C1917] dark:text-white whitespace-nowrap">
                          {ep.path}
                        </td>
                        <td className="py-3 px-4 text-[#57534E] dark:text-petrol-200 whitespace-nowrap">
                          {ep.category}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#8C6F3D] dark:text-rosegold-300 whitespace-nowrap">
                          {ep.auth}
                        </td>
                        <td className="py-3 px-4 text-[#57534E] dark:text-petrol-200/80 max-w-md">
                          {ep.description}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectEndpoint(ep);
                              document.getElementById('consola')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="text-xs font-semibold text-[#A85A3C] dark:text-rosegold-300 hover:underline cursor-pointer"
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

        <footer className="border-t border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-950 py-6">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#57534E] dark:text-petrol-200/75">
            <div>
              © 2026 NUAM API Gateway · Endpoints REST Santiago (CL), Lima (PE) y Colombia (CO).
            </div>
            <div className="flex items-center gap-5">
              <a
                href="/api/health"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300"
              >
                /api/health
              </a>
              <a
                href="/api/endpoints"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300"
              >
                /api/endpoints
              </a>
              <a
                href={BACKEND_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#A85A3C] dark:hover:text-rosegold-300 font-semibold"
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
