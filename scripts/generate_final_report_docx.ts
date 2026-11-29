import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  TextWrappingType,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from 'docx';

// Paleta oficial INACAP (formato_inacap_7999851e.pdf)
const INACAP = {
  red: 'C8102E',
  redSoft: 'FDF2F4',
  charcoal: '33383F',
  charcoalLight: 'F4F5F7',
  text: '1F2328',
  muted: '57606A',
  border: 'D0D7DE',
  white: 'FFFFFF',
};

const FONT_MAIN = 'Calibri';
const FONT_MONO = 'Consolas';

function h1(num: string, title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    alignment: AlignmentType.CENTER,
    spacing: { before: 300, after: 140 },
    keepNext: true,
    children: [
      new TextRun({
        text: `${num} ${title}`,
        bold: true,
        color: INACAP.red,
        font: FONT_MAIN,
        size: 32, // 16pt centered red heading matching INACAP template
      }),
    ],
  });
}

function h2(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    spacing: { before: 220, after: 90 },
    keepNext: true,
    children: [
      new TextRun({
        text: title,
        bold: true,
        color: INACAP.red,
        font: FONT_MAIN,
        size: 25, // 12.5pt left-aligned red subheading matching INACAP template
      }),
    ],
  });
}

function p(
  text: string,
  opts: { boldPrefix?: string; spaceAfter?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}
): Paragraph {
  const children: TextRun[] = [];
  if (opts.boldPrefix) {
    children.push(
      new TextRun({
        text: opts.boldPrefix,
        bold: true,
        color: INACAP.text,
        font: FONT_MAIN,
        size: 21,
      })
    );
  }
  children.push(
    new TextRun({
      text,
      color: INACAP.text,
      font: FONT_MAIN,
      size: 21,
    })
  );
  return new Paragraph({
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    spacing: { after: opts.spaceAfter ?? 110, line: 276 },
    children,
  });
}

function dashItem(lead: string, body: string): Paragraph {
  return new Paragraph({
    spacing: { after: 75, line: 260 },
    indent: { left: 260, hanging: 180 },
    alignment: AlignmentType.JUSTIFIED,
    children: [
      new TextRun({ text: '-  ', bold: true, color: INACAP.red, font: FONT_MAIN, size: 21 }),
      new TextRun({ text: lead, bold: true, color: INACAP.text, font: FONT_MAIN, size: 21 }),
      new TextRun({ text: body, color: INACAP.text, font: FONT_MAIN, size: 21 }),
    ],
  });
}

function callout(title: string, body: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: INACAP.redSoft, type: ShadingType.CLEAR },
            margins: { top: 130, bottom: 130, left: 190, right: 170 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              right: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              left: { style: BorderStyle.SINGLE, size: 22, color: INACAP.red },
            },
            children: [
              new Paragraph({
                spacing: { after: 55 },
                children: [
                  new TextRun({ text: title, bold: true, color: INACAP.red, font: FONT_MAIN, size: 21 }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.JUSTIFIED,
                spacing: { after: 0, line: 255 },
                children: [
                  new TextRun({ text: body, color: INACAP.text, font: FONT_MAIN, size: 20 }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function codeBlock(lines: string[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: INACAP.charcoalLight, type: ShadingType.CLEAR },
            margins: { top: 110, bottom: 110, left: 160, right: 160 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              right: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              left: { style: BorderStyle.SINGLE, size: 16, color: INACAP.charcoal },
            },
            children: lines.map(
              (line) =>
                new Paragraph({
                  spacing: { after: 28, line: 220 },
                  children: [
                    new TextRun({
                      text: line,
                      font: FONT_MONO,
                      size: 17,
                      color: INACAP.text,
                    }),
                  ],
                })
            ),
          }),
        ],
      }),
    ],
  });
}

function makeTable(headers: string[], rows: string[][], colWidths?: number[]): Table {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (headerText, idx) =>
        new TableCell({
          shading: { fill: INACAP.charcoal, type: ShadingType.CLEAR },
          margins: { top: 100, bottom: 100, left: 110, right: 110 },
          width: colWidths?.[idx]
            ? { size: colWidths[idx], type: WidthType.PERCENTAGE }
            : undefined,
          borders: {
            top: { style: BorderStyle.SINGLE, size: 6, color: INACAP.charcoal },
            bottom: { style: BorderStyle.SINGLE, size: 14, color: INACAP.red },
            left: { style: BorderStyle.SINGLE, size: 4, color: INACAP.charcoal },
            right: { style: BorderStyle.SINGLE, size: 4, color: INACAP.charcoal },
          },
          children: [
            new Paragraph({
              spacing: { after: 0 },
              children: [
                new TextRun({
                  text: headerText,
                  bold: true,
                  color: INACAP.white,
                  font: FONT_MAIN,
                  size: 19,
                }),
              ],
            }),
          ],
        })
    ),
  });

  const bodyRows = rows.map(
    (cells, rIdx) =>
      new TableRow({
        cantSplit: true,
        children: cells.map(
          (val, cIdx) =>
            new TableCell({
              shading: {
                fill: rIdx % 2 === 1 ? INACAP.charcoalLight : INACAP.white,
                type: ShadingType.CLEAR,
              },
              margins: { top: 85, bottom: 85, left: 110, right: 110 },
              width: colWidths?.[cIdx]
                ? { size: colWidths[cIdx], type: WidthType.PERCENTAGE }
                : undefined,
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
                left: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
                right: { style: BorderStyle.SINGLE, size: 4, color: INACAP.border },
              },
              children: [
                new Paragraph({
                  spacing: { after: 0, line: 235 },
                  children: [
                    new TextRun({
                      text: val,
                      bold: cIdx === 0,
                      color: cIdx === 0 ? INACAP.charcoal : INACAP.text,
                      font: FONT_MAIN,
                      size: 18,
                    }),
                  ],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...bodyRows],
  });
}

function spacer(after = 110): Paragraph {
  return new Paragraph({ spacing: { after }, children: [] });
}

function embedFigure(
  filePath: string,
  type: 'jpg' | 'png',
  width: number,
  height: number,
  caption: string
): Paragraph[] {
  if (!fs.existsSync(filePath)) return [];
  const bytes = fs.readFileSync(filePath);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 90, after: 55 },
      children: [
        new ImageRun({
          data: bytes,
          type,
          transformation: { width, height },
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: caption,
          italics: true,
          color: INACAP.muted,
          font: FONT_MAIN,
          size: 18,
        }),
      ],
    }),
  ];
}

