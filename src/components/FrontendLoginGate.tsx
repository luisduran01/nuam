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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(getApiUrl('/api/auth/frontend-access'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = (await res.json()) as Partial<AuthSession> & { error?: string };
      if (!res.ok || !data.accessToken || !data.user) {
        throw new Error(data.error || 'Credenciales inválidas. Acceso denegado.');
      }
      onAuthenticated(data as AuthSession);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No fue posible validar el acceso en el servidor.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#FBF9F5] dark:bg-petrol-950 text-[#1C1917] dark:text-slate-100 relative overflow-hidden flex flex-col">
        {/* Top Accent Hairline */}
        <div
          className="fixed top-0 inset-x-0 h-[3px] z-50 bg-gradient-to-r from-[#1C1917] via-[#A85A3C] to-[#8C6F3D] pointer-events-none"
          aria-hidden="true"
        />

        {/* Ambient Background Grid & Auroras */}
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

        {/* Minimal Top Header */}
        <header className="relative z-10 h-16 border-b border-[#E7DFD3] dark:border-petrol-800 bg-white/85 dark:bg-petrol-950/85 backdrop-blur-md">
          <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-6">
            <div className="flex items-center gap-2.5 font-display font-semibold text-xl tracking-tight text-[#1C1917] dark:text-white whitespace-nowrap">
              <span className="w-8 h-8 rounded-lg bg-[#1C1917] dark:bg-rosegold-300 text-[#FBF9F5] dark:text-petrol-950 font-display font-bold text-base flex items-center justify-center shadow-xs">
                N
              </span>
              <span>NUAM</span>
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Alternar modo de color"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-900 text-xs font-medium text-[#57534E] dark:text-petrol-200 hover:bg-diamond-50 dark:hover:bg-petrol-800 active:scale-[0.97] transition-all cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-rosegold-300" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Modo Claro' : 'Modo Oscuro'}</span>
            </button>
          </div>
        </header>

        {/* Centered Corporate Access Stage */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Institutional Framing */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-[#352F2B] dark:border-petrol-800 bg-[#1C1917] dark:bg-petrol-900 text-[#FBF9F5] p-8 shadow-lg"
            >
              <div>
                <div className="font-mono text-xs text-[#DC9F83] uppercase tracking-wider mb-3">
                  NUAM API Gateway · Acceso Restringido
                </div>
                <h1 className="font-display text-3xl sm:text-[34px] font-medium leading-[1.16] tracking-[-0.025em]">
                  Consola REST y Servicios{' '}
                  <span className="italic font-normal text-[#DC9F83]">Regionales</span>
                </h1>
                <p className="mt-4 text-sm text-[#D6D3D1] leading-relaxed">
                  El acceso completo a la consola de APIs, esquemas de integración y pruebas en
                  vivo requiere autenticación administrativa autorizada.
                </p>
              </div>

              <div className="pt-6 mt-6 border-t border-white/10 space-y-3 text-xs text-[#D6D3D1]">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#DC9F83] shrink-0" />
                  <span>Verificación estricta en servidor antes de habilitar endpoints</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-[#DC9F83] shrink-0" />
                  <span>Sesión Bearer JWT emitida en memoria sin almacenamiento persistente</span>
                </div>
              </div>
            </motion.div>

            {/* Right Login Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 rounded-2xl border border-[#E7DFD3] dark:border-petrol-800 bg-white dark:bg-petrol-900 p-7 sm:p-9 shadow-md flex flex-col justify-center"
            >
              <div className="h-1 w-14 rounded-full bg-[#A85A3C] dark:bg-rosegold-300 mb-5" aria-hidden="true" />

              <div className="pb-5 mb-6 border-b border-[#EFE9E0] dark:border-petrol-800">
                <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#A85A3C] dark:text-rosegold-300">
                  Control de Acceso
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-white tracking-[-0.02em] mt-1">
                  Iniciar Sesión en Frontend
                </h2>
                <p className="text-xs text-[#57534E] dark:text-petrol-200/75 mt-1.5 leading-relaxed">
                  Ingrese sus credenciales habilitadas para desbloquear el entorno completo.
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
                    className="block text-xs font-semibold text-[#1C1917] dark:text-petrol-100 mb-1.5"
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
                    className="w-full h-11 px-3.5 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-[#FBF9F5] dark:bg-petrol-950 text-sm text-[#1C1917] dark:text-white placeholder:text-[#8A8175] focus:outline-none focus:ring-2 focus:ring-[#A85A3C] focus:border-transparent transition-shadow"
                  />
                </div>

                <div>
                  <label
                    htmlFor="fe-login-password"
                    className="block text-xs font-semibold text-[#1C1917] dark:text-petrol-100 mb-1.5"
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
                      className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-[#E7DFD3] dark:border-petrol-700 bg-[#FBF9F5] dark:bg-petrol-950 text-sm text-[#1C1917] dark:text-white placeholder:text-[#8A8175] focus:outline-none focus:ring-2 focus:ring-[#A85A3C] focus:border-transparent transition-shadow"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8175] hover:text-[#A85A3C] dark:hover:text-rosegold-300 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-lg bg-[#1C1917] hover:bg-[#2E2A27] dark:bg-rosegold-300 dark:hover:bg-rosegold-400 disabled:opacity-60 text-[#FBF9F5] dark:text-petrol-950 text-xs font-bold tracking-wider uppercase inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer shadow-sm"
                >
                  <span>{loading ? 'Validando Acceso...' : 'Acceder al Frontend'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            </motion.div>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
};
