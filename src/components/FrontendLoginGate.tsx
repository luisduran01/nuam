import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Play,
  ShieldCheck,
  Sun,
  Terminal,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { getApiUrl } from '../lib/api.ts';
import type { AuthSession } from '../types/nuam.ts';

interface FrontendLoginGateProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

interface ProbeSpec {
  id: 'health' | 'fx' | 'auth';
  method: 'GET' | 'POST';
  path: string;
  label: string;
  summary: string;
  liveRunnable: boolean;
  sampleRequest?: string;
  sampleResponse: string;
}

const PROBE_SPECS: ProbeSpec[] = [
  {
    id: 'health',
    method: 'GET',
    path: '/api/health',
    label: 'Salud Gateway',
    summary: 'Verifica disponibilidad del servidor Express y marca temporal UTC en tiempo real.',
    liveRunnable: true,
    sampleResponse: JSON.stringify(
      {
        status: 'ok',
        engine: 'express-node + nuam-api-gateway',
        timestamp: '2026-11-29T21:30:00.000Z',
      },
      null,
      2
    ),
  },
  {
    id: 'fx',
    method: 'GET',
    path: '/api/fx/rates',
    label: 'Tasas FX Regional',
    summary: 'Consulta paridades referenciales CLP, PEN y COP respecto a USD sin requerir sesión.',
    liveRunnable: true,
    sampleResponse: JSON.stringify(
      {
        base: 'USD',
        ratesToUsd: { USD: 1, CLP: 965.4, PEN: 3.74, COP: 4385 },
      },
      null,
      2
    ),
  },
  {
    id: 'auth',
    method: 'POST',
    path: '/api/auth/frontend-access',
    label: 'Emisión JWT',
    summary: 'Canjea credenciales corporativas por un Bearer Token JWT y matriz de permisos RBAC.',
    liveRunnable: false,
    sampleRequest: JSON.stringify(
      {
        email: 'correo@institucion.com',
        password: '••••••••',
      },
      null,
      2
    ),
    sampleResponse: JSON.stringify(
      {
        accessToken: 'nuam_jwt_4f9b...e81c',
        expiresIn: 3600,
        user: { role: 'admin', market: 'REGIONAL' },
      },
      null,
      2
    ),
  },
];

async function postAuthEndpoint(
  url: string,
  email: string,
  password: string
): Promise<{ status: number; ok: boolean; json: (Partial<AuthSession> & { error?: string }) | null }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const text = await res.text();
  if (!text) {
    return { status: res.status, ok: res.ok, json: null };
  }
  try {
    const parsed = JSON.parse(text) as Partial<AuthSession> & { error?: string };
    return { status: res.status, ok: res.ok, json: parsed };
  } catch {
    return { status: res.status, ok: false, json: null };
  }
}

