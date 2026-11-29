import React, { useState } from 'react';
import {
  Activity,
  Download,
  Printer,
  Radio,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import type {
  AuditLog,
  DashboardSummary,
  Dj1948Batch,
  QualificationMarket,
  TaxQualification,
} from '../types/nuam.ts';

interface RealtimeReportsViewProps {
  summary: DashboardSummary;
  qualifications: TaxQualification[];
  batches: Dj1948Batch[];
  auditLogs: AuditLog[];
  activeUsersCount: number;
  lastSyncedAt: string;
  onTriggerSync: () => void;
}

export const RealtimeReportsView: React.FC<RealtimeReportsViewProps> = ({
  summary,
  qualifications,
  batches,
  auditLogs,
  activeUsersCount,
  lastSyncedAt,
  onTriggerSync,
}) => {
  const [hoveredMarket, setHoveredMarket] = useState<QualificationMarket | null>(null);

  const exportConsolidatedCsv = () => {
    const lines = [
      'SECCION;MERCADO;CALIFICACIONES;MONTO_BRUTO;EJERCICIO;ESTADO',
      ...summary.byMarket.map(
        (m) => `RESUMEN_MERCADO;${m.label};${m.count};${m.montoTotal};2024-2026;ACTIVO`
      ),
      ...qualifications.map(
        (q) =>
          `CALIFICACION;${q.mercado} - ${q.emisor};1;${q.montoBruto};${q.ejercicio};${q.estado}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte_tiempo_real_nuam_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('es-CL', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const totalAmount = summary.totalMontoBruto;

  // Regional Donut Arcs (circumference = 2 * PI * 36 ≈ 226.19)
  const donutC = 226.19;
  const clMonto = summary.byMarket.find((m) => m.market === 'CL')?.montoTotal ?? 0;
  const peMonto = summary.byMarket.find((m) => m.market === 'PE')?.montoTotal ?? 0;
  const coMonto = summary.byMarket.find((m) => m.market === 'CO')?.montoTotal ?? 0;
  const clShare = totalAmount > 0 ? (clMonto / totalAmount) * donutC : 0;
  const peShare = totalAmount > 0 ? (peMonto / totalAmount) * donutC : 0;
  const coShare = Math.max(0, donutC - clShare - peShare);

  const hoveredMarketPct = hoveredMarket
    ? (
        ((summary.byMarket.find((m) => m.market === hoveredMarket)?.montoTotal ?? 0) /
          Math.max(totalAmount, 1)) *
        100
      ).toFixed(0)
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold tracking-[0.04em] text-rosegold-600 dark:text-rosegold-300">
              Difusión Continua SSE & PostgreSQL
            </span>
            <span className="text-slate-400">·</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              <Radio className="w-3.5 h-3.5" />
              <span>Última sincronización {formatTime(lastSyncedAt)}</span>
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-petrol-950 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
            Reportes en Tiempo Real
          </h1>
          <p className="text-sm text-slate-600 dark:text-diamond-100/80 mt-1 max-w-prose leading-relaxed">
            Consolidado ejecutivo de capitales declarados, cargas DJ1948 y bitácora regional
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={onTriggerSync}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-900 hover:bg-diamond-50/70 dark:hover:bg-petrol-800 active:scale-[0.98] transition-all text-xs font-semibold text-petrol-800 dark:text-petrol-100 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={exportConsolidatedCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-900 hover:bg-diamond-50/70 dark:hover:bg-petrol-800 active:scale-[0.98] transition-all text-xs font-semibold text-petrol-800 dark:text-petrol-100 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 active:scale-[0.98] transition-all text-white dark:text-petrol-950 text-xs font-semibold cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ y: -2 }}
          className="nuam-facet-card nuam-card-glow rounded-xl border border-petrol-800 bg-gradient-to-br from-petrol-950 to-petrol-900 text-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-diamond-300">
            <span>VOLUMEN BRUTO CONSOLIDADO</span>
            <TrendingUp className="w-4 h-4 text-rosegold-300" />
          </div>
          <div className="font-mono text-2xl font-bold text-white mt-3 tabular-nums tracking-tight">
            ${totalAmount.toLocaleString('es-CL')}
          </div>
          <div className="text-xs text-diamond-200/75 mt-1">
            Suma total en plazas CL · PE · CO
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ y: -2 }}
          className="nuam-facet-card nuam-card-glow rounded-xl border border-rosegold-200/85 dark:border-rosegold-400/35 bg-rosegold-50/55 dark:bg-petrol-900 p-5 shadow-xs"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-rosegold-600 dark:text-rosegold-300">
            <span>REGISTROS PROCESADOS DJ1948</span>
            <Activity className="w-4 h-4 text-rosegold-600 dark:text-rosegold-300" />
          </div>
          <div className="font-mono text-2xl font-bold text-petrol-950 dark:text-white mt-3 tabular-nums tracking-tight">
            {batches.reduce((sum, b) => sum + b.successCount, 0).toLocaleString('es-CL')}
          </div>
          <div className="text-xs text-slate-600 dark:text-petrol-200/75 mt-1 tabular-nums">
            En {batches.length} lotes ejecutados
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ y: -2 }}
          className="nuam-facet-card nuam-card-glow rounded-xl border border-diamond-200/85 dark:border-petrol-800/80 bg-diamond-50/45 dark:bg-petrol-900 p-5 shadow-xs"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-petrol-700 dark:text-diamond-300">
            <span>CUENTAS ACTIVAS CON JWT / RBAC</span>
            <Users className="w-4 h-4 text-petrol-700 dark:text-diamond-300" />
          </div>
          <div className="font-mono text-2xl font-bold text-petrol-950 dark:text-white mt-3 tabular-nums tracking-tight">
            {activeUsersCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-petrol-200/75 mt-1">
            Gobernadas por Django + Supabase PostgreSQL
          </div>
        </motion.div>
      </div>

      {/* Market Breakdown + Live Event Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-bold text-petrol-950 dark:text-white tracking-[-0.015em] mb-1">
                Participación por Bolsa Regional
              </h2>
              <p className="text-xs text-slate-500 dark:text-petrol-200/75 max-w-prose">
                Peso relativo del capital calificado por jurisdicción tributaria
              </p>
            </div>

            {/* Interactive Regional Share SVG Ring */}
            <div className="relative w-16 h-16 shrink-0 self-start sm:self-auto">
              <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-diamond-100 dark:text-petrol-950"
                />
                <motion.circle
                  cx="48"
                  cy="48"
                  r="36"
                  fill="none"
                  stroke="#0e475c"
                  strokeWidth={hoveredMarket === 'CL' ? '15' : '12'}
                  strokeDashoffset={0}
                  initial={{ strokeDasharray: `0 ${donutC}` }}
                  animate={{
                    strokeDasharray: `${clShare} ${donutC}`,
                    opacity: hoveredMarket && hoveredMarket !== 'CL' ? 0.35 : 1,
                  }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  onMouseEnter={() => setHoveredMarket('CL')}
                  onMouseLeave={() => setHoveredMarket(null)}
                  className="cursor-pointer transition-all"
                />
                <motion.circle
                  cx="48"
                  cy="48"
                  r="36"
                  fill="none"
                  stroke="#d4897f"
                  strokeWidth={hoveredMarket === 'PE' ? '15' : '12'}
                  strokeDashoffset={-clShare}
                  initial={{ strokeDasharray: `0 ${donutC}` }}
                  animate={{
                    strokeDasharray: `${peShare} ${donutC}`,
                    opacity: hoveredMarket && hoveredMarket !== 'PE' ? 0.35 : 1,
                  }}
                  transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  onMouseEnter={() => setHoveredMarket('PE')}
                  onMouseLeave={() => setHoveredMarket(null)}
                  className="cursor-pointer transition-all"
                />
                <motion.circle
                  cx="48"
                  cy="48"
                  r="36"
                  fill="none"
                  stroke="#4b96c0"
                  strokeWidth={hoveredMarket === 'CO' ? '15' : '12'}
                  strokeDashoffset={-(clShare + peShare)}
                  initial={{ strokeDasharray: `0 ${donutC}` }}
                  animate={{
                    strokeDasharray: `${coShare} ${donutC}`,
                    opacity: hoveredMarket && hoveredMarket !== 'CO' ? 0.35 : 1,
                  }}
                  transition={{ duration: 0.55, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  onMouseEnter={() => setHoveredMarket('CO')}
                  onMouseLeave={() => setHoveredMarket(null)}
                  className="cursor-pointer transition-all"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center font-mono text-[10px] font-bold text-petrol-900 dark:text-white pointer-events-none leading-tight">
                <span>{hoveredMarket ?? 'NUAM'}</span>
                {hoveredMarketPct && (
                  <span className="text-[9px] text-rosegold-600 dark:text-rosegold-300 tabular-nums">
                    {hoveredMarketPct}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-diamond-200/70 dark:border-petrol-800 text-[11px] font-semibold text-petrol-700 dark:text-diamond-200">
                  <th className="py-2.5">PLAZA BURSÁTIL</th>
                  <th className="py-2.5 text-right">CALIFICACIONES</th>
                  <th className="py-2.5 text-right">MONTO DECLARADO</th>
                  <th className="py-2.5 text-right">PARTICIPACIÓN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-diamond-100/70 dark:divide-petrol-800">
                {summary.byMarket.map((m) => {
                  const pctNum = totalAmount > 0 ? (m.montoTotal / totalAmount) * 100 : 0;
                  const pct = pctNum.toFixed(1);
                  const isHighlighted = hoveredMarket === m.market;
                  return (
                    <tr
                      key={m.market}
                      onMouseEnter={() => setHoveredMarket(m.market)}
                      onMouseLeave={() => setHoveredMarket(null)}
                      className={`transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'bg-diamond-50/80 dark:bg-petrol-800/55'
                          : 'hover:bg-diamond-50/55 dark:hover:bg-petrol-800/35'
                      }`}
                    >
                      <td className="py-3.5 font-semibold text-petrol-950 dark:text-white">
                        <div>{m.label}</div>
                        <div className="h-1.5 w-28 rounded-full bg-diamond-50 dark:bg-petrol-950 mt-1.5 overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                            style={{
                              width: `${Math.max(Math.round(pctNum), 6)}%`,
                              transformOrigin: 'left',
                            }}
                            className={`h-full rounded-full ${
                              m.market === 'CL'
                                ? 'bg-petrol-700 dark:bg-diamond-300'
                                : m.market === 'PE'
                                  ? 'bg-rosegold-400 dark:bg-rosegold-300'
                                  : 'bg-diamond-500 dark:bg-peach-300'
                            }`}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 text-right font-mono tabular-nums text-petrol-700 dark:text-diamond-200">
                        {m.count}
                      </td>
                      <td className="py-3.5 text-right font-mono tabular-nums text-petrol-950 dark:text-white">
                        ${m.montoTotal.toLocaleString('es-CL')}
                      </td>
                      <td className="py-3.5 text-right font-mono tabular-nums font-semibold text-rosegold-600 dark:text-rosegold-300">
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 p-6 shadow-xs">
          <h2 className="font-display text-base font-bold text-petrol-950 dark:text-white tracking-[-0.015em] mb-1">
            Bitácora en Vivo (PostgreSQL)
          </h2>
          <p className="text-xs text-slate-500 dark:text-petrol-200/75 mb-4 max-w-prose">
            Últimos eventos sincronizados automáticamente
          </p>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {auditLogs.slice(0, 8).map((ev, idx) => (
              <motion.div
                key={ev.id}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(idx * 0.035, 0.25),
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="pb-3 border-b border-diamond-100/80 dark:border-petrol-800 last:border-b-0 last:pb-0 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-petrol-950 dark:text-white">
                    {ev.action}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-rosegold-600 dark:text-rosegold-300">
                    {formatTime(ev.createdAt)}
                  </span>
                </div>
                <div className="text-slate-600 dark:text-petrol-100/80 mt-0.5">{ev.detail}</div>
                <div className="text-[11px] font-mono tabular-nums text-diamond-700 dark:text-diamond-300 mt-0.5">
                  {ev.userName} · {ev.hashCode}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      </div>
    </MotionConfig>
  );
};
