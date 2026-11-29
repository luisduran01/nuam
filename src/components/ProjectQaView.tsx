import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FileText,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { getApiUrl, nuamApi } from '../lib/api.ts';
import type { AuthSession } from '../types/nuam.ts';

interface ProjectQaViewProps {
  session: AuthSession;
  onRefreshed: (session: AuthSession) => void;
}

interface LiveTestResult {
  id: string;
  objective: string;
  name: string;
  passed: boolean;
  durationMs: number;
  evidence: string;
}

const PITCH_PILLARS = [
  {
    step: '01 · Pregunta Ancla',
    title: '¿Cuánto cuesta un error manual en cierre tributario?',
    body: 'Cada año los equipos y brokers de NUAM invierten semanas digitando y cruzando manualmente DJ1948, PDFs heterogéneos, reportes IRS y emisores de dividendos, exponiéndose a que un solo error de factor invalide una declaración.',
  },
  {
    step: '02 · Impacto del Problema',
    title: 'Demoras, reprocesos y riesgo regulatorio',
    body: 'La gestión manual provoca pérdida de horas hombre, inconsistencias entre fuentes, errores de conversión de montos a factores, reprocesos completos de lotes, búsqueda difícil y brechas de control de acceso ante SII, SUNAT y DIAN.',
  },
  {
    step: '03 · Equipo de Desarrollo',
    title: 'Arhon Espinoza · Luis Duran · Vicente Cayuqueo (INACAP)',
    body: 'Equipo multidisciplinario bajo metodología Scrum (7 Sprints · 9 semanas): Arhon Espinoza (interfaz, CRUD, carga masiva, auth), Luis Duran (requisitos, modelo de datos, búsqueda, DJ1948, permisos, errores) y Vicente Cayuqueo (Backlog, arquitectura, conversión montos→factores, auditoría, QA y demo).',
  },
  {
    step: '04 · Solución Propuesta',
    title: 'Mantenedor de Calificaciones Tributarias NUAM',
    body: 'Plataforma web centralizada con autenticación JWT y RBAC, gestión y consulta multi-criterio de calificaciones, conversor de montos a factores (F8, F10, F15), carga masiva DJ1948 con corrección selectiva de errores y bitácora SHA-256.',
  },
  {
    step: '05 · Beneficios Clave',
    title: 'Precisión normativa, trazabilidad y seguridad',
    body: 'Validación automática RUT/RUC/NIT y factores ≤ 1.0, reprocesamiento exclusivo de filas con error, consultas parametrizadas ORM sin SQLi, políticas RLS en PostgreSQL y trazabilidad completa por usuario.',
  },
  {
    step: '06 · Invitación al Valor Agregado',
    title: 'Experimente la plataforma en vivo hoy',
    body: 'Pruebe una carga DJ1948 con errores intencionales, corrija solo las filas observadas, convierta montos a factores en segundos y ejecute nuestra verificación QA en esta misma vista.',
  },
];

const PRIORITIZATION_MATRIX = [
  { name: 'Validación automática de información', imp: 5, urg: 5, via: 5, impct: 5, total: 20 },
  { name: 'Carga masiva de archivos (DJ1948)', imp: 5, urg: 5, via: 5, impct: 5, total: 20 },
  { name: 'Conversión de montos a factores', imp: 5, urg: 5, via: 5, impct: 5, total: 20 },
  { name: 'Autenticación y permisos por usuario (RBAC)', imp: 5, urg: 5, via: 5, impct: 4, total: 19 },
  { name: 'Mantenedor de calificaciones tributarias', imp: 5, urg: 5, via: 4, impct: 5, total: 19 },
  { name: 'Registro de auditoría', imp: 4, urg: 4, via: 5, impct: 4, total: 17 },
  { name: 'Reporte de errores en cargas', imp: 4, urg: 4, via: 5, impct: 4, total: 17 },
  { name: 'Búsqueda y filtros multi-criterio', imp: 4, urg: 4, via: 5, impct: 4, total: 17 },
];