async function generateFinalReport() {
  const rootDir = process.cwd();
  const outPath = path.join(rootDir, 'public/Informe_Final_NUAM_INACAP.docx');

  const headerImgPath = path.join(rootDir, 'public/assets/inacap/header.png');
  const footerImgPath = path.join(rootDir, 'public/assets/inacap/footer.png');
  const backcoverImgPath = path.join(rootDir, 'public/assets/inacap/backcover.png');

  const problemImg = path.join(rootDir, 'public/assets/aistudio/image_e4573ef7.png');
  const matrixImg = path.join(rootDir, 'public/assets/aistudio/202609141335336aa7f82508df0_e8510034.png');
  const ganttImg = path.join(rootDir, 'public/assets/aistudio/202610191239576ad60f9d2914f_4ff5d0f8.png');
  const loginShot = path.join(rootDir, 'public/assets/aistudio/Captura_de_pantalla_2026-10-31_100053_f508acba.png');
  const dashShot = path.join(rootDir, 'public/assets/aistudio/Captura_de_pantalla_2026-10-31_100248_65536ab4.png');

  const headerBytes = fs.readFileSync(headerImgPath);
  const footerBytes = fs.readFileSync(footerImgPath);
  const backcoverBytes = fs.existsSync(backcoverImgPath) ? fs.readFileSync(backcoverImgPath) : null;

  // Portada oficial formato INACAP
  const coverChildren: Array<Paragraph | Table> = [
    spacer(900),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: 'MANTENEDOR DE CALIFICACIONES TRIBUTARIAS NUAM',
          bold: true,
          color: INACAP.red,
          font: FONT_MAIN,
          size: 42, // 21pt bold red centered
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: 'Solución Informática para la Gestión, Carga Masiva DJ1948 y Validación Tributaria Regional',
          color: INACAP.red,
          font: FONT_MAIN,
          size: 28, // 14pt red subtitle
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 120, after: 480 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 8, color: INACAP.red },
      },
      children: [],
    }),
    new Paragraph({
      spacing: { after: 90 },
      children: [
        new TextRun({ text: 'NOMBRE: ', color: INACAP.text, font: FONT_MAIN, size: 22 }),
        new TextRun({
          text: 'Arhon Espinoza, Vicente Cayuqueo, Luis Duran',
          color: INACAP.text,
          font: FONT_MAIN,
          size: 22,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 90 },
      children: [
        new TextRun({ text: 'CARRERA: ', color: INACAP.text, font: FONT_MAIN, size: 22 }),
        new TextRun({ text: 'Ing. En Informática', color: INACAP.text, font: FONT_MAIN, size: 22 }),
      ],
    }),
    new Paragraph({
      spacing: { after: 90 },
      children: [
        new TextRun({ text: 'ASIGNATURA: ', color: INACAP.text, font: FONT_MAIN, size: 22 }),
        new TextRun({ text: 'Ingeniería de Software', color: INACAP.text, font: FONT_MAIN, size: 22 }),
      ],
    }),
    new Paragraph({
      spacing: { after: 90 },
      children: [
        new TextRun({ text: 'PROFESOR: ', color: INACAP.text, font: FONT_MAIN, size: 22 }),
        new TextRun({ text: 'Oscarina Sanabria', color: INACAP.text, font: FONT_MAIN, size: 22 }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({ text: 'FECHA: ', color: INACAP.text, font: FONT_MAIN, size: 22 }),
        new TextRun({ text: '03/12/2026', color: INACAP.text, font: FONT_MAIN, size: 22 }),
      ],
    }),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  // Cuerpo del informe (Introducción -> Desarrollo -> Conclusiones -> Referencias)
  const bodyChildren: Array<Paragraph | Table> = [
    // 1. INTRODUCCIÓN
    h1('1', 'Introducción'),
    p(
      'La integración bursátil regional NUAM, que articula los mercados de valores de Santiago (Chile), Lima (Perú) y Colombia, exige procesos tributarios precisos, auditables y oportunos para respaldar las declaraciones juradas anuales de dividendos, retiros y créditos fiscales de emisores y corredores. Cada cierre de ejercicio tributario involucra la consolidación de miles de registros provenientes de fuentes heterogéneas que deben transformarse en calificaciones tributarias válidas bajo las normativas del Servicio de Impuestos Internos (SII — DJ1948), la Superintendencia Nacional de Aduanas y de Administración Tributaria (SUNAT) y la Dirección de Impuestos y Aduanas Nacionales (DIAN).'
    ),
    p(
      'El presente informe final documenta el desarrollo integral del Mantenedor de Calificaciones Tributarias NUAM, desde el diagnóstico inicial del proceso productivo de la empresa y el levantamiento de requerimientos con su contraparte, hasta la arquitectura tecnológica implementada, el modelo relacional normalizado de base de datos, los controles de seguridad, la dinámica de trabajo colaborativo bajo metodología Scrum, la configuración reproducible del entorno, la ejecución del plan de pruebas, el análisis comparativo de resultados y las recomendaciones de mejora continua.'
    ),

    // 2. DIAGNÓSTICO INICIAL DEL PROCESO PRODUCTIVO DE LA EMPRESA
    h1('2', 'Diagnóstico Inicial del Proceso Productivo de la Empresa'),
    h2('2.1 Contexto Operativo y Levantamiento de Requerimientos'),
    p(
      'El diagnóstico inicial del proceso productivo tributario en NUAM se efectuó mediante una entrevista estructurada de levantamiento de requerimientos con María Valentina Labra y Eduardo Leiva, representantes de la contraparte NUAM, conducida por el equipo de análisis. En dicha instancia se analizó el flujo anual de gestión y clasificación fiscal para los brokers, identificando las áreas participantes, las fuentes de información involucradas y las herramientas empleadas.'
    ),
    dashItem(
      'Fuentes de información múltiples y heterogéneas: ',
      'el proceso productivo recopila datos desde Declaraciones Juradas 1948 (DJ1948), certificados emitidos por empresas y corredores en documentos PDF sin estructura estandarizada, reportes provenientes del IRS y antecedentes directos de sociedades emisoras de dividendos.'
    ),
    dashItem(
      'Trabajo manual intensivo: ',
      'la extracción, digitación, interpretación y cruce de datos entre fuentes se realizaba mediante operaciones manuales y planillas aisladas, demandando semanas de dedicación durante el período anual de operación renta.'
    ),
    dashItem(
      'Inconsistencias y falta de trazabilidad: ',
      'al consolidar grandes volúmenes de información surgían divergencias entre fuentes, registros duplicados, errores en la conversión de montos tributarios a factores y dificultad para localizar calificaciones históricas o identificar al responsable de cada modificación.'
    ),

    h2('2.2 Problemática Identificada y Selección del Problema Central'),
    p(
      'A partir del diagnóstico se delimitaron dos problemáticas críticas con alto impacto en las necesidades TI de la organización: (1) Carga y validación de información, y (2) Control de acceso y trazabilidad. Tras evaluar su impacto operativo y viabilidad tecnológica, el equipo seleccionó como problema central la automatización de la carga y validación de información tributaria.'
    ),
    ...embedFigure(
      problemImg,
      'png',
      470,
      288,
      'Figura 1. Problemas identificados y definición del problema central del proyecto NUAM.'
    ),

    h2('2.3 Matriz de Priorización de Soluciones'),
    p(
      'Para orientar el desarrollo iterativo hacia los módulos de mayor valor operativo, se construyó una matriz de priorización evaluando cada requerimiento funcional según cuatro criterios (Importancia, Urgencia, Viabilidad e Impacto, en escala de 1 a 5):'
    ),
    makeTable(
      ['Funcionalidad Evaluada', 'Importancia', 'Urgencia', 'Viabilidad', 'Impacto', 'Puntaje Total'],
      [
        ['Validación automática de información', '5', '5', '5', '5', '20'],
        ['Carga masiva de archivos (DJ1948)', '5', '5', '5', '5', '20'],
        ['Conversión de montos a factores', '5', '5', '5', '5', '20'],
        ['Autenticación y permisos por usuario', '5', '5', '5', '4', '19'],
        ['Mantenedor de calificaciones tributarias', '5', '5', '4', '5', '19'],
        ['Registro de auditoría', '4', '4', '5', '4', '17'],
        ['Reporte de errores en cargas', '4', '4', '5', '4', '17'],
        ['Búsqueda y filtros multi-criterio', '4', '4', '5', '4', '17'],
      ],
      [44, 11, 11, 11, 11, 12]
    ),
    spacer(80),
    ...embedFigure(
      matrixImg,
      'png',
      540,
      270,
      'Figura 2. Matriz de Priorización de Soluciones para el Mantenedor de Calificaciones Tributarias NUAM.'
    ),

    // 3. ANTECEDENTES, OBJETIVOS Y PROPUESTA DE SOLUCIÓN
    h1('3', 'Antecedentes, Objetivos y Propuesta de Solución'),
    h2('3.1 Antecedentes Normativos y Tecnológicos'),
    p(
      'La operación tributaria integrada requiere validar identificadores fiscales heterogéneos y reglas de imputación propias de cada jurisdicción: en Chile (SII), el RUT validado mediante algoritmo Módulo 11 y la Declaración Jurada 1948 sobre retiros, remesas y dividendos distribuidos con factores de crédito (Factor 8), retención (Factor 10) y otros conceptos (Factor 15), cuya suma no puede exceder 1.000000; en Perú (SUNAT), el RUC de 11 dígitos con prefijos legales 10, 15, 17 y 20; y en Colombia (DIAN), el NIT estructurado con dígito de verificación.'
    ),

    h2('3.2 Objetivos del Proyecto'),
    p(
      'Implementar una plataforma web centralizada, segura y auditable para automatizar la gestión, conversión, validación y carga masiva de calificaciones tributarias de NUAM en los mercados de Santiago, Lima y Colombia.',
      { boldPrefix: 'Objetivo General: ' }
    ),
    dashItem('Objetivo Específico 1: ', 'Centralizar la creación, edición, clonación anual, aprobación, presentación y consulta multi-criterio de calificaciones tributarias.'),
    dashItem('Objetivo Específico 2: ', 'Automatizar la validación algorítmica de RUT/RUC/NIT, la conversión de montos tributarios a factores (F8, F10, F15) con regla de redondeo o truncamiento y la carga masiva DJ1948 con pre-validación y reprocesamiento selectivo de filas con error.'),
    dashItem('Objetivo Específico 3: ', 'Resguardar la integridad de la información mediante autenticación JWT, control de acceso basado en roles (RBAC), políticas de seguridad a nivel de fila (RLS) y bitácora inmutable con huella criptográfica SHA-256.'),

    h2('3.3 Solución Propuesta e Interfaces del Sistema'),
    p(
      'Se implementó el Mantenedor de Calificaciones Tributarias NUAM como una aplicación web desacoplada de alto rendimiento. Sus interfaces cubren integralmente los flujos del negocio tributario:'
    ),
    dashItem('Inicio de Sesión Corporativo (FrontendLoginGate): ', 'autenticación dual mediante credenciales JWT verificadas en servidor y soporte para federación Supabase Auth, además de acceso directo al Portal Web Backend (/backend-portal).'),
    dashItem('Panel Ejecutivo, Analítica y Conversor/Simulador (DashboardView): ', 'indicadores consolidados por mercado (CL, PE, CO), ejercicio anual y estado; gráficos interactivos; verificador de integridad Merkle SHA-256; calendario de vencimientos SII/SUNAT/DIAN; y simulador bidireccional que permite tanto proyectar montos a partir de factores como convertir montos tributarios a factores DJ1948.'),
    dashItem('Mantenedor de Calificaciones Tributarias (QualificationsView y QualificationModal): ', 'gestión completa con búsqueda combinada por texto (emisor, RUT/RUC/NIT, tipo de renta), mercado, estado, ejercicio anual y monto mínimo; validación en línea del identificador fiscal; conversor integrado de Montos → Factores (redondeo/truncamiento a 6 decimales); acciones masivas (aprobar/presentar); clonación al ejercicio siguiente; e historial de revisiones por campo.'),
    dashItem('Carga Masiva DJ1948 y Reprocesamiento Selectivo (Dj1948View): ', 'carga mediante arrastrar y soltar (.csv/.txt), descarga de plantilla oficial, constructor visual de filas, pre-validación línea por línea sin persistencia previa, registro detallado por fila (DETALLE_CARGA) y editor en línea para corregir y reprocesar exclusivamente los registros con error sin duplicar los válidos, junto con la emisión de certificados oficiales con folio y sello SHA-256.'),
    dashItem('Reportes en Tiempo Real, Centro de Gobierno, Usuarios, Asistente IA y API Hub: ', 'sincronización en vivo (SSE/Realtime) con exportación CSV/JSON/PDF y conversor multi-moneda FX (CLP, PEN, COP, USD); administración de Webhooks, API Keys y sesiones JWT activas; escáner automático de anomalías; administración RBAC de usuarios (Administrador, Operador, Consultor y Cliente); asistente contextualizado por mercado con ocultamiento de PII; consola REST OpenAPI 3.0.3; y vista de Proyecto y Plan QA con ejecutor en vivo.'),

    h2('3.4 Lineamientos Estéticos y Consistencia Visual'),
    p(
      'Tanto la aplicación SPA en React/Tailwind CSS como el Portal Backend SSR en Django (/backend-portal) comparten una identidad visual corporativa uniforme articulada en seis colores institucionales (Oro Rosa #B96A60, Azul Galaxia #0B184B, Celeste #0284C7, Rojo Carmesí #E11D48, Gris Claro #F1F4F8 y Negro Grafito #11141C), tipografía jerárquica (Manrope, Plus Jakarta Sans y JetBrains Mono con cifras tabulares para montos y factores), soporte nativo para modo Claro/Oscuro y atajos de teclado (Ctrl+K).'
    ),
    ...embedFigure(
      loginShot,
      'png',
      500,
      239,
      'Figura 3. Interfaz de inicio de sesión corporativo del Mantenedor de Calificaciones Tributarias NUAM.'
    ),
    ...embedFigure(
      dashShot,
      'png',
      500,
      243,
      'Figura 4. Panel de control tributario ejecutivo con métricas consolidadas y trazabilidad reciente.'
    ),

    // 4. ARQUITECTURA, BASE DE DATOS Y OPTIMIZACIÓN
    h1('4', 'Arquitectura, Diseño de Base de Datos y Optimización'),
    h2('4.1 Arquitectura Tecnológica Integral'),
    makeTable(
      ['Capa Tecnológica', 'Tecnologías y Versiones', 'Responsabilidad en el Sistema'],
      [
        ['Frontend SPA', 'React 19.0.1 · TypeScript 7.0.2 · Vite 8.3.0 · Tailwind CSS 4.3.3 · Motion · Lucide', 'Interfaz modular de 12 componentes, manejo de sesión JWT con auto-refresco y validación reactiva.'],
        ['Gateway API Node.js', 'Node.js 22 · Express 5.3.0 · tsx · OpenAPI 3.0.3', 'Servicio unificado en puerto 3000, validación RUT/RUC/NIT, reprocesamiento parcial DJ1948, FX, anomalías, Webhooks y auditoría Merkle.'],
        ['Backend Django', 'Python 3 · Django 5.1 · Django REST Framework · SimpleJWT · WhiteNoise · Gunicorn', 'ORM relacional PostgreSQL, panel administrativo corporativo (/admin/), Portal Backend SSR y señales de sincronización.'],
        ['Base de Datos Cloud', 'PostgreSQL en Supabase (PgBouncer 6543 / Directo 5432) · RLS · Realtime', 'Persistencia transaccional ACID, políticas Row Level Security por rol y transmisión CDC en tiempo real.'],
        ['Despliegue Cloud', 'Vercel Serverless (Frontend + /api/auth/frontend-access + Django WSGI)', 'Entrega CDN global, funciones serverless sin estado e hidratación automática desde Supabase.'],
      ],
      [20, 38, 42]
    ),

    h2('4.2 Estructura Relacional de la Base de Datos'),
    p(
      'El modelo de datos se diseñó en Django ORM (django_backend/core/models.py) y se despliega sobre PostgreSQL en Supabase. Todas las llaves primarias emplean UUID v4 no secuencial para impedir ataques de enumeración, los montos utilizan tipo exacto DECIMAL(16,2) y los factores tributarios DECIMAL(10,6), evitando imprecisiones de punto flotante.'
    ),
    makeTable(
      ['Tabla / Entidad', 'Llaves y Relaciones', 'Atributos Clave', 'Índices B-Tree Implementados'],
      [
        ['nuam_users (USUARIO / ROL)', 'id UUID PK · auth_uid UUID UNIQUE', 'email (UNIQUE), full_name, role (admin/operador/consultor/cliente), market, active, last_login_at', 'idx_user_role_mkt_act (role, market, active)\nidx_user_auth_uid (auth_uid WHERE NOT NULL)'],
        ['tax_qualifications (CALIFICACION_TRIBUTARIA)', 'id UUID PK · owner_id FK -> nuam_users (ON DELETE SET NULL)', 'emisor, rut_emisor, mercado (CL/PE/CO), ejercicio, tipo_renta, monto_bruto DECIMAL(16,2), factor_8/10/15 DECIMAL(10,6), estado', 'idx_qual_mkt_yr_st (mercado, ejercicio, estado)\nidx_qual_rut_mkt (rut_emisor, mercado)\nidx_qual_updated (updated_at DESC)'],
        ['dj1948_batches (CARGA_ARCHIVO / DETALLE_CARGA)', 'id UUID PK · owner_id FK -> nuam_users (ON DELETE SET NULL)', 'display_id, file_name, ejercicio, process_type, processed_count, success_count, error_count, estado, detalle por fila', 'idx_dj_yr_st (ejercicio, estado)\nidx_dj_created (created_at DESC)'],
        ['audit_logs (AUDITORIA)', 'id UUID PK · user_id lógico', 'action, module, user_name, ip_address, hash_code (#SHA256-8), detail, created_at', 'idx_audit_mod_act (module, action)\nidx_audit_created (created_at DESC)'],
      ],
      [22, 24, 29, 25]
    ),

    h2('4.3 Principios de Normalización y Optimización de Rendimiento'),
    dashItem('Primera Forma Normal (1FN): ', 'todos los atributos son atómicos y monovaluados; los factores 8, 10 y 15 residen en columnas tipadas independientes.'),
    dashItem('Segunda Forma Normal (2FN): ', 'el uso de llaves primarias simples UUID v4 en todas las tablas elimina cualquier dependencia funcional parcial.'),
    dashItem('Tercera Forma Normal (3FN) y Trazabilidad Histórica: ', 'se separan las entidades de usuarios, calificaciones, cargas y auditoría mediante llaves foráneas con ON DELETE SET NULL. En auditoría y cargas se conservan copias nominales inmutables (created_by_name, uploaded_by_name, user_name) para garantizar que la desvinculación de un usuario jamás altere registros fiscales históricos.'),
    dashItem('Optimización de Consultas y Pooling Serverless: ', 'la migración 0003_database_indexes.py y supabase/schema.sql crean 8 índices compuestos B-tree alineados con los filtros más frecuentes y las políticas RLS. Adicionalmente, settings.py detecta el puerto 6543 de PgBouncer y configura DISABLE_SERVER_SIDE_CURSORS=True y CONN_MAX_AGE=0 para evitar agotamiento de conexiones.'),

    // 5. SEGURIDAD, COLABORACIÓN EN EQUIPO Y CONFIGURACIÓN DEL ENTORNO
    h1('5', 'Seguridad, Trabajo en Equipo y Configuración del Entorno'),
    h2('5.1 Patrones de Seguridad Implementados'),
    makeTable(
      ['Mecanismo de Seguridad', 'Implementación Técnica en NUAM', 'Amenaza Mitigada'],
      [
        ['Hashing Criptográfico con Salt', 'crypto.scryptSync (salt 16B, clave 64B) en Node/Vercel y PBKDF2-SHA256 en Django.', 'Compromiso de credenciales mediante fuerza bruta o tablas arcoíris.'],
        ['Comparación Tiempo Constante', 'crypto.timingSafeEqual en verificación de secretos y tokens HMAC.', 'Ataques de canal lateral por medición de tiempo (Timing Attacks).'],
        ['Sesiones JWT y Revocación', 'Tokens HS256 (acceso 60 min, refresco 7 días) con visor y revocación inmediata.', 'Secuestro prolongado de sesiones y acceso residual tras cierre.'],
        ['RBAC Multicapa (4 Roles)', 'Guardias en UI, middleware Express y permisos DRF (IsNuamAdmin / IsNuamOperatorOrAdmin).', 'Escalamiento horizontal o vertical de privilegios.'],
        ['Row Level Security (RLS)', 'Políticas PostgreSQL en supabase/schema.sql basadas en auth.uid() y rol.', 'Lectura o escritura directa no autorizada vía API pública Supabase.'],
        ['Consultas Parametrizadas ORM', 'Django ORM + Serializers DRF + validación tipada estricta en TypeScript.', 'Inyección SQL (SQLi) e inconsistencia de datos numéricos.'],
        ['Cabeceras HTTP, CORS y CSRF', 'HSTS, HttpOnly, SameSite=Lax, X_FRAME_OPTIONS=DENY y orígenes CORS acotados.', 'XSS, Clickjacking, CSRF y ataques Man-in-the-Middle.'],
        ['Protección PII en IA + Auditoría Merkle', 'Omisión deliberada de rut_emisor hacia Groq Cloud + huella SHA-256 con raíz Merkle.', 'Exposición de datos sensibles y repudio de operaciones críticas.'],
      ],
      [25, 45, 30]
    ),

    h2('5.2 Dinámica de Equipo, Scrum y Control de Versiones en GitHub'),
    p(
      'El desarrollo se ejecutó bajo metodología Scrum durante 9 semanas distribuidas en 7 sprints en el repositorio colaborativo github.com/luisduran01/nuam. La estructura de carpetas desacopla claramente las responsabilidades (src/, server.ts, django_backend/, supabase/, api/ y scripts/) manteniendo contratos de tipos compartidos en src/types/nuam.ts y resguardando las credenciales mediante .gitignore y .env.example.'
    ),
    makeTable(
      ['Sprint y Plazo', 'Etapa del Proyecto', 'Distribución de Responsabilidades del Equipo'],
      [
        ['Sprint 1 (Sem. 1)', 'Análisis y planificación', 'Arhon Espinoza: diagnóstico y alcance · Luis Duran: requisitos funcionales y no funcionales · Vicente Cayuqueo: Product Backlog y priorización.'],
        ['Sprint 2 (Sem. 2)', 'Diseño de la solución', 'Arhon Espinoza: diseño de interfaz · Luis Duran: modelo de datos · Vicente Cayuqueo: flujo de ingreso/consulta y arquitectura inicial.'],
        ['Sprint 3 (Sem. 3–4)', 'Gestión de calificaciones', 'Arhon Espinoza: creación y modificación · Luis Duran: búsqueda y visualización · Vicente Cayuqueo: eliminación y validaciones.'],
        ['Sprint 4 (Sem. 5–6)', 'Carga y procesamiento tributario', 'Arhon Espinoza: carga masiva de archivos · Luis Duran: procesamiento DJ1948 · Vicente Cayuqueo: conversión de montos a factores y validación.'],
        ['Sprint 5 (Sem. 7)', 'Seguridad y trazabilidad', 'Arhon Espinoza: autenticación · Luis Duran: permisos y controles de acceso · Vicente Cayuqueo: registro de operaciones y auditoría.'],
        ['Sprint 6 (Sem. 8)', 'Pruebas y correcciones', 'Arhon Espinoza: pruebas funcionales · Luis Duran: validación de datos y corrección de errores · Vicente Cayuqueo: rendimiento, seguridad y UX.'],
        ['Sprint 7 (Sem. 9)', 'Integración y entrega', 'Arhon Espinoza: integración final · Luis Duran: documentación · Vicente Cayuqueo: demostración y versión final.'],
      ],
      [18, 22, 60]
    ),
    spacer(80),
    ...embedFigure(
      ganttImg,
      'png',
      540,
      268,
      'Figura 5. Cronograma de trabajo Scrum (9 semanas, 7 sprints) ejecutado por el equipo.'
    ),

    h2('5.3 Configuración Paso a Paso del Entorno y Documentación Técnica'),
    p(
      'La implementación se encuentra documentada en /README.md (arquitectura integral, despliegue y comandos), /django_backend/README.md (configuración Python/Django y variables), /.env.example (listado de variables sin secretos) y la especificación OpenAPI 3.0.3 en /api/openapi.json:'
    ),
    codeBlock([
      '# 1. Instalación y puesta en marcha del Frontend SPA y Gateway API (Puerto 3000)',
      'git clone https://github.com/luisduran01/nuam.git && cd nuam',
      'cp .env.example .env',
      'npm install',
      'npm run dev                  # Levanta Vite + Express en http://0.0.0.0:3000',
      '',
      '# 2. Configuración del Backend Python/Django y migraciones PostgreSQL (Supabase)',
      'cd django_backend && python3 -m venv .venv && source .venv/bin/activate',
      'pip install -r requirements.txt',
      'python manage.py migrate',
      'python manage.py collectstatic --noinput',
      'python manage.py runserver 0.0.0.0:8000',
      '',
      '# 3. Aplicación de políticas RLS, Realtime e índices en Supabase SQL Editor',
      '# Ejecutar el contenido completo de supabase/schema.sql.',
    ]),

    // 6. PLAN DE PRUEBAS, EJECUCIÓN Y VALIDACIÓN DE RESULTADOS
    h1('6', 'Plan de Pruebas, Ejecución del Protocolo y Validación de Resultados'),
    h2('6.1 Definición del Plan de Pruebas y Protocolo de Aplicación'),
    callout(
      'Objetivo General del Plan de Pruebas',
      'Validar el funcionamiento integral del Mantenedor de Calificaciones Tributarias NUAM, comprobando que la solución sea funcional, segura, estable, eficiente y fácil de utilizar, garantizando el correcto procesamiento, almacenamiento y consulta de la información tributaria.'
    ),
    spacer(90),
    dashItem('Objetivo Específico 1: ', 'Verificar el correcto funcionamiento del inicio de sesión, gestión de calificaciones, carga masiva DJ1948, consultas, validaciones y auditoría.'),
    dashItem('Objetivo Específico 2: ', 'Comprobar la correcta integración entre la interfaz de usuario, lógica de negocio, procesamiento de información y base de datos.'),
    dashItem('Objetivo Específico 3: ', 'Evaluar la seguridad del sistema mediante autenticación, roles, permisos, sesiones, validación de entradas y prevención de inyección SQL.'),
    dashItem('Objetivo Específico 4: ', 'Comprobar que el sistema mantenga un rendimiento adecuado durante las consultas y el procesamiento de cargas masivas.'),
    dashItem('Objetivo Específico 5: ', 'Evaluar la usabilidad de las interfaces, verificando que los usuarios puedan realizar sus tareas de manera clara, sencilla y sin errores.'),
    p(
      'Las pruebas se ejecutaron en un ambiente controlado utilizando cuentas de prueba por cada rol (Administrador, Operador, Consultor y Cliente), datos tributarios reales de Chile, Perú y Colombia, y archivos DJ1948 válidos, inválidos y mixtos. Cada caso comparó el resultado obtenido con el esperado, registrando evidencia objetiva, documentando las fallas detectadas, aplicando las correcciones pertinentes y volviendo a probar hasta lograr la aprobación total.',
      { boldPrefix: 'Protocolo de Aplicación: ' }
    ),

    h2('6.2 Cobertura y Ejecución Exhaustiva de Casos de Prueba'),
    p(
      'Se ejecutaron verificaciones estáticas (tsc --noEmit con 0 errores, vite build limpio y python3 -m py_compile sin errores sintácticos) junto con la suite automatizada End-to-End (npm test -> scripts/run_evaluation_tests.ts) de 15 escenarios que abarcan casos positivos, negativos, valores límite/borde y pruebas de estrés concurrente:'
    ),
    makeTable(
      ['ID', 'Tipo / Categoría', 'Escenario Ejecutado', 'Tiempo', 'Resultado Obtenido y Validación'],
      [
        ['TC-01', 'Integración', 'Health Check de disponibilidad del Gateway API', '96.8 ms', 'APROBADO · HTTP 200 (engine=express-node + nuam-api-gateway)'],
        ['TC-02', 'Contratos API', 'Esquema OpenAPI 3.0.3 y catálogo /api/endpoints', '11.6 ms', 'APROBADO · OpenAPI 3.0.3 (18 rutas) y 34 endpoints activos'],
        ['TC-03', 'Usabilidad / SSR', 'Renderizado HTML del Portal Backend (/backend-portal)', '4.0 ms', 'APROBADO · HTTP 200 (31.686 bytes HTML corporativo)'],
        ['TC-04', 'Seguridad (Negativo)', 'Acceso sin token JWT a /api/qualifications', '2.9 ms', 'APROBADO · HTTP 401 Unauthorized bloqueado'],
        ['TC-05', 'Seguridad (Negativo)', 'Rechazo de contraseña incorrecta en /api/auth/login', '100.6 ms', 'APROBADO · HTTP 401 Credenciales inválidas rechazadas'],
        ['TC-06', 'Autenticación (Positivo)', 'Emisión JWT HS256 para Admin, Operador y Consultor', '168.4 ms', 'APROBADO · 3 sesiones JWT válidas emitidas'],
        ['TC-07', 'RBAC (Negativo)', 'Consultor intentando crear usuario o calificación', '7.8 ms', 'APROBADO · HTTP 403 Forbidden en ambos endpoints'],
        ['TC-08', 'Persistencia & Bloqueo', 'Crear usuario -> Login -> PUT parcial inactivo -> Bloqueo 403 -> Eliminar', '170.0 ms', 'APROBADO · Ciclo completo y bloqueo de cuenta inactiva OK'],
        ['TC-09', 'Motor Fiscal (Límite)', 'RUT Módulo 11 válido/inválido, RUC PE, NIT CO y suma factores > 1.0', '8.2 ms', 'APROBADO · Dígitos verificadores y alerta > 1.000000 validados'],
        ['TC-10', 'Calificaciones CRUD', 'Crear -> Aprobación masiva -> Historial -> Clonar 2026 -> Eliminar', '15.4 ms', 'APROBADO · Trazabilidad por campo y clonación anual OK'],
        ['TC-11', 'DJ1948 (Límite Mixto)', 'Pre-validación CSV con 1 fila válida y 1 errónea + carga de lote', '9.3 ms', 'APROBADO · Preview 1 OK / 1 observada + carga EXITOSO'],
        ['TC-12', 'FX & Cumplimiento', 'Conversión CLP->USD, escáner de anomalías y vencimientos', '7.1 ms', 'APROBADO · 1.000.000 CLP = 1.035,84 USD · 3 anomalías · 6 plazos'],
        ['TC-13', 'Auditoría Merkle', 'Crear/testear Webhook + emitir API Key + verificar Merkle SHA-256', '16.6 ms', 'APROBADO · Merkle Root #48C034892451AE14 (21/21 hashes válidos)'],
        ['TC-14', 'Asistente IA (Borde)', 'Validación entrada vacía (400) + consulta contextual segura', '62.7 ms', 'APROBADO · HTTP 400 en vacío + respuesta acotada al mercado'],
        ['TC-15', 'Estrés & Concurrencia', '20 solicitudes paralelas simultáneas sobre 4 endpoints críticos', '24.8 ms', 'APROBADO · 20/20 peticiones HTTP 200 en 24.8 ms sin bloqueos'],
      ],
      [9, 17, 35, 10, 29]
    ),
    spacer(80),
    p(
      'El cumplimiento conjunto de los cinco objetivos específicos quedó demostrado con un 100 % de casos aprobados (15/15 en 706,2 ms acumulados), confirmando la estabilidad, protección de datos, integración full-stack, rendimiento bajo concurrencia y claridad operativa para el usuario final.',
      { boldPrefix: 'Resultado Validado: ' }
    ),

    // 7. ANÁLISIS COMPARATIVO DE RESULTADOS Y RECOMENDACIONES
    h1('7', 'Análisis Comparativo de Resultados y Mejora Continua'),
    h2('7.1 Comparación entre Resultados Obtenidos y Esperados'),
    p(
      'Durante el ciclo de pruebas iterativas se identificaron cinco discrepancias concretas entre el comportamiento esperado y el observado inicialmente. Todas fueron analizadas en su causa raíz y resueltas antes del cierre:'
    ),
    makeTable(
      ['Discrepancia Detectada', 'Esperado vs. Obtenido Inicialmente', 'Causa Raíz Identificada', 'Corrección Aplicada'],
      [
        ['D-01: Persistencia parcial en entorno Serverless', 'Esperado: conservación íntegra de usuarios y registros tras reinicios. Obtenido: pérdida intermitente en actualizaciones parciales.', 'Ausencia de señales PostgREST en create/delete, caída silenciosa a SQLite local en /tmp y serializers PUT sin partial=True.', 'Implementación de signals.py + hydrate_from_supabase(), bloqueo de caída a /tmp y soporte partial=True en ViewSets.'],
        ['D-02: Contrato envolvente en /api/endpoints', 'Esperado: arreglo plano de rutas. Obtenido: fallo inicial en TC-02 al recibir objeto con metadatos.', 'El gateway devuelve { service, version, total, endpoints } para versionado explícito.', 'Alineación del contrato OpenAPI y validación sobre catalog.endpoints (34 rutas verificadas).'],
        ['D-03: Ausencia de índices compuestos en PostgreSQL', 'Esperado: búsquedas indexadas por mercado/año/estado. Obtenido: solo índices implícitos de PK/UNIQUE.', 'Los modelos Meta y schema.sql no declaraban índices compuestos para filtros operativos.', 'Creación de 8 índices B-tree en migración 0003_database_indexes.py y supabase/schema.sql.'],
        ['D-04: Faltante de detalle fila a fila y conversor directo', 'Esperado: corregir solo filas erróneas en cargas DJ1948 y calcular factores desde montos.', 'La carga masiva solo contabilizaba errores agregados sin conservar DETALLE_CARGA ni reprocesar por fila.', 'Incorporación de DETALLE_CARGA, endpoint /reprocess, editor de filas erróneas y conversor Montos→Factores.'],
        ['D-05: Divergencia de runtime en contenedor Node', 'Esperado: ejecutar manage.py test directamente en el contenedor de preview.', 'La imagen de preview ejecuta Node 22/Vite sin dependencias Django instaladas en el sistema.', 'Validación sintáctica Python (py_compile) + suite E2E tsx sobre servidor vivo + guía virtualenv reproducible.'],
      ],
      [20, 26, 26, 28]
    ),

    h2('7.2 Recomendaciones de Mejora Continua'),
    dashItem('1. Automatización CI/CD en GitHub Actions: ', 'integrar un pipeline en cada Pull Request que ejecute en paralelo tsc --noEmit, vite build, la suite E2E Node y python manage.py test contra una instancia efímera de PostgreSQL antes de autorizar despliegues.'),
    dashItem('2. Módulo OCR para Certificados PDF Heterogéneos: ', 'incorporar un servicio especializado de extracción OCR documental para leer automáticamente certificados de retención emitidos en PDF por corredores externos y pre-cargar borradores DJ1948 con revisión humana asistida.'),
    dashItem('3. Control de Tasa Distribuido con Redis: ', 'migrar el limitador de solicitudes del Asistente IA (AssistantRateThrottle) desde memoria local hacia Redis compartido cuando escalen múltiples réplicas serverless.'),
    dashItem('4. Observabilidad y Trazabilidad Distribuida: ', 'instrumentar OpenTelemetry y alertas tempranas en Sentry para monitorear latencias p95 durante cargas masivas superiores a 10.000 registros en período de operación renta.'),

    // 8. CONCLUSIONES
    h1('8', 'Conclusiones'),
    p(
      'El desarrollo del Mantenedor de Calificaciones Tributarias NUAM dio respuesta efectiva al problema central identificado en el diagnóstico inicial: automatizar la carga, conversión y validación de información tributaria en un entorno seguro y trazable. La plataforma integra las necesidades operativas de las plazas de Santiago, Lima y Colombia en una interfaz coherente y fácil de operar.'
    ),
    p(
      'La arquitectura implementada combina una experiencia ágil en React/TypeScript con servicios backend robustos en Express y Django sobre PostgreSQL en Supabase, respaldados por normalización en tercera forma normal, ocho índices compuestos B-tree, autenticación JWT, RBAC de cuatro roles, políticas RLS y bitácora SHA-256 verificable mediante raíz Merkle.'
    ),
    p(
      'Finalmente, la ejecución rigurosa del plan de pruebas y la corrección oportuna de las discrepancias detectadas permitieron comprobar que el sistema cumple integralmente con los requisitos funcionales, de seguridad, rendimiento y usabilidad definidos para NUAM, quedando listo para su operación y evolución continua.'
    ),

    // 9. REFERENCIAS
    h1('9', 'Referencias'),
    dashItem('Servicio de Impuestos Internos (SII) — Chile: ', 'Resolución Exenta e instrucciones oficiales de Declaración Jurada Formulario 1948 sobre retiros, remesas y dividendos distribuidos y créditos asociados.'),
    dashItem('SUNAT (Perú) y DIAN (Colombia): ', 'Especificaciones oficiales de estructura y validación de Registro Único de Contribuyentes (RUC) y Número de Identificación Tributaria (NIT).'),
    dashItem('Levantamiento de Requerimientos NUAM: ', 'Guion de entrevista y antecedentes proporcionados por María Valentina Labra y Eduardo Leiva (Contraparte NUAM).'),
    dashItem('Documentación Técnica Oficial: ', 'Django 5.1 & Django REST Framework Documentation; Supabase PostgreSQL & Row Level Security Guide; React 19 & TypeScript Reference; Express 5 API Documentation.'),
    dashItem('Repositorio del Proyecto: ', 'Código fuente, scripts de prueba y documentación técnica en github.com/luisduran01/nuam.'),
  ];

  // Página de Contraportada Oficial INACAP (Página 4 del formato)
  const backcoverChildren: Array<Paragraph | Table> = [];
  if (backcoverBytes) {
    backcoverChildren.push(
      new Paragraph({ children: [new PageBreak()] }),
      spacer(520),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0 },
        children: [
          new ImageRun({
            data: backcoverBytes,
            type: 'png',
            transformation: { width: 375, height: 540 },
          }),
        ],
      })
    );
  }

  const sharedHeader = new Header({
    children: [
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            data: headerBytes,
            type: 'png',
            transformation: { width: 816, height: 155 },
            floating: {
              horizontalPosition: {
                relative: HorizontalPositionRelativeFrom.PAGE,
                align: HorizontalPositionAlign.LEFT,
              },
              verticalPosition: {
                relative: VerticalPositionRelativeFrom.PAGE,
                align: VerticalPositionAlign.TOP,
              },
              wrap: { type: TextWrappingType.NONE },
              behindDocument: true,
            },
          }),
        ],
      }),
    ],
  });

  const makeFooter = (showPageNum: boolean) =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 0, after: 120 },
          children: [
            new ImageRun({
              data: footerBytes,
              type: 'png',
              transformation: { width: 816, height: 10 },
              floating: {
                horizontalPosition: {
                  relative: HorizontalPositionRelativeFrom.PAGE,
                  align: HorizontalPositionAlign.LEFT,
                },
                verticalPosition: {
                  relative: VerticalPositionRelativeFrom.PAGE,
                  align: VerticalPositionAlign.BOTTOM,
                },
                wrap: { type: TextWrappingType.NONE },
                behindDocument: true,
              },
            }),
            ...(showPageNum
              ? [
                  new TextRun({
                    text: 'NUAM · Informe Final de Proyecto — INACAP   |   Página ',
                    font: FONT_MAIN,
                    size: 16,
                    color: INACAP.muted,
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT_MAIN,
                    size: 16,
                    bold: true,
                    color: INACAP.red,
                  }),
                  new TextRun({
                    text: ' de ',
                    font: FONT_MAIN,
                    size: 16,
                    color: INACAP.muted,
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT_MAIN,
                    size: 16,
                    bold: true,
                    color: INACAP.red,
                  }),
                ]
              : []),
          ],
        }),
      ],
    });

  const doc = new Document({
    creator: 'Arhon Espinoza, Vicente Cayuqueo, Luis Duran — INACAP',
    title: 'Informe Final — Mantenedor de Calificaciones Tributarias NUAM',
    description:
      'Informe Final de Ingeniería de Software en formato oficial INACAP para el Mantenedor de Calificaciones Tributarias NUAM.',
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: 12240, height: 15840 }, // US Letter 8.5 x 11 in
            margin: { top: 2550, right: 1134, bottom: 900, left: 1134, header: 0, footer: 280 },
          },
        },
        headers: {
          first: sharedHeader,
          default: sharedHeader,
        },
        footers: {
          first: makeFooter(false),
          default: makeFooter(true),
        },
        children: [...coverChildren, ...bodyChildren, ...backcoverChildren],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outPath, buffer);
  console.log(`Informe Final INACAP generado en: ${outPath} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

void generateFinalReport();
