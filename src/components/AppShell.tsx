import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Code2,
  FileSpreadsheet,
  FolderUp,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import avatarAdminImg from '../assets/images/avatar_admin_nuam_1794755964385.jpg';
import type { AuditLog, AuthSession, NuamUser, TaxQualification } from '../types/nuam.ts';

export type NavSection =
  | 'dashboard'
  | 'qualifications'
  | 'dj1948'
  | 'reports'
  | 'governance'
  | 'users'
  | 'assistant'
  | 'apihub'
  | 'projectqa';

interface AppShellProps {
  session: AuthSession;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenNewQualification: () => void;
  onOpenPresentModal: () => void;
  onLogout: () => void;
  recentAlerts: AuditLog[];
  qualifications?: TaxQualification[];
  users?: NuamUser[];
  loadingData?: boolean;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  children: React.ReactNode;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Panel Ejecutivo',
  qualifications: 'Calificaciones Tributarias',
  dj1948: 'Carga Masiva DJ1948',
  reports: 'Reportes en Tiempo Real',
  governance: 'Gobierno, Alertas y Seguridad',
  users: 'Usuarios y Roles RBAC',
  assistant: 'Asistente Tributario IA',
  apihub: 'Consola API Hub & OpenAPI',
  projectqa: 'Proyecto, Pitch & Plan QA',
};

