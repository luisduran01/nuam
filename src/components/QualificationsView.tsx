import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  CopyPlus,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  History,
  Layers,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { nuamApi } from '../lib/api.ts';
import type {
  AuthSession,
  QualificationMarket,
  QualificationRevision,
  QualificationStatus,
  TaxQualification,
} from '../types/nuam.ts';

interface QualificationsViewProps {
  session: AuthSession;
  onRefreshed: (session: AuthSession) => void;
  items: TaxQualification[];
  loading?: boolean;
  permissions: AuthSession['permissions'];
  searchQuery: string;
  onOpenNew: () => void;
  onEdit: (item: TaxQualification) => void;
  onApprove: (item: TaxQualification) => void;
  onDelete: (item: TaxQualification) => void;
  onDuplicate: (item: TaxQualification) => Promise<void>;
  onBulkComplete: () => void;
}

export const QualificationsView: React.FC<QualificationsViewProps> = ({
  session,
  onRefreshed,
  items,
  loading = false,
  permissions,
  searchQuery,
  onOpenNew,
  onEdit,
  onApprove,
  onDelete,
  onDuplicate,
  onBulkComplete,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [marketFilter, setMarketFilter] = useState<'ALL' | QualificationMarket>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QualificationStatus>('ALL');
  const [yearFilter, setYearFilter] = useState<'ALL' | number>('ALL');
  const [minAmountFilter, setMinAmountFilter] = useState<string>('');
  const [sortKey, setSortKey] = useState<'emisor' | 'ejercicio' | 'montoBruto'>('montoBruto');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedQual, setSelectedQual] = useState<TaxQualification | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Multi-select & bulk actions state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkWorking, setBulkWorking] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // Revision history state inside slide-over drawer
  const [revisions, setRevisions] = useState<QualificationRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);

  useEffect(() => {
    if (!selectedQual) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedQual(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedQual]);

  useEffect(() => {
    if (!selectedQual) {
      setRevisions([]);
      return;
    }
    let cancelled = false;
    setLoadingRevisions(true);
    nuamApi
      .getQualificationHistory(session, selectedQual.id, onRefreshed)
      .then((list) => {
        if (!cancelled) setRevisions(list);
      })
      .catch(() => {
        if (!cancelled) setRevisions([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRevisions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedQual, session, onRefreshed]);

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
    const minAmount = Number(minAmountFilter) || 0;
    const base = items.filter((item) => {
      if (marketFilter !== 'ALL' && item.mercado !== marketFilter) return false;
      if (statusFilter !== 'ALL' && item.estado !== statusFilter) return false;
      if (yearFilter !== 'ALL' && item.ejercicio !== yearFilter) return false;
      if (minAmount > 0 && item.montoBruto < minAmount) return false;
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
  }, [items, marketFilter, statusFilter, yearFilter, minAmountFilter, combinedSearch, sortKey, sortDir]);

  const filteredTotals = useMemo(() => {
    const montoTotal = filtered.reduce((acc, q) => acc + q.montoBruto, 0);
    const vigentesCount = filtered.filter((q) => q.estado === 'VIGENTE').length;
    const borradorCount = filtered.filter((q) => q.estado === 'BORRADOR').length;
    return { montoTotal, vigentesCount, borradorCount };
  }, [filtered]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((q) => selectedIds.includes(q.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((q) => q.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filtered.map((q) => q.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const exportCsvRows = (targetItems: TaxQualification[], prefix: string) => {
    const header =
      'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO';
    const rows = targetItems.map((q) =>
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
    link.download = `${prefix}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkAction = async (action: 'APPROVE' | 'PRESENT') => {
    if (selectedIds.length === 0 || bulkWorking) return;
    setBulkWorking(true);
    setBulkMessage(null);
    try {
      const res = await nuamApi.bulkActionQualifications(
        session,
        { ids: selectedIds, action },
        onRefreshed
      );
      setBulkMessage({
        type: 'ok',
        text: `${res.updatedCount} registro(s) actualizados a ${res.estado}.`,
      });
      setSelectedIds([]);
      onBulkComplete();
    } catch (err) {
      setBulkMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error ejecutando acción masiva.',
      });
    } finally {
      setBulkWorking(false);
    }
  };

  const handleDuplicateClick = async (q: TaxQualification) => {
    if (duplicatingId) return;
    setDuplicatingId(q.id);
    setBulkMessage(null);
    try {
      await onDuplicate(q);
      setBulkMessage({
        type: 'ok',
        text: `Registro duplicado como borrador a partir de ${q.emisor}.`,
      });
    } catch (err) {
      setBulkMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'No fue posible duplicar el registro.',
      });
    } finally {
      setDuplicatingId(null);
    }
  };

  const formatRevisionTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const showSkeleton = loading && items.length === 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="text-xs font-semibold tracking-[0.04em] text-rosegold-500 dark:text-rosegold-300">
              Registro Regional de Emisores
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-graphite-900 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
              Calificaciones Tributarias
            </h1>
            <p className="text-sm text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose leading-relaxed">
              Administración de factores de crédito, dividendos y retenciones en Santiago, Lima y Colombia
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {permissions.exportReports && (
              <button
                type="button"
                onClick={() => exportCsvRows(filtered, 'calificaciones_nuam')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-semibold text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
                <span>Exportar CSV</span>
              </button>
            )}
            {permissions.createQualification && (
              <button
                type="button"
                onClick={onOpenNew}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 active:scale-[0.98] transition-all text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer whitespace-nowrap shadow-xs"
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
          className="grid grid-cols-1 sm:grid-cols-3 border border-graphite-200 dark:border-graphite-700 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-graphite-200 dark:divide-graphite-700 bg-white dark:bg-graphite-900 overflow-hidden shadow-xs"
        >
          <div className="px-5 py-3.5 bg-celeste-50/50 dark:bg-galaxy-950/60 flex items-center justify-between gap-2">
            <span className="text-xs text-graphite-600 dark:text-graphite-300">Registros en Vista</span>
            <span className="font-mono text-sm font-bold text-galaxy-900 dark:text-celeste-300 tabular-nums">
              {filtered.length}
            </span>
          </div>
          <div className="px-5 py-3.5 bg-rosegold-50/60 dark:bg-graphite-900 flex items-center justify-between gap-2">
            <span className="text-xs text-graphite-600 dark:text-rosegold-200">Monto Bruto Filtrado</span>
            <span className="font-mono text-sm font-bold text-rosegold-600 dark:text-rosegold-300 tabular-nums">
              ${filteredTotals.montoTotal.toLocaleString('es-CL')}
            </span>
          </div>
          <div className="px-5 py-3.5 flex items-center justify-between gap-2">
            <span className="text-xs text-graphite-600 dark:text-graphite-300">Vigentes / Borrador</span>
            <span className="font-mono text-sm font-bold text-graphite-900 dark:text-white tabular-nums">
              <span className="text-celeste-600 dark:text-celeste-300">{filteredTotals.vigentesCount}</span>
              <span className="mx-1.5 text-graphite-400">/</span>
              <span className="text-rosegold-600 dark:text-rosegold-300">{filteredTotals.borradorCount}</span>
            </span>
          </div>
        </motion.div>

        {/* Filters Toolbar */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-celeste-600 dark:text-celeste-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filtrar por emisor, RUT/RUC/NIT o tipo de renta..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-celeste-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-graphite-50 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-700">
              {(['ALL', 'CL', 'PE', 'CO'] as const).map((m) => {
                const active = marketFilter === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMarketFilter(m)}
                    className={`relative px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'text-white dark:text-graphite-950'
                        : 'text-graphite-700 dark:text-graphite-300 hover:text-graphite-950 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="qualMarketFilter"
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-md bg-galaxy-900 dark:bg-rosegold-300 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{m === 'ALL' ? 'Todos' : m}</span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | QualificationStatus)}
                className="h-9 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-graphite-100"
              >
                <option value="ALL">Todos los estados</option>
                <option value="VIGENTE">Vigente</option>
                <option value="BORRADOR">Borrador</option>
                <option value="PRESENTADO">Presentado</option>
              </select>
              <select
                value={yearFilter}
                onChange={(e) =>
                  setYearFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                }
                aria-label="Filtrar por ejercicio"
                className="h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono text-graphite-900 dark:text-graphite-100"
              >
                <option value="ALL">Todos los años</option>
                <option value={2026}>2026</option>
                <option value={2025}>2025</option>
                <option value={2024}>2024</option>
                <option value={2023}>2023</option>
              </select>
              <input
                type="number"
                min={0}
                value={minAmountFilter}
                onChange={(e) => setMinAmountFilter(e.target.value)}
                placeholder="Monto mín."
                aria-label="Monto mínimo"
                className="w-28 h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Bulk Actions Toolbar & Status Feedback */}
        <AnimatePresence>
          {(selectedIds.length > 0 || bulkMessage) && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="rounded-xl border border-galaxy-700 dark:border-rosegold-300/40 bg-galaxy-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {selectedIds.length > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-mono font-bold text-rosegold-300 tabular-nums">
                      <Layers className="w-4 h-4 text-celeste-300" />
                      <span>{selectedIds.length} seleccionado(s)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-graphite-200 hover:text-white underline cursor-pointer"
                    >
                      Limpiar selección
                    </button>
                  </>
                ) : (
                  <span
                    className={
                      bulkMessage?.type === 'err' ? 'text-crimson-300 font-semibold' : 'text-celeste-200 font-semibold'
                    }
                  >
                    {bulkMessage?.text}
                  </span>
                )}
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {permissions.editQualification && (
                    <button
                      type="button"
                      disabled={bulkWorking}
                      onClick={() => void handleBulkAction('APPROVE')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-celeste-400 hover:bg-celeste-300 text-graphite-950 text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Aprobar a Vigente</span>
                    </button>
                  )}
                  {permissions.presentDj1948 && (
                    <button
                      type="button"
                      disabled={bulkWorking}
                      onClick={() => void handleBulkAction('PRESENT')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rosegold-300 hover:bg-rosegold-200 text-graphite-950 text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Marcar Presentado</span>
                    </button>
                  )}
                  {permissions.exportReports && (
                    <button
                      type="button"
                      onClick={() => {
                        const subset = items.filter((q) => selectedIds.includes(q.id));
                        exportCsvRows(subset, 'seleccion_nuam');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-celeste-300/40 bg-galaxy-950/60 hover:bg-galaxy-800 text-celeste-200 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Exportar Selección CSV</span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Data Table */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-graphite-50 dark:bg-graphite-950 border-b border-graphite-200 dark:border-graphite-700 text-[11px] font-semibold tracking-wider text-graphite-700 dark:text-graphite-200">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todas las calificaciones visibles"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-graphite-300 accent-galaxy-800 dark:accent-rosegold-300 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('emisor')}
                      className="inline-flex items-center gap-1 hover:text-rosegold-500 dark:hover:text-rosegold-300 cursor-pointer"
                    >
                      <span>EMISOR</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('ejercicio')}
                      className="inline-flex items-center gap-1 hover:text-rosegold-500 dark:hover:text-rosegold-300 cursor-pointer"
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
                      className="inline-flex items-center gap-1 ml-auto hover:text-rosegold-500 dark:hover:text-rosegold-300 cursor-pointer"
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
              <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800 text-xs">
                {showSkeleton
                  ? [0, 1, 2, 3, 4].map((idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="py-4 pl-4 pr-2">
                          <div className="h-4 w-4 rounded bg-graphite-100 dark:bg-graphite-800" />
                        </td>
                        <td className="py-4 px-4">
                          <div className="h-3.5 w-36 rounded bg-graphite-100 dark:bg-graphite-800" />
                          <div className="h-2.5 w-24 rounded bg-graphite-50 dark:bg-graphite-800/70 mt-1.5" />
                        </td>
                        <td className="py-4 px-4">
                          <div className="h-3.5 w-20 rounded bg-graphite-100 dark:bg-graphite-800" />
                        </td>
                        <td className="py-4 px-4">
                          <div className="h-3.5 w-44 rounded bg-graphite-100 dark:bg-graphite-800" />
                        </td>
                        <td className="py-4 px-4">
                          <div className="h-3.5 w-24 rounded bg-graphite-100 dark:bg-graphite-800 ml-auto" />
                        </td>
                        <td className="py-4 px-4">
                          <div className="h-3.5 w-28 rounded bg-graphite-100 dark:bg-graphite-800 ml-auto" />
                        </td>
                        <td className="py-4 px-4">
                          <div className="h-3.5 w-16 rounded bg-graphite-100 dark:bg-graphite-800" />
                        </td>
                        <td className="py-4 px-5">
                          <div className="h-3.5 w-16 rounded bg-graphite-100 dark:bg-graphite-800 ml-auto" />
                        </td>
                      </tr>
                    ))
                  : filtered.map((q, idx) => {
                      const isChecked = selectedIds.includes(q.id);
                      return (
                        <motion.tr
                          key={q.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.22,
                            delay: Math.min(idx * 0.024, 0.22),
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          onClick={() => setSelectedQual(q)}
                          className={`transition-colors cursor-pointer ${
                            isChecked
                              ? 'bg-celeste-50/70 dark:bg-galaxy-900/40'
                              : 'hover:bg-graphite-50 dark:hover:bg-graphite-800/50'
                          }`}
                        >
                          <td
                            className="py-3.5 pl-4 pr-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${q.emisor}`}
                              checked={isChecked}
                              onChange={() => toggleSelectOne(q.id)}
                              className="rounded border-graphite-300 accent-galaxy-800 dark:accent-rosegold-300 cursor-pointer"
                            />
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-graphite-900 dark:text-white">{q.emisor}</div>
                            <div className="text-[11px] font-mono tabular-nums text-graphite-500 dark:text-graphite-300 mt-0.5">
                              {q.rutEmisor}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-galaxy-800 dark:text-celeste-300 font-mono tabular-nums font-medium">
                            {q.mercado} · {q.ejercicio}
                          </td>
                          <td className="py-3.5 px-4 text-graphite-600 dark:text-graphite-200 max-w-[230px] truncate">
                            {q.tipoRenta}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-graphite-900 dark:text-white whitespace-nowrap">
                            ${q.montoBruto.toLocaleString('es-CL')}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-graphite-700 dark:text-graphite-200 whitespace-nowrap">
                            {q.factor8.toFixed(4)} / {q.factor10.toFixed(4)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`font-mono font-semibold ${
                                q.estado === 'VIGENTE'
                                  ? 'text-celeste-600 dark:text-celeste-300'
                                  : q.estado === 'PRESENTADO'
                                    ? 'text-galaxy-700 dark:text-galaxy-300'
                                    : 'text-rosegold-500 dark:text-rosegold-300'
                              }`}
                            >
                              {q.estado}
                            </span>
                          </td>
                          <td
                            className="py-3.5 px-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              {permissions.editQualification && q.estado === 'BORRADOR' && (
                                <button
                                  type="button"
                                  onClick={() => onApprove(q)}
                                  title="Aprobar a Vigente"
                                  className="p-1.5 rounded-lg text-celeste-600 hover:bg-celeste-50 dark:text-celeste-300 dark:hover:bg-celeste-950/40 active:scale-[0.96] transition-all cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}
                              {permissions.createQualification && (
                                <button
                                  type="button"
                                  disabled={duplicatingId === q.id}
                                  onClick={() => void handleDuplicateClick(q)}
                                  title="Duplicar como borrador"
                                  className="p-1.5 rounded-lg text-rosegold-600 hover:bg-rosegold-50 dark:text-rosegold-300 dark:hover:bg-rosegold-950/30 active:scale-[0.96] transition-all cursor-pointer disabled:opacity-50"
                                >
                                  <CopyPlus className="w-4 h-4" />
                                </button>
                              )}
                              {permissions.editQualification && (
                                <button
                                  type="button"
                                  onClick={() => onEdit(q)}
                                  title="Editar"
                                  className="p-1.5 rounded-lg text-galaxy-700 hover:bg-galaxy-50 dark:text-celeste-200 dark:hover:bg-graphite-800 active:scale-[0.96] transition-all cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                              {permissions.deleteQualification && (
                                <button
                                  type="button"
                                  onClick={() => onDelete(q)}
                                  title="Eliminar"
                                  className="p-1.5 rounded-lg text-graphite-400 hover:text-crimson-600 hover:bg-crimson-50 dark:hover:text-crimson-400 dark:hover:bg-crimson-950/40 active:scale-[0.96] transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                {!showSkeleton && filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center">
                      <FileSpreadsheet className="w-8 h-8 text-celeste-400 dark:text-graphite-600 mx-auto mb-2" />
                      <p className="text-xs text-graphite-500 dark:text-graphite-300">
                        No se encontraron calificaciones para los filtros aplicados.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Issuer Tax Factors Breakdown & Revision Timeline Slide-Over Drawer */}
        <AnimatePresence>
          {selectedQual && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-graphite-950/65 backdrop-blur-xs flex justify-end"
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
                className="w-full max-w-md h-full bg-white dark:bg-graphite-900 border-l border-graphite-200 dark:border-graphite-700 shadow-2xl flex flex-col"
              >
                <div className="px-6 py-5 border-b border-graphite-100 dark:border-graphite-800 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-mono font-semibold text-rosegold-500 dark:text-rosegold-300 uppercase">
                      {selectedQual.mercado} · Ejercicio {selectedQual.ejercicio}
                    </div>
                    <h3 className="font-display text-lg font-extrabold text-graphite-900 dark:text-white mt-0.5">
                      {selectedQual.emisor}
                    </h3>
                    <div className="font-mono text-xs text-graphite-500 dark:text-graphite-300 tabular-nums mt-0.5">
                      {selectedQual.rutEmisor}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedQual(null)}
                    aria-label="Cerrar ficha tributaria"
                    className="p-1.5 rounded-lg text-graphite-400 hover:text-graphite-900 hover:bg-graphite-100 dark:hover:bg-graphite-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                  <div className="rounded-xl border border-galaxy-700 bg-gradient-to-br from-graphite-950 via-galaxy-900 to-galaxy-800 text-white p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] text-celeste-200">Monto Bruto Declarado</div>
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
                    <div className="text-[11px] font-semibold tracking-wider text-graphite-700 dark:text-celeste-300 uppercase">
                      Desglose de Factores (6 Decimales)
                    </div>
                    {[
                      {
                        label: 'Factor 8 (Crédito IDPC)',
                        val: selectedQual.factor8,
                        amount: Math.round(selectedQual.montoBruto * selectedQual.factor8),
                        tone: 'text-celeste-600 dark:text-celeste-300',
                      },
                      {
                        label: 'Factor 10 (Retención)',
                        val: selectedQual.factor10,
                        amount: Math.round(selectedQual.montoBruto * selectedQual.factor10),
                        tone: 'text-rosegold-500 dark:text-rosegold-300',
                      },
                      {
                        label: 'Factor 15 (Crédito Adic.)',
                        val: selectedQual.factor15,
                        amount: Math.round(selectedQual.montoBruto * selectedQual.factor15),
                        tone: 'text-crimson-600 dark:text-crimson-400',
                      },
                    ].map((f, idx) => (
                      <motion.div
                        key={f.label}
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.2,
                          delay: 0.05 + idx * 0.04,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="p-3.5 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-medium text-graphite-900 dark:text-white">{f.label}</div>
                          <div className="font-mono tabular-nums text-[11px] text-graphite-500 dark:text-graphite-300 mt-0.5">
                            Factor: {f.val.toFixed(6)}
                          </div>
                        </div>
                        <div className={`font-mono tabular-nums text-sm font-bold ${f.tone}`}>
                          ${f.amount.toLocaleString('es-CL')}
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  <dl className="divide-y divide-graphite-100 dark:divide-graphite-800 border border-graphite-200 dark:border-graphite-700 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Tipo de Renta</dt>
                      <dd className="font-medium text-graphite-900 dark:text-white text-right">
                        {selectedQual.tipoRenta}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white dark:bg-graphite-900">
                      <dt className="text-graphite-500 dark:text-graphite-300">Registrado por</dt>
                      <dd className="font-semibold text-graphite-900 dark:text-white">
                        {selectedQual.createdByName}
                      </dd>
                    </div>
                  </dl>

                  {/* Field-Level Revision History Timeline */}
                  <div className="space-y-2.5 pt-2">
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-galaxy-800 dark:text-celeste-300 uppercase">
                        <History className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                        <span>Historial de Versiones</span>
                      </div>
                      <span className="font-mono text-[11px] text-graphite-400 tabular-nums">
                        {revisions.length} evento(s)
                      </span>
                    </div>

                    {loadingRevisions ? (
                      <div className="p-3 rounded-xl border border-graphite-200 dark:border-graphite-700 text-graphite-500 font-mono text-[11px]">
                        Cargando historial de cambios...
                      </div>
                    ) : revisions.length === 0 ? (
                      <div className="p-3 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-graphite-500 dark:text-graphite-400 text-[11px]">
                        Sin modificaciones registradas después de la creación inicial.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {revisions.map((rev) => (
                          <div
                            key={rev.id}
                            className="p-3.5 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-graphite-900 dark:text-white">
                                {rev.changedBy}
                              </span>
                              <span className="font-mono text-[10px] tabular-nums text-rosegold-500 dark:text-rosegold-300">
                                {formatRevisionTime(rev.changedAt)}
                              </span>
                            </div>
                            <div className="text-graphite-600 dark:text-graphite-300">{rev.summary}</div>
                            {rev.changes.length > 0 && (
                              <div className="space-y-1 pt-1 border-t border-graphite-200 dark:border-graphite-800">
                                {rev.changes.map((c, cIdx) => (
                                  <div
                                    key={`${rev.id}-${c.field}-${cIdx}`}
                                    className="font-mono text-[11px] flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <span className="text-graphite-500 dark:text-graphite-400">
                                      {c.field}
                                    </span>
                                    <span className="tabular-nums">
                                      <span className="text-crimson-600 dark:text-crimson-400 line-through mr-1.5">
                                        {c.from}
                                      </span>
                                      <span className="text-celeste-600 dark:text-celeste-300 font-semibold">
                                        → {c.to}
                                      </span>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-graphite-100 dark:border-graphite-800 flex flex-wrap items-center justify-between gap-2">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-semibold text-graphite-800 dark:text-graphite-100 hover:bg-graphite-50 dark:hover:bg-graphite-800 cursor-pointer"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-celeste-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId ? 'Copiado' : 'Copiar Ficha'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {permissions.createQualification && (
                      <button
                        type="button"
                        disabled={duplicatingId === selectedQual.id}
                        onClick={() => {
                          const target = selectedQual;
                          setSelectedQual(null);
                          void handleDuplicateClick(target);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rosegold-200 dark:border-rosegold-400/40 bg-rosegold-50 dark:bg-rosegold-400/10 text-rosegold-600 dark:text-rosegold-300 text-xs font-semibold cursor-pointer"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                        <span>Duplicar</span>
                      </button>
                    )}
                    {permissions.editQualification && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedQual;
                          setSelectedQual(null);
                          onEdit(target);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer"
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
