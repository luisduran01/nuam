import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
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
    title: 'Emisión de Tokens Efímeros en Memoria',
    detail:
      'Cada sesión autorizada genera credenciales Bearer verificadas en servidor sin almacenamiento persistente en el navegador.',
  },
  {
    id: 'rest',
    label: 'REST & CSV',
    title: 'Consola Multi-Plaza y Carga DJ1948',
    detail:
      'Inspección directa de endpoints regionales, validación de payloads JSON y exportación oficial delimitada por punto y coma.',
  },
  {
    id: 'rbac',
    label: 'RBAC Regional',
    title: 'Gobierno de Acceso Santiago · Lima · Bogotá',
    detail:
      'Políticas de autorización por rol y mercado verificadas en cada petición protegida hacia el gateway corporativo.',
  },
] as const;

async function postFrontendAccess(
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
      new Set([
        '/api/auth/frontend-access',
        getApiUrl('/api/auth/frontend-access'),
        'https://nuam.vercel.app/api/auth/frontend-access',
      ].filter(Boolean))
    );

    try {
      let lastError = 'Credenciales inválidas. Acceso denegado.';
      for (const endpoint of candidates) {
        try {
          const result = await postFrontendAccess(endpoint, normalizedEmail, password);
          if (result.ok && result.json?.accessToken && result.json?.user) {
            onAuthenticated(result.json as AuthSession);
            return;
          }
          if (result.json?.error) {
            lastError = result.json.error;
            if (result.status === 400 || result.status === 401 || result.status === 403) {
              break;
            }
          }
        } catch {
          // Continue to next endpoint candidate if network or rewrite error occurred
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
      <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-petrol-950 text-slate-900 dark:text-slate-100 relative overflow-hidden flex flex-col">
        {/* Top Accent Hairline */}
        <div
          className="fixed top-0 inset-x-0 h-[3px] z-50 bg-gradient-to-r from-slate-900 via-amber-600 to-slate-700 dark:from-amber-400 dark:via-amber-500 dark:to-slate-500 pointer-events-none"
          aria-hidden="true"
        />

        {/* Architectural Grid & Atmospheric Glow */}
        <div className="absolute inset-0 nuam-hero-grid pointer-events-none" aria-hidden="true" />
        <div
          className="nuam-hero-aurora absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-amber-200/30 dark:bg-amber-500/10 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="nuam-hero-aurora absolute -bottom-28 right-1/4 w-[420px] h-[420px] rounded-full bg-slate-300/35 dark:bg-slate-800/30 blur-3xl pointer-events-none"
          style={{ animationDelay: '-5s' }}
          aria-hidden="true"
        />

        {/* Minimal Architectural Header */}
        <header className="relative z-10 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-petrol-950/85 backdrop-blur-md">
          <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-6">
            <div className="flex items-center gap-2.5 font-display font-bold text-xl tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              <span className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-display font-extrabold text-sm flex items-center justify-center">
                N
              </span>
              <span>NUAM</span>
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Alternar modo de color"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Modo Claro' : 'Modo Oscuro'}</span>
            </button>
          </div>
        </header>

        {/* Centered Exchange Access Stage */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 lg:py-14">
          <div className="w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Innovative Exchange Constellation Panel */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0F172A] text-slate-100 p-7 sm:p-8 shadow-lg"
            >
              <div>
                <div className="font-mono text-xs text-amber-400 tracking-wide mb-3">
                  NUAM API Gateway · Mercado Integrado
                </div>
                <h1 className="font-display text-3xl sm:text-[34px] font-bold leading-[1.15] tracking-[-0.025em] text-white">
                  Infraestructura REST de{' '}
                  <span className="text-amber-400 font-semibold">Acceso Controlado</span>
                </h1>
                <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-prose">
                  Consola técnica regional para Santiago, Lima y Bogotá. Autenticación verificada
                  en servidor antes de habilitar el explorador de servicios.
                </p>

                {/* Interactive Exchange Signal SVG */}
                <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/75 p-4">
                  <svg
                    viewBox="0 0 380 148"
                    className="w-full h-auto"
                    role="img"
                    aria-label="Constelación de enrutamiento bursátil Santiago Lima Bogotá"
                  >
                    <defs>
                      <linearGradient id="gateAmberLine" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#D97706" />
                        <stop offset="100%" stopColor="#FBBF24" />
                      </linearGradient>
                      <path id="gateRoute1" d="M 106 28 C 165 28, 182 74, 244 74" />
                      <path id="gateRoute2" d="M 106 74 L 244 74" />
                      <path id="gateRoute3" d="M 106 120 C 165 120, 182 74, 244 74" />
                    </defs>

                    <use href="#gateRoute1" fill="none" stroke="url(#gateAmberLine)" strokeWidth="1.6" className="nuam-flow-dash" />
                    <use href="#gateRoute2" fill="none" stroke="url(#gateAmberLine)" strokeWidth="1.6" className="nuam-flow-dash" />
                    <use href="#gateRoute3" fill="none" stroke="url(#gateAmberLine)" strokeWidth="1.6" className="nuam-flow-dash" />

                    <circle r="3" fill="#FDE68A">
                      <animateMotion dur="2.0s" repeatCount="indefinite"><mpath href="#gateRoute1" /></animateMotion>
                    </circle>
                    <circle r="3" fill="#F59E0B">
                      <animateMotion dur="1.6s" repeatCount="indefinite"><mpath href="#gateRoute2" /></animateMotion>
                    </circle>
                    <circle r="3" fill="#FDE68A">
                      <animateMotion dur="2.3s" repeatCount="indefinite"><mpath href="#gateRoute3" /></animateMotion>
                    </circle>

                    <rect x="8" y="13" width="98" height="30" rx="6" fill="#1E293B" stroke="#475569" strokeWidth="1" />
                    <text x="57" y="32" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">BCS · CL</text>

                    <rect x="8" y="59" width="98" height="30" rx="6" fill="#1E293B" stroke="#D97706" strokeWidth="1.1" />
                    <text x="57" y="78" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">BVL · PE</text>

                    <rect x="8" y="105" width="98" height="30" rx="6" fill="#1E293B" stroke="#475569" strokeWidth="1" />
                    <text x="57" y="124" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="JetBrains Mono, monospace">BVC · CO</text>

                    <polygon
                      points="308,24 366,74 308,124 250,74"
                      fill="#1E293B"
                      stroke="#F59E0B"
                      strokeWidth="1.4"
                    />
                    <text x="308" y="70" textAnchor="middle" fill="#FDE68A" fontSize="11" fontWeight="700" fontFamily="Manrope, sans-serif">
                      NUAM
                    </text>
                    <text x="308" y="86" textAnchor="middle" fill="#CBD5E1" fontSize="9" fontFamily="JetBrains Mono, monospace">
                      GATEWAY
                    </text>
                  </svg>
                </div>
              </div>

              {/* Interactive Protocol Switcher */}
              <div className="pt-5 mt-5 border-t border-slate-800 space-y-3">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/90 border border-slate-800">
                  {PROTOCOL_SPECS.map((spec) => {
                    const active = spec.id === activeSpec;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => setActiveSpec(spec.id)}
                        className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'text-slate-400 hover:text-white'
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
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{currentSpec.detail}</p>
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
              className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-9 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="pb-5 mb-6 border-b border-slate-200 dark:border-slate-800">
                  <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Autenticación de Consola
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em] mt-1">
                    Iniciar Sesión
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Ingrese su cuenta habilitada para desbloquear el entorno completo de APIs.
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
                      className="mb-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs flex items-start gap-2.5 leading-relaxed"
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
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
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
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-transparent transition-shadow"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="fe-login-password"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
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
                        className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-transparent transition-shadow"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 disabled:opacity-60 text-white dark:text-slate-950 text-xs font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <span>{loading ? 'Validando Acceso...' : 'Acceder al Frontend'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <div className="pt-5 mt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Verificación en servidor</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Sesión efímera en memoria</span>
                </span>
              </div>
            </motion.div>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
};
