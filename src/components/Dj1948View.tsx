import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  FolderUp,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { downloadDj1948TemplateCsv } from '../lib/api.ts';
import type { AuthSession, Dj1948Batch } from '../types/nuam.ts';

interface Dj1948ViewProps {
  batches: Dj1948Batch[];
  permissions: AuthSession['permissions'];
  onRefresh: () => void;
  onUpload: (payload: {
    fileName: string;
    ejercicio: number;
    processType: string;
    content: string;
  }) => Promise<void>;
  onDeleteBatch: (batch: Dj1948Batch) => Promise<void>;
}

const SAMPLE_CSV = [
  'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO',
  'Cencosud S.A.;93.834.000-5;CL;2024;Dividendos Ordinarios DJ1948;84500000;0.273972;0.145;0.05;VIGENTE',
  'Ferreycorp S.A.A.;20100028698;PE;2024;Dividendos Acciones Comunes;51200000;0.05;0.295;0.0;VIGENTE',
  'Grupo Energía Bogotá S.A.;899.999.082-3;CO;2024;Distribución Utilidades Gravadas;76800000;0.1;0.35;0.075;BORRADOR',
].join('\n');

export const Dj1948View: React.FC<Dj1948ViewProps> = ({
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

  const readFile = (file: File) => {
    setFeedback(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const lineCount = content.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
      setSelectedFile({
        name: file.name,
        content,
        rows: Math.max(lineCount - 1, 0),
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
    setSelectedFile({
      name: `DJ1948_${ejercicio}_LOTE_EJEMPLO.csv`,
      content: SAMPLE_CSV,
      rows: 3,
    });
  };

  const handleProcess = async () => {
    if (!selectedFile) {
      setFeedback({
        type: 'error',
        message: 'Seleccione o arrastre un archivo DJ1948 (.csv o .txt) antes de procesar.',
      });
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      await onUpload({
        fileName: selectedFile.name,
        ejercicio,
        processType,
        content: selectedFile.content,
      });
      setFeedback({
        type: 'success',
        message: `Archivo ${selectedFile.name} procesado en PostgreSQL (Supabase/Django) e incorporado al historial.`,
      });
      setSelectedFile(null);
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
          <div className="text-xs font-semibold tracking-[0.04em] text-rosegold-600 dark:text-rosegold-300">
            Procesamiento Normativo SII / BVL / BVC
          </div>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-petrol-950 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
            Módulo de Carga Masiva (DJ1948)
          </h1>
        </div>

        {/* 3-Step Process Blueprint Strip */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 md:grid-cols-3 border border-diamond-200/80 dark:border-petrol-800 rounded-xl divide-y md:divide-y-0 md:divide-x divide-diamond-200/70 dark:divide-petrol-800 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs"
        >
          <div className="p-4 bg-diamond-50/50 dark:bg-petrol-950/40">
            <div className="font-mono text-[11px] font-semibold text-diamond-700 dark:text-diamond-300">
              01. Estructura
            </div>
            <div className="text-xs font-semibold text-petrol-950 dark:text-white mt-0.5">
              Cabecera y delimitador CSV/TXT
            </div>
          </div>
          <div className="p-4 bg-rosegold-50/45 dark:bg-petrol-950/50">
            <div className="font-mono text-[11px] font-semibold text-rosegold-600 dark:text-rosegold-300">
              02. Factores 8, 10 y 15
            </div>
            <div className="text-xs font-semibold text-petrol-950 dark:text-white mt-0.5">
              Verificación decimal y RUT/RUC/NIT
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[11px] font-semibold text-petrol-700 dark:text-peach-300">
              03. Persistencia Auditada
            </div>
            <div className="text-xs font-semibold text-petrol-950 dark:text-white mt-0.5">
              Registro inmediato en PostgreSQL
            </div>
          </div>
        </motion.div>

        {/* Main Upload Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 p-6 shadow-xs"
        >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-lg font-bold text-petrol-950 dark:text-white tracking-[-0.015em]">
              Cargar Declaración Jurada DJ1948
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-petrol-200/80 mt-1 max-w-prose leading-relaxed">
              Seleccione el archivo plano (.csv o .txt) correspondiente al Formulario DJ1948 para la
              incorporación automática de registros y factores de calificación tributaria.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadDj1948TemplateCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-950 hover:bg-diamond-50/70 dark:hover:bg-petrol-800 active:scale-[0.98] transition-all text-xs font-semibold text-petrol-800 dark:text-petrol-100 cursor-pointer whitespace-nowrap shrink-0 self-start shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar Plantilla CSV</span>
          </button>
        </div>

        {/* Form Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-5">
          <div className="md:col-span-3">
            <label
              htmlFor="dj-year"
              className="block text-xs font-semibold text-petrol-900 dark:text-petrol-100 mb-1.5"
            >
              Año Tributario
            </label>
            <select
              id="dj-year"
              value={ejercicio}
              onChange={(e) => setEjercicio(Number(e.target.value))}
              className="w-full h-11 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs font-mono tabular-nums font-medium text-petrol-950 dark:text-white"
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
              className="block text-xs font-semibold text-petrol-900 dark:text-petrol-100 mb-1.5"
            >
              Tipo de Proceso
            </label>
            <select
              id="dj-process"
              value={processType}
              onChange={(e) => setProcessType(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950 text-xs font-medium text-petrol-950 dark:text-white"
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
              : 'border-diamond-300 dark:border-petrol-700 bg-diamond-50/40 dark:bg-petrol-950/50 hover:border-rosegold-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) readFile(f);
            }}
          />

          <AnimatePresence mode="wait">
            {selectedFile ? (
              <motion.div
                key={`selected-${selectedFile.name}`}
                initial={{ opacity: 0, scale: 0.96, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-center"
              >
                <FileText className="w-9 h-9 text-diamond-600 dark:text-rosegold-300 mb-3" />
                <p className="text-sm font-semibold text-petrol-950 dark:text-white">
                  {selectedFile.name}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-petrol-200/75 mt-1">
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
                  <FolderUp className="w-9 h-9 text-rosegold-600 dark:text-rosegold-300 mb-3" />
                </motion.div>
                <p className="text-sm font-semibold text-petrol-950 dark:text-white">
                  Haga clic o arrastre el archivo DJ1948 aquí
                </p>
                <p className="text-xs text-slate-500 dark:text-petrol-200/75 mt-1 max-w-prose">
                  Soporta formatos CSV y TXT delimitados por punto y coma (;) o comas (,)
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <AnimatePresence>
          {feedback && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className={`mt-4 p-3 rounded-lg border text-xs flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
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
              className="text-xs font-semibold text-rosegold-600 dark:text-rosegold-300 hover:underline cursor-pointer"
            >
              Cargar lote de ejemplo corporativo
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Modo Consultor: acceso de solo lectura al historial de cargas.
            </span>
          )}

          {permissions.uploadDj1948 && (
            <button
              type="button"
              onClick={handleProcess}
              disabled={uploading}
              className="px-5 py-2.5 rounded-lg bg-petrol-800 hover:bg-petrol-700 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 active:scale-[0.98] disabled:opacity-60 text-white dark:text-petrol-950 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
            >
              {uploading ? 'Procesando en Supabase...' : 'Procesar Carga Masiva'}
            </button>
          )}
        </div>
      </motion.div>

      {/* Historial de Procesamiento de Cargas */}
      <div className="rounded-xl border border-diamond-200/80 dark:border-petrol-800/80 bg-white dark:bg-petrol-900 overflow-hidden shadow-xs">
        <div className="p-5 border-b border-diamond-100 dark:border-petrol-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-petrol-950 dark:text-white tracking-[-0.015em]">
            Historial de Procesamiento de Cargas
          </h2>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-diamond-200 dark:border-petrol-700 bg-white dark:bg-petrol-950 hover:bg-diamond-50/70 dark:hover:bg-petrol-800 active:scale-[0.98] transition-all text-xs font-medium text-petrol-800 dark:text-petrol-100 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refrescar Historial</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-diamond-50/75 dark:bg-petrol-950/70 border-b border-diamond-200/70 dark:border-petrol-800 text-[11px] font-semibold tracking-wider text-petrol-700 dark:text-diamond-200">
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
            <tbody className="divide-y divide-diamond-100/70 dark:divide-petrol-800 text-xs">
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
                  className="hover:bg-diamond-50/55 dark:hover:bg-petrol-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5 font-mono tabular-nums text-diamond-700 dark:text-diamond-300">
                    #{b.displayId}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-petrol-950 dark:text-white whitespace-nowrap">
                    {b.fileName}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-petrol-700 dark:text-petrol-200">
                    {b.ejercicio}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {b.processedCount}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {b.successCount}
                    </span>
                    <span className="mx-1 text-slate-400">/</span>
                    <span className="font-semibold text-red-600 dark:text-red-400">
                      {b.errorCount}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`font-mono font-semibold ${
                        b.estado === 'EXITOSO'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rosegold-600 dark:text-rosegold-300'
                      }`}
                    >
                      {b.estado}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 dark:text-petrol-200/75 whitespace-nowrap">
                    {formatDate(b.createdAt)}
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    {permissions.deleteQualification ? (
                      <button
                        type="button"
                        onClick={() => onDeleteBatch(b)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-[0.98] transition-all text-xs font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Eliminar</span>
                      </button>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </motion.tr>
              ))}
              {batches.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 text-xs">
                    No hay cargas masivas registradas aún.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </MotionConfig>
  );
};
