import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileSearch2,
  FileText,
  FolderUp,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { downloadDj1948TemplateCsv, nuamApi } from '../lib/api.ts';
import type {
  AuthSession,
  BatchRowDetail,
  CsvPreviewResult,
  Dj1948Batch,
  QualificationMarket,
  QualificationStatus,
} from '../types/nuam.ts';

interface Dj1948ViewProps {
  session: AuthSession;
  onRefreshed: (session: AuthSession) => void;
  batches: Dj1948Batch[];
  permissions: AuthSession['permissions'];
  onRefresh: () => void;
  onUpload: (payload: {
    fileName: string;
    ejercicio: number;
    processType: string;
    content: string;
  }) => Promise<Dj1948Batch | void>;
  onDeleteBatch: (batch: Dj1948Batch) => Promise<void>;
}

const CSV_HEADER =
  'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO';

const SAMPLE_CSV = [
  CSV_HEADER,
  'Cencosud S.A.;93.834.000-5;CL;2024;Dividendos Ordinarios DJ1948;84500000;0.273972;0.145;0.05;VIGENTE',
  'Ferreycorp S.A.A.;20100028698;PE;2024;Dividendos Acciones Comunes;51200000;0.05;0.295;0.0;VIGENTE',
  'Grupo Energía Bogotá S.A.;899.999.082-3;CO;2024;Distribución Utilidades Gravadas;76800000;0.1;0.35;0.075;BORRADOR',
].join('\n');