const SCRUM_SPRINTS = [
  { sprint: 'Sprint 1 (Sem 1)', stage: 'Análisis y planificación', team: 'Arhon: diagnóstico/alcance · Luis: req. funcionales · Vicente: Product Backlog' },
  { sprint: 'Sprint 2 (Sem 2)', stage: 'Diseño de la solución', team: 'Arhon: interfaz · Luis: modelo de datos · Vicente: flujo y arquitectura' },
  { sprint: 'Sprint 3 (Sem 3-4)', stage: 'Gestión de calificaciones', team: 'Arhon: creación/edición · Luis: búsqueda/vista · Vicente: eliminación/validaciones' },
  { sprint: 'Sprint 4 (Sem 5-6)', stage: 'Carga y procesamiento DJ1948', team: 'Arhon: carga masiva · Luis: procesamiento DJ1948 · Vicente: montos→factores' },
  { sprint: 'Sprint 5 (Sem 7)', stage: 'Seguridad y trazabilidad', team: 'Arhon: autenticación · Luis: permisos/controles · Vicente: auditoría' },
  { sprint: 'Sprint 6 (Sem 8)', stage: 'Pruebas y correcciones', team: 'Arhon: pruebas funcionales · Luis: validación datos · Vicente: rendimiento/seguridad/UX' },
  { sprint: 'Sprint 7 (Sem 9)', stage: 'Integración y entrega', team: 'Arhon: integración final · Luis: documentación · Vicente: demo y versión final' },
];

