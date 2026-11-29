import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Webhook,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { nuamApi } from '../lib/api.ts';
import type {
  ActiveJwtSession,
  ApiKeyRecord,
  AuthSession,
  ComplianceDeadline,
  MarketCode,
  QualificationMarket,
  TaxAnomaly,
  WebhookConfig,
} from '../types/nuam.ts';

interface GovernanceCenterViewProps {
  session: AuthSession;
  onRefreshed: (session: AuthSession) => void;
  onSyncTrigger?: () => void;
}

const AVAILABLE_EVENTS = [
  'qualification.created',
  'qualification.updated',
  'dj1948.uploaded',
  'dj1948.presented',
];

export const GovernanceCenterView: React.FC<GovernanceCenterViewProps> = ({
  session,
  onRefreshed,
  onSyncTrigger,
}) => {
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [sessions, setSessions] = useState<ActiveJwtSession[]>([]);
  const [anomalies, setAnomalies] = useState<TaxAnomaly[]>([]);
  const [deadlines, setDeadlines] = useState<ComplianceDeadline[]>([]);
  const [deadlineMarket, setDeadlineMarket] = useState<'ALL' | QualificationMarket>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Webhook form
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whEvents, setWhEvents] = useState<string[]>(['dj1948.presented', 'qualification.updated']);
  const [creatingWh, setCreatingWh] = useState(false);

  // API Key form
  const [keyName, setKeyName] = useState('');
  const [keyMarket, setKeyMarket] = useState<MarketCode>('REGIONAL');
  const [keyScope, setKeyScope] = useState<'READ_ONLY' | 'OPERATIONS' | 'ADMIN'>('OPERATIONS');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const loadGovernanceData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [whData, keyData, sessData, anomData, dlData] = await Promise.all([
        nuamApi.getWebhooks(session, onRefreshed),
        nuamApi.getApiKeys(session, onRefreshed),
        nuamApi.getSessions(session, onRefreshed),
        nuamApi.getAnomalies(session, onRefreshed),
        nuamApi.getDeadlines(deadlineMarket),
      ]);
      setWebhooks(whData);
      setApiKeys(keyData);
      setSessions(sessData);
      setAnomalies(anomData);
      setDeadlines(dlData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando centro de gobierno.');
    } finally {
      setLoading(false);
    }
  }, [session, onRefreshed, deadlineMarket]);

  useEffect(() => {
    void loadGovernanceData();
  }, [loadGovernanceData]);

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whUrl.trim()) return;
    setCreatingWh(true);
    setError(null);
    setActionMsg(null);
    try {
      const created = await nuamApi.createWebhook(
        session,
        {
          name: whName.trim(),
          url: whUrl.trim(),
          events: whEvents.length > 0 ? whEvents : ['dj1948.presented'],
        },
        onRefreshed
      );
      setWebhooks((prev) => [created, ...prev]);
      setWhName('');
      setWhUrl('');
      setActionMsg(`Webhook "${created.name}" registrado en gateway.`);
      onSyncTrigger?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el webhook.');
    } finally {
      setCreatingWh(false);
    }
  };

  const handleTestWebhook = async (wh: WebhookConfig) => {
    setError(null);
    setActionMsg(null);
    try {
      const res = await nuamApi.testWebhook(session, wh.id, onRefreshed);
      setWebhooks((prev) =>
        prev.map((item) =>
          item.id === wh.id
            ? { ...item, lastStatus: res.status, lastTriggeredAt: res.deliveredAt }
            : item
        )
      );
      setActionMsg(`Entrega de prueba enviada a ${wh.name} (HTTP ${res.status}).`);
      onSyncTrigger?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fallo enviando prueba de webhook.');
    }
  };

  const handleDeleteWebhook = async (wh: WebhookConfig) => {
    try {
      await nuamApi.deleteWebhook(session, wh.id, onRefreshed);
      setWebhooks((prev) => prev.filter((item) => item.id !== wh.id));
      setActionMsg(`Webhook "${wh.name}" eliminado.`);
      onSyncTrigger?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar webhook.');
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    setCreatingKey(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await nuamApi.createApiKey(
        session,
        { name: keyName.trim(), marketScope: keyMarket, permissionScope: keyScope },
        onRefreshed
      );
      setApiKeys((prev) => [res.record, ...prev]);
      setRevealedKey(res.rawKey);
      setKeyName('');
      setActionMsg(`Llave API "${res.record.name}" generada correctamente.`);
      onSyncTrigger?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo emitir la API key.');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleDeleteApiKey = async (k: ApiKeyRecord) => {
    try {
      await nuamApi.deleteApiKey(session, k.id, onRefreshed);
      setApiKeys((prev) => prev.filter((item) => item.id !== k.id));
      setActionMsg(`Llave "${k.name}" revocada.`);
      onSyncTrigger?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error revocando API key.');
    }
  };

  const handleRevokeSession = async (s: ActiveJwtSession) => {
    try {
      await nuamApi.revokeSession(session, s.tokenId, onRefreshed);
      setSessions((prev) => prev.filter((item) => item.tokenId !== s.tokenId));
      setActionMsg(`Sesión JWT de ${s.userEmail} revocada.`);
      onSyncTrigger?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar la sesión.');
    }
  };

  const formatTs = (iso: string | null) => {
    if (!iso) return 'Sin ejecución';
    try {
      return new Intl.DateTimeFormat('es-CL', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-semibold tracking-[0.06em] text-rosegold-600 dark:text-rosegold-300 uppercase">
              Cumplimiento, Integraciones & Control Zero-Trust
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-graphite-900 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
              Centro de Gobierno, Alertas y Seguridad
            </h1>
            <p className="text-sm text-graphite-600 dark:text-graphite-300 mt-1 max-w-prose">
              Monitoreo de anomalías fiscales, calendario SII/SUNAT/DIAN, webhooks salientes, llaves API y sesiones JWT activas
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadGovernanceData()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-semibold text-graphite-800 dark:text-graphite-100 active:scale-[0.98] transition-all cursor-pointer self-start sm:self-auto shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-celeste-600 dark:text-celeste-400 ${loading ? 'animate-spin' : ''}`} />
            <span>Sincronizar Centro</span>
          </button>
        </div>

        {(error || actionMsg) && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
              error
                ? 'border-crimson-200 dark:border-crimson-800 bg-crimson-50 dark:bg-crimson-950/35 text-crimson-700 dark:text-crimson-300'
                : 'border-celeste-200 dark:border-celeste-800 bg-celeste-50 dark:bg-celeste-950/35 text-celeste-700 dark:text-celeste-300'
            }`}
          >
            <span>{error || actionMsg}</span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setActionMsg(null);
              }}
              className="font-mono underline cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        )}

        {/* Row 1: Tax Anomaly Scanner + Regulatory Deadlines Calendar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            className="lg:col-span-6 rounded-xl border border-graphite-200/90 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-crimson-600 dark:text-crimson-400" />
                  <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                    Escáner de Anomalías Tributarias
                  </h2>
                </div>
                <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-0.5">
                  Detección automática de factores fuera de rango, borradores pendientes y validaciones
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-crimson-600 dark:text-crimson-400 tabular-nums">
                {anomalies.length} hallazgos
              </span>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {anomalies.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-lg border border-graphite-200/80 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-950/70 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono font-bold ${
                          item.severity === 'CRITICO'
                            ? 'text-crimson-600 dark:text-crimson-400'
                            : item.severity === 'ADVERTENCIA'
                              ? 'text-rosegold-600 dark:text-rosegold-300'
                              : 'text-celeste-600 dark:text-celeste-400'
                        }`}
                      >
                        {item.severity}
                      </span>
                      <span className="text-graphite-400">·</span>
                      <span className="font-mono text-graphite-600 dark:text-graphite-300">
                        {item.mercado} · {item.code}
                      </span>
                    </div>
                    <div className="font-semibold text-graphite-900 dark:text-white">
                      {item.emisor}
                    </div>
                    <p className="text-graphite-600 dark:text-graphite-300 leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      item.severity === 'CRITICO'
                        ? 'text-crimson-500'
                        : item.severity === 'ADVERTENCIA'
                          ? 'text-rosegold-500'
                          : 'text-celeste-500'
                    }`}
                  />
                </div>
              ))}
              {!loading && anomalies.length === 0 && (
                <div className="p-6 text-center text-xs text-celeste-700 dark:text-celeste-300">
                  <ShieldCheck className="w-6 h-6 mx-auto mb-2" />
                  Sin anomalías detectadas en el portafolio regional.
                </div>
              )}
            </div>
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.05 }}
            className="lg:col-span-6 rounded-xl border border-graphite-200/90 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-celeste-600 dark:text-celeste-400" />
                  <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                    Calendario Regulatorio SII · SUNAT · DIAN
                  </h2>
                </div>
                <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-0.5">
                  Vencimientos normativos por bolsa regional
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-graphite-100 dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800">
                {(['ALL', 'CL', 'PE', 'CO'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDeadlineMarket(m)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono cursor-pointer transition-colors ${
                      deadlineMarket === m
                        ? 'bg-galaxy-900 text-white dark:bg-rosegold-300 dark:text-graphite-950 font-semibold'
                        : 'text-graphite-600 dark:text-graphite-300 hover:text-graphite-900 dark:hover:text-white'
                    }`}
                  >
                    {m === 'ALL' ? 'Todas' : m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {deadlines.map((dl) => (
                <div
                  key={dl.id}
                  className="p-3.5 rounded-lg border border-graphite-200/80 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-950/70 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-galaxy-700 dark:text-celeste-400">
                      {dl.market} · {dl.authority} · {dl.formCode}
                    </div>
                    <div className="font-semibold text-graphite-900 dark:text-white truncate mt-0.5">
                      {dl.title}
                    </div>
                    <div className="font-mono text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5 tabular-nums">
                      Vence: {dl.dueDate}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono text-sm font-bold tabular-nums ${
                        dl.status === 'URGENTE'
                          ? 'text-crimson-600 dark:text-crimson-400'
                          : dl.status === 'PROXIMO'
                            ? 'text-rosegold-600 dark:text-rosegold-300'
                            : 'text-celeste-600 dark:text-celeste-400'
                      }`}
                    >
                      {dl.daysRemaining}d
                    </div>
                    <div className="font-mono text-[10px] text-graphite-500 dark:text-graphite-400">
                      {dl.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        </div>

        {/* Row 2: Webhooks + API Keys */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Webhooks Manager */}
          <section className="lg:col-span-6 rounded-xl border border-graphite-200/90 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Webhook className="w-4 h-4 text-rosegold-600 dark:text-rosegold-300" />
              <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                Webhooks & Eventos Salientes
              </h2>
            </div>

            {session.permissions.manageUsers && (
              <form onSubmit={handleCreateWebhook} className="space-y-3 p-4 rounded-xl border border-graphite-200/80 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-950/60">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={whName}
                    onChange={(e) => setWhName(e.target.value)}
                    placeholder="Nombre (ej. ERP Contable BVL)"
                    className="h-9 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-xs text-graphite-900 dark:text-white"
                  />
                  <input
                    type="url"
                    required
                    value={whUrl}
                    onChange={(e) => setWhUrl(e.target.value)}
                    placeholder="https://api.empresa.com/nuam/hook"
                    className="h-9 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-xs font-mono text-graphite-900 dark:text-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_EVENTS.map((ev) => {
                      const checked = whEvents.includes(ev);
                      return (
                        <button
                          key={ev}
                          type="button"
                          onClick={() =>
                            setWhEvents((prev) =>
                              checked ? prev.filter((x) => x !== ev) : [...prev, ev]
                            )
                          }
                          className={`px-2 py-1 rounded text-[11px] font-mono border cursor-pointer transition-colors ${
                            checked
                              ? 'border-celeste-500 bg-celeste-50 dark:bg-celeste-950/50 text-celeste-700 dark:text-celeste-300 font-semibold'
                              : 'border-graphite-200 dark:border-graphite-700 text-graphite-500 dark:text-graphite-400'
                          }`}
                        >
                          {ev}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    disabled={creatingWh}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingWh ? 'Guardando...' : 'Registrar Webhook'}</span>
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {webhooks.map((wh) => (
                <div
                  key={wh.id}
                  className="p-3.5 rounded-lg border border-graphite-200/80 dark:border-graphite-800 bg-white dark:bg-graphite-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-graphite-900 dark:text-white">{wh.name}</div>
                    <div className="font-mono text-[11px] text-celeste-600 dark:text-celeste-400 truncate">
                      {wh.url}
                    </div>
                    <div className="font-mono text-[11px] text-graphite-500 dark:text-graphite-400 mt-1">
                      {wh.events.join(', ')} · {wh.lastStatus ? `HTTP ${wh.lastStatus}` : 'Sin envíos'} ({formatTs(wh.lastTriggeredAt)})
                    </div>
                  </div>
                  {session.permissions.manageUsers && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleTestWebhook(wh)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-celeste-300 dark:border-celeste-700 text-celeste-700 dark:text-celeste-300 hover:bg-celeste-50 dark:hover:bg-celeste-950/40 font-semibold cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Probar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWebhook(wh)}
                        aria-label={`Eliminar webhook ${wh.name}`}
                        className="p-1.5 rounded-lg text-graphite-500 hover:text-crimson-600 hover:bg-crimson-50 dark:hover:bg-crimson-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Corporate API Keys */}
          <section className="lg:col-span-6 rounded-xl border border-graphite-200/90 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-celeste-600 dark:text-celeste-400" />
              <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                Llaves API Corporativas (Integración B2B)
              </h2>
            </div>

            {session.permissions.manageUsers && (
              <form onSubmit={handleCreateApiKey} className="space-y-3 p-4 rounded-xl border border-graphite-200/80 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-950/60">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    placeholder="Nombre de integración"
                    className="h-9 px-3 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-xs text-graphite-900 dark:text-white"
                  />
                  <select
                    value={keyMarket}
                    onChange={(e) => setKeyMarket(e.target.value as MarketCode)}
                    className="h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-xs font-mono text-graphite-900 dark:text-white"
                  >
                    <option value="REGIONAL">REGIONAL</option>
                    <option value="CL">CL</option>
                    <option value="PE">PE</option>
                    <option value="CO">CO</option>
                  </select>
                  <select
                    value={keyScope}
                    onChange={(e) =>
                      setKeyScope(e.target.value as 'READ_ONLY' | 'OPERATIONS' | 'ADMIN')
                    }
                    className="h-9 px-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-xs font-mono text-graphite-900 dark:text-white"
                  >
                    <option value="READ_ONLY">READ_ONLY</option>
                    <option value="OPERATIONS">OPERATIONS</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingKey}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-400 text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingKey ? 'Emitiendo...' : 'Generar API Key'}</span>
                  </button>
                </div>
              </form>
            )}

            {revealedKey && (
              <div className="p-3.5 rounded-lg border border-rosegold-300 dark:border-rosegold-400/50 bg-rosegold-50 dark:bg-rosegold-400/10 text-xs space-y-1.5">
                <div className="font-semibold text-rosegold-700 dark:text-rosegold-200">
                  Copie esta llave ahora (solo se muestra una vez):
                </div>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-[11px] text-graphite-900 dark:text-white break-all">
                    {revealedKey}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(revealedKey);
                      setCopiedKey(true);
                      window.setTimeout(() => setCopiedKey(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-700 font-semibold cursor-pointer shrink-0"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5 text-celeste-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey ? 'Copiada' : 'Copiar'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="p-3.5 rounded-lg border border-graphite-200/80 dark:border-graphite-800 bg-white dark:bg-graphite-950/60 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-graphite-900 dark:text-white">{k.name}</div>
                    <div className="font-mono text-[11px] text-graphite-500 dark:text-graphite-300 mt-0.5">
                      {k.prefix}•••• · {k.marketScope} · {k.permissionScope}
                    </div>
                  </div>
                  {session.permissions.manageUsers && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteApiKey(k)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-crimson-200 dark:border-crimson-800 text-crimson-600 dark:text-crimson-400 hover:bg-crimson-50 dark:hover:bg-crimson-950/40 font-semibold cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Revocar</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Row 3: Active JWT Sessions Monitor */}
        <section className="rounded-xl border border-graphite-200/90 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden shadow-xs">
          <div className="p-5 border-b border-graphite-200/70 dark:border-graphite-800 flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-galaxy-700 dark:text-celeste-400" />
                <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                  Monitor de Sesiones JWT Activas
                </h2>
              </div>
              <p className="text-xs text-graphite-500 dark:text-graphite-300 mt-0.5">
                Tokens activos en servidor con revocación remota inmediata
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-celeste-700 dark:text-celeste-300 tabular-nums">
              {sessions.length} activas
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-graphite-50 dark:bg-graphite-950 border-b border-graphite-200 dark:border-graphite-800 font-mono text-[11px] text-graphite-600 dark:text-graphite-300">
                  <th className="py-3 px-5">USUARIO</th>
                  <th className="py-3 px-4">ROL / PLAZA</th>
                  <th className="py-3 px-4">TOKEN ID</th>
                  <th className="py-3 px-4">EMITIDO</th>
                  <th className="py-3 px-5 text-right">ACCIÓN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
                {sessions.map((s) => (
                  <tr key={s.tokenId} className="hover:bg-graphite-50/60 dark:hover:bg-graphite-800/40">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-graphite-900 dark:text-white">
                        {s.userName} {s.current ? '(Sesión Actual)' : ''}
                      </div>
                      <div className="font-mono text-[11px] text-graphite-500 dark:text-graphite-400">
                        {s.userEmail}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-rosegold-600 dark:text-rosegold-300">
                      {s.role.toUpperCase()} · {s.market}
                    </td>
                    <td className="py-3 px-4 font-mono text-graphite-600 dark:text-graphite-300">
                      {s.tokenId.slice(0, 14)}...
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-graphite-500 dark:text-graphite-400">
                      {formatTs(s.issuedAt)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {s.current ? (
                        <span className="font-mono text-celeste-600 dark:text-celeste-400 font-semibold">
                          ACTUAL
                        </span>
                      ) : session.permissions.manageUsers ? (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSession(s)}
                          className="px-2.5 py-1 rounded border border-crimson-200 dark:border-crimson-800 text-crimson-600 dark:text-crimson-400 hover:bg-crimson-50 dark:hover:bg-crimson-950/40 font-semibold cursor-pointer"
                        >
                          Revocar
                        </button>
                      ) : (
                        <span className="text-graphite-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
};
