import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type {
  AuthSession,
  QualificationMarket,
  QualificationStatus,
  TaxQualification,
} from '../types/nuam.ts';

interface QualificationsViewProps {
  items: TaxQualification[];
  loading?: boolean;
  permissions: AuthSession['permissions'];
  searchQuery: string;
  onOpenNew: () => void;
  onEdit: (item: TaxQualification) => void;
  onApprove: (item: TaxQualification) => void;
  onDelete: (item: TaxQualification) => void;
}

export const QualificationsView: React.FC<QualificationsViewProps> = ({
  items,
  loading = false,
  permissions,
  searchQuery,
  onOpenNew,
  onEdit,
  onApprove,
  onDelete,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [marketFilter, setMarketFilter] = useState<'ALL' | QualificationMarket>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QualificationStatus>('ALL');
  const [sortKey, setSortKey] = useState<'emisor' | 'ejercicio' | 'montoBruto'>('montoBruto');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedQual, setSelectedQual] = useState<TaxQualification | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!selectedQual) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedQual(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedQual]);

  const combinedSearch = (localSearch || searchQuery).trim().toLowerCase();

  const toggleSort = (key: 'emisor' | 'ejercicio' | 'montoBruto') => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'emisor' ? 'asc' : 'desc');
    }
  };

  const filtered = useMemo(() => {
    const base = items.filter((item) => {
      if (marketFilter !== 'ALL' && item.mercado !== marketFilter) return false;
      if (statusFilter !== 'ALL' && item.estado !== statusFilter) return false;
      if (combinedSearch) {
        const matches =
          item.emisor.toLowerCase().includes(combinedSearch) ||
          item.rutEmisor.toLowerCase().includes(combinedSearch) ||
          item.tipoRenta.toLowerCase().includes(combinedSearch);
        if (!matches) return false;
      }
      return true;
    });
    return [...base].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'emisor') return a.emisor.localeCompare(b.emisor) * mul;
      if (sortKey === 'ejercicio') return (a.ejercicio - b.ejercicio) * mul;
      return (a.montoBruto - b.montoBruto) * mul;
    });
  }, [items, marketFilter, statusFilter, combinedSearch, sortKey, sortDir]);

  const filteredTotals = useMemo(() => {
    const montoTotal = filtered.reduce((acc, q) => acc + q.montoBruto, 0);
    const vigentesCount = filtered.filter((q) => q.estado === 'VIGENTE').length;
    const borradorCount = filtered.filter((q) => q.estado === 'BORRADOR').length;
    return { montoTotal, vigentesCount, borradorCount };
  }, [filtered]);

  const exportCsv = () => {
    const header =
      'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO';
    const rows = filtered.map((q) =>
      [
        q.emisor,
        q.rutEmisor,
        q.mercado,
        q.ejercicio,
        q.tipoRenta,
        q.montoBruto,
        q.factor8,
        q.factor10,
        q.factor15,
        q.estado,
      ].join(';')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `calificaciones_nuam_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const showSkeleton = loading && items.length === 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold tracking-[0.04em] text-rosegold-600 dark:text-rosegold-300">
            Registro Regional de Emisores
          </div>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-petrol-950 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
            Calificaciones Tributarias
          </h1>
          <p className="text-sm text-slate-600 dark:text-diamond-100/80 mt-1 max-w-prose leading-relaxed">
            Administración de factores de crédito, dividendos y retenciones en Santiago, Lima y Colombia
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {permissions.exportReports && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-900 hover:bg-diamond-50/70 dark:hover:bg-petrol-800 active:scale-[0.98] transition-all text-xs font-semibold text-petrol-800 dark:text-petrol-100 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          )}
          {permissions.createQualification && (
            <button
              type="button"
              onClick={onOpenNew}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 active:scale-[0.98] transition-all text-white dark:text-petrol-950 text-xs font-semibold cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Calificación</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Summary Strip */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 sm:grid-cols-3 border border-diamond-200/80 dark:border-petrol-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-diamond-200/70 dark:divide-petrol-800 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs"
      >
        <div className="px-5 py-3.5 bg-diamond-50/50 dark:bg-petrol-950/40 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-diamond-200/80">Registros en Vista</span>
          <span className="font-mono text-sm font-bold text-petrol-950 dark:text-white tabular-nums">
            {filtered.length}
          </span>
        </div>
        <div className="px-5 py-3.5 bg-rosegold-50/45 dark:bg-petrol-950/50 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-rosegold-200/80">Monto Bruto Filtrado</span>
          <span className="font-mono text-sm font-bold text-rosegold-600 dark:text-rosegold-300 tabular-nums">
            ${filteredTotals.montoTotal.toLocaleString('es-CL')}
          </span>
        </div>
        <div className="px-5 py-3.5 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-diamond-200/80">Vigentes / Borrador</span>
          <span className="font-mono text-sm font-bold text-petrol-950 dark:text-white tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">{filteredTotals.vigentesCount}</span>
            <span className="mx-1.5 text-slate-400">/</span>
            <span className="text-rosegold-600 dark:text-rosegold-300">{filteredTotals.borradorCount}</span>
          </span>
        </div>
      </motion.div>

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-diamond-600 dark:text-diamond-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filtrar por emisor, RUT/RUC/NIT o tipo de renta..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-diamond-200/90 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-rosegold-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-diamond-50 dark:bg-petrol-950 border border-diamond-200/80 dark:border-petrol-800">
            {(['ALL', 'CL', 'PE', 'CO'] as const).map((m) => {
              const active = marketFilter === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMarketFilter(m)}
                  className={`relative px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'text-white dark:text-petrol-950'
                      : 'text-petrol-700 dark:text-diamond-300 hover:text-petrol-950 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="qualMarketFilter"
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-md bg-petrol-800 dark:bg-rosegold-300 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{m === 'ALL' ? 'Todos' : m}</span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-diamond-600 dark:text-diamond-300" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | QualificationStatus)}
              className="h-9 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs text-petrol-900 dark:text-petrol-100"
            >
              <option value="ALL">Todos los estados</option>
              <option value="VIGENTE">Vigente</option>
              <option value="BORRADOR">Borrador</option>
              <option value="PRESENTADO">Presentado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-diamond-50/75 dark:bg-petrol-950/70 border-b border-diamond-200/70 dark:border-petrol-800 text-[11px] font-semibold tracking-wider text-petrol-700 dark:text-diamond-200">
                <th className="py-3 px-5">
                  <button
                    type="button"
                    onClick={() => toggleSort('emisor')}
                    className="inline-flex items-center gap-1 hover:text-rosegold-600 dark:hover:text-rosegold-300 cursor-pointer"
                  >
                    <span>EMISOR</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('ejercicio')}
                    className="inline-flex items-center gap-1 hover:text-rosegold-600 dark:hover:text-rosegold-300 cursor-pointer"
                  >
                    <span>PLAZA / EJERCICIO</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">TIPO DE RENTA</th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('montoBruto')}
                    className="inline-flex items-center gap-1 ml-auto hover:text-rosegold-600 dark:hover:text-rosegold-300 cursor-pointer"
                  >
                    <span>MONTO BRUTO</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">FACTOR 8 / 10</th>
                <th className="py-3 px-4">ESTADO</th>
                <th className="py-3 px-5 text-right">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-diamond-100/70 dark:divide-petrol-800 text-xs">
              {showSkeleton
                ? [0, 1, 2, 3, 4].map((idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="py-4 px-5">
                        <div className="h-3.5 w-36 rounded bg-diamond-100 dark:bg-petrol-800" />
                        <div className="h-2.5 w-24 rounded bg-diamond-50 dark:bg-petrol-800/70 mt-1.5" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-20 rounded bg-diamond-100 dark:bg-petrol-800" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-44 rounded bg-diamond-100/80 dark:bg-petrol-800/70" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-24 rounded bg-diamond-100 dark:bg-petrol-800 ml-auto" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-28 rounded bg-diamond-100/80 dark:bg-petrol-800/70 ml-auto" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-3.5 w-16 rounded bg-diamond-100 dark:bg-petrol-800" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-3.5 w-16 rounded bg-diamond-100/70 dark:bg-petrol-800/70 ml-auto" />
                      </td>
                    </tr>
                  ))
                : filtered.map((q, idx) => (
                    <motion.tr
                      key={q.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(idx * 0.028, 0.24),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      onClick={() => setSelectedQual(q)}
                      className="hover:bg-diamond-50/65 dark:hover:bg-petrol-800/45 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-petrol-950 dark:text-white">{q.emisor}</div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-petrol-200/75 mt-0.5">
                          {q.rutEmisor}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-diamond-700 dark:text-diamond-300 font-mono tabular-nums">
                        {q.mercado} · {q.ejercicio}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-petrol-100/80 max-w-[240px] truncate">
                        {q.tipoRenta}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-petrol-950 dark:text-white whitespace-nowrap">
                        ${q.montoBruto.toLocaleString('es-CL')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-petrol-700 dark:text-diamond-200 whitespace-nowrap">
                        {q.factor8.toFixed(4)} / {q.factor10.toFixed(4)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-mono font-semibold ${
                            q.estado === 'VIGENTE'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : q.estado === 'PRESENTADO'
                                ? 'text-diamond-700 dark:text-diamond-300'
                                : 'text-rosegold-600 dark:text-rosegold-300'
                          }`}
                        >
                          {q.estado}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {permissions.editQualification && q.estado === 'BORRADOR' && (
                            <button
                              type="button"
                              onClick={() => onApprove(q)}
                              title="Aprobar a Vigente"
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-[0.96] transition-all cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {permissions.editQualification && (
                            <button
                              type="button"
                              onClick={() => onEdit(q)}
                              title="Editar"
                              className="p-1.5 rounded-lg text-petrol-600 hover:text-petrol-900 hover:bg-rosegold-50 dark:text-diamond-200 dark:hover:bg-petrol-800 active:scale-[0.96] transition-all cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {permissions.deleteQualification && (
                            <button
                              type="button"
                              onClick={() => onDelete(q)}
                              title="Eliminar"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-[0.96] transition-all cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
              {!showSkeleton && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center">
                    <FileSpreadsheet className="w-8 h-8 text-diamond-300 dark:text-petrol-700 mx-auto mb-2" />
                    <p className="text-xs text-slate-500 dark:text-petrol-200/75">
                      No se encontraron calificaciones para los filtros aplicados.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issuer Tax Factors Breakdown Slide-Over Drawer */}
      <AnimatePresence>
        {selectedQual && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-petrol-950/55 backdrop-blur-xs flex justify-end"
            role="dialog"
            aria-modal="true"
            onClick={() => setSelectedQual(null)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full bg-white dark:bg-petrol-900 border-l border-diamond-200 dark:border-petrol-800 shadow-2xl flex flex-col"
            >
              <div className="px-6 py-5 border-b border-diamond-100 dark:border-petrol-800 flex items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono font-semibold text-rosegold-600 dark:text-rosegold-300 uppercase">
                    {selectedQual.mercado} · Ejercicio {selectedQual.ejercicio}
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-petrol-950 dark:text-white mt-0.5">
                    {selectedQual.emisor}
                  </h3>
                  <div className="font-mono text-xs text-slate-500 dark:text-diamond-200/80 tabular-nums mt-0.5">
                    {selectedQual.rutEmisor}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedQual(null)}
                  aria-label="Cerrar ficha tributaria"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-petrol-950 hover:bg-diamond-50 dark:hover:bg-petrol-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                <div className="rounded-xl border border-petrol-800 bg-gradient-to-br from-petrol-950 to-petrol-900 text-white p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] text-diamond-200/80">Monto Bruto Declarado</div>
                    <div className="font-mono text-xl font-bold tabular-nums mt-1">
                      ${selectedQual.montoBruto.toLocaleString('es-CL')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-rosegold-300">Estado</div>
                    <div className="font-mono font-bold mt-1">{selectedQual.estado}</div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold tracking-wider text-petrol-700 dark:text-diamond-300 uppercase">
                    Desglose de Factores (6 Decimales)
                  </div>
                  {[
                    {
                      label: 'Factor 8 (Crédito IDPC)',
                      val: selectedQual.factor8,
                      amount: Math.round(selectedQual.montoBruto * selectedQual.factor8),
                      tone: 'text-emerald-600 dark:text-emerald-400',
                    },
                    {
                      label: 'Factor 10 (Retención)',
                      val: selectedQual.factor10,
                      amount: Math.round(selectedQual.montoBruto * selectedQual.factor10),
                      tone: 'text-rosegold-600 dark:text-rosegold-300',
                    },
                    {
                      label: 'Factor 15 (Crédito Adic.)',
                      val: selectedQual.factor15,
                      amount: Math.round(selectedQual.montoBruto * selectedQual.factor15),
                      tone: 'text-diamond-700 dark:text-diamond-300',
                    },
                  ].map((f, idx) => (
                    <motion.div
                      key={f.label}
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: 0.06 + idx * 0.045,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="p-3.5 rounded-xl border border-diamond-200/80 dark:border-petrol-800 bg-diamond-50/45 dark:bg-petrol-950/60 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-medium text-petrol-950 dark:text-white">{f.label}</div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-diamond-200/75 mt-0.5">
                          Factor: {f.val.toFixed(6)}
                        </div>
                      </div>
                      <div className={`font-mono tabular-nums text-sm font-bold ${f.tone}`}>
                        ${f.amount.toLocaleString('es-CL')}
                      </div>
                    </motion.div>
                  ))}
                </div>

                <dl className="divide-y divide-diamond-100 dark:divide-petrol-800 border border-diamond-200/70 dark:border-petrol-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-petrol-900">
                    <dt className="text-slate-500 dark:text-petrol-300">Tipo de Renta</dt>
                    <dd className="font-medium text-petrol-950 dark:text-white text-right">
                      {selectedQual.tipoRenta}
                    </dd>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-petrol-900">
                    <dt className="text-slate-500 dark:text-petrol-300">Registrado por</dt>
                    <dd className="font-semibold text-petrol-950 dark:text-white">
                      {selectedQual.createdByName}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="px-6 py-4 border-t border-diamond-100 dark:border-petrol-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `${selectedQual.emisor} (${selectedQual.rutEmisor}) · ${selectedQual.mercado} ${selectedQual.ejercicio} · $${selectedQual.montoBruto.toLocaleString('es-CL')} · F8:${selectedQual.factor8.toFixed(6)} F10:${selectedQual.factor10.toFixed(6)} F15:${selectedQual.factor15.toFixed(6)}`
                      );
                      setCopiedId(true);
                      window.setTimeout(() => setCopiedId(false), 1800);
                    } catch {
                      // Ignore clipboard restrictions
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-diamond-200 dark:border-petrol-700 text-xs font-semibold text-petrol-800 dark:text-petrol-100 hover:bg-diamond-50 cursor-pointer"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId ? 'Copiado' : 'Copiar Ficha'}</span>
                </button>
                <div className="flex items-center gap-2">
                  {permissions.editQualification && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedQual;
                        setSelectedQual(null);
                        onEdit(target);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-petrol-950 text-xs font-semibold cursor-pointer"
                    >
                      Editar Registro
                    </button>
                  )}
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