export const ProjectQaView: React.FC<ProjectQaViewProps> = ({ session, onRefreshed }) => {
  const [runningQa, setRunningQa] = useState(false);
  const [qaResults, setQaResults] = useState<LiveTestResult[]>([]);
  const [qaLastRun, setQaLastRun] = useState<string | null>(null);

  const runLiveSuite = async () => {
    setRunningQa(true);
    const out: LiveTestResult[] = [];

    const execCheck = async (
      id: string,
      objective: string,
      name: string,
      fn: () => Promise<string>
    ) => {
      const t0 = performance.now();
      try {
        const evidence = await fn();
        out.push({
          id,
          objective,
          name,
          passed: true,
          durationMs: Number((performance.now() - t0).toFixed(1)),
          evidence,
        });
      } catch (err) {
        out.push({
          id,
          objective,
          name,
          passed: false,
          durationMs: Number((performance.now() - t0).toFixed(1)),
          evidence: err instanceof Error ? err.message : 'Fallo en verificación',
        });
      }
    };

    await execCheck('QA-01', 'Obj. 2 Integración', 'Gateway API /api/health & Catálogo REST', async () => {
      const res = await fetch(getApiUrl('/api/health'));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { status: string; engine: string };
      return `status=${json.status} · ${json.engine}`;
    });

    await execCheck('QA-02', 'Obj. 1 Validaciones', 'Motor Tributario: RUT Módulo 11 válido vs inválido y suma > 1.0', async () => {
      const ok = await nuamApi.validateTaxId(
        { market: 'CL', rutEmisor: '97.004.000-5', factor8: 0.273972, factor10: 0.145, factor15: 0.05 },
        session
      );
      const bad = await nuamApi.validateTaxId(
        { market: 'CL', rutEmisor: '97.004.000-9', factor8: 0.7, factor10: 0.5, factor15: 0 },
        session
      );
      if (!ok.valid || bad.valid || !bad.factorWarning) {
        throw new Error('Regla de validación tributaria inconsistente');
      }
      return `RUT válido OK · RUT inválido rechazado · Alerta suma > 1.0 activa`;
    });

    await execCheck('QA-03', 'Obj. 1 Carga DJ1948', 'Pre-validación CSV mixto (1 fila válida + 1 fila observada)', async () => {
      const csv = [
        'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO',
        'Banco de Chile;97.004.000-5;CL;2025;Dividendos;100000000;0.25;0.1;0.05;VIGENTE',
        'Emisor Erróneo;12.345.678-0;CL;2025;Dividendos;-50;0.8;0.5;0.1;BORRADOR',
      ].join('\n');
      const preview = await nuamApi.previewDj1948Csv(session, csv, onRefreshed);
      if (preview.validRows !== 1 || preview.invalidRows !== 1) {
        throw new Error(`Esperado 1/1, recibido ${preview.validRows}/${preview.invalidRows}`);
      }
      return `Detectadas ${preview.validRows} válida y ${preview.invalidRows} errónea con detalle`;
    });

    await execCheck('QA-04', 'Obj. 3 Seguridad', 'Integridad SHA-256 / Merkle Root de Auditoría y Sesión JWT', async () => {
      const report = await nuamApi.verifyAuditIntegrity(session, onRefreshed);
      if (!report.verified) throw new Error('Integridad SHA-256 no verificada');
      return `Merkle ${report.merkleRoot} · ${report.validHashes}/${report.totalEntries} registros íntegros`;
    });

    await execCheck('QA-05', 'Obj. 4 Rendimiento', 'Concurrencia FX + Calendario Regulatorio + Escáner Anomalías', async () => {
      const [fx, deadlines, anomalies] = await Promise.all([
        nuamApi.convertFx({ amount: 1000000, from: 'CLP', to: 'USD' }),
        nuamApi.getDeadlines('ALL'),
        nuamApi.getAnomalies(session, onRefreshed),
      ]);
      return `1M CLP=${fx.converted} USD · ${deadlines.length} vencimientos · ${anomalies.length} anomalías`;
    });

    setQaResults(out);
    setQaLastRun(new Date().toISOString());
    setRunningQa(false);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header & Document Downloads */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-semibold tracking-[0.06em] text-rosegold-500 dark:text-rosegold-300 uppercase">
              Documentación Ejecutiva, Arquitectura & QA · INACAP — NUAM
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-graphite-900 dark:text-white tracking-[-0.025em] leading-[1.15] mt-1">
              Proyecto, Pitch y Plan de Pruebas Integral
            </h1>
            <p className="text-sm text-graphite-500 dark:text-graphite-300 mt-1 max-w-prose">
              Elevator Pitch, levantamiento con contraparte NUAM, matriz de priorización, cronograma Scrum, modelo de datos y verificación QA en vivo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/Informe_Final_NUAM_INACAP.docx"
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-rosegold-300 dark:hover:bg-rosegold-200 text-white dark:text-graphite-950 text-xs font-semibold transition-all shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Informe Final INACAP (.docx)</span>
            </a>
            <a
              href="/Presentacion_Pitch_NUAM_Plataforma_Tributaria.docx"
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-semibold text-graphite-800 dark:text-graphite-100 transition-all shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-rosegold-500 dark:text-rosegold-300" />
              <span>Presentación Pitch (.docx)</span>
            </a>
            <a
              href="/Informe_Evaluacion_3_NUAM_Plataforma_Tributaria.docx"
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800 text-xs font-semibold text-graphite-800 dark:text-graphite-100 transition-all shadow-xs"
            >
              <FileText className="w-3.5 h-3.5 text-celeste-600 dark:text-celeste-300" />
              <span>Informe Ev. 3 (.docx)</span>
            </a>
          </div>
        </div>

        {/* Elevator Pitch 6 Pillars */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300" />
            <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
              Elevator Pitch — Los 6 Pilares Ejecutivos
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {PITCH_PILLARS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-950/70 p-4 space-y-1.5"
              >
                <div className="font-mono text-[11px] font-bold text-rosegold-600 dark:text-rosegold-300">
                  {item.step}
                </div>
                <h3 className="font-display text-sm font-bold text-graphite-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-graphite-600 dark:text-graphite-300 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Solución Propuesta + Modelo de Datos + Priorización */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-celeste-600 dark:text-celeste-300" />
              <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                Solución Propuesta y Entidades del Modelo
              </h2>
            </div>
            <p className="text-xs text-graphite-600 dark:text-graphite-300 leading-relaxed">
              El <strong>Mantenedor de Calificaciones Tributarias NUAM</strong> centraliza inicio de sesión JWT, gestión y consulta multi-criterio de calificaciones, conversión de montos a factores, carga masiva DJ1948 con reporte comprensible y reprocesamiento de errores, administración RBAC de usuarios y auditoría SHA-256 mediante consultas parametrizadas.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono">
              {[
                'USUARIO',
                'ROL & USUARIO_ROL',
                'CALIFICACION_TRIBUTARIA',
                'CARGA_ARCHIVO',
                'DETALLE_CARGA',
                'AUDITORIA',
              ].map((entity) => (
                <div
                  key={entity}
                  className="px-3 py-2 rounded-lg border border-celeste-200 dark:border-celeste-800/60 bg-celeste-50/50 dark:bg-celeste-950/30 font-semibold text-galaxy-900 dark:text-celeste-200 text-center"
                >
                  {entity}
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-950 p-3 text-xs text-graphite-600 dark:text-graphite-300">
              <span className="font-semibold text-graphite-900 dark:text-white">Contraparte Entrevistada:</span>{' '}
              María Valentina Labra y Eduardo Leiva (NUAM) ·{' '}
              <span className="font-semibold text-graphite-900 dark:text-white">Problema Elegido:</span>{' '}
              Automatización de la carga y validación de información tributaria.
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300" />
              <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                Matriz de Priorización de Soluciones (Escala 1–5)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-graphite-200 dark:border-graphite-800 text-[10px] font-mono text-graphite-500">
                    <th className="py-2 pr-2">SOLUCIÓN</th>
                    <th className="py-2 px-1.5 text-center">IMP</th>
                    <th className="py-2 px-1.5 text-center">URG</th>
                    <th className="py-2 px-1.5 text-center">VIA</th>
                    <th className="py-2 px-1.5 text-center">IMPACTO</th>
                    <th className="py-2 pl-2 text-right">TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-100 dark:divide-graphite-800">
                  {PRIORITIZATION_MATRIX.map((row) => (
                    <tr key={row.name}>
                      <td className="py-1.5 pr-2 font-medium text-graphite-900 dark:text-white">
                        {row.name}
                      </td>
                      <td className="py-1.5 px-1.5 text-center font-mono">{row.imp}</td>
                      <td className="py-1.5 px-1.5 text-center font-mono">{row.urg}</td>
                      <td className="py-1.5 px-1.5 text-center font-mono">{row.via}</td>
                      <td className="py-1.5 px-1.5 text-center font-mono">{row.impct}</td>
                      <td className="py-1.5 pl-2 text-right font-mono font-bold text-celeste-600 dark:text-celeste-300">
                        {row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Equipo & Cronograma Scrum */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-celeste-600 dark:text-celeste-300" />
              <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                Cronograma Scrum (7 Sprints · 9 Semanas) — Arhon Espinoza, Luis Duran y Vicente Cayuqueo
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {SCRUM_SPRINTS.map((s) => (
              <div
                key={s.sprint}
                className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-950 p-3 space-y-1"
              >
                <div className="font-mono text-[11px] font-bold text-celeste-600 dark:text-celeste-300">
                  {s.sprint}
                </div>
                <div className="text-xs font-bold text-graphite-900 dark:text-white">{s.stage}</div>
                <div className="text-[11px] text-graphite-600 dark:text-graphite-300 leading-relaxed">
                  {s.team}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Plan de Pruebas + Ejecutor QA en Vivo */}
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-rosegold-500 dark:text-rosegold-300" />
              <div>
                <h2 className="font-display text-base font-bold text-graphite-900 dark:text-white">
                  Plan de Pruebas y Ejecutor de Verificación QA en Vivo
                </h2>
                <p className="text-xs text-graphite-500 dark:text-graphite-300">
                  Validación integral de funcionalidad, integración, seguridad, rendimiento y usabilidad
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={runningQa}
              onClick={() => void runLiveSuite()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-galaxy-900 hover:bg-galaxy-800 dark:bg-celeste-500 dark:hover:bg-celeste-400 text-white dark:text-graphite-950 text-xs font-semibold cursor-pointer disabled:opacity-60 self-start sm:self-auto shadow-xs"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningQa ? 'Ejecutando Suite QA...' : 'Ejecutar Protocolo QA en Vivo'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-950 p-4 space-y-2">
              <div className="font-display font-bold text-graphite-900 dark:text-white">
                Objetivo General & Objetivos Específicos
              </div>
              <p className="text-graphite-600 dark:text-graphite-300 leading-relaxed">
                Validar el funcionamiento integral del Mantenedor de Calificaciones Tributarias NUAM, comprobando que la solución sea funcional, segura, estable, eficiente y fácil de utilizar, garantizando el correcto procesamiento, almacenamiento y consulta de la información tributaria.
              </p>
              <ul className="list-disc pl-4 space-y-1 text-graphite-600 dark:text-graphite-300">
                <li>1. Login, gestión de calificaciones, carga masiva DJ1948, consultas, validaciones y auditoría.</li>
                <li>2. Integración UI, lógica de negocio, procesamiento y base de datos.</li>
                <li>3. Seguridad: autenticación, roles, permisos, sesiones, validación e inyección SQL.</li>
                <li>4. Rendimiento adecuado en consultas y cargas masivas.</li>
                <li>5. Usabilidad clara, sencilla y libre de errores.</li>
              </ul>
            </div>

            <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-950 p-4 space-y-2">
              <div className="font-display font-bold text-graphite-900 dark:text-white">
                Protocolo de Aplicación & Resultado Esperado
              </div>
              <p className="text-graphite-600 dark:text-graphite-300 leading-relaxed">
                <strong>Protocolo:</strong> Ambiente controlado con usuarios multi-rol, datos tributarios de prueba y archivos DJ1948 válidos e inválidos; comparación esperado vs obtenido, registro aprobado/rechazado con evidencias, documentación y re-prueba de errores.
              </p>
              <p className="text-graphite-600 dark:text-graphite-300 leading-relaxed">
                <strong>Resultado Esperado:</strong> Comprobar que la solución funciona correctamente, protege la información, integra sus componentes, mantiene rendimiento apropiado y brinda una experiencia de usuario confiable.
              </p>
            </div>
          </div>

          {qaResults.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl border border-celeste-200 dark:border-celeste-800/60 overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-celeste-50/70 dark:bg-galaxy-950/60 border-b border-celeste-200 dark:border-celeste-800/60 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-galaxy-900 dark:text-celeste-200">
                  <ShieldCheck className="w-4 h-4 text-celeste-600 dark:text-celeste-300" />
                  <span>
                    Evidencia de Ejecución en Vivo:{' '}
                    {qaResults.filter((r) => r.passed).length}/{qaResults.length} APROBADOS
                  </span>
                </span>
                {qaLastRun && (
                  <span className="font-mono text-[11px] text-graphite-500">
                    {new Date(qaLastRun).toLocaleTimeString('es-CL')}
                  </span>
                )}
              </div>
              <div className="divide-y divide-graphite-100 dark:divide-graphite-800">
                {qaResults.map((r) => (
                  <div
                    key={r.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white dark:bg-graphite-900"
                  >
                    <div className="flex items-start gap-2.5">
                      {r.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-celeste-600 dark:text-celeste-300 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-crimson-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-graphite-900 dark:text-white">
                          <span className="font-mono text-rosegold-600 dark:text-rosegold-300 mr-1.5">
                            [{r.id}]
                          </span>
                          {r.name}
                        </div>
                        <div className="text-[11px] text-graphite-500 dark:text-graphite-300 mt-0.5">
                          {r.objective} · {r.evidence}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-celeste-600 dark:text-celeste-300 shrink-0">
                      {r.passed ? 'PASS' : 'FAIL'} · {r.durationMs} ms
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
};
