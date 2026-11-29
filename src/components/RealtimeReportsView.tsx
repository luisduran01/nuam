import React, { useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  Download,
  FileJson2,
  Printer,
  Radio,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { nuamApi } from '../lib/api.ts';
import type {
  AuditLog,
  CurrencyCode,
  DashboardSummary,
  Dj1948Batch,
  FxConversionResult,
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
  const [fxFrom, setFxFrom] = useState<CurrencyCode>('CLP');
  const [fxTo, setFxTo] = useState<CurrencyCode>('USD');
  const [fxAmount, setFxAmount] = useState<number>(summary.totalMontoBruto || 0);
  const [fxConverting, setFxConverting] = useState(false);
  const [fxResult, setFxResult] = useState<FxConversionResult | null>(null);
  const [fxError, setFxError] = useState<string | null>(null);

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

  const exportConsolidatedJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      lastSyncedAt,
      summary,
      qualificationsCount: qualifications.length,
      batchesCount: batches.length,
      qualifications,
      batches,
      recentAudit: auditLogs.slice(0, 20),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `consolidado_nuam_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleConvertFx = async () => {
    setFxConverting(true);
    setFxError(null);
    try {
      const amountToConvert = fxAmount > 0 ? fxAmount : summary.totalMontoBruto;
      const result = await nuamApi.convertFx({
        amount: amountToConvert,
        from: fxFrom,
        to: fxTo,
      });
      setFxResult(result);
    } catch (err) {
      setFxError(err instanceof Error ? err.message : 'Error al consultar tipo de cambio.');
    } finally {
      setFxConverting(false);
    }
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
              <span className="text-xs font-semibold tracking-[0.04em] text-rosegold-500 dark:text-rosegold-300">
                Difusión Continua SSE & PostgreSQL
              </span>
              <span className="text-graphite-400">·</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-celeste-600 dark:text-celeste-300">
                <Radio className="w-3.5 h-3.5" />
                <span>Última sincronización {formatTime(lastSyncedAt)}</span>
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-graphite-900 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
              Reportes en Tiempo Real
            </h1>
            <p className="text-sm text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose leading-relaxed">
              Consolidado ejecutivo de capitales declarados, conversión multi-moneda FX y bitácora regional
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={onTriggerSync}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-semibold text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={exportConsolidatedCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-semibold text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
              <span>Exportar CSV</span>
            </button>
            <button
              type="button"
              onClick={exportConsolidatedJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-semibold text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <FileJson2 className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
              <span>Exportar JSON</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 active:scale-[0.98] transition-all text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer whitespace-nowrap shadow-xs"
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
            className="nuam-facet-card nuam-card-glow rounded-xl border border-galaxy-700 bg-gradient-to-br from-graphite-950 via-galaxy-900 to-galaxy-800 text-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-celeste-300">
              <span>VOLUMEN BRUTO CONSOLIDADO</span>
              <TrendingUp className="w-4 h-4 text-rosegold-300" />
            </div>
            <div className="font-mono text-2xl font-bold text-white mt-3 tabular-nums tracking-tight">
              ${totalAmount.toLocaleString('es-CL')}
            </div>
            <div className="text-xs text-graphite-200 mt-1">
              Suma total en plazas CL · PE · CO
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -2 }}
            className="nuam-facet-card nuam-card-glow rounded-xl border border-rosegold-200 dark:border-rosegold-400/35 bg-rosegold-50/70 dark:bg-graphite-900 p-5 shadow-xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-rosegold-600 dark:text-rosegold-300">
              <span>REGISTROS PROCESADOS DJ1948</span>
              <Activity className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300" />
            </div>
            <div className="font-mono text-2xl font-bold text-graphite-900 dark:text-white mt-3 tabular-nums tracking-tight">
              {batches.reduce((sum, b) => sum + b.successCount, 0).toLocaleString('es-CL')}
            </div>
            <div className="text-xs text-graphite-600 dark:text-graphite-300 mt-1 tabular-nums">
              En {batches.length} lotes ejecutados
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -2 }}
            className="nuam-facet-card nuam-card-glow rounded-xl border border-celeste-200 dark:border-graphite-700 bg-celeste-50/50 dark:bg-graphite-900 p-5 shadow-xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-celeste-700 dark:text-celeste-300">
              <span>CUENTAS ACTIVAS CON JWT / RBAC</span>
              <Users className="w-4 h-4 text-celeste-600 dark:text-celeste-300" />
            </div>
            <div className="font-mono text-2xl font-bold text-graphite-900 dark:text-white mt-3 tabular-nums tracking-tight">
              {activeUsersCount}
            </div>
            <div className="text-xs text-graphite-500 dark:text-graphite-300 mt-1">
              Gobernadas por Django + Supabase PostgreSQL
            </div>
          </motion.div>
        </div>

        {/* Live Multi-Currency FX Normalizer Widget */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-5 shadow-xs no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-celeste-600 dark:text-celeste-300">
                <ArrowRightLeft className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                <span>Normalizador Multi-Moneda FX (CLP · PEN · COP · USD)</span>
              </div>
              <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1">
                Convierte en vivo el monto bruto consolidado o cualquier partida regional vía `/api/fx/convert`.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <input
                type="number"
                min={0}
                value={fxAmount}
                onChange={(e) => setFxAmount(Number(e.target.value) || 0)}
                aria-label="Monto a convertir"
                className="h-9 w-40 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 font-mono tabular-nums text-graphite-900 dark:text-white"
              />
              <select
                value={fxFrom}
                onChange={(e) => setFxFrom(e.target.value as CurrencyCode)}
                aria-label="Moneda de origen"
                className="h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 font-mono text-graphite-900 dark:text-white"
              >
                <option value="CLP">CLP</option>
                <option value="PEN">PEN</option>
                <option value="COP">COP</option>
                <option value="USD">USD</option>
              </select>
              <span className="font-mono text-graphite-400">→</span>
              <select
                value={fxTo}
                onChange={(e) => setFxTo(e.target.value as CurrencyCode)}
                aria-label="Moneda destino"
                className="h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 font-mono text-graphite-900 dark:text-white"
              >
                <option value="USD">USD</option>
                <option value="CLP">CLP</option>
                <option value="PEN">PEN</option>
                <option value="COP">COP</option>
              </select>
              <button
                type="button"
                disabled={fxConverting}
                onClick={() => void handleConvertFx()}
                className="h-9 px-4 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 font-semibold cursor-pointer whitespace-nowrap transition-colors"
              >
                {fxConverting ? 'Convirtiendo...' : 'Convertir Monto Consolidado'}
              </button>
            </div>
          </div>

          {fxError && (
            <div className="mt-3 text-xs text-crimson-600 dark:text-crimson-400 font-medium">
              {fxError}
            </div>
          )}

          {fxResult && (
            <div className="mt-4 pt-3 border-t border-graphite-100 dark:border-graphite-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-graphite-50 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800">
                <div className="text-[11px] text-graphite-500 dark:text-graphite-400">Resultado ({fxResult.to})</div>
                <div className="font-mono text-base font-bold text-galaxy-900 dark:text-celeste-300 tabular-nums mt-0.5">
                  {fxResult.converted.toLocaleString('es-CL', { maximumFractionDigits: 2 })} {fxResult.to}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-graphite-50 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800">
                <div className="text-[11px] text-graphite-500 dark:text-graphite-400">Tasa Aplicada</div>
                <div className="font-mono text-base font-bold text-rosegold-500 dark:text-rosegold-300 tabular-nums mt-0.5">
                  1 {fxResult.from} = {fxResult.rateUsed.toFixed(6)} {fxResult.to}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-graphite-50 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800">
                <div className="text-[11px] text-graphite-500 dark:text-graphite-400">Referencia USD</div>
                <div className="font-mono text-base font-bold text-graphite-900 dark:text-white tabular-nums mt-0.5">
                  US$ {fxResult.usdEquivalent.toLocaleString('es-CL', { maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Market Breakdown + Live Event Stream */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em] mb-1">
                  Participación por Bolsa Regional
                </h2>
                <p className="text-xs text-graphite-500 dark:text-graphite-300 max-w-prose">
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
                    className="text-graphite-100 dark:text-graphite-800"
                  />
                  <motion.circle
                    cx="48"
                    cy="48"
                    r="36"
                    fill="none"
                    stroke="#0B184B"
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
                    stroke="#D4897F"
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
                    stroke="#38BDF8"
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
                <div className="absolute inset-0 flex flex-col items-center justify-center font-mono text-[10px] font-bold text-graphite-900 dark:text-white pointer-events-none leading-tight">
                  <span>{hoveredMarket ?? 'NUAM'}</span>
                  {hoveredMarketPct && (
                    <span className="text-[9px] text-rosegold-500 dark:text-rosegold-300 tabular-nums">
                      {hoveredMarketPct}%
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-graphite-200 dark:border-graphite-700 text-[11px] font-semibold text-graphite-700 dark:text-graphite-200">
                    <th className="py-2.5">PLAZA BURSÁTIL</th>
                    <th className="py-2.5 text-right">CALIFICACIONES</th>
                    <th className="py-2.5 text-right">MONTO DECLARADO</th>
                    <th className="py-2.5 text-right">PARTICIPACIÓN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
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
                            ? 'bg-graphite-50 dark:bg-graphite-800/60'
                            : 'hover:bg-graphite-50 dark:hover:bg-graphite-800/35'
                        }`}
                      >
                        <td className="py-3.5 font-semibold text-graphite-900 dark:text-white">
                          <div>{m.label}</div>
                          <div className="h-1.5 w-28 rounded-full bg-graphite-100 dark:bg-graphite-800 mt-1.5 overflow-hidden">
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
                                  ? 'bg-galaxy-900 dark:bg-celeste-400'
                                  : m.market === 'PE'
                                    ? 'bg-rosegold-400 dark:bg-rosegold-300'
                                    : 'bg-celeste-500 dark:bg-crimson-400'
                              }`}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 text-right font-mono tabular-nums text-graphite-700 dark:text-graphite-200">
                          {m.count}
                        </td>
                        <td className="py-3.5 text-right font-mono tabular-nums text-graphite-900 dark:text-white">
                          ${m.montoTotal.toLocaleString('es-CL')}
                        </td>
                        <td className="py-3.5 text-right font-mono tabular-nums font-semibold text-rosegold-500 dark:text-rosegold-300">
                          {pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs">
            <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em] mb-1">
              Bitácora en Vivo (PostgreSQL)
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-300 mb-4 max-w-prose">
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
                  className="pb-3 border-b border-graphite-100 dark:border-graphite-800 last:border-b-0 last:pb-0 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-graphite-900 dark:text-white">
                      {ev.action}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-rosegold-500 dark:text-rosegold-300">
                      {formatTime(ev.createdAt)}
                    </span>
                  </div>
                  <div className="text-graphite-600 dark:text-graphite-200 mt-0.5">{ev.detail}</div>
                  <div className="text-[11px] font-mono tabular-nums text-celeste-600 dark:text-celeste-300 mt-0.5">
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