export const FrontendLoginGate: React.FC<FrontendLoginGateProps> = ({
  darkMode,
  onToggleDarkMode,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const [selectedProbeId, setSelectedProbeId] = useState<ProbeSpec['id']>('health');
  const [probeRunning, setProbeRunning] = useState(false);
  const [probeResult, setProbeResult] = useState<{
    probeId: ProbeSpec['id'];
    status: number;
    latencyMs: number;
    body: string;
  } | null>(null);

  const activeProbe = PROBE_SPECS.find((p) => p.id === selectedProbeId) || PROBE_SPECS[0];

  const handleRunPublicProbe = async () => {
    if (!activeProbe.liveRunnable) return;
    setProbeRunning(true);
    const start = performance.now();
    try {
      const res = await fetch(getApiUrl(activeProbe.path));
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Keep raw text
      }
      setProbeResult({
        probeId: activeProbe.id,
        status: res.status,
        latencyMs,
        body: formatted,
      });
    } catch (err) {
      setProbeResult({
        probeId: activeProbe.id,
        status: 0,
        latencyMs: Math.max(1, Math.round(performance.now() - start)),
        body: JSON.stringify(
          { error: err instanceof Error ? err.message : 'No fue posible consultar el endpoint.' },
          null,
          2
        ),
      });
    } finally {
      setProbeRunning(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const normalizedEmail = email.trim();
    const candidates = Array.from(
      new Set(
        [
          getApiUrl('/api/auth/frontend-access'),
          getApiUrl('/api/auth/login'),
          '/api/auth/login',
        ].filter(Boolean)
      )
    );

    try {
      let lastError = 'Credenciales inválidas. Acceso denegado.';
      for (const endpoint of candidates) {
        try {
          const result = await postAuthEndpoint(endpoint, normalizedEmail, password);
          if (result.ok && result.json?.accessToken && result.json?.user) {
            onAuthenticated(result.json as AuthSession);
            return;
          }
          if (result.json?.error) {
            lastError = result.json.error;
            if (result.status === 400 || result.status === 403) {
              break;
            }
          }
        } catch {
          // Try next endpoint candidate
        }
      }
      setShakeKey((k) => k + 1);
      setError(lastError);
    } finally {
      setLoading(false);
    }
  };

  const displayedJson =
    probeResult && probeResult.probeId === activeProbe.id
      ? probeResult.body
      : activeProbe.sampleResponse;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#090C12] text-graphite-900 dark:text-slate-100 flex flex-col">
        {/* Top Architectural Hairline */}
        <div
          className="fixed top-0 inset-x-0 h-[2.5px] z-50 bg-gradient-to-r from-celeste-500 via-galaxy-700 to-rosegold-400 pointer-events-none"
          aria-hidden="true"
        />

        {/* Strict 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-graphite-200 dark:border-graphite-800 bg-white/90 dark:bg-[#0E131D]/90 backdrop-blur-md">
          <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="font-display font-extrabold text-xl tracking-tight text-graphite-900 dark:text-white whitespace-nowrap shrink-0"
            >
              NUAM API
            </a>

            <nav
              aria-label="Enlaces rápidos"
              className="hidden md:flex items-center gap-6 text-[13px] font-medium text-graphite-600 dark:text-graphite-300"
            >
              <a
                href="#handshake"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Banco de Pruebas
              </a>
              <a
                href="/api/health"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                Estado /api/health
              </a>
              <a
                href="/api/openapi.json"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-celeste-600 dark:hover:text-celeste-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                OpenAPI 3.0
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <a
                href="/backend-portal"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>Ir al Backend</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </header>

        {/* Main Workbench Split */}
        <main
          id="top"
          className="flex-1 flex items-center justify-center px-4 sm:px-8 py-10 lg:py-14"
        >
          <div className="w-full max-w-[1160px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Column: Developer API Workbench & Live Public Probe */}
            <motion.section
              id="handshake"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="text-xs font-mono font-medium text-celeste-600 dark:text-celeste-300">
                  Frontend Developer Console · REST JSON · OpenAPI 3.0 · JWT HS256
                </div>

                <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-[-0.03em] leading-[1.1] text-graphite-900 dark:text-white max-w-xl">
                  Puerta de acceso a la{' '}
                  <span className="text-celeste-600 dark:text-celeste-300">
                    Consola REST API
                  </span>
                </h1>

                <p className="text-sm sm:text-[15px] text-graphite-600 dark:text-graphite-300 leading-relaxed max-w-prose">
                  Este frontend está dedicado exclusivamente a pruebas de endpoints, flujos E2E
                  encadenados, benchmarking de latencia y generación de interfaces TypeScript. Para
                  operar el módulo administrativo completo, accede directamente al Portal Backend.
                </p>
              </div>

              {/* Interactive Live HTTP Probe Terminal */}
              <div className="rounded-xl border border-graphite-800 bg-[#0B0F17] text-slate-100 overflow-hidden shadow-sm">
                <div className="px-4 py-3 border-b border-graphite-800 flex flex-wrap items-center justify-between gap-3 bg-[#0F1521]">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090C12] border border-graphite-800">
                    {PROBE_SPECS.map((spec) => {
                      const active = spec.id === activeProbe.id;
                      return (
                        <button
                          key={spec.id}
                          type="button"
                          onClick={() => setSelectedProbeId(spec.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-celeste-500 text-graphite-950 font-semibold'
                              : 'text-graphite-300 hover:text-white'
                          }`}
                        >
                          {spec.label}
                        </button>
                      );
                    })}
                  </div>

                  {activeProbe.liveRunnable ? (
                    <button
                      type="button"
                      onClick={() => void handleRunPublicProbe()}
                      disabled={probeRunning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-mono text-celeste-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      <span>{probeRunning ? 'Consultando...' : 'Probar en vivo'}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-mono text-rosegold-300">
                      Esquema de entrada
                    </span>
                  )}
                </div>

                <div className="px-4 py-3 border-b border-graphite-800/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <Terminal className="w-3.5 h-3.5 text-celeste-400 shrink-0" />
                    <span className="font-bold text-rosegold-300">{activeProbe.method}</span>
                    <span className="text-white truncate">{activeProbe.path}</span>
                  </div>

                  {probeResult && probeResult.probeId === activeProbe.id ? (
                    <div className="flex items-center gap-2.5 tabular-nums text-[11px]">
                      <span
                        className={
                          probeResult.status >= 200 && probeResult.status < 300
                            ? 'text-emerald-400 font-semibold'
                            : 'text-crimson-400 font-semibold'
                        }
                      >
                        HTTP {probeResult.status}
                      </span>
                      <span className="text-graphite-400">·</span>
                      <span className="text-celeste-300">{probeResult.latencyMs} ms</span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-graphite-400">Ejemplo de contrato</span>
                  )}
                </div>

                <div className="p-4 space-y-3">
                  <p className="text-xs text-graphite-300 leading-relaxed">{activeProbe.summary}</p>
                  {activeProbe.sampleRequest && (
                    <pre className="p-3 rounded-lg bg-[#070A0F] border border-graphite-800/80 font-mono text-[11px] leading-relaxed text-rosegold-200 overflow-x-auto">
                      {`// Request Body\n${activeProbe.sampleRequest}`}
                    </pre>
                  )}
                  <AnimatePresence mode="wait">
                    <motion.pre
                      key={`${activeProbe.id}-${probeResult?.probeId === activeProbe.id ? probeResult.latencyMs : 'sample'}`}
                      initial={{ opacity: 0.5 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16 }}
                      className="p-3 rounded-lg bg-[#070A0F] border border-graphite-800/80 font-mono text-[11.5px] leading-relaxed text-celeste-200 overflow-x-auto max-h-52"
                    >
                      {displayedJson}
                    </motion.pre>
                  </AnimatePresence>
                </div>
              </div>

              {/* Clean Unboxed Specs Row */}
              <div className="grid grid-cols-3 border border-graphite-200 dark:border-graphite-800 rounded-xl divide-x divide-graphite-200 dark:divide-graphite-800 bg-white dark:bg-[#0E131D]">
                <div className="p-3.5">
                  <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">
                    Flujos E2E
                  </div>
                  <div className="font-mono text-sm font-bold text-graphite-900 dark:text-white mt-0.5">
                    Encadenados
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">
                    Benchmarking
                  </div>
                  <div className="font-mono text-sm font-bold text-graphite-900 dark:text-white mt-0.5 tabular-nums">
                    Ráfaga x5 ms
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">
                    Tipado Automático
                  </div>
                  <div className="font-mono text-sm font-bold text-graphite-900 dark:text-white mt-0.5">
                    SDK TypeScript
                  </div>
                </div>
              </div>
            </motion.section>

            {/* Right Column: Focused API Authentication Card */}
            <motion.section
              key={shakeKey}
              initial={{ opacity: 0, y: 12 }}
              animate={
                shakeKey > 0
                  ? { opacity: 1, y: 0, x: [-5, 5, -4, 4, 0] }
                  : { opacity: 1, y: 0 }
              }
              transition={{ duration: shakeKey > 0 ? 0.3 : 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#0E131D] p-7 sm:p-8 flex flex-col justify-between"
            >
              <div>
                <div className="pb-5 mb-6 border-b border-graphite-200 dark:border-graphite-800">
                  <div className="text-xs font-mono font-semibold text-celeste-600 dark:text-celeste-300">
                    Autenticación Bearer JWT
                  </div>
                  <h2 className="font-display text-2xl font-bold text-graphite-900 dark:text-white tracking-[-0.02em] mt-1">
                    Abrir Consola API
                  </h2>
                  <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1.5 leading-relaxed">
                    Inicia sesión con tus credenciales autorizadas para emitir un token JWT y
                    habilitar las pruebas sobre rutas protegidas.
                  </p>
                </div>

                <AnimatePresence mode="wait">
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      role="alert"
                      className="mb-5 p-3.5 rounded-lg border border-crimson-200 dark:border-crimson-800 bg-crimson-50 dark:bg-crimson-950/40 text-crimson-700 dark:text-crimson-300 text-xs flex items-start gap-2.5 leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="fe-login-email"
                      className="block text-xs font-semibold text-graphite-700 dark:text-graphite-200 mb-1.5"
                    >
                      Correo Corporativo
                    </label>
                    <input
                      id="fe-login-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="correo@institucion.com"
                      className="w-full h-11 px-3.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] text-sm text-graphite-900 dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-2 focus:ring-celeste-500 focus:border-transparent transition-shadow"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="fe-login-password"
                      className="block text-xs font-semibold text-graphite-700 dark:text-graphite-200 mb-1.5"
                    >
                      Contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="fe-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] text-sm text-graphite-900 dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-2 focus:ring-celeste-500 focus:border-transparent transition-shadow"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-graphite-400 hover:text-celeste-600 dark:hover:text-celeste-300 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-lg bg-graphite-900 hover:bg-graphite-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 disabled:opacity-60 text-white dark:text-graphite-950 text-xs font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <span>{loading ? 'Autenticando...' : 'Autenticar y Entrar a API Hub'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="mt-5 pt-5 border-t border-graphite-100 dark:border-graphite-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-graphite-500 dark:text-graphite-400">
                    ¿Buscas los paneles operativos?
                  </span>
                  <a
                    href="/backend-portal"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-celeste-600 dark:text-celeste-300 hover:underline whitespace-nowrap"
                  >
                    <span>Abrir Portal Backend</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="pt-5 mt-6 border-t border-graphite-200 dark:border-graphite-800 flex flex-wrap items-center justify-between gap-3 text-xs text-graphite-500 dark:text-graphite-400">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
                    <span>RBAC</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                    <span>JWT HS256</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Alternar modo de color"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-[#090C12] text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {darkMode ? (
                    <Sun className="w-3.5 h-3.5 text-rosegold-300" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-celeste-600" />
                  )}
                  <span>{darkMode ? 'Claro' : 'Oscuro'}</span>
                </button>
              </div>
            </motion.section>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
};
