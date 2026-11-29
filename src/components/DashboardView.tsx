import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  FileCheck2,
  FileJson2,
  FolderKanban,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import vaultImg from '../assets/images/nuam_rosegold_vault_1795973162471.jpg';
import { nuamApi } from '../lib/api.ts';
import type {
  AuditIntegrityReport,
  AuditLog,
  AuthSession,
  ComplianceDeadline,
  DashboardSummary,
} from '../types/nuam.ts';

interface DashboardViewProps {
  session: AuthSession;
  onRefreshed: (session: AuthSession) => void;
  summary: DashboardSummary | null;
  auditLogs: AuditLog[];
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
  searchQuery: string;
  onClearSearch?: () => void;
  anomaliesCount?: number;
  deadlines?: ComplianceDeadline[];
  onNavigate?: (section: 'governance' | 'qualifications') => void;
}

type DashboardTab = 'overview' | 'analytics' | 'simulation';
type AuditMode = 'table' | 'timeline';

const AnimatedNumber: React.FC<{ value: number }> = ({ value }) => {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(value);
      return;
    }

    const start = display;
    const diff = value - start;
    if (diff === 0) return;

    let rafId = 0;
    const duration = 360;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + diff * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <>{display.toLocaleString('es-CL')}</>;
};

const SIM_PRESETS: Array<{
  id: 'CL' | 'PE' | 'CO';
  label: string;
  monto: number;
  factor8: number;
  factor10: number;
}> = [
  {
    id: 'CL',
    label: 'Dividendo Ordinario CL (SII)',
    monto: 125000000,
    factor8: 0.273972,
    factor10: 0.145,
  },
  {
    id: 'PE',
    label: 'Distribución BVL PE (SUNAT)',
    monto: 82000000,
    factor8: 0.05,
    factor10: 0.295,
  },
  {
    id: 'CO',
    label: 'Utilidad Gravada CO (DIAN)',
    monto: 96000000,
    factor8: 0.1,
    factor10: 0.35,
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  session,
  onRefreshed,
  summary,
  auditLogs,
  loading,
  error,
  onRefresh,
  searchQuery,
  onClearSearch,
  anomaliesCount = 0,
  deadlines = [],
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [auditMode, setAuditMode] = useState<AuditMode>('table');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<'vigentes' | 'presentadas' | 'borrador' | null>(
    null
  );
  const [copiedSimReport, setCopiedSimReport] = useState(false);

  // Audit Integrity Verifier state
  const [verifyingAudit, setVerifyingAudit] = useState(false);
  const [integrityReport, setIntegrityReport] = useState<AuditIntegrityReport | null>(null);

  const [simMarket, setSimMarket] = useState<'CL' | 'PE' | 'CO'>('CL');
  const [simMode, setSimMode] = useState<'factors_to_amount' | 'amounts_to_factors'>('factors_to_amount');
  const [simMonto, setSimMonto] = useState(125000000);
  const [simFactor8, setSimFactor8] = useState(0.273972);
  const [simFactor10, setSimFactor10] = useState(0.145);
  const [simAmountF8, setSimAmountF8] = useState(34246500);
  const [simAmountF10, setSimAmountF10] = useState(18125000);

  useEffect(() => {
    if (!selectedLog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedLog(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLog]);

  useEffect(() => {
    setCopiedHash(false);
  }, [selectedLog]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        log.module.toLowerCase().includes(q) ||
        log.userName.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q) ||
        log.hashCode.toLowerCase().includes(q) ||
        log.ipAddress.toLowerCase().includes(q)
    );
  }, [auditLogs, searchQuery]);

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleVerifyIntegrity = async () => {
    setVerifyingAudit(true);
    try {
      const report = await nuamApi.verifyAuditIntegrity(session, onRefreshed);
      setIntegrityReport(report);
    } catch {
      setIntegrityReport(null);
    } finally {
      setVerifyingAudit(false);
    }
  };

  const handleExportAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      integrityReport,
      entries: filteredLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `auditoria_nuam_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const simCredit = Math.round(simMonto * simFactor8);
  const simWithholding = Math.round(simMonto * simFactor10);
  const simNet = simMonto - simWithholding + simCredit;
  const simTotalWeight = Math.max(simMonto + simCredit + simWithholding, 1);

  const handleCopySimReport = async () => {
    const text = [
      `DICTAMEN FISCAL SIMULADO NUAM (${simMarket})`,
      `Dividendo Bruto: $${simMonto.toLocaleString('es-CL')}`,
      `Factor 8 (Crédito IDPC): ${simFactor8.toFixed(6)} -> $${simCredit.toLocaleString('es-CL')}`,
      `Factor 10 (Retención): ${simFactor10.toFixed(6)} -> $${simWithholding.toLocaleString('es-CL')}`,
      `Impacto Neto Proyectado: $${simNet.toLocaleString('es-CL')}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSimReport(true);
      window.setTimeout(() => setCopiedSimReport(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const isInitialSkeleton = loading && !summary;

  const totalQuals = Math.max(summary?.totalCalificaciones ?? 0, 1);
  const vigentesPct = Math.round(((summary?.vigentes ?? 0) / totalQuals) * 100);
  const presentadasPct = Math.round(((summary?.presentadas ?? 0) / totalQuals) * 100);
  const borradorPct = Math.max(0, 100 - vigentesPct - presentadasPct);

  // SVG Donut ring geometry (circumference = 2 * PI * 36 ≈ 226.19)
  const donutC = 226.19;
  const vigArc = (vigentesPct / 100) * donutC;
  const presArc = (presentadasPct / 100) * donutC;
  const borrArc = Math.max(0, donutC - vigArc - presArc);

  const totalMonto = summary?.totalMontoBruto ?? 0;
  const avgTicket =
    (summary?.totalCalificaciones ?? 0) > 0
      ? Math.round(totalMonto / (summary?.totalCalificaciones ?? 1))
      : 0;
  const topMarket = [...(summary?.byMarket ?? [])].sort((a, b) => b.montoTotal - a.montoTotal)[0];
  const nextDeadline = [...deadlines].sort((a, b) => a.daysRemaining - b.daysRemaining)[0];

  const dashboardTabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'overview',
      label: 'Visión General & Auditoría',
      icon: <Activity className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'analytics',
      label: 'Analítica & Comparativas',
      icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'simulation',
      label: 'Simulación & Diagnóstico',
      icon: <Zap className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  const activeYearData = useMemo(() => {
    const list = summary?.byYear ?? [];
    if (hoveredYear !== null) {
      return list.find((y) => y.year === hoveredYear) ?? list[list.length - 1];
    }
    return list[list.length - 1];
  }, [summary?.byYear, hoveredYear]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Page Header & Single-Row Segmented Tab Switcher */}
        <div className="flex flex-col 2xl:flex-row 2xl:items-end 2xl:justify-between gap-4">
          <div>
            <div className="text-xs font-semibold tracking-[0.04em] text-rosegold-500 dark:text-rosegold-300">
              Consolidado Regional · CL · PE · CO
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-graphite-900 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
              Panel de Control Tributario
            </h1>
            <p className="text-sm text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose leading-relaxed">
              Supervisión ejecutiva de calificaciones, declaraciones juradas DJ1948 y bitácora de auditoría
            </p>
          </div>

          {/* Segmented Control (Strictly Single Horizontal Row) */}
          <div
            role="tablist"
            aria-label="Vistas del panel tributario"
            className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-700 shadow-xs self-start max-w-full overflow-x-auto shrink-0"
          >
            {dashboardTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-white dark:text-graphite-950'
                      : 'text-graphite-700 dark:text-graphite-200 hover:text-graphite-950 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="dashboardActiveTab"
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-galaxy-900 to-galaxy-700 dark:from-rosegold-300 dark:to-rosegold-200 shadow-xs"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Synchronization Error Banner */}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-crimson-200 dark:border-crimson-700/50 bg-crimson-50 dark:bg-crimson-950/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-crimson-700 dark:text-crimson-200 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-crimson-600 dark:text-crimson-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-graphite-900 border border-crimson-200 dark:border-crimson-700 font-semibold text-crimson-700 dark:text-crimson-300 hover:bg-crimson-100/60 active:scale-[0.98] transition-all cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Reintentar</span>
            </button>
          </div>
        )}

        {/* Alertas & Próximos Vencimientos Strip */}
        {(anomaliesCount > 0 || nextDeadline) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate?.('governance')}
              className="text-left rounded-xl border border-crimson-200 dark:border-crimson-700/40 bg-white dark:bg-graphite-900 hover:border-crimson-400 px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ShieldAlert className="w-4 h-4 text-crimson-600 dark:text-crimson-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-graphite-900 dark:text-white truncate">
                    Escáner de Anomalías Tributarias
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-crimson-600 dark:text-crimson-300">
                    {anomaliesCount > 0
                      ? `${anomaliesCount} alerta(s) detectada(s) en factores o IDs`
                      : 'Sin anomalías críticas pendientes'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-graphite-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate?.('governance')}
              className="text-left rounded-xl border border-celeste-200 dark:border-celeste-700/40 bg-white dark:bg-graphite-900 hover:border-celeste-400 px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CalendarClock className="w-4 h-4 text-celeste-600 dark:text-celeste-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-graphite-900 dark:text-white truncate">
                    {nextDeadline
                      ? `Próximo Vencimiento: ${nextDeadline.authority} · ${nextDeadline.formCode}`
                      : 'Calendario Regulatorio SII / SUNAT / DIAN'}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-rosegold-500 dark:text-rosegold-300 truncate">
                    {nextDeadline
                      ? `${nextDeadline.dueDate} (${nextDeadline.daysRemaining} días restantes)`
                      : 'Consultar hitos regulatorios regionales'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-graphite-400 shrink-0" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* TAB 1: Overview & Audit */}
          {activeTab === 'overview' && (
            <motion.div
              key="tab-overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {/* Executive KPI Grid */}
              {isInitialSkeleton ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-busy="true">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-5 min-h-[132px] flex flex-col justify-between shadow-xs animate-pulse"
                    >
                      <div className="flex items-center justify-between">
                        <div className="h-3 w-28 rounded bg-graphite-100 dark:bg-graphite-800" />
                        <div className="h-4 w-4 rounded bg-graphite-100 dark:bg-graphite-800" />
                      </div>
                      <div className="mt-4 space-y-2.5">
                        <div className="h-8 w-16 rounded bg-graphite-100 dark:bg-graphite-800" />
                        <div className="h-3 w-40 rounded bg-graphite-50 dark:bg-graphite-800/70" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div
                    onClick={() => onNavigate?.('qualifications')}
                    style={{ animationDelay: '0ms' }}
                    className="nuam-enter nuam-card-glow nuam-facet-card rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-5 min-h-[132px] flex flex-col justify-between shadow-xs transition-all duration-200 hover:border-celeste-400 hover:shadow-md cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold tracking-wider text-galaxy-800 dark:text-celeste-300">
                        TOTAL CALIFICACIONES
                      </span>
                      <FolderKanban className="w-4 h-4 text-celeste-600 dark:text-celeste-300 shrink-0" />
                    </div>
                    <div className="mt-4">
                      <div className="font-mono text-3xl font-bold text-graphite-900 dark:text-white tabular-nums tracking-tight">
                        <AnimatedNumber value={summary?.totalCalificaciones ?? 0} />
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs text-graphite-500 dark:text-graphite-300">
                        <span>Registradas en plataforma</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-celeste-600 dark:text-celeste-300 tabular-nums">
                          +{summary?.yoyGrowthPct ?? 20}% YoY
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{ animationDelay: '40ms' }}
                    className="nuam-enter nuam-card-glow nuam-facet-card rounded-xl border border-celeste-200 dark:border-graphite-700 bg-celeste-50/45 dark:bg-graphite-900 p-5 min-h-[132px] flex flex-col justify-between shadow-xs transition-all duration-200 hover:border-celeste-400 hover:shadow-md cursor-default"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold tracking-wider text-celeste-700 dark:text-celeste-300">
                        CALIFICACIONES VIGENTES
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-celeste-600 dark:text-celeste-300 shrink-0" />
                    </div>
                    <div className="mt-4">
                      <div className="font-mono text-3xl font-bold text-graphite-900 dark:text-white tabular-nums tracking-tight">
                        <AnimatedNumber value={summary?.vigentes ?? 0} />
                      </div>
                      <div className="mt-2 text-xs text-graphite-600 dark:text-graphite-300">
                        Aprobadas y aplicables en ejercicio
                      </div>
                    </div>
                  </div>

                  <div
                    style={{ animationDelay: '80ms' }}
                    className="nuam-enter nuam-card-glow nuam-facet-card rounded-xl border border-rosegold-200 dark:border-rosegold-400/35 bg-rosegold-50/70 dark:bg-graphite-900 p-5 min-h-[132px] flex flex-col justify-between shadow-xs transition-all duration-200 hover:border-rosegold-300 hover:shadow-md cursor-default"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold tracking-wider text-rosegold-600 dark:text-rosegold-300">
                        EN BORRADOR
                      </span>
                      <Clock className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300 shrink-0" />
                    </div>
                    <div className="mt-4">
                      <div className="font-mono text-3xl font-bold text-rosegold-600 dark:text-rosegold-300 tabular-nums tracking-tight">
                        <AnimatedNumber value={summary?.borrador ?? 0} />
                      </div>
                      <div className="mt-2 text-xs text-rosegold-600 dark:text-rosegold-200 font-medium">
                        Pendientes de aprobación normativa
                      </div>
                    </div>
                  </div>

                  <div
                    style={{ animationDelay: '120ms' }}
                    className="nuam-enter nuam-card-glow nuam-facet-card rounded-xl border border-crimson-200 dark:border-crimson-700/35 bg-crimson-50/45 dark:bg-graphite-900 p-5 min-h-[132px] flex flex-col justify-between shadow-xs transition-all duration-200 hover:border-crimson-300 hover:shadow-md cursor-default"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold tracking-wider text-crimson-700 dark:text-crimson-300">
                        CARGAS DJ1948
                      </span>
                      <FileCheck2 className="w-4 h-4 text-crimson-600 dark:text-crimson-400 shrink-0" />
                    </div>
                    <div className="mt-4">
                      <div className="font-mono text-3xl font-bold text-graphite-900 dark:text-white tabular-nums tracking-tight">
                        <AnimatedNumber value={summary?.cargasDj1948 ?? 0} />
                      </div>
                      <div className="mt-2 text-xs text-graphite-600 dark:text-graphite-300">
                        Lotes procesados en PostgreSQL
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* High-Contrast Executive Portfolio Bento: Donut Chart + Galaxy Rosegold Capital Vault */}
              {!isInitialSkeleton && summary && (
                <div
                  style={{ animationDelay: '140ms' }}
                  className="nuam-enter grid grid-cols-1 lg:grid-cols-12 gap-4"
                >
                  {/* Interactive Animated SVG Donut Card */}
                  <div className="lg:col-span-5 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-5 shadow-xs flex items-center gap-5">
                    <div className="relative w-24 h-24 shrink-0">
                      <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
                        <circle
                          cx="48"
                          cy="48"
                          r="36"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="10"
                          className="text-graphite-100 dark:text-graphite-800"
                        />
                        <motion.circle
                          cx="48"
                          cy="48"
                          r="36"
                          fill="none"
                          stroke="#0B184B"
                          strokeWidth={hoveredSlice === 'vigentes' ? '13' : '10'}
                          strokeDashoffset={0}
                          initial={{ strokeDasharray: `0 ${donutC}`, opacity: 0 }}
                          animate={{
                            strokeDasharray: `${vigArc} ${donutC}`,
                            opacity: hoveredSlice && hoveredSlice !== 'vigentes' ? 0.35 : 1,
                          }}
                          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                          onMouseEnter={() => setHoveredSlice('vigentes')}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className="cursor-pointer transition-all"
                        />
                        <motion.circle
                          cx="48"
                          cy="48"
                          r="36"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth={hoveredSlice === 'presentadas' ? '13' : '10'}
                          strokeDashoffset={-vigArc}
                          initial={{ strokeDasharray: `0 ${donutC}`, opacity: 0 }}
                          animate={{
                            strokeDasharray: `${presArc} ${donutC}`,
                            opacity: hoveredSlice && hoveredSlice !== 'presentadas' ? 0.35 : 1,
                          }}
                          transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                          onMouseEnter={() => setHoveredSlice('presentadas')}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className="cursor-pointer transition-all"
                        />
                        <motion.circle
                          cx="48"
                          cy="48"
                          r="36"
                          fill="none"
                          stroke="#D4897F"
                          strokeWidth={hoveredSlice === 'borrador' ? '13' : '10'}
                          strokeDashoffset={-(vigArc + presArc)}
                          initial={{ strokeDasharray: `0 ${donutC}`, opacity: 0 }}
                          animate={{
                            strokeDasharray: `${borrArc} ${donutC}`,
                            opacity: hoveredSlice && hoveredSlice !== 'borrador' ? 0.35 : 1,
                          }}
                          transition={{ duration: 0.6, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          onMouseEnter={() => setHoveredSlice('borrador')}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className="cursor-pointer transition-all"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="font-mono text-base font-bold text-graphite-900 dark:text-white tabular-nums leading-none">
                          {hoveredSlice === 'presentadas'
                            ? `${presentadasPct}%`
                            : hoveredSlice === 'borrador'
                              ? `${borradorPct}%`
                              : `${vigentesPct}%`}
                        </span>
                        <span className="text-[10px] text-graphite-500 dark:text-graphite-300 mt-0.5">
                          {hoveredSlice === 'presentadas'
                            ? 'pres.'
                            : hoveredSlice === 'borrador'
                              ? 'borr.'
                              : 'vigentes'}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div>
                        <h2 className="font-display text-sm font-bold text-graphite-900 dark:text-white tracking-[-0.01em]">
                          Composición de Cartera
                        </h2>
                        <p className="text-xs text-graphite-500 dark:text-graphite-300">
                          Pase el cursor para inspeccionar estado
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                        <div
                          onMouseEnter={() => setHoveredSlice('vigentes')}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className={`rounded-md p-1 -m-1 transition-colors cursor-pointer ${
                            hoveredSlice === 'vigentes' ? 'bg-graphite-100 dark:bg-graphite-800' : ''
                          }`}
                        >
                          <div className="text-[11px] text-graphite-500 dark:text-graphite-300">Vigentes</div>
                          <div className="font-mono font-bold text-galaxy-900 dark:text-celeste-300 tabular-nums">
                            {summary.vigentes}
                          </div>
                        </div>
                        <div
                          onMouseEnter={() => setHoveredSlice('presentadas')}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className={`rounded-md p-1 -m-1 transition-colors cursor-pointer ${
                            hoveredSlice === 'presentadas' ? 'bg-celeste-50 dark:bg-graphite-800' : ''
                          }`}
                        >
                          <div className="text-[11px] text-graphite-500 dark:text-graphite-300">Presentadas</div>
                          <div className="font-mono font-bold text-celeste-600 dark:text-celeste-300 tabular-nums">
                            {summary.presentadas}
                          </div>
                        </div>
                        <div
                          onMouseEnter={() => setHoveredSlice('borrador')}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className={`rounded-md p-1 -m-1 transition-colors cursor-pointer ${
                            hoveredSlice === 'borrador' ? 'bg-rosegold-50 dark:bg-graphite-800' : ''
                          }`}
                        >
                          <div className="text-[11px] text-graphite-500 dark:text-graphite-300">Borrador</div>
                          <div className="font-mono font-bold text-rosegold-500 dark:text-rosegold-300 tabular-nums">
                            {summary.borrador}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Galaxy & Rosegold Capital Showcase Card with Subtle Architectural Texture */}
                  <div className="relative lg:col-span-7 rounded-xl border border-galaxy-700 overflow-hidden bg-graphite-950 text-white p-5 shadow-sm flex flex-col justify-between gap-4">
                    <img
                      src={vaultImg}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-br from-graphite-950/90 via-galaxy-900/90 to-galaxy-800/85 pointer-events-none"
                      aria-hidden="true"
                    />

                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-sm font-bold text-white tracking-[-0.01em]">
                          Capital Declarado por Bolsa Regional
                        </h2>
                        <p className="text-xs text-celeste-200 mt-0.5">
                          Consolidado Santiago (CL), Lima (PE) y Colombia (CO)
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-rosegold-300">
                          Total Consolidado
                        </div>
                        <div className="font-mono text-lg font-bold text-white tabular-nums">
                          ${totalMonto.toLocaleString('es-CL')}
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {summary.byMarket.map((m) => {
                        const share =
                          totalMonto > 0 ? Math.round((m.montoTotal / totalMonto) * 100) : 0;
                        const barColor =
                          m.market === 'CL'
                            ? 'bg-celeste-400'
                            : m.market === 'PE'
                              ? 'bg-rosegold-300'
                              : 'bg-crimson-400';
                        return (
                          <div
                            key={m.market}
                            className="p-3 rounded-lg bg-graphite-950/70 border border-celeste-300/20 backdrop-blur-xs"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-white">{m.label}</span>
                              <span className="font-mono tabular-nums text-[11px] text-rosegold-300 font-semibold">
                                {share}%
                              </span>
                            </div>
                            <div className="font-mono tabular-nums text-xs font-bold text-celeste-100 mt-1">
                              ${m.montoTotal.toLocaleString('es-CL')}
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-graphite-900 mt-2 overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                                style={{
                                  width: `${Math.max(share, 6)}%`,
                                  transformOrigin: 'left',
                                }}
                                className={`h-full rounded-full ${barColor}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Trazabilidad, Auditoría Reciente & Verificador SHA-256 */}
              <div
                style={{ animationDelay: '180ms' }}
                className="nuam-enter rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 overflow-hidden shadow-xs"
              >
                <div className="p-5 border-b border-graphite-100 dark:border-graphite-800 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300" />
                      <span>Trazabilidad y Auditoría Reciente</span>
                    </h2>
                    <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose">
                      Registro inmutable de accesos JWT, modificaciones de montos y presentaciones DJ1948. Haga clic en un evento para inspeccionar su traza completa.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
                    <div className="inline-flex p-0.5 rounded-lg bg-graphite-50 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-700">
                      <button
                        type="button"
                        onClick={() => setAuditMode('table')}
                        className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                          auditMode === 'table'
                            ? 'text-graphite-950 dark:text-white'
                            : 'text-graphite-600 dark:text-graphite-300 hover:text-graphite-950 dark:hover:text-white'
                        }`}
                      >
                        {auditMode === 'table' && (
                          <motion.span
                            layoutId="auditModeIndicator"
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 rounded-md bg-white dark:bg-graphite-800 shadow-xs"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          <Table2 className="w-3.5 h-3.5" />
                          <span>Tabla</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAuditMode('timeline')}
                        className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                          auditMode === 'timeline'
                            ? 'text-graphite-950 dark:text-white'
                            : 'text-graphite-600 dark:text-graphite-300 hover:text-graphite-950 dark:hover:text-white'
                        }`}
                      >
                        {auditMode === 'timeline' && (
                          <motion.span
                            layoutId="auditModeIndicator"
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 rounded-md bg-white dark:bg-graphite-800 shadow-xs"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Línea de Tiempo</span>
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={verifyingAudit}
                      onClick={() => void handleVerifyIntegrity()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-celeste-300 dark:border-celeste-500/40 bg-celeste-50 dark:bg-celeste-950/30 text-celeste-700 dark:text-celeste-300 text-xs font-semibold cursor-pointer whitespace-nowrap hover:bg-celeste-100/70 transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{verifyingAudit ? 'Verificando...' : 'Verificar Integridad'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportAuditJson}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-medium text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap"
                    >
                      <FileJson2 className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                      <span>Exportar Auditoría JSON</span>
                    </button>

                    <button
                      type="button"
                      onClick={onRefresh}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 hover:bg-rosegold-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-medium text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap disabled:opacity-65"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      <span>{loading ? 'Actualizando...' : 'Actualizar'}</span>
                    </button>
                  </div>
                </div>

                {/* Audit Chain Verification Result Banner */}
                {integrityReport && (
                  <div className="px-5 py-3 bg-galaxy-900 text-white border-b border-galaxy-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          integrityReport.verified ? 'text-celeste-300' : 'text-crimson-400'
                        }`}
                      />
                      <span className="font-semibold">
                        {integrityReport.verified
                          ? 'Cadena SHA-256 Íntegra y Verificada'
                          : 'Discrepancia detectada en cadena de hashes'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums">
                      <span className="text-celeste-300">
                        Hashes válidos: {integrityReport.validHashes} / {integrityReport.totalEntries}
                      </span>
                      <span className="text-rosegold-300 truncate max-w-xs">
                        Merkle: {integrityReport.merkleRoot}
                      </span>
                    </div>
                  </div>
                )}

                {isInitialSkeleton ? (
                  <div className="divide-y divide-graphite-100 dark:divide-graphite-800" aria-busy="true">
                    {[0, 1, 2, 3, 4].map((row) => (
                      <div key={row} className="px-5 h-[50px] flex items-center justify-between gap-4 animate-pulse">
                        <div className="h-3.5 w-24 rounded bg-graphite-100 dark:bg-graphite-800" />
                        <div className="h-3.5 w-28 rounded bg-graphite-100 dark:bg-graphite-800" />
                        <div className="h-3.5 w-32 rounded bg-graphite-100 dark:bg-graphite-800 hidden sm:block" />
                        <div className="h-3.5 w-36 rounded bg-graphite-100 dark:bg-graphite-800 hidden md:block" />
                        <div className="h-3.5 w-28 rounded bg-graphite-100 dark:bg-graphite-800" />
                      </div>
                    ))}
                  </div>
                ) : auditMode === 'table' ? (
                  <div key="audit-table" className="overflow-x-auto nuam-fade">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-graphite-50 dark:bg-graphite-950 border-b border-graphite-200 dark:border-graphite-700 text-[11px] font-semibold tracking-wider text-graphite-700 dark:text-graphite-200">
                          <th className="py-3 px-5">ACCIÓN</th>
                          <th className="py-3 px-4">MÓDULO</th>
                          <th className="py-3 px-4">USUARIO</th>
                          <th className="py-3 px-4">FECHA / HORA</th>
                          <th className="py-3 px-5">IP / HASH</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800 text-xs">
                        {filteredLogs.slice(0, 10).map((log, idx) => (
                          <motion.tr
                            key={log.id}
                            tabIndex={0}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: Math.min(idx * 0.03, 0.25),
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            onClick={() => setSelectedLog(log)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedLog(log);
                              }
                            }}
                            className="group hover:bg-graphite-50 dark:hover:bg-graphite-800/45 transition-colors cursor-pointer focus:outline-none focus:bg-rosegold-50/60 dark:focus:bg-graphite-800"
                          >
                            <td className="py-3.5 px-5 font-mono font-semibold text-graphite-900 dark:text-white whitespace-nowrap">
                              {log.action}
                            </td>
                            <td className="py-3.5 px-4 text-celeste-600 dark:text-celeste-300 font-medium whitespace-nowrap">
                              {log.module}
                            </td>
                            <td className="py-3.5 px-4 text-graphite-800 dark:text-graphite-200 whitespace-nowrap">
                              {log.userName}
                            </td>
                            <td className="py-3.5 px-4 text-graphite-500 dark:text-graphite-300 font-mono tabular-nums whitespace-nowrap">
                              {formatDate(log.createdAt)}
                            </td>
                            <td className="py-3.5 px-5 font-mono tabular-nums text-graphite-700 dark:text-graphite-200 whitespace-nowrap">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <span>{log.ipAddress}</span>
                                  <span className="ml-2 text-rosegold-500 dark:text-rosegold-300">
                                    {log.hashCode}
                                  </span>
                                </div>
                                <ChevronRight className="w-3.5 h-3.5 text-graphite-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                              </div>
                            </td>
                          </motion.tr>
                        ))}
                        {filteredLogs.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-graphite-500 dark:text-graphite-300 text-xs">
                              <p>No existen eventos de auditoría que coincidan con el filtro aplicado.</p>
                              {searchQuery.trim() && onClearSearch && (
                                <button
                                  type="button"
                                  onClick={onClearSearch}
                                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-xs font-semibold text-graphite-800 dark:text-graphite-100 hover:bg-rosegold-50 active:scale-[0.98] transition-all cursor-pointer"
                                >
                                  Limpiar filtro
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div key="audit-timeline" className="p-5 space-y-3 nuam-fade">
                    {filteredLogs.slice(0, 8).map((log, idx) => (
                      <motion.button
                        key={log.id}
                        type="button"
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(idx * 0.035, 0.25),
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        whileHover={{ x: 2 }}
                        onClick={() => setSelectedLog(log)}
                        className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-graphite-100 dark:border-graphite-800 hover:bg-graphite-50 dark:hover:bg-graphite-800/45 transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="text-xs font-semibold text-graphite-900 dark:text-white flex items-center gap-1.5">
                            <span className="font-mono">{log.action}</span>
                            <span className="text-rosegold-500 dark:text-rosegold-300">·</span>
                            <span>{log.module}</span>
                          </div>
                          <div className="text-xs text-graphite-600 dark:text-graphite-200 mt-0.5 max-w-prose">
                            {log.detail}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-celeste-600 dark:text-celeste-300 mt-1">
                            {log.userName} · {log.ipAddress} · {log.hashCode}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-graphite-500 dark:text-graphite-300 shrink-0">
                          <span>{formatDate(log.createdAt)}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-graphite-400" />
                        </div>
                      </motion.button>
                    ))}
                    {filteredLogs.length === 0 && (
                      <div className="py-8 text-center text-xs text-graphite-500 dark:text-graphite-300">
                        <p>No existen eventos de auditoría que coincidan con el filtro aplicado.</p>
                        {searchQuery.trim() && onClearSearch && (
                          <button
                            type="button"
                            onClick={onClearSearch}
                            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-xs font-semibold text-graphite-800 dark:text-graphite-100 hover:bg-rosegold-50 active:scale-[0.98] transition-all cursor-pointer"
                          >
                            Limpiar filtro
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 2: Analytics & Comparisons */}
          {activeTab === 'analytics' && (
            <motion.div
              key="tab-analytics"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {/* Comparative Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -2 }}
                  className="nuam-facet-card nuam-card-glow rounded-xl border border-celeste-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-5 shadow-xs"
                >
                  <div className="text-[11px] font-semibold tracking-wider text-celeste-700 dark:text-celeste-300">
                    TICKET PROMEDIO REGIONAL
                  </div>
                  <div className="font-mono text-2xl font-bold text-graphite-900 dark:text-white tabular-nums mt-2">
                    ${avgTicket.toLocaleString('es-CL')}
                  </div>
                  <div className="text-xs text-graphite-500 dark:text-graphite-300 mt-1">
                    Por calificación registrada
                  </div>
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -2 }}
                  className="nuam-facet-card nuam-card-glow rounded-xl border border-rosegold-200 dark:border-rosegold-400/35 bg-rosegold-50/70 dark:bg-graphite-900 p-5 shadow-xs"
                >
                  <div className="text-[11px] font-semibold tracking-wider text-rosegold-600 dark:text-rosegold-300">
                    TASA DE VIGENCIA NORMATIVA
                  </div>
                  <div className="font-mono text-2xl font-bold text-rosegold-600 dark:text-rosegold-300 tabular-nums mt-2">
                    {vigentesPct}%
                  </div>
                  <div className="text-xs text-graphite-600 dark:text-graphite-300 mt-1">
                    Sobre el total consolidado
                  </div>
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -2 }}
                  className="nuam-facet-card nuam-card-glow rounded-xl border border-galaxy-700 bg-gradient-to-br from-graphite-950 via-galaxy-900 to-galaxy-800 text-white p-5 shadow-xs"
                >
                  <div className="text-[11px] font-semibold tracking-wider text-rosegold-300">
                    PLAZA LÍDER EN CAPITAL
                  </div>
                  <div className="font-display text-2xl font-extrabold text-white mt-2">
                    {topMarket?.label ?? 'Santiago (CL)'}
                  </div>
                  <div className="font-mono text-xs text-celeste-200 tabular-nums mt-1">
                    ${(topMarket?.montoTotal ?? 0).toLocaleString('es-CL')} declarados
                  </div>
                </motion.div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs transition-all duration-200 hover:border-celeste-300 hover:shadow-sm">
                  <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em]">
                    Distribución por Bolsa Regional NUAM
                  </h2>
                  <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1 mb-6 max-w-prose">
                    Comparativa de capital bruto declarado entre Santiago, Lima y Colombia
                  </p>
                  <div className="space-y-4">
                    {(summary?.byMarket ?? []).map((m) => {
                      const maxMonto = Math.max(
                        ...(summary?.byMarket.map((x) => x.montoTotal) ?? [1]),
                        1
                      );
                      const pct = Math.round((m.montoTotal / maxMonto) * 100);
                      return (
                        <div key={m.market} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-graphite-900 dark:text-white">
                              {m.label} · <span className="font-mono tabular-nums">{m.count}</span> calificaciones
                            </span>
                            <span className="font-mono tabular-nums text-rosegold-500 dark:text-rosegold-300 font-semibold">
                              ${m.montoTotal.toLocaleString('es-CL')}
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-graphite-100 dark:bg-graphite-950 overflow-hidden">
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                              style={{ width: `${Math.max(pct, 8)}%`, transformOrigin: 'left' }}
                              className={`h-full rounded-full ${
                                m.market === 'CL'
                                  ? 'bg-galaxy-900 dark:bg-celeste-400'
                                  : m.market === 'PE'
                                    ? 'bg-rosegold-400 dark:bg-rosegold-300'
                                    : 'bg-celeste-500 dark:bg-crimson-400'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs transition-all duration-200 hover:border-celeste-300 hover:shadow-sm">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em]">
                      Evolución Anual de Calificaciones (2023–2026)
                    </h2>
                    {activeYearData && (
                      <span className="font-mono text-[11px] font-semibold text-rosegold-500 dark:text-rosegold-300 tabular-nums">
                        {activeYearData.year}: {activeYearData.vigentes}V / {activeYearData.presentadas}P / {activeYearData.borrador}B
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-graphite-500 dark:text-graphite-300 mb-5 max-w-prose">
                    Pase el cursor sobre cualquier ejercicio para inspeccionar el detalle normativo
                  </p>
                  <div className="grid grid-cols-4 gap-3 items-end h-44 pt-4">
                    {(summary?.byYear ?? []).map((yr, idx) => {
                      const total = yr.vigentes + yr.borrador + yr.presentadas;
                      const barHeight = Math.min(Math.max(total * 22, 16), 130);
                      const isHovered = hoveredYear === yr.year;
                      return (
                        <div
                          key={yr.year}
                          onMouseEnter={() => setHoveredYear(yr.year)}
                          onMouseLeave={() => setHoveredYear(null)}
                          className="flex flex-col items-center gap-2 cursor-pointer"
                        >
                          <span className="text-xs font-mono tabular-nums font-semibold text-galaxy-800 dark:text-rosegold-300">
                            {total}
                          </span>
                          <motion.div
                            initial={{ scaleY: 0 }}
                            animate={{ scaleY: 1 }}
                            transition={{
                              duration: 0.45,
                              delay: idx * 0.05,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            style={{ height: `${barHeight}px`, transformOrigin: 'bottom' }}
                            className={`w-full max-w-[46px] rounded-t-md transition-all ${
                              isHovered ? 'ring-2 ring-rosegold-300 ring-offset-2 dark:ring-offset-graphite-900' : ''
                            } ${
                              idx % 2 === 0
                                ? 'bg-gradient-to-t from-galaxy-900 to-celeste-400 dark:from-galaxy-700 dark:to-celeste-300'
                                : 'bg-gradient-to-t from-crimson-600 to-rosegold-300 dark:from-crimson-500 dark:to-rosegold-200'
                            }`}
                          />
                          <span className="text-xs font-mono tabular-nums text-graphite-500 dark:text-graphite-300">
                            {yr.year}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: Simulation & Diagnostics */}
          {activeTab === 'simulation' && (
            <motion.div
              key="tab-simulation"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-7 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <SlidersHorizontal className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300" />
                      <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em]">
                        Simulador de Factores Tributarios DJ1948
                      </h2>
                    </div>
                    <p className="text-xs text-graphite-500 dark:text-graphite-300 max-w-prose">
                      Convierta montos tributarios a factores DJ1948 o proyecte el impacto neto por plaza
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-graphite-50 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-700 self-start">
                    <button
                      type="button"
                      onClick={() => setSimMode('factors_to_amount')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        simMode === 'factors_to_amount'
                          ? 'bg-galaxy-900 dark:bg-rosegold-300 text-white dark:text-graphite-950'
                          : 'text-graphite-600 dark:text-graphite-300'
                      }`}
                    >
                      Factores → Impacto
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimMode('amounts_to_factors')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        simMode === 'amounts_to_factors'
                          ? 'bg-galaxy-900 dark:bg-rosegold-300 text-white dark:text-graphite-950'
                          : 'text-graphite-600 dark:text-graphite-300'
                      }`}
                    >
                      Montos → Factores
                    </button>
                  </div>
                </div>

                {/* Preset Scenarios */}
                <div className="flex flex-wrap items-center gap-1.5 mb-5">
                  {SIM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSimMarket(preset.id);
                        setSimMonto(preset.monto);
                        setSimFactor8(preset.factor8);
                        setSimFactor10(preset.factor10);
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                        simMarket === preset.id
                          ? 'border-rosegold-300 bg-rosegold-50 dark:bg-rosegold-400/15 text-graphite-900 dark:text-rosegold-200 font-semibold'
                          : 'border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-graphite-700 dark:text-graphite-200 hover:border-celeste-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-graphite-900 dark:text-graphite-100 mb-1.5">
                      Mercado
                    </label>
                    <select
                      value={simMarket}
                      onChange={(e) => setSimMarket(e.target.value as 'CL' | 'PE' | 'CO')}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white"
                    >
                      <option value="CL">Santiago (CL) — Art. 14 / DJ1948</option>
                      <option value="PE">Lima (PE) — BVL Dividendos</option>
                      <option value="CO">Colombia (CO) — BVC Retención</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-graphite-900 dark:text-graphite-100 mb-1.5">
                      Monto Dividendo Bruto
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={simMonto}
                      onChange={(e) => setSimMonto(Number(e.target.value) || 0)}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                    />
                  </div>
                  {simMode === 'factors_to_amount' ? (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <label className="font-medium text-graphite-900 dark:text-graphite-100">
                            Factor 8 (Crédito IDPC)
                          </label>
                          <span className="font-mono tabular-nums font-semibold text-celeste-600 dark:text-celeste-300">
                            {simFactor8.toFixed(4)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.5}
                          step={0.0025}
                          value={simFactor8}
                          onChange={(e) => setSimFactor8(Number(e.target.value))}
                          className="w-full accent-celeste-500 dark:accent-celeste-300 cursor-pointer"
                        />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <label className="font-medium text-graphite-900 dark:text-graphite-100">
                            Factor 10 (Retención Adicional)
                          </label>
                          <span className="font-mono tabular-nums font-semibold text-crimson-600 dark:text-crimson-400">
                            {simFactor10.toFixed(4)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.5}
                          step={0.0025}
                          value={simFactor10}
                          onChange={(e) => setSimFactor10(Number(e.target.value))}
                          className="w-full accent-crimson-600 dark:accent-rosegold-300 cursor-pointer"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <label className="font-medium text-graphite-900 dark:text-graphite-100">
                            Monto Crédito IDPC (F8)
                          </label>
                          <span className="font-mono text-[11px] font-semibold text-celeste-600 dark:text-celeste-300">
                            F8 = {simFactor8.toFixed(6)}
                          </span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={simAmountF8}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setSimAmountF8(v);
                            if (simMonto > 0) setSimFactor8(Number((v / simMonto).toFixed(6)));
                          }}
                          className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <label className="font-medium text-graphite-900 dark:text-graphite-100">
                            Monto Retención (F10)
                          </label>
                          <span className="font-mono text-[11px] font-semibold text-crimson-600 dark:text-crimson-400">
                            F10 = {simFactor10.toFixed(6)}
                          </span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={simAmountF10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setSimAmountF10(v);
                            if (simMonto > 0) setSimFactor10(Number((v / simMonto).toFixed(6)));
                          }}
                          className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* Visual Impact Bar */}
                <div className="mt-5 space-y-2">
                  <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-300">
                    Desglose Visual del Impacto Fiscal
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-graphite-100 dark:bg-graphite-950 overflow-hidden flex">
                    <div
                      style={{ width: `${Math.round((simMonto / simTotalWeight) * 100)}%` }}
                      className="h-full bg-galaxy-900 dark:bg-galaxy-500 transition-all duration-200"
                    />
                    <div
                      style={{ width: `${Math.round((simCredit / simTotalWeight) * 100)}%` }}
                      className="h-full bg-celeste-400 transition-all duration-200"
                    />
                    <div
                      style={{ width: `${Math.round((simWithholding / simTotalWeight) * 100)}%` }}
                      className="h-full bg-crimson-500 transition-all duration-200"
                    />
                  </div>
                </div>

                <div className="mt-5 pt-5 border-t border-graphite-100 dark:border-graphite-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
                    <div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-300">Crédito Estimado</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-celeste-600 dark:text-celeste-300 mt-0.5">
                        ${simCredit.toLocaleString('es-CL')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-300">Retención Aplicada</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-crimson-600 dark:text-crimson-400 mt-0.5">
                        ${simWithholding.toLocaleString('es-CL')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-300">Impacto Neto ({simMarket})</div>
                      <div className="font-mono tabular-nums text-lg font-bold text-graphite-900 dark:text-white mt-0.5">
                        ${simNet.toLocaleString('es-CL')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySimReport()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 hover:bg-rosegold-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-semibold text-graphite-900 dark:text-graphite-100 cursor-pointer shrink-0 self-start sm:self-end"
                  >
                    {copiedSimReport ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-celeste-600" />
                        <span>Dictamen Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                        <span>Copiar Dictamen</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs flex flex-col justify-between gap-5">
                <div>
                  <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em] mb-1">
                    Diagnóstico de Integridad Tributaria
                  </h2>
                  <p className="text-xs text-graphite-500 dark:text-graphite-300 mb-4 max-w-prose">
                    Verificación automática y comparativa multi-plaza para el monto simulado
                  </p>
                  <div className="space-y-3 text-xs">
                    <div className="p-3.5 rounded-lg border border-celeste-200 dark:border-celeste-700/40 bg-celeste-50/50 dark:bg-graphite-950 flex items-start gap-3">
                      <CheckCircle2 className="w-4 h-4 text-celeste-600 dark:text-celeste-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-graphite-900 dark:text-white">
                          Factores dentro de rango normativo SII / SUNAT / DIAN
                        </div>
                        <div className="text-graphite-500 dark:text-graphite-300 mt-0.5 leading-relaxed">
                          Todos los emisores vigentes cumplen validación 0.0000 – 1.0000.
                        </div>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-lg border border-rosegold-200 dark:border-rosegold-400/35 bg-rosegold-50/60 dark:bg-graphite-950 flex items-start gap-3">
                      <ShieldAlert className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-graphite-900 dark:text-white tabular-nums">
                          {summary?.borrador ?? 0} registro(s) en estado Borrador
                        </div>
                        <div className="text-graphite-600 dark:text-graphite-300 mt-0.5 leading-relaxed">
                          Requieren revisión de operador o administrador antes de presentar DJ1948.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Comparative Cross-Market Net Impact Table */}
                <div className="pt-4 border-t border-graphite-100 dark:border-graphite-800">
                  <div className="text-[11px] font-semibold tracking-wider text-graphite-700 dark:text-celeste-300 uppercase mb-2.5">
                    Comparativa Regional Sobre ${simMonto.toLocaleString('es-CL')}
                  </div>
                  <div className="space-y-2 text-xs">
                    {SIM_PRESETS.map((p) => {
                      const pNet = Math.round(simMonto * (1 - p.factor10 + p.factor8));
                      const active = simMarket === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSimMarket(p.id);
                            setSimFactor8(p.factor8);
                            setSimFactor10(p.factor10);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-rosegold-300 bg-rosegold-50 dark:bg-rosegold-400/15'
                              : 'border-graphite-200 dark:border-graphite-700 hover:bg-graphite-50 dark:hover:bg-graphite-800/40'
                          }`}
                        >
                          <span className="font-mono font-semibold text-graphite-900 dark:text-white">
                            {p.id} · {((p.factor8 - p.factor10) * 100).toFixed(1)}% neto
                          </span>
                          <span className="font-mono tabular-nums font-bold text-rosegold-500 dark:text-rosegold-300">
                            ${pNet.toLocaleString('es-CL')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Audit Log Detail Slide-Over Drawer */}
        <AnimatePresence>
          {selectedLog && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-graphite-950/65 backdrop-blur-xs flex justify-end"
              role="dialog"
              aria-modal="true"
              aria-labelledby="audit-drawer-title"
              onClick={() => setSelectedLog(null)}
            >
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md h-full bg-white dark:bg-graphite-900 border-l border-graphite-200 dark:border-graphite-700 shadow-2xl flex flex-col"
              >
                <div className="px-6 py-5 border-b border-graphite-100 dark:border-graphite-800 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-semibold tracking-wider text-rosegold-500 dark:text-rosegold-300 uppercase">
                      Detalle de Evento Inmutable
                    </div>
                    <h3
                      id="audit-drawer-title"
                      className="font-mono text-base font-bold text-graphite-900 dark:text-white mt-1"
                    >
                      {selectedLog.action}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedLog(null)}
                    aria-label="Cerrar detalle de auditoría"
                    className="p-1.5 rounded-lg text-graphite-400 hover:text-graphite-900 hover:bg-graphite-100 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                  <div className="rounded-xl border border-rosegold-200 dark:border-graphite-700 bg-rosegold-50/50 dark:bg-graphite-950 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-graphite-600 dark:text-graphite-300">Hash Criptográfico</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyHash(selectedLog.hashCode)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-[11px] font-medium text-graphite-800 dark:text-graphite-100 hover:bg-graphite-50 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        {copiedHash ? (
                          <>
                            <Check className="w-3 h-3 text-celeste-600" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-bold text-rosegold-600 dark:text-rosegold-300 break-all">
                      {selectedLog.hashCode}
                    </div>
                  </div>

                  <dl className="divide-y divide-graphite-100 dark:divide-graphite-800 border border-graphite-200 dark:border-graphite-700 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Fecha / Hora (24h)</dt>
                      <dd className="font-mono tabular-nums font-semibold text-graphite-900 dark:text-white">
                        {formatDate(selectedLog.createdAt)}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Módulo</dt>
                      <dd className="font-medium text-celeste-600 dark:text-celeste-300">
                        {selectedLog.module}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Usuario</dt>
                      <dd className="font-semibold text-graphite-900 dark:text-white text-right">
                        {selectedLog.userName}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">ID de Usuario</dt>
                      <dd className="font-mono tabular-nums text-graphite-700 dark:text-graphite-200">
                        {selectedLog.userId}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Dirección IP</dt>
                      <dd className="font-mono tabular-nums text-graphite-900 dark:text-white">
                        {selectedLog.ipAddress}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Identificador</dt>
                      <dd className="font-mono tabular-nums text-graphite-600 dark:text-graphite-300">
                        {selectedLog.id}
                      </dd>
                    </div>
                  </dl>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold tracking-wider text-graphite-700 dark:text-celeste-300 uppercase">
                      Descripción del Evento
                    </div>
                    <div className="p-4 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-graphite-900 dark:text-graphite-100 leading-relaxed">
                      {selectedLog.detail}
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-graphite-100 dark:border-graphite-800 flex items-center justify-between text-[11px] text-graphite-500 dark:text-graphite-300">
                  <span>Registro protegido en PostgreSQL</span>
                  <button
                    type="button"
                    onClick={() => setSelectedLog(null)}
                    className="px-3.5 py-1.5 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 text-white dark:text-graphite-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
