import React, { useEffect, useState } from 'react';
import { AlertTriangle, Calculator, CheckCircle2, ExternalLink, Send, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { getApiUrl, nuamApi } from '../lib/api.ts';
import type {
  AuthSession,
  QualificationMarket,
  QualificationStatus,
  TaxIdValidationResult,
  TaxQualification,
} from '../types/nuam.ts';

interface QualificationModalProps {
  open: boolean;
  editing: TaxQualification | null;
  session?: AuthSession | null;
  onClose: () => void;
  onSave: (payload: Partial<TaxQualification>) => Promise<void>;
}

export const QualificationModal: React.FC<QualificationModalProps> = ({
  open,
  editing,
  session,
  onClose,
  onSave,
}) => {
  const [emisor, setEmisor] = useState('');
  const [rutEmisor, setRutEmisor] = useState('');
  const [mercado, setMercado] = useState<QualificationMarket>('CL');
  const [ejercicio, setEjercicio] = useState(2024);
  const [tipoRenta, setTipoRenta] = useState('Dividendos Ordinarios DJ1948');
  const [montoBruto, setMontoBruto] = useState(75000000);
  const [factor8, setFactor8] = useState(0.273972);
  const [factor10, setFactor10] = useState(0.145);
  const [factor15, setFactor15] = useState(0.05);
  const [estado, setEstado] = useState<QualificationStatus>('VIGENTE');
  const [saving, setSaving] = useState(false);
  const [validation, setValidation] = useState<TaxIdValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const [converterOpen, setConverterOpen] = useState(false);
  const [montoF8, setMontoF8] = useState(20547900);
  const [montoF10, setMontoF10] = useState(10875000);
  const [montoF15, setMontoF15] = useState(3750000);
  const [roundingMode, setRoundingMode] = useState<'round' | 'truncate'>('round');

  useEffect(() => {
    setValidation(null);
    if (editing) {
      setEmisor(editing.emisor);
      setRutEmisor(editing.rutEmisor);
      setMercado(editing.mercado);
      setEjercicio(editing.ejercicio);
      setTipoRenta(editing.tipoRenta);
      setMontoBruto(editing.montoBruto);
      setFactor8(editing.factor8);
      setFactor10(editing.factor10);
      setFactor15(editing.factor15);
      setEstado(editing.estado);
    } else {
      setEmisor('');
      setRutEmisor('');
      setMercado('CL');
      setEjercicio(2024);
      setTipoRenta('Dividendos Ordinarios DJ1948');
      setMontoBruto(75000000);
      setFactor8(0.273972);
      setFactor10(0.145);
      setFactor15(0.05);
      setEstado('VIGENTE');
    }
  }, [editing, open]);

  useEffect(() => {
    if (!open || !rutEmisor.trim()) {
      setValidation(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setValidating(true);
      try {
        const res = await nuamApi.validateTaxId(
          { market: mercado, rutEmisor: rutEmisor.trim(), factor8, factor10, factor15 },
          session
        );
        setValidation(res);
      } catch {
        setValidation(null);
      } finally {
        setValidating(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [open, rutEmisor, mercado, factor8, factor10, factor15, session]);

  const factorSum = factor8 + factor10 + factor15;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        emisor,
        rutEmisor,
        mercado,
        ejercicio,
        tipoRenta,
        montoBruto,
        factor8,
        factor10,
        factor15,
        estado,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-graphite-950/70 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-xl bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-800 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-graphite-100 dark:border-graphite-800">
                <h3 className="font-display font-bold text-base text-graphite-900 dark:text-white tracking-[-0.015em]">
                  {editing ? 'Editar Calificación Tributaria' : 'Nueva Calificación Tributaria'}
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-lg text-graphite-400 hover:bg-graphite-100 dark:hover:bg-graphite-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      Razón Social Emisor
                    </label>
                    <input
                      type="text"
                      required
                      value={emisor}
                      onChange={(e) => setEmisor(e.target.value)}
                      placeholder="Ej. Latam Airlines Group S.A."
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      RUT / RUC / NIT Emisor
                    </label>
                    <input
                      type="text"
                      required
                      value={rutEmisor}
                      onChange={(e) => setRutEmisor(e.target.value)}
                      placeholder="89.862.200-2"
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono text-graphite-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Live Tax ID & Factor Sum Verification Banner */}
                {(validating || validation || factorSum > 1) && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                      validation && !validation.valid
                        ? 'border-crimson-200 dark:border-crimson-800 bg-crimson-50 dark:bg-crimson-950/35 text-crimson-700 dark:text-crimson-300'
                        : factorSum > 1
                          ? 'border-rosegold-300 dark:border-rosegold-400/50 bg-rosegold-50 dark:bg-rosegold-400/15 text-rosegold-700 dark:text-rosegold-200'
                          : 'border-celeste-200 dark:border-celeste-800 bg-celeste-50 dark:bg-celeste-950/35 text-celeste-700 dark:text-celeste-300'
                    }`}
                  >
                    {validation && !validation.valid ? (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5">
                      {validating ? (
                        <span>Validando algoritmo tributario ({mercado})...</span>
                      ) : validation ? (
                        <div>
                          <span className="font-mono font-bold">{validation.authority}: </span>
                          <span>{validation.message}</span>
                        </div>
                      ) : null}
                      <div className="font-mono text-[11px] tabular-nums">
                        Suma Factores (8+10+15): {factorSum.toFixed(6)} / 1.000000
                        {factorSum > 1 ? ' · Excede tope normativo 1.0' : ''}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      Mercado
                    </label>
                    <select
                      value={mercado}
                      onChange={(e) => setMercado(e.target.value as QualificationMarket)}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white"
                    >
                      <option value="CL">CL (Santiago)</option>
                      <option value="PE">PE (Lima)</option>
                      <option value="CO">CO (Colombia)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      Ejercicio
                    </label>
                    <select
                      value={ejercicio}
                      onChange={(e) => setEjercicio(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono text-graphite-900 dark:text-white"
                    >
                      <option value={2026}>2026</option>
                      <option value={2025}>2025</option>
                      <option value={2024}>2024</option>
                      <option value={2023}>2023</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      Estado
                    </label>
                    <select
                      value={estado}
                      onChange={(e) => setEstado(e.target.value as QualificationStatus)}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white"
                    >
                      <option value="VIGENTE">Vigente</option>
                      <option value="BORRADOR">Borrador</option>
                      <option value="PRESENTADO">Presentado</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      Tipo de Renta
                    </label>
                    <input
                      type="text"
                      required
                      value={tipoRenta}
                      onChange={(e) => setTipoRenta(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs text-graphite-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                      Monto Bruto
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={montoBruto}
                      onChange={(e) => setMontoBruto(Number(e.target.value) || 0)}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-graphite-500 dark:text-graphite-400">
                      Factores Tributarios DJ1948
                    </span>
                    <button
                      type="button"
                      onClick={() => setConverterOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-celeste-600 dark:text-celeste-300 hover:underline cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>
                        {converterOpen
                          ? 'Ocultar conversor de montos'
                          : 'Calcular factores desde montos'}
                      </span>
                    </button>
                  </div>

                  {converterOpen && (
                    <div className="rounded-lg border border-celeste-200 dark:border-celeste-800 bg-celeste-50/60 dark:bg-celeste-950/30 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-galaxy-900 dark:text-celeste-200">
                          Conversor Monto Tributario → Factor (÷ Monto Bruto)
                        </span>
                        <select
                          value={roundingMode}
                          onChange={(e) =>
                            setRoundingMode(e.target.value as 'round' | 'truncate')
                          }
                          className="h-7 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-[11px] text-graphite-800 dark:text-graphite-100"
                        >
                          <option value="round">Redondeo 6 decimales</option>
                          <option value="truncate">Truncamiento 6 decimales</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-graphite-600 dark:text-graphite-300 mb-0.5">
                            Monto Crédito (F8)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={montoF8}
                            onChange={(e) => setMontoF8(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-[11px] font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-graphite-600 dark:text-graphite-300 mb-0.5">
                            Monto Retención (F10)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={montoF10}
                            onChange={(e) => setMontoF10(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-[11px] font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-graphite-600 dark:text-graphite-300 mb-0.5">
                            Monto Exento/Otros (F15)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={montoF15}
                            onChange={(e) => setMontoF15(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full h-8 px-2 rounded border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-950 text-[11px] font-mono tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] font-mono text-graphite-500 dark:text-graphite-300">
                          F = Monto / {montoBruto > 0 ? montoBruto.toLocaleString('es-CL') : '0'}
                        </span>
                        <button
                          type="button"
                          disabled={montoBruto <= 0}
                          onClick={() => {
                            if (montoBruto <= 0) return;
                            const calc = (val: number) => {
                              const raw = val / montoBruto;
                              return roundingMode === 'truncate'
                                ? Math.trunc(raw * 1_000_000) / 1_000_000
                                : Number(raw.toFixed(6));
                            };
                            setFactor8(calc(montoF8));
                            setFactor10(calc(montoF10));
                            setFactor15(calc(montoF15));
                          }}
                          className="px-3 py-1 rounded bg-galaxy-900 dark:bg-celeste-500 text-white dark:text-graphite-950 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Aplicar Factores Calculados
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                        Factor 8
                      </label>
                      <input
                        type="number"
                        step="0.000001"
                        value={factor8}
                        onChange={(e) => setFactor8(Number(e.target.value) || 0)}
                        className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                        Factor 10
                      </label>
                      <input
                        type="number"
                        step="0.000001"
                        value={factor10}
                        onChange={(e) => setFactor10(Number(e.target.value) || 0)}
                        className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1">
                        Factor 15
                      </label>
                      <input
                        type="number"
                        step="0.000001"
                        value={factor15}
                        onChange={(e) => setFactor15(Number(e.target.value) || 0)}
                        className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono tabular-nums text-graphite-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-700 dark:text-graphite-200 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-graphite-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {saving ? 'Guardando...' : 'Guardar Calificación'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

interface PresentModalProps {
  open: boolean;
  onClose: () => void;
  onPresent: (year: number) => Promise<{ presentedCount: number; folio: string }>;
}

export const PresentDj1948Modal: React.FC<PresentModalProps> = ({ open, onClose, onPresent }) => {
  const [year, setYear] = useState(2024);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ presentedCount: number; folio: string } | null>(null);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const res = await onPresent(year);
      setResult(res);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              setResult(null);
              onClose();
            }}
            className="fixed inset-0 z-50 bg-graphite-950/70 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-800 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-graphite-100 dark:border-graphite-800">
                <h3 className="font-display font-bold text-base text-graphite-900 dark:text-white flex items-center gap-2 tracking-[-0.015em]">
                  <Send className="w-4 h-4 text-rosegold-600 dark:text-rosegold-300" />
                  <span>Presentar Declaración Jurada DJ1948</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    onClose();
                  }}
                  className="p-1 rounded-lg text-graphite-400 hover:bg-graphite-100 dark:hover:bg-graphite-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {result ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-celeste-50 dark:bg-celeste-950/40 border border-celeste-200 dark:border-celeste-800 text-xs text-celeste-800 dark:text-celeste-200">
                    <div className="flex items-center gap-2 font-bold mb-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Presentación Emitida Exitosamente</span>
                    </div>
                    <p>
                      Folio de envío: <span className="font-mono font-bold">{result.folio}</span>
                    </p>
                    <p className="mt-1 tabular-nums">
                      Calificaciones marcadas como PRESENTADO: {result.presentedCount}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={getApiUrl(`/api/dj1948/certificate/${encodeURIComponent(result.folio)}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rosegold-300 dark:border-rosegold-400/40 bg-rosegold-50 dark:bg-rosegold-400/15 text-graphite-900 dark:text-rosegold-200 text-xs font-semibold hover:bg-rosegold-100 transition-colors"
                    >
                      <span>Abrir Certificado Oficial</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        onClose();
                      }}
                      className="px-4 py-2 rounded-lg bg-galaxy-900 dark:bg-rosegold-300 text-white dark:text-graphite-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      Finalizar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs text-graphite-600 dark:text-graphite-300 leading-relaxed">
                    Se consolidarán todas las calificaciones vigentes del ejercicio seleccionado y se
                    generará el folio oficial de presentación regional NUAM.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-graphite-800 dark:text-graphite-100 mb-1.5">
                      Año Tributario a Presentar
                    </label>
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-950 text-xs font-mono text-graphite-900 dark:text-white"
                    >
                      <option value={2026}>2026</option>
                      <option value={2025}>2025</option>
                      <option value={2024}>2024</option>
                      <option value={2023}>2023</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 text-xs font-medium text-graphite-700 dark:text-graphite-200 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirm}
                      disabled={submitting}
                      className="px-4 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-graphite-950 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {submitting ? 'Enviando...' : 'Confirmar Presentación'}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