export const Dj1948View: React.FC<Dj1948ViewProps> = ({
  session,
  onRefreshed,
  batches,
  permissions,
  onRefresh,
  onUpload,
  onDeleteBatch,
}) => {
  const [ejercicio, setEjercicio] = useState(2024);
  const [processType, setProcessType] = useState(
    'Declaración Jurada 1948 (Retiros y Dividendos Distribuidos)'
  );
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    content: string;
    rows: number;
  } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Pre-upload validation preview
  const [previewing, setPreviewing] = useState(false);
  const [previewResult, setPreviewResult] = useState<CsvPreviewResult | null>(null);

  // Interactive Visual Row Builder
  const [builderOpen, setBuilderOpen] = useState(false);
  const [bEmisor, setBEmisor] = useState('Banco Santander Chile');
  const [bRut, setBRut] = useState('97.036.000-K');
  const [bMercado, setBMercado] = useState<QualificationMarket>('CL');
  const [bMonto, setBMonto] = useState(64000000);
  const [bFactor8, setBFactor8] = useState(0.273972);
  const [bFactor10, setBFactor10] = useState(0.145);
  const [bFactor15, setBFactor15] = useState(0.05);
  const [bEstado, setBEstado] = useState<QualificationStatus>('VIGENTE');

  // Batch row-level detail & partial reprocessing (DETALLE_CARGA)
  const [inspectingBatch, setInspectingBatch] = useState<Dj1948Batch | null>(null);
  const [editableErrorRows, setEditableErrorRows] = useState<BatchRowDetail[]>([]);
  const [reprocessing, setReprocessing] = useState(false);

  const openBatchDetails = (batch: Dj1948Batch) => {
    setInspectingBatch(batch);
    const failed = (batch.details || []).filter((d) => !d.valid).map((d) => ({ ...d }));
    setEditableErrorRows(failed);
  };

  const handleUpdateErrorRow = (
    lineNumber: number,
    field: keyof BatchRowDetail,
    value: string | number
  ) => {
    setEditableErrorRows((prev) =>
      prev.map((row) => (row.lineNumber === lineNumber ? { ...row, [field]: value } : row))
    );
  };

  const handleReprocessErrors = async () => {
    if (!inspectingBatch || editableErrorRows.length === 0) return;
    setReprocessing(true);
    setFeedback(null);
    try {
      const updated = await nuamApi.reprocessDj1948Batch(
        session,
        inspectingBatch.id,
        editableErrorRows,
        onRefreshed
      );
      setInspectingBatch(updated);
      const remainingFailed = (updated.details || []).filter((d) => !d.valid).map((d) => ({ ...d }));
      setEditableErrorRows(remainingFailed);
      setFeedback({
        type: remainingFailed.length === 0 ? 'success' : 'error',
        message:
          remainingFailed.length === 0
            ? `Lote #${updated.displayId} reprocesado al 100%: todas las filas fueron validadas e incorporadas.`
            : `Reprocesamiento parcial ejecutado: quedan ${remainingFailed.length} fila(s) por corregir.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No fue posible reprocesar las filas.',
      });
    } finally {
      setReprocessing(false);
    }
  };

  const countCsvDataRows = (rawContent: string) => {
    const cleaned = rawContent.replace(/^\uFEFF/, '');
    const lines = cleaned
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return 0;
    const firstUpper = lines[0].toUpperCase();
    const looksLikeHeader =
      firstUpper.includes('EMISOR') ||
      firstUpper.includes('RUT') ||
      firstUpper.includes('RAZON') ||
      firstUpper.includes('MONTO') ||
      firstUpper.includes('FACTOR');
    return looksLikeHeader ? Math.max(lines.length - 1, 0) : lines.length;
  };

  const readFile = (file: File) => {
    setFeedback(null);
    setPreviewResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').replace(/^\uFEFF/, '');
      setSelectedFile({
        name: file.name,
        content,
        rows: countCsvDataRows(content),
      });
    };
    reader.onerror = () => {
      setFeedback({
        type: 'error',
        message: `No se pudo leer el archivo ${file.name}. Verifique permisos o formato UTF-8.`,
      });
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  const handleLoadSample = () => {
    setFeedback(null);
    setPreviewResult(null);
    setSelectedFile({
      name: `DJ1948_${ejercicio}_LOTE_EJEMPLO.csv`,
      content: SAMPLE_CSV,
      rows: 3,
    });
  };

  const handleAppendBuilderRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bEmisor.trim() || !bRut.trim()) return;
    setFeedback(null);
    setPreviewResult(null);

    const newRow = [
      bEmisor.trim(),
      bRut.trim(),
      bMercado,
      ejercicio,
      'Dividendos Ordinarios DJ1948',
      Math.max(0, Number(bMonto) || 0),
      Number(bFactor8) || 0,
      Number(bFactor10) || 0,
      Number(bFactor15) || 0,
      bEstado,
    ].join(';');

    const baseContent = selectedFile?.content?.trim() ? selectedFile.content.trim() : CSV_HEADER;
    const nextContent = `${baseContent}\n${newRow}`;
    const lineCount = nextContent.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

    setSelectedFile({
      name: selectedFile?.name || `DJ1948_${ejercicio}_CONSTRUCTOR.csv`,
      content: nextContent,
      rows: Math.max(lineCount - 1, 0),
    });
  };

  const handleValidatePreview = async () => {
    if (!selectedFile) return;
    if (!selectedFile.content.trim() || selectedFile.rows === 0) {
      setFeedback({
        type: 'error',
        message: 'El archivo seleccionado está vacío o no contiene filas de datos.',
      });
      return;
    }
    setPreviewing(true);
    setFeedback(null);
    try {
      const result = await nuamApi.previewDj1948Csv(
        session,
        selectedFile.content,
        ejercicio,
        onRefreshed
      );
      setPreviewResult(result);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No fue posible prevalidar el archivo CSV.',
      });
    } finally {
      setPreviewing(false);
    }
  };

  const handleProcess = async () => {
    if (!selectedFile) {
      setFeedback({
        type: 'error',
        message: 'Seleccione, arrastre o construya un archivo DJ1948 (.csv o .txt) antes de procesar.',
      });
      return;
    }
    if (!selectedFile.content.trim() || selectedFile.rows === 0) {
      setFeedback({
        type: 'error',
        message: 'El archivo seleccionado está vacío o no contiene filas de datos procesables.',
      });
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const createdBatch = await onUpload({
        fileName: selectedFile.name,
        ejercicio,
        processType,
        content: selectedFile.content,
      });
      if (createdBatch && createdBatch.errorCount > 0) {
        setFeedback({
          type: createdBatch.successCount > 0 ? 'success' : 'error',
          message: `Archivo ${selectedFile.name} registrado (#${createdBatch.displayId}): ${createdBatch.successCount} filas válidas y ${createdBatch.errorCount} filas con errores. Use "Corregir Errores" en el historial.`,
        });
      } else {
        setFeedback({
          type: 'success',
          message: `Archivo ${selectedFile.name} procesado correctamente e incorporado al historial.`,
        });
      }
      setSelectedFile(null);
      setPreviewResult(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al procesar archivo DJ1948.',
      });
    } finally {
      setUploading(false);
    }
  };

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

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <div>
          <div className="text-xs font-semibold tracking-[0.04em] text-rosegold-500 dark:text-rosegold-300">
            Procesamiento Normativo SII / BVL / BVC
          </div>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-graphite-900 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
            Módulo de Carga Masiva (DJ1948)
          </h1>
        </div>

        {/* 3-Step Process Blueprint Strip */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 md:grid-cols-3 border border-graphite-200 dark:border-graphite-700 rounded-xl divide-y md:divide-y-0 md:divide-x divide-graphite-200 dark:divide-graphite-700 bg-white dark:bg-graphite-900 overflow-hidden shadow-xs"
        >
          <div className="p-4 bg-celeste-50/50 dark:bg-galaxy-950/50">
            <div className="font-mono text-[11px] font-semibold text-celeste-600 dark:text-celeste-300">
              01. Estructura
            </div>
            <div className="text-xs font-semibold text-graphite-900 dark:text-white mt-0.5">
              Cabecera y delimitador CSV/TXT
            </div>
          </div>
          <div className="p-4 bg-rosegold-50/50 dark:bg-graphite-900">
            <div className="font-mono text-[11px] font-semibold text-rosegold-500 dark:text-rosegold-300">
              02. Factores 8, 10 y 15
            </div>
            <div className="text-xs font-semibold text-graphite-900 dark:text-white mt-0.5">
              Pre-validación algorítmica RUT/RUC/NIT
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[11px] font-semibold text-galaxy-700 dark:text-rosegold-200">
              03. Persistencia Auditada
            </div>
            <div className="text-xs font-semibold text-graphite-900 dark:text-white mt-0.5">
              Registro inmediato en PostgreSQL
            </div>
          </div>
        </motion.div>

        {/* Main Upload Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-lg font-bold text-graphite-900 dark:text-white tracking-[-0.015em]">
                Cargar Declaración Jurada DJ1948
              </h2>
              <p className="text-xs sm:text-sm text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose leading-relaxed">
                Seleccione el archivo plano (.csv o .txt) o arme filas directamente con el constructor
                interactivo y pre-valide cada línea antes de grabar en la base de datos.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadDj1948TemplateCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-semibold text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap shrink-0 self-start shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
              <span>Descargar Plantilla CSV</span>
            </button>
          </div>

          {/* Form Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-5">
            <div className="md:col-span-3">
              <label
                htmlFor="dj-year"
                className="block text-xs font-semibold text-graphite-900 dark:text-graphite-100 mb-1.5"
              >
                Año Tributario
              </label>
              <select
                id="dj-year"
                value={ejercicio}
                onChange={(e) => setEjercicio(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums font-medium text-graphite-900 dark:text-white"
              >
                <option value={2026}>2026 (Vigente)</option>
                <option value={2025}>2025</option>
                <option value={2024}>2024 (Vigente)</option>
                <option value={2023}>2023</option>
              </select>
            </div>

            <div className="md:col-span-9">
              <label
                htmlFor="dj-process"
                className="block text-xs font-semibold text-graphite-900 dark:text-graphite-100 mb-1.5"
              >
                Tipo de Proceso
              </label>
              <select
                id="dj-process"
                value={processType}
                onChange={(e) => setProcessType(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-medium text-graphite-900 dark:text-white"
              >
                <option value="Declaración Jurada 1948 (Retiros y Dividendos Distribuidos)">
                  Declaración Jurada 1948 (Retiros y Dividendos Distribuidos)
                </option>
                <option value="Declaración Jurada 1922 (Fondos Mutuos y de Inversión)">
                  Declaración Jurada 1922 (Fondos Mutuos y de Inversión)
                </option>
                <option value="Calificación de Factores Bursátiles NUAM">
                  Calificación de Factores Bursátiles NUAM
                </option>
              </select>
            </div>
          </div>

          {/* Interactive Visual Row Builder Collapsible Panel */}
          {permissions.uploadDj1948 && (
            <div className="mb-5 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 overflow-hidden">
              <button
                type="button"
                onClick={() => setBuilderOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-galaxy-900 dark:text-celeste-300 hover:bg-graphite-100/70 dark:hover:bg-graphite-800/50 cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Plus className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
                  <span>Constructor Visual de Filas CSV (Agregar emisor sin editar archivo plano)</span>
                </span>
                {builderOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {builderOpen && (
                <form
                  onSubmit={handleAppendBuilderRow}
                  className="p-4 border-t border-graphite-200 dark:border-graphite-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
                >
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      Emisor
                    </label>
                    <input
                      type="text"
                      required
                      value={bEmisor}
                      onChange={(e) => setBEmisor(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      RUT / RUC / NIT
                    </label>
                    <input
                      type="text"
                      required
                      value={bRut}
                      onChange={(e) => setBRut(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      Mercado
                    </label>
                    <select
                      value={bMercado}
                      onChange={(e) => setBMercado(e.target.value as QualificationMarket)}
                      className="w-full h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono text-graphite-900 dark:text-white"
                    >
                      <option value="CL">CL (Santiago)</option>
                      <option value="PE">PE (Lima)</option>
                      <option value="CO">CO (Colombia)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      Monto Bruto
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bMonto}
                      onChange={(e) => setBMonto(Number(e.target.value) || 0)}
                      className="w-full h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono tabular-nums text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      Factor 8
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      min={0}
                      max={1}
                      value={bFactor8}
                      onChange={(e) => setBFactor8(Number(e.target.value) || 0)}
                      className="w-full h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono tabular-nums text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      Factor 10
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      min={0}
                      max={1}
                      value={bFactor10}
                      onChange={(e) => setBFactor10(Number(e.target.value) || 0)}
                      className="w-full h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono tabular-nums text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                      Factor 15 & Estado
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="0.000001"
                        min={0}
                        max={1}
                        value={bFactor15}
                        onChange={(e) => setBFactor15(Number(e.target.value) || 0)}
                        className="w-1/2 h-9 px-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono tabular-nums text-graphite-900 dark:text-white"
                      />
                      <select
                        value={bEstado}
                        onChange={(e) => setBEstado(e.target.value as QualificationStatus)}
                        className="w-1/2 h-9 px-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 font-mono text-graphite-900 dark:text-white"
                      >
                        <option value="VIGENTE">VIGENTE</option>
                        <option value="BORRADOR">BORRADOR</option>
                        <option value="PRESENTADO">PRESENTADO</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full h-9 px-3 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-celeste-400 dark:hover:bg-celeste-300 text-white dark:text-graphite-950 font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar Fila al Lote</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Drag and Drop Zone */}
          <motion.div
            animate={{ scale: dragActive ? 1.01 : 1 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => permissions.uploadDj1948 && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (permissions.uploadDj1948) fileInputRef.current?.click();
              }
            }}
            className={`rounded-xl border border-dashed p-10 text-center transition-colors ${
              permissions.uploadDj1948 ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
            } ${
              dragActive
                ? 'border-rosegold-400 bg-rosegold-50/70 dark:bg-rosegold-400/10'
                : 'border-graphite-300 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 hover:border-celeste-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readFile(f);
                e.target.value = '';
              }}
            />

            <AnimatePresence mode="wait">
              {selectedFile ? (
                <motion.div
                  key={`selected-${selectedFile.name}-${selectedFile.rows}`}
                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col items-center"
                >
                  <FileText className="w-9 h-9 text-celeste-600 dark:text-celeste-300 mb-3" />
                  <p className="text-sm font-semibold text-graphite-900 dark:text-white">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-graphite-500 dark:text-graphite-300 mt-1">
                    {selectedFile.rows} filas detectadas listas para validación
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="dropzone-empty"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-col items-center"
                >
                  <motion.div
                    animate={dragActive ? { y: -4, scale: 1.08 } : { y: 0, scale: 1 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <FolderUp className="w-9 h-9 text-rosegold-500 dark:text-rosegold-300 mb-3" />
                  </motion.div>
                  <p className="text-sm font-semibold text-graphite-900 dark:text-white">
                    Haga clic o arrastre el archivo DJ1948 aquí
                  </p>
                  <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose">
                    Soporta formatos CSV y TXT delimitados por punto y coma (;) o comas (,)
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Pre-Upload Validation Preview Table */}
          <AnimatePresence>
            {previewResult && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="mt-5 rounded-xl border border-graphite-200 dark:border-graphite-700 overflow-hidden bg-graphite-50 dark:bg-graphite-950"
              >
                <div className="px-4 py-3 border-b border-graphite-200 dark:border-graphite-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-display font-bold text-graphite-900 dark:text-white">
                    Pre-Validación Fila por Fila ({previewResult.totalRows} líneas)
                  </span>
                  <div className="flex items-center gap-4 font-mono tabular-nums font-semibold">
                    <span className="text-celeste-600 dark:text-celeste-300">
                      Válidas: {previewResult.validRows}
                    </span>
                    <span
                      className={
                        previewResult.invalidRows > 0
                          ? 'text-crimson-600 dark:text-crimson-400'
                          : 'text-graphite-500'
                      }
                    >
                      Observadas: {previewResult.invalidRows}
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto max-h-60">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-graphite-200 dark:border-graphite-800 text-[11px] font-mono text-graphite-500 dark:text-graphite-400">
                        <th className="py-2 px-3">LÍNEA</th>
                        <th className="py-2 px-3">EMISOR</th>
                        <th className="py-2 px-3">ID TRIBUTARIO</th>
                        <th className="py-2 px-3">PLAZA</th>
                        <th className="py-2 px-3 text-right">SUMA FACTORES</th>
                        <th className="py-2 px-3">DICTAMEN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-graphite-200/70 dark:divide-graphite-800">
                      {previewResult.rows.map((r) => (
                        <tr key={r.lineNumber}>
                          <td className="py-2 px-3 font-mono tabular-nums text-graphite-500">
                            #{r.lineNumber}
                          </td>
                          <td className="py-2 px-3 font-medium text-graphite-900 dark:text-white">
                            {r.emisor || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-graphite-600 dark:text-graphite-300">
                            {r.rutEmisor || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-galaxy-700 dark:text-celeste-300">
                            {r.mercado}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {r.factorSum.toFixed(4)}
                          </td>
                          <td className="py-2 px-3">
                            {r.valid ? (
                              <span className="font-mono font-semibold text-celeste-600 dark:text-celeste-300">
                                VÁLIDA
                              </span>
                            ) : (
                              <span className="font-mono font-semibold text-crimson-600 dark:text-crimson-400">
                                {r.errors.join(' · ')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {feedback && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={`mt-4 p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  feedback.type === 'success'
                    ? 'border-celeste-200 dark:border-celeste-700/40 bg-celeste-50 dark:bg-celeste-950/30 text-celeste-700 dark:text-celeste-300'
                    : 'border-crimson-200 dark:border-crimson-700/40 bg-crimson-50 dark:bg-crimson-950/30 text-crimson-700 dark:text-crimson-300'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            {permissions.uploadDj1948 ? (
              <button
                type="button"
                onClick={handleLoadSample}
                className="text-xs font-semibold text-rosegold-500 dark:text-rosegold-300 hover:underline cursor-pointer"
              >
                Cargar lote de ejemplo corporativo
              </button>
            ) : (
              <span className="text-xs text-graphite-500">
                Modo Consultor: acceso de solo lectura al historial de cargas.
              </span>
            )}

            {permissions.uploadDj1948 && (
              <div className="flex flex-wrap items-center gap-2.5">
                {selectedFile && (
                  <button
                    type="button"
                    disabled={previewing}
                    onClick={() => void handleValidatePreview()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-celeste-300 dark:border-celeste-500/40 bg-celeste-50 dark:bg-celeste-950/30 text-celeste-700 dark:text-celeste-300 text-xs font-semibold cursor-pointer hover:bg-celeste-100/70 transition-colors"
                  >
                    <FileSearch2 className="w-3.5 h-3.5" />
                    <span>{previewing ? 'Validando...' : 'Validar Previo'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleProcess}
                  disabled={uploading}
                  className="px-5 py-2.5 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 active:scale-[0.98] disabled:opacity-60 text-white dark:text-graphite-950 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
                >
                  {uploading ? 'Procesando en PostgreSQL...' : 'Procesar Carga Masiva'}
                </button>
              </div>
            )}
          </div>
        </motion.div>

        {/* Historial de Procesamiento de Cargas */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 overflow-hidden shadow-xs">
          <div className="p-5 border-b border-graphite-100 dark:border-graphite-800 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white tracking-[-0.015em]">
              Historial de Procesamiento de Cargas
            </h2>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 hover:bg-graphite-50 dark:hover:bg-graphite-800 active:scale-[0.98] transition-all text-xs font-medium text-graphite-800 dark:text-graphite-100 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
              <span>Refrescar Historial</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-graphite-50 dark:bg-graphite-950 border-b border-graphite-200 dark:border-graphite-700 text-[11px] font-semibold tracking-wider text-graphite-700 dark:text-graphite-200">
                  <th className="py-3 px-5">ID</th>
                  <th className="py-3 px-4">NOMBRE DE ARCHIVO</th>
                  <th className="py-3 px-4">EJERCICIO</th>
                  <th className="py-3 px-4">PROCESADOS</th>
                  <th className="py-3 px-4">EXITOSOS / ERRORES</th>
                  <th className="py-3 px-4">ESTADO</th>
                  <th className="py-3 px-4">FECHA DE EJECUCIÓN (24H)</th>
                  <th className="py-3 px-5 text-right">ACCIONES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800 text-xs">
                {batches.map((b, idx) => (
                  <motion.tr
                    key={b.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: Math.min(idx * 0.035, 0.25),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono tabular-nums text-celeste-600 dark:text-celeste-300">
                      #{b.displayId}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-graphite-900 dark:text-white whitespace-nowrap">
                      {b.fileName}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-graphite-700 dark:text-graphite-200">
                      {b.ejercicio}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-graphite-700 dark:text-graphite-200">
                      {b.processedCount}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-celeste-600 dark:text-celeste-300">
                        {b.successCount}
                      </span>
                      <span className="mx-1 text-graphite-400">/</span>
                      <span className="font-semibold text-crimson-600 dark:text-crimson-400">
                        {b.errorCount}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-mono font-semibold ${
                          b.estado === 'EXITOSO'
                            ? 'text-celeste-600 dark:text-celeste-300'
                            : 'text-rosegold-500 dark:text-rosegold-300'
                        }`}
                      >
                        {b.estado}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-graphite-500 dark:text-graphite-300 whitespace-nowrap">
                      {formatDate(b.createdAt)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openBatchDetails(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-celeste-200 dark:border-celeste-700/50 text-celeste-700 dark:text-celeste-300 hover:bg-celeste-50 dark:hover:bg-celeste-950/40 active:scale-[0.98] transition-all text-xs font-medium cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{b.errorCount > 0 ? 'Corregir Errores' : 'Detalle'}</span>
                        </button>
                        {permissions.deleteQualification && (
                          <button
                            type="button"
                            onClick={() => onDeleteBatch(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-crimson-200 dark:border-crimson-700/50 text-crimson-600 dark:text-crimson-400 hover:bg-crimson-50 dark:hover:bg-crimson-950/40 active:scale-[0.98] transition-all text-xs font-medium cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Eliminar</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
                {batches.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-graphite-500 text-xs">
                      No hay cargas masivas registradas aún.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* DETALLE_CARGA Modal — Row-Level Error Report & Selective Reprocessing */}
        <AnimatePresence>
          {inspectingBatch && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInspectingBatch(null)}
              className="fixed inset-0 z-50 bg-graphite-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-700 p-6 shadow-2xl space-y-5"
              >
                <div className="flex items-start justify-between gap-4 pb-3 border-b border-graphite-200 dark:border-graphite-800">
                  <div>
                    <div className="text-[11px] font-mono font-semibold text-rosegold-500 dark:text-rosegold-300 uppercase">
                      DETALLE_CARGA · Lote #{inspectingBatch.displayId}
                    </div>
                    <h3 className="font-display text-lg font-bold text-graphite-900 dark:text-white mt-0.5">
                      {inspectingBatch.fileName}
                    </h3>
                    <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-0.5">
                      {inspectingBatch.successCount} válidos · {inspectingBatch.errorCount} con errores · Estado:{' '}
                      <span className="font-mono font-semibold">{inspectingBatch.estado}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectingBatch(null)}
                    className="p-1.5 rounded-lg text-graphite-400 hover:bg-graphite-100 dark:hover:bg-graphite-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* All Rows Summary */}
                <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-graphite-50 dark:bg-graphite-950 border-b border-graphite-200 dark:border-graphite-800 text-[11px] font-mono text-graphite-500">
                        <th className="py-2 px-3">LÍNEA</th>
                        <th className="py-2 px-3">EMISOR</th>
                        <th className="py-2 px-3">ID TRIBUTARIO</th>
                        <th className="py-2 px-3">PLAZA</th>
                        <th className="py-2 px-3">MONTO</th>
                        <th className="py-2 px-3">FACTORES (8/10/15)</th>
                        <th className="py-2 px-3">ESTADO / ERRORES</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
                      {(inspectingBatch.details || []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-4 px-3 text-center text-graphite-500">
                            Lote consolidado sin errores pendientes ({inspectingBatch.processedCount} filas procesadas).
                          </td>
                        </tr>
                      ) : (
                        (inspectingBatch.details || []).map((row) => (
                          <tr key={row.lineNumber}>
                            <td className="py-2 px-3 font-mono text-graphite-500">#{row.lineNumber}</td>
                            <td className="py-2 px-3 font-medium text-graphite-900 dark:text-white">{row.emisor}</td>
                            <td className="py-2 px-3 font-mono">{row.rutEmisor}</td>
                            <td className="py-2 px-3 font-mono">{row.mercado}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">${row.montoBruto.toLocaleString('es-CL')}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">
                              {row.factor8} / {row.factor10} / {row.factor15}
                            </td>
                            <td className="py-2 px-3">
                              {row.valid ? (
                                <span className="font-mono font-semibold text-celeste-600 dark:text-celeste-300">
                                  PROCESADO OK
                                </span>
                              ) : (
                                <span className="font-mono font-semibold text-crimson-600 dark:text-crimson-400">
                                  {row.errors.join(' · ')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Inline Editor for Erroneous Rows Only */}
                {editableErrorRows.length > 0 && permissions.uploadDj1948 && (
                  <div className="rounded-xl border border-crimson-200 dark:border-crimson-800/60 bg-crimson-50/40 dark:bg-crimson-950/20 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-bold text-graphite-900 dark:text-white">
                          Corrección Selectiva de Registros con Error ({editableErrorRows.length})
                        </h4>
                        <p className="text-[11px] text-graphite-600 dark:text-graphite-300">
                          Modifique únicamente las filas observadas y vuelva a procesarlas sin duplicar las filas ya válidas.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {editableErrorRows.map((errRow) => (
                        <div
                          key={errRow.lineNumber}
                          className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-bold text-crimson-600 dark:text-crimson-400">
                              Línea #{errRow.lineNumber}: {errRow.errors.join(' · ')}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] text-graphite-500 mb-0.5">Emisor</label>
                              <input
                                type="text"
                                value={errRow.emisor}
                                onChange={(e) => handleUpdateErrorRow(errRow.lineNumber, 'emisor', e.target.value)}
                                className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-graphite-500 mb-0.5">RUT / RUC / NIT</label>
                              <input
                                type="text"
                                value={errRow.rutEmisor}
                                onChange={(e) => handleUpdateErrorRow(errRow.lineNumber, 'rutEmisor', e.target.value)}
                                className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-graphite-500 mb-0.5">Factor 8</label>
                              <input
                                type="number"
                                step="0.000001"
                                value={errRow.factor8}
                                onChange={(e) => handleUpdateErrorRow(errRow.lineNumber, 'factor8', Number(e.target.value) || 0)}
                                className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-graphite-500 mb-0.5">Factor 10</label>
                              <input
                                type="number"
                                step="0.000001"
                                value={errRow.factor10}
                                onChange={(e) => handleUpdateErrorRow(errRow.lineNumber, 'factor10', Number(e.target.value) || 0)}
                                className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-graphite-500 mb-0.5">Factor 15</label>
                              <input
                                type="number"
                                step="0.000001"
                                value={errRow.factor15}
                                onChange={(e) => handleUpdateErrorRow(errRow.lineNumber, 'factor15', Number(e.target.value) || 0)}
                                className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={reprocessing}
                        onClick={() => void handleReprocessErrors()}
                        className="px-4 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {reprocessing ? 'Reprocesando filas...' : 'Reprocesar Registros Corregidos'}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
