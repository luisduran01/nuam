import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import galaxyExchangeImg from '../assets/images/nuam_galaxy_exchange_1795973161893.jpg';
import { getApiUrl } from '../lib/api.ts';
import type { AuthSession } from '../types/nuam.ts';

interface FrontendLoginGateProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

const PROTOCOL_SPECS = [
  {
    id: 'jwt',
    label: 'JWT HS256',
    title: 'Sesión Corporativa & Gobierno RBAC',
    detail:
      'Autenticación verificada en servidor con control de roles para Administrador, Operador, Consultor y Emisor.',
  },
  {
    id: 'dj1948',
    label: 'DJ1948 & FX',
    title: 'Validación Algorítmica SII · SUNAT · DIAN',
    detail:
      'Validación Módulo 11/RUC/NIT, carga masiva CSV con previsualización línea por línea y conversión CLP/PEN/COP/USD.',
  },
  {
    id: 'audit',
    label: 'SHA-256 & API',
    title: 'Auditoría Inmutable, Webhooks & OpenAPI 3.0',
    detail:
      'Verificador Merkle Root, escáner automático de anomalías, llaves API B2B y consola REST en tiempo real.',
  },
] as const;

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
  const [activeSpec, setActiveSpec] = useState<(typeof PROTOCOL_SPECS)[number]['id']>('jwt');

  const currentSpec = PROTOCOL_SPECS.find((item) => item.id === activeSpec) || PROTOCOL_SPECS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const normalizedEmail = email.trim();
    const candidates = Array.from(
      new Set(
        [
          getApiUrl('/api/auth/login'),
          getApiUrl('/api/auth/portal-login'),
          getApiUrl('/api/auth/frontend-access'),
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

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#F1F4F8] dark:bg-[#0B0D13] text-graphite-900 dark:text-slate-100 relative overflow-hidden flex flex-col">
        {/* 6-Color Top Hairline */}
        <div
          className="fixed top-0 inset-x-0 h-[3px] z-50 bg-gradient-to-r from-galaxy-900 via-celeste-400 via-rosegold-300 to-crimson-600 pointer-events-none"
          aria-hidden="true"
        />

        {/* Architectural Grid & Atmospheric Glow */}
        <div className="absolute inset-0 nuam-hero-grid pointer-events-none" aria-hidden="true" />
        <div
          className="nuam-hero-aurora absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-rosegold-300/20 dark:bg-rosegold-400/10 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="nuam-hero-aurora absolute -bottom-28 right-1/4 w-[420px] h-[420px] rounded-full bg-celeste-400/20 dark:bg-galaxy-700/35 blur-3xl pointer-events-none"
          style={{ animationDelay: '-5s' }}
          aria-hidden="true"
        />

        {/* Strict 3-Zone Architectural Header */}
        <header className="relative z-10 h-16 border-b border-graphite-200 dark:border-graphite-800 bg-white/85 dark:bg-[#121621]/90 backdrop-blur-md">
          <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-6">
            <div className="flex items-center gap-2.5 font-display font-bold text-xl tracking-tight text-graphite-900 dark:text-white whitespace-nowrap shrink-0">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-galaxy-900 to-galaxy-700 text-rosegold-200 border border-rosegold-300/40 font-display font-extrabold text-sm flex items-center justify-center">
                N
              </span>
              <span>NUAM</span>
            </div>

            <nav className="hidden md:flex items-center gap-7 text-xs font-semibold text-graphite-600 dark:text-graphite-300">
              <a href="#arquitectura-gate" className="hover:text-celeste-600 dark:hover:text-celeste-400 whitespace-nowrap">
                Topología Regional
              </a>
              <a href="/api/health" target="_blank" rel="noopener noreferrer" className="hover:text-celeste-600 dark:hover:text-celeste-400 whitespace-nowrap">
                Telemetría /api/health
              </a>
              <a href="/api/openapi.json" target="_blank" rel="noopener noreferrer" className="hover:text-rosegold-600 dark:hover:text-rosegold-300 whitespace-nowrap">
                OpenAPI 3.0
              </a>
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Alternar modo de color"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5 text-rosegold-300" /> : <Moon className="w-3.5 h-3.5 text-galaxy-700" />}
                <span className="hidden sm:inline">{darkMode ? 'Claro' : 'Oscuro'}</span>
              </button>
              <a
                href="/backend-portal"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-graphite-950 text-xs font-semibold transition-all whitespace-nowrap"
              >
                <span>Portal Backend</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </header>

        {/* Centered Exchange Access Stage */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 lg:py-14">
          <div className="w-full max-w-[1080px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Galaxy Exchange Showcase Panel with Generated Architectural Media */}
            <motion.div
              id="arquitectura-gate"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative overflow-hidden flex flex-col justify-between rounded-2xl border border-galaxy-700/60 bg-graphite-950 text-slate-100 p-7 sm:p-8 shadow-xl"
            >
              <img
                src={galaxyExchangeImg}
                alt="Pabellón bursátil NUAM"
                className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-[#0B0D13]/92 via-[#0B184B]/88 to-[#10236E]/80 pointer-events-none"
              />

              <div className="relative z-10">
                <div className="font-mono text-xs text-rosegold-300 tracking-wide mb-3">
                  NUAM Mercado Integrado · BCS · BVL · BVC
                </div>
                <h1 className="font-display text-3xl sm:text-[34px] font-bold leading-[1.15] tracking-[-0.025em] text-white">
                  Plataforma Tributaria y{' '}
                  <span className="text-celeste-300 font-semibold">Consola Multi-Plaza</span>
                </h1>
                <p className="mt-3 text-sm text-graphite-200 leading-relaxed max-w-prose">
                  Operaciones tributarias DJ1948, validación algorítmica SII/SUNAT/DIAN,
                  auditoría SHA-256 y gateway REST para Santiago, Lima y Bogotá.
                </p>

                {/* Interactive Exchange Signal SVG */}
                <div className="mt-6 rounded-xl border border-celeste-400/20 bg-graphite-950/80 p-4 backdrop-blur-xs">
                  <svg
                    viewBox="0 0 380 148"
                    className="w-full h-auto"
                    role="img"
                    aria-label="Constelación de enrutamiento bursátil Santiago Lima Bogotá"
                  >
                    <defs>
                      <linearGradient id="gateGalaxyLine" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#E6A79B" />
                        <stop offset="100%" stopColor="#E11D48" />
                      </linearGradient>
                      <path id="gateRoute1" d="M 106 28 C 165 28, 182 74, 244 74" />
                      <path id="gateRoute2" d="M 106 74 L 244 74" />
                      <path id="gateRoute3" d="M 106 120 C 165 120, 182 74, 244 74" />
                    </defs>

                    <use href="#gateRoute1" fill="none" stroke="url(#gateGalaxyLine)" strokeWidth="1.7" className="nuam-flow-dash" />
                    <use href="#gateRoute2" fill="none" stroke="url(#gateGalaxyLine)" strokeWidth="1.7" className="nuam-flow-dash" />
                    <use href="#gateRoute3" fill="none" stroke="url(#gateGalaxyLine)" strokeWidth="1.7" className="nuam-flow-dash" />

                    <circle r="3" fill="#E6A79B">
                      <animateMotion dur="2.0s" repeatCount="indefinite"><mpath href="#gateRoute1" /></animateMotion>
                    </circle>
                    <circle r="3" fill="#38BDF8">
                      <animateMotion dur="1.6s" repeatCount="indefinite"><mpath href="#gateRoute2" /></animateMotion>
                    </circle>
                    <circle r="3" fill="#FB7185">
                      <animateMotion dur="2.3s" repeatCount="indefinite"><mpath href="#gateRoute3" /></animateMotion>
                    </circle>

                    <rect x="8" y="13" width="98" height="30" rx="6" fill="#121621" stroke="#E6A79B" strokeWidth="1" />
                    <text x="57" y="32" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">BCS · CL</text>

                    <rect x="8" y="59" width="98" height="30" rx="6" fill="#121621" stroke="#38BDF8" strokeWidth="1.1" />
                    <text x="57" y="78" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">BVL · PE</text>

                    <rect x="8" y="105" width="98" height="30" rx="6" fill="#121621" stroke="#E11D48" strokeWidth="1" />
                    <text x="57" y="124" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">BVC · CO</text>

                    <polygon
                      points="308,24 366,74 308,124 250,74"
                      fill="#0B184B"
                      stroke="#E6A79B"
                      strokeWidth="1.5"
                    />
                    <text x="308" y="70" textAnchor="middle" fill="#F3CBC3" fontSize="11" fontWeight="700" fontFamily="Manrope, sans-serif">
                      NUAM
                    </text>
                    <text x="308" y="86" textAnchor="middle" fill="#7DD3FC" fontSize="9" fontFamily="JetBrains Mono, monospace">
                      GATEWAY
                    </text>
                  </svg>
                </div>
              </div>

              {/* Interactive Protocol Switcher */}
              <div className="relative z-10 pt-5 mt-5 border-t border-white/10 space-y-3">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-graphite-950/90 border border-white/10">
                  {PROTOCOL_SPECS.map((spec) => {
                    const active = spec.id === activeSpec;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => setActiveSpec(spec.id)}
                        className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-rosegold-300 text-graphite-950 font-semibold'
                            : 'text-graphite-300 hover:text-white'
                        }`}
                      >
                        {spec.label}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentSpec.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="min-h-[64px]"
                  >
                    <div className="text-xs font-semibold text-white">{currentSpec.title}</div>
                    <p className="text-xs text-graphite-300 mt-1 leading-relaxed">{currentSpec.detail}</p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Right Login Card */}
            <motion.div
              key={shakeKey}
              initial={{ opacity: 0, y: 14 }}
              animate={
                shakeKey > 0
                  ? { opacity: 1, y: 0, x: [-5, 5, -4, 4, 0] }
                  : { opacity: 1, y: 0 }
              }
              transition={{ duration: shakeKey > 0 ? 0.32 : 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 rounded-2xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-[#121621] p-7 sm:p-9 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="pb-5 mb-6 border-b border-graphite-200 dark:border-graphite-800">
                  <div className="w-12 h-1 rounded-full bg-gradient-to-r from-galaxy-900 via-celeste-400 to-rosegold-300 mb-4" />
                  <div className="font-mono text-xs font-semibold text-rosegold-600 dark:text-rosegold-300">
                    Autenticación Corporativa
                  </div>
                  <h2 className="font-display text-2xl font-bold text-graphite-900 dark:text-white tracking-[-0.02em] mt-1">
                    Iniciar Sesión
                  </h2>
                  <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1.5 leading-relaxed">
                    Ingrese sus credenciales institucionales para acceder al panel tributario y consola API.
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
                      className="w-full h-11 px-3.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-sm text-graphite-900 dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-2 focus:ring-celeste-500 focus:border-transparent transition-shadow"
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
                        className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-sm text-graphite-900 dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-2 focus:ring-celeste-500 focus:border-transparent transition-shadow"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-graphite-400 hover:text-celeste-600 dark:hover:text-celeste-400 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-lg bg-gradient-to-r from-galaxy-900 to-galaxy-800 hover:from-galaxy-800 hover:to-galaxy-700 dark:from-rosegold-300 dark:to-rosegold-200 dark:hover:from-rosegold-400 dark:hover:to-rosegold-300 disabled:opacity-60 text-white dark:text-graphite-950 text-xs font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer shadow-sm"
                  >
                    <span>{loading ? 'Validando Acceso...' : 'Acceder a la Plataforma'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <div className="pt-5 mt-6 border-t border-graphite-200 dark:border-graphite-800 flex flex-wrap items-center justify-between gap-3 text-xs text-graphite-500 dark:text-graphite-400">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-400" />
                  <span>Verificación RBAC en servidor</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-rosegold-600 dark:text-rosegold-300" />
                  <span>JWT HS256 &amp; SHA-256</span>
                </span>
              </div>
            </motion.div>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
};