export const AppShell: React.FC<AppShellProps> = ({
  session,
  activeSection,
  onSelectSection,
  darkMode,
  onToggleDarkMode,
  onOpenNewQualification,
  onOpenPresentModal,
  onLogout,
  recentAlerts,
  qualifications = [],
  users = [],
  loadingData = false,
  searchQuery,
  onSearchQueryChange,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const commandInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(true);
        setTimeout(() => commandInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const formatDuration = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60)
      .toString()
      .padStart(2, '0');
    const secs = (totalSecs % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Panel Ejecutivo', icon: LayoutDashboard },
    { id: 'qualifications', label: 'Calificaciones', icon: FileSpreadsheet },
    { id: 'dj1948', label: 'Carga DJ1948', icon: FolderUp },
    { id: 'reports', label: 'Reportes en Vivo', icon: Activity },
    { id: 'governance', label: 'Gobierno y Seguridad', icon: ShieldCheck },
    { id: 'users', label: 'Usuarios y Roles', icon: Users },
    { id: 'assistant', label: 'Asistente IA', icon: Sparkles },
    { id: 'apihub', label: 'Consola API Hub', icon: Code2 },
    { id: 'projectqa', label: 'Proyecto & Plan QA', icon: ClipboardCheck },
  ];

  const commandResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        quals: [] as TaxQualification[],
        users: [] as NuamUser[],
      };
    }
    return {
      quals: qualifications
        .filter(
          (item) =>
            item.emisor.toLowerCase().includes(q) ||
            item.rutEmisor.toLowerCase().includes(q) ||
            item.mercado.toLowerCase().includes(q)
        )
        .slice(0, 4),
      users: users
        .filter(
          (u) =>
            u.fullName.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.role.toLowerCase().includes(q)
        )
        .slice(0, 3),
    };
  }, [searchQuery, qualifications, users]);

  const roleLabel =
    session.user.role === 'admin'
      ? 'Administrador'
      : session.user.role === 'operador'
        ? 'Operador'
        : session.user.role === 'cliente'
          ? 'Cliente'
          : 'Consultor';

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  const renderSidebar = (idPrefix: string) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#0B0D13] via-[#0D1326] to-[#0B184B] text-slate-100 border-r border-graphite-800">
      {/* Corporate Brand Lockup */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <motion.div
          whileHover={{ x: 2 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center gap-3 cursor-default"
        >
          <motion.div
            whileHover={{ rotate: -4, scale: 1.05 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-9 h-9 rounded-lg bg-gradient-to-br from-rosegold-300 via-rosegold-200 to-celeste-300 text-graphite-950 font-display font-extrabold text-lg flex items-center justify-center shadow-xs"
          >
            N
          </motion.div>
          <div>
            <div className="font-display font-bold text-base tracking-tight text-white leading-none">
              NUAM
            </div>
            <div className="text-[10px] font-mono font-semibold tracking-[0.14em] text-rosegold-300 mt-1 leading-none uppercase">
              Mercado Integrado
            </div>
          </div>
        </motion.div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 rounded-lg text-graphite-300 hover:bg-white/10 cursor-pointer"
          aria-label="Cerrar menú"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-5">
        <div className="px-3 mb-2.5 text-[10px] font-mono font-semibold tracking-wider text-celeste-300/80 uppercase">
          Módulos Corporativos
        </div>
        <nav className="space-y-1" aria-label="Navegación principal">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.025, ease: [0.16, 1, 0.3, 1] }}
                whileHover={active ? undefined : { x: 2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleNavClick(item.id)}
                className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-graphite-950 font-bold'
                    : 'text-graphite-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${idPrefix}-sidebar-active`}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-rosegold-300 to-rosegold-200 shadow-xs"
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-150 ${
                    active ? 'text-graphite-950 scale-105' : 'text-celeste-400'
                  }`}
                />
                <span className="relative z-10 truncate">{item.label}</span>
              </motion.button>
            );
          })}
        </nav>

        <div className="mt-5 pt-4 border-t border-white/10 px-1">
          <a
            href="/backend-portal"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-celeste-400/25 bg-galaxy-900/60 hover:bg-galaxy-800/80 text-xs font-medium text-celeste-200 transition-colors"
          >
            <span>Portal Backend Live</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-rosegold-300" />
          </a>
        </div>
      </div>

      {/* Sidebar Bottom Controls */}
      <div className="p-3.5 border-t border-white/10 space-y-2.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onToggleDarkMode}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-white/15 bg-graphite-950/60 hover:bg-white/10 text-xs font-medium text-graphite-200 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {darkMode ? (
              <Sun className="w-3.5 h-3.5 text-rosegold-300" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-celeste-300" />
            )}
            <span>{darkMode ? 'Gris Claro' : 'Negro Grafito'}</span>
          </span>
          <span
            className={`w-8 h-4 rounded-full transition-colors p-0.5 flex items-center ${
              darkMode ? 'bg-rosegold-300 justify-end' : 'bg-graphite-700 justify-start'
            }`}
          >
            <motion.span
              layout
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              className={`w-3 h-3 rounded-full ${darkMode ? 'bg-graphite-950' : 'bg-white'}`}
            />
          </span>
        </motion.button>

        <div className="px-3 py-2 rounded-lg border border-white/10 bg-graphite-950/75 flex items-center justify-between text-xs text-graphite-300">
          <span className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-celeste-400" />
            <span>Sesión JWT</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-white">
            {formatDuration(elapsedSeconds)}
          </span>
        </div>

        {/* User Profile Footer */}
        <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            {!avatarFailed ? (
              <img
                src={avatarAdminImg}
                alt={session.user.fullName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-8 h-8 rounded-lg object-cover border border-rosegold-300/45 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-rosegold-300 text-graphite-950 text-xs font-semibold flex items-center justify-center shrink-0">
                {session.user.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {session.user.fullName}
              </div>
              <div className="text-[11px] font-mono text-rosegold-300 truncate">
                {roleLabel} · {session.user.market}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-2 rounded-lg text-graphite-300 hover:text-crimson-400 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-[#F1F4F8] dark:bg-[#0B0D13] text-graphite-900 dark:text-slate-100">
        {/* Top 6-Color Accent Line */}
        <div
          aria-hidden="true"
          className="fixed top-0 inset-x-0 h-[2.5px] z-50 bg-gradient-to-r from-galaxy-900 via-celeste-400 via-rosegold-300 to-crimson-600 pointer-events-none"
        />

        {/* Desktop Fixed Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          {renderSidebar('desktop')}
        </aside>

        {/* Mobile Slide-Over Sidebar */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 bg-graphite-950/75 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-72 max-w-[85vw] h-full z-10"
              >
                {renderSidebar('mobile')}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#F1F4F8] dark:bg-[#0B0D13]">
          {/* Enterprise Top Bar */}
          <header className="h-16 sticky top-0 z-30 bg-white/90 dark:bg-[#121621]/90 backdrop-blur-md border-b border-graphite-200 dark:border-graphite-800 px-4 sm:px-8 flex items-center justify-between gap-4">
            {loadingData && (
              <div
                aria-hidden="true"
                className="nuam-sync-bar absolute bottom-0 inset-x-0 h-[2px] bg-celeste-200/40"
              />
            )}
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú"
                className="lg:hidden p-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-800 dark:text-graphite-100 hover:bg-graphite-100 dark:hover:bg-graphite-800 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Breadcrumb Context */}
              <div className="hidden xl:flex items-center gap-1.5 text-xs text-graphite-500 dark:text-graphite-300 shrink-0 mr-2">
                <span className="font-display font-bold text-galaxy-900 dark:text-rosegold-300">
                  NUAM
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-graphite-400" />
                <AnimatePresence mode="wait">
                  <motion.span
                    key={activeSection}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="whitespace-nowrap font-semibold text-graphite-800 dark:text-white"
                  >
                    {SECTION_TITLES[activeSection]}
                  </motion.span>
                </AnimatePresence>
              </div>

              <div className="relative flex-1 max-w-md hidden sm:block">
                <Search className="w-4 h-4 text-graphite-500 dark:text-graphite-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Buscar emisores, usuarios o eventos..."
                  className="w-full h-9 pl-9 pr-16 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white placeholder:text-graphite-400 focus:outline-none focus:ring-2 focus:ring-celeste-500 transition-shadow"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCommandOpen(true);
                    setTimeout(() => commandInputRef.current?.focus(), 20);
                  }}
                  title="Abrir paleta rápida (Ctrl + K)"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono text-[10px] font-medium text-graphite-600 dark:text-graphite-300 hover:border-celeste-500 cursor-pointer"
                >
                  Ctrl K
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCommandOpen(true);
                  setTimeout(() => commandInputRef.current?.focus(), 20);
                }}
                className="sm:hidden p-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-700 dark:text-graphite-200"
                aria-label="Buscar"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onToggleDarkMode}
                title={darkMode ? 'Cambiar a gris claro' : 'Cambiar a negro grafito'}
                aria-label="Alternar tema"
                className="p-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-graphite-700 dark:text-rosegold-300 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.96] transition-all cursor-pointer shrink-0"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((v) => !v)}
                  aria-label="Notificaciones"
                  className="relative p-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-graphite-700 dark:text-graphite-100 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.96] transition-all cursor-pointer shrink-0"
                >
                  <Bell className="w-4 h-4" />
                  {recentAlerts.length > 0 && (
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-crimson-600 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums"
                    >
                      {Math.min(recentAlerts.length, 9)}
                    </motion.span>
                  )}
                </button>

                <AnimatePresence>
                  {notificationsOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-800 shadow-xl p-3 z-50"
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-graphite-100 dark:border-graphite-800">
                        <span className="text-xs font-semibold text-graphite-900 dark:text-white">
                          Actividad Reciente
                        </span>
                        <button
                          type="button"
                          onClick={() => setNotificationsOpen(false)}
                          className="text-xs text-rosegold-600 dark:text-rosegold-300 hover:underline cursor-pointer"
                        >
                          Cerrar
                        </button>
                      </div>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {recentAlerts.slice(0, 5).map((item, idx) => (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                            className="p-2.5 rounded-lg border border-graphite-100 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-950/70 text-xs"
                          >
                            <div className="font-mono text-[11px] font-semibold text-galaxy-800 dark:text-celeste-400">
                              {item.action} · {item.module}
                            </div>
                            <div className="text-graphite-600 dark:text-graphite-300 mt-0.5 line-clamp-2">
                              {item.detail}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {session.permissions.presentDj1948 && (
                <button
                  type="button"
                  onClick={onOpenPresentModal}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rosegold-300 dark:border-rosegold-400/40 bg-rosegold-50 dark:bg-rosegold-400/15 hover:bg-rosegold-100 dark:hover:bg-rosegold-400/25 text-graphite-900 dark:text-rosegold-200 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5 text-rosegold-600 dark:text-rosegold-300" />
                  <span>Presentar DJ1948</span>
                </button>
              )}

              {session.permissions.createQualification && (
                <button
                  type="button"
                  onClick={onOpenNewQualification}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-graphite-950 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Nueva Calificación</span>
                  <span className="sm:hidden">Nueva</span>
                </button>
              )}
            </div>
          </header>

          {/* Animated Section Viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Ctrl+K Quick Navigation & Live Search Modal */}
        <AnimatePresence>
          {commandOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-graphite-950/70 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
              onClick={() => setCommandOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Buscador rápido"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-lg rounded-xl bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-800 shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-3 px-4 py-3 border-b border-graphite-100 dark:border-graphite-800">
                  <Search className="w-4 h-4 text-celeste-600 dark:text-celeste-400 shrink-0" />
                  <input
                    ref={commandInputRef}
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => onSearchQueryChange(e.target.value)}
                    placeholder="Filtrar emisores, RUT, usuarios o saltar a un módulo..."
                    className="flex-1 bg-transparent text-sm text-graphite-900 dark:text-white focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchQueryChange('')}
                      className="text-[11px] font-medium text-rosegold-600 dark:text-rosegold-300 hover:underline cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCommandOpen(false)}
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-graphite-200 dark:border-graphite-700 text-graphite-500 dark:text-graphite-300 cursor-pointer"
                  >
                    ESC
                  </button>
                </div>

                <div className="max-h-96 overflow-y-auto p-2 space-y-2">
                  {!loadingData && searchQuery.trim() && (
                    <>
                      {commandResults.quals.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-rosegold-600 dark:text-rosegold-300 uppercase">
                            Calificaciones Coincidentes
                          </div>
                          {commandResults.quals.map((q) => (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => {
                                onSelectSection('qualifications');
                                setCommandOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs text-graphite-900 dark:text-graphite-100 hover:bg-graphite-50 dark:hover:bg-graphite-800 rounded-lg cursor-pointer"
                            >
                              <span className="font-semibold truncate">{q.emisor}</span>
                              <span className="font-mono tabular-nums text-[11px] text-celeste-600 dark:text-celeste-400 shrink-0">
                                {q.mercado} · {q.rutEmisor}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {commandResults.users.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-celeste-600 dark:text-celeste-400 uppercase">
                            Usuarios Coincidentes
                          </div>
                          {commandResults.users.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                onSelectSection('users');
                                setCommandOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs text-graphite-900 dark:text-graphite-100 hover:bg-graphite-50 dark:hover:bg-graphite-800 rounded-lg cursor-pointer"
                            >
                              <span className="font-semibold truncate">{u.fullName}</span>
                              <span className="font-mono text-[11px] text-graphite-500 dark:text-graphite-300 shrink-0">
                                {u.email}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-graphite-400 uppercase">
                      Acciones Rápidas
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 px-2 pb-2">
                      {session.permissions.createQualification && (
                        <button
                          type="button"
                          onClick={() => {
                            setCommandOpen(false);
                            onOpenNewQualification();
                          }}
                          className="px-2.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-800 dark:text-graphite-100 hover:bg-rosegold-50 dark:hover:bg-graphite-800 cursor-pointer text-left"
                        >
                          + Calificación
                        </button>
                      )}
                      {session.permissions.presentDj1948 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCommandOpen(false);
                            onOpenPresentModal();
                          }}
                          className="px-2.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-800 dark:text-graphite-100 hover:bg-celeste-50 dark:hover:bg-graphite-800 cursor-pointer text-left"
                        >
                          Presentar DJ1948
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onToggleDarkMode();
                          setCommandOpen(false);
                        }}
                        className="px-2.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-800 dark:text-graphite-100 hover:bg-graphite-50 dark:hover:bg-graphite-800 cursor-pointer text-left"
                      >
                        Alternar Tema
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-graphite-400 uppercase">
                      Navegación Directa
                    </div>
                    <div className="divide-y divide-graphite-100 dark:divide-graphite-800">
                      {navItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onSelectSection(item.id);
                              setCommandOpen(false);
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm text-graphite-900 dark:text-graphite-100 hover:bg-graphite-50 dark:hover:bg-graphite-800 rounded-lg cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-rosegold-600 dark:text-rosegold-300 shrink-0" />
                            <span>Ir a {item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
