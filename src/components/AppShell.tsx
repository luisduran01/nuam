import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FolderUp,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Send,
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
  | 'assistant'
  | 'reports'
  | 'users';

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
  assistant: 'Asistente Tributario IA',
  reports: 'Reportes en Tiempo Real',
  users: 'Usuarios y Roles RBAC',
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
    { id: 'assistant', label: 'Asistente IA', icon: Sparkles },
    { id: 'reports', label: 'Reportes en Vivo', icon: Activity },
    { id: 'users', label: 'Usuarios y Roles', icon: Users },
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
    <div className="flex flex-col h-full bg-[#1C1917] text-[#FBF9F5] border-r border-[#2E2A27]">
      {/* Corporate Brand Lockup */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#2E2A27] shrink-0">
        <motion.div
          whileHover={{ x: 2 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center gap-3 cursor-default"
        >
          <motion.div
            whileHover={{ rotate: -4, scale: 1.05 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-9 h-9 rounded-lg bg-gradient-to-br from-rosegold-300 via-peach-200 to-diamond-100 text-[#1C1917] font-display font-bold text-lg flex items-center justify-center shadow-xs"
          >
            N
          </motion.div>
          <div>
            <div className="font-display font-bold text-base tracking-tight text-[#FBF9F5] leading-none">
              NUAM
            </div>
            <div className="text-[10px] font-semibold tracking-[0.14em] text-rosegold-300 mt-1 leading-none uppercase">
              Mercado Integrado
            </div>
          </div>
        </motion.div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 rounded-lg text-diamond-200 hover:bg-[#2E2A27] cursor-pointer"
          aria-label="Cerrar menú"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-6">
        <div className="px-3 mb-2.5 text-[11px] font-semibold tracking-wider text-[#A8A29E] uppercase">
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
                transition={{ duration: 0.24, delay: idx * 0.035, ease: [0.16, 1, 0.3, 1] }}
                whileHover={active ? undefined : { x: 2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleNavClick(item.id)}
                className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#1C1917] font-semibold'
                    : 'text-[#D6D3D1] hover:bg-[#2E2A27] hover:text-[#FFFFFF]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${idPrefix}-sidebar-active`}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#F4EFE6] to-[#EDE5D8] shadow-xs"
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-150 ${
                    active ? 'text-[#1C1917] scale-105' : 'text-rosegold-300'
                  }`}
                />
                <span className="relative z-10 truncate">{item.label}</span>
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Bottom Controls */}
      <div className="p-3.5 border-t border-[#2E2A27] space-y-2.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onToggleDarkMode}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[#3E3834] bg-[#26221C] hover:bg-[#2E2A27] text-xs font-medium text-[#E7E5E4] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {darkMode ? (
              <Sun className="w-3.5 h-3.5 text-rosegold-300" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-diamond-300" />
            )}
            <span>{darkMode ? 'Tema Claro' : 'Modo Cálido'}</span>
          </span>
          <span
            className={`w-8 h-4 rounded-full transition-colors p-0.5 flex items-center ${
              darkMode ? 'bg-rosegold-300 justify-end' : 'bg-[#3E3834] justify-start'
            }`}
          >
            <motion.span
              layout
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              className={`w-3 h-3 rounded-full ${darkMode ? 'bg-[#1C1917]' : 'bg-white'}`}
            />
          </span>
        </motion.button>

        <div className="px-3 py-2 rounded-lg border border-[#2E2A27] bg-[#141210] flex items-center justify-between text-xs text-[#A8A29E]">
          <span className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-rosegold-300" />
            <span>Sesión JWT</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-white">
            {formatDuration(elapsedSeconds)}
          </span>
        </div>

        {/* User Profile Footer */}
        <div className="pt-2.5 border-t border-petrol-800/90 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            {!avatarFailed ? (
              <img
                src={avatarAdminImg}
                alt={session.user.fullName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-8 h-8 rounded-lg object-cover border border-rosegold-300/40 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-rosegold-300 text-petrol-950 text-xs font-semibold flex items-center justify-center shrink-0">
                {session.user.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {session.user.fullName}
              </div>
              <div className="text-[11px] font-mono text-diamond-200/85 truncate">
                {roleLabel} · {session.user.market}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-2 rounded-lg text-petrol-200 hover:text-rosegold-300 hover:bg-petrol-800 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-[#FBF9F5] text-[#1C1917]">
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
                className="fixed inset-0 bg-[#1C1917]/70 backdrop-blur-xs"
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
        <div className="flex-1 flex flex-col min-w-0 bg-[#FBF9F5]">
          {/* Enterprise Top Bar */}
          <header className="h-16 sticky top-0 z-30 bg-[#FFFFFF]/90 backdrop-blur-md border-b border-[#E7DFD3] px-4 sm:px-8 flex items-center justify-between gap-4">
            {loadingData && (
              <div
                aria-hidden="true"
                className="nuam-sync-bar absolute bottom-0 inset-x-0 h-[2px] bg-diamond-100/60"
              />
            )}
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú"
                className="lg:hidden p-2 rounded-lg border border-diamond-200 dark:border-petrol-700 text-petrol-800 dark:text-petrol-100 hover:bg-diamond-50 dark:hover:bg-petrol-800 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Breadcrumb Context */}
              <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-500 dark:text-diamond-200/80 shrink-0 mr-2">
                <span className="font-display font-bold text-petrol-800 dark:text-rosegold-300">
                  NUAM
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <AnimatePresence mode="wait">
                  <motion.span
                    key={activeSection}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="whitespace-nowrap font-medium"
                  >
                    {SECTION_TITLES[activeSection]}
                  </motion.span>
                </AnimatePresence>
              </div>

              <div className="relative flex-1 max-w-md hidden sm:block">
                <Search className="w-4 h-4 text-diamond-600 dark:text-diamond-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Buscar emisores, usuarios o eventos..."
                  className="w-full h-9 pl-9 pr-16 rounded-lg border border-diamond-200/90 dark:border-petrol-700/80 bg-diamond-50/50 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rosegold-400 transition-shadow"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCommandOpen(true);
                    setTimeout(() => commandInputRef.current?.focus(), 20);
                  }}
                  title="Abrir paleta rápida (Ctrl + K)"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-900 font-mono text-[10px] font-medium text-petrol-700 dark:text-diamond-300 hover:border-rosegold-400 cursor-pointer"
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
                className="sm:hidden p-2 rounded-lg border border-diamond-200 dark:border-petrol-700 text-petrol-700 dark:text-diamond-200"
                aria-label="Buscar"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onToggleDarkMode}
                title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label="Alternar tema"
                className="p-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-950 text-petrol-700 dark:text-rosegold-300 hover:bg-diamond-50 dark:hover:bg-petrol-800 active:scale-[0.96] transition-all cursor-pointer shrink-0"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((v) => !v)}
                  aria-label="Notificaciones"
                  className="relative p-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-950 text-petrol-700 dark:text-diamond-100 hover:bg-diamond-50 dark:hover:bg-petrol-800 active:scale-[0.96] transition-all cursor-pointer shrink-0"
                >
                  <Bell className="w-4 h-4" />
                  {recentAlerts.length > 0 && (
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rosegold-300 text-petrol-950 text-[10px] font-mono font-bold flex items-center justify-center tabular-nums"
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
                      className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-petrol-900 border border-diamond-200 dark:border-petrol-800 shadow-xl p-3 z-50"
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-diamond-100 dark:border-petrol-800">
                        <span className="text-xs font-semibold text-petrol-950 dark:text-white">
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
                            className="p-2.5 rounded-lg border border-diamond-100 dark:border-petrol-800 bg-diamond-50/45 dark:bg-petrol-950/60 text-xs"
                          >
                            <div className="font-mono text-[11px] font-semibold text-petrol-900 dark:text-rosegold-300">
                              {item.action} · {item.module}
                            </div>
                            <div className="text-slate-600 dark:text-petrol-100/75 mt-0.5 line-clamp-2">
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
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rosegold-200/90 dark:border-rosegold-400/35 bg-rosegold-50/80 dark:bg-rosegold-400/15 hover:bg-rosegold-100/80 dark:hover:bg-rosegold-400/25 text-petrol-950 dark:text-rosegold-200 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5 text-rosegold-600 dark:text-rosegold-300" />
                  <span>Presentar DJ1948</span>
                </button>
              )}

              {session.permissions.createQualification && (
                <button
                  type="button"
                  onClick={onOpenNewQualification}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-petrol-950 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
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
              className="fixed inset-0 z-50 bg-petrol-950/60 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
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
                className="w-full max-w-lg rounded-xl bg-white dark:bg-petrol-900 border border-diamond-200 dark:border-petrol-800 shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-3 px-4 py-3 border-b border-diamond-100 dark:border-petrol-800">
                  <Search className="w-4 h-4 text-diamond-600 dark:text-diamond-300 shrink-0" />
                  <input
                    ref={commandInputRef}
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => onSearchQueryChange(e.target.value)}
                    placeholder="Filtrar emisores, RUT, usuarios o saltar a un módulo..."
                    className="flex-1 bg-transparent text-sm text-petrol-950 dark:text-white focus:outline-none"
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
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-diamond-200 dark:border-petrol-700 text-slate-500 dark:text-diamond-300 hover:text-petrol-800 cursor-pointer"
                  >
                    ESC
                  </button>
                </div>

                <div className="max-h-96 overflow-y-auto p-2 space-y-2">
                  {loadingData && (
                    <div className="space-y-2 p-2">
                      <div className="h-9 rounded-lg bg-diamond-50 dark:bg-petrol-800 animate-pulse" />
                      <div className="h-9 rounded-lg bg-diamond-50 dark:bg-petrol-800 animate-pulse" />
                    </div>
                  )}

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
                              className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs text-petrol-900 dark:text-petrol-100 hover:bg-diamond-50 dark:hover:bg-petrol-800 rounded-lg cursor-pointer"
                            >
                              <span className="font-semibold truncate">{q.emisor}</span>
                              <span className="font-mono tabular-nums text-[11px] text-diamond-700 dark:text-diamond-300 shrink-0">
                                {q.mercado} · {q.rutEmisor}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {commandResults.users.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-rosegold-600 dark:text-rosegold-300 uppercase">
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
                              className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs text-petrol-900 dark:text-petrol-100 hover:bg-diamond-50 dark:hover:bg-petrol-800 rounded-lg cursor-pointer"
                            >
                              <span className="font-semibold truncate">{u.fullName}</span>
                              <span className="font-mono text-[11px] text-slate-500 dark:text-diamond-300 shrink-0">
                                {u.email}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-400 dark:text-diamond-300/75 uppercase">
                      Navegación Directa
                    </div>
                    <div className="divide-y divide-diamond-100 dark:divide-petrol-800">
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
                            className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm text-petrol-900 dark:text-petrol-100 hover:bg-diamond-50 dark:hover:bg-petrol-800 rounded-lg cursor-pointer"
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
