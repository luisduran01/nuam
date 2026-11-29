import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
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
  WidthType,
} from 'docx';

const PALETTE = {
  galaxy: '0B184B',
  galaxyLight: 'EEF3FF',
  rosegold: 'B96A60',
  rosegoldSoft: 'FDF4F2',
  celeste: '0284C7',
  celesteSoft: 'F0F9FF',
  graphite: '11141C',
  graphiteMuted: '454F63',
  grisClaro: 'F1F4F8',
  border: 'CBD2DF',
  white: 'FFFFFF',
};

const FONT_MAIN = 'Calibri';
const FONT_MONO = 'Consolas';

function h1(code: string, title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 280, after: 120 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 12, color: PALETTE.rosegold, space: 4 },
    },
    keepNext: true,
    children: [
      new TextRun({
        text: code ? `${code}  ` : '',
        bold: true,
        color: PALETTE.rosegold,
        font: FONT_MAIN,
        size: 30,
      }),
      new TextRun({
        text: title,
        bold: true,
        color: PALETTE.galaxy,
        font: FONT_MAIN,
        size: 30,
      }),
    ],
  });
}

function h2(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 200, after: 90 },
    keepNext: true,
    children: [
      new TextRun({
        text: title,
        bold: true,
        color: PALETTE.celeste,
        font: FONT_MAIN,
        size: 24,
      }),
    ],
  });
}

function p(text: string, opts: { boldPrefix?: string; spaceAfter?: number } = {}): Paragraph {
  const children: TextRun[] = [];
  if (opts.boldPrefix) {
    children.push(
      new TextRun({
        text: opts.boldPrefix,
        bold: true,
        color: PALETTE.galaxy,
        font: FONT_MAIN,
        size: 21,
      })
    );
  }
  children.push(
    new TextRun({
      text,
      color: PALETTE.graphite,
      font: FONT_MAIN,
      size: 21,
    })
  );
  return new Paragraph({
    spacing: { after: opts.spaceAfter ?? 100, line: 270 },
    alignment: AlignmentType.JUSTIFIED,
    children,
  });
}

function bullet(lead: string, body: string): Paragraph {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 70, line: 260 },
    children: [
      new TextRun({ text: lead, bold: true, color: PALETTE.galaxy, font: FONT_MAIN, size: 20 }),
      new TextRun({ text: body, color: PALETTE.graphite, font: FONT_MAIN, size: 20 }),
    ],
  });
}

function callout(
  title: string,
  body: string,
  accentHex = PALETTE.celeste,
  fillHex = PALETTE.celesteSoft
): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: fillHex, type: ShadingType.CLEAR },
            margins: { top: 130, bottom: 130, left: 190, right: 170 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
              right: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
              left: { style: BorderStyle.SINGLE, size: 24, color: accentHex },
            },
            children: [
              new Paragraph({
                spacing: { after: 55 },
                children: [
                  new TextRun({
                    text: title,
                    bold: true,
                    color: PALETTE.galaxy,
                    font: FONT_MAIN,
                    size: 21,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 0, line: 255 },
                children: [
                  new TextRun({
                    text: body,
                    color: PALETTE.graphite,
                    font: FONT_MAIN,
                    size: 20,
                  }),
                ],
              }),
            ],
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
          shading: { fill: PALETTE.galaxy, type: ShadingType.CLEAR },
          margins: { top: 100, bottom: 100, left: 110, right: 110 },
          width: colWidths?.[idx]
            ? { size: colWidths[idx], type: WidthType.PERCENTAGE }
            : undefined,
          borders: {
            top: { style: BorderStyle.SINGLE, size: 6, color: PALETTE.galaxy },
            bottom: { style: BorderStyle.SINGLE, size: 12, color: PALETTE.rosegold },
            left: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.galaxy },
            right: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.galaxy },
          },
          children: [
            new Paragraph({
              spacing: { after: 0 },
              children: [
                new TextRun({
                  text: headerText,
                  bold: true,
                  color: PALETTE.white,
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
                fill: rIdx % 2 === 1 ? PALETTE.grisClaro : PALETTE.white,
                type: ShadingType.CLEAR,
              },
              margins: { top: 85, bottom: 85, left: 110, right: 110 },
              width: colWidths?.[cIdx]
                ? { size: colWidths[cIdx], type: WidthType.PERCENTAGE }
                : undefined,
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
                left: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
                right: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border },
              },
              children: [
                new Paragraph({
                  spacing: { after: 0, line: 235 },
                  children: [
                    new TextRun({
                      text: val,
                      bold: cIdx === 0,
                      color: cIdx === 0 ? PALETTE.galaxy : PALETTE.graphite,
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

function embedImageIfExists(
  filePath: string,
  type: 'jpg' | 'png',
  width: number,
  height: number,
  caption?: string
): Paragraph[] {
  if (!fs.existsSync(filePath)) return [];
  const bytes = fs.readFileSync(filePath);
  const out: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: caption ? 50 : 120 },
      children: [
        new ImageRun({
          data: bytes,
          type,
          transformation: { width, height },
        }),
      ],
    }),
  ];
  if (caption) {
    out.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: caption,
            italics: true,
            color: PALETTE.graphiteMuted,
            font: FONT_MAIN,
            size: 18,
          }),
        ],
      })
    );
  }
  return out;
}

async function generatePitchDocx() {
  const rootDir = process.cwd();
  const outPath = path.join(rootDir, 'public/Presentacion_Pitch_NUAM_Plataforma_Tributaria.docx');

  const coverImg = path.join(rootDir, 'src/assets/images/nuam_galaxy_exchange_1795973161893.jpg');
  const problemImg = path.join(rootDir, 'public/assets/aistudio/image_e4573ef7.png');
  const matrixImg = path.join(rootDir, 'public/assets/aistudio/202609141335336aa7f82508df0_e8510034.png');
  const ganttImg = path.join(rootDir, 'public/assets/aistudio/202610191239576ad60f9d2914f_4ff5d0f8.png');

  const coverChildren: Array<Paragraph | Table> = [
    new Paragraph({
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({
          text: 'PRESENTACIÓN PITCH EJECUTIVO  ·  PROYECTO NUAM — INACAP',
          bold: true,
          color: PALETTE.rosegold,
          font: FONT_MONO,
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 90 },
      children: [
        new TextRun({
          text: 'Mantenedor de Calificaciones Tributarias NUAM',
          bold: true,
          color: PALETTE.galaxy,
          font: FONT_MAIN,
          size: 46,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 170 },
      children: [
        new TextRun({
          text: 'Elevator Pitch, Levantamiento de Requerimientos, Matriz de Priorización, Solución Propuesta, Cronograma Scrum y Plan de Pruebas Integral para Santiago (CL), Lima (PE) y Colombia (CO).',
          color: PALETTE.graphiteMuted,
          font: FONT_MAIN,
          size: 23,
        }),
      ],
    }),
    ...embedImageIfExists(coverImg, 'jpg', 580, 300),
    makeTable(
      ['Elemento de la Presentación', 'Detalle Oficial del Proyecto'],
      [
        ['Proyecto', 'Mantenedor de Calificaciones Tributarias — NUAM (Mercado Integrado CL · PE · CO)'],
        ['Equipo de Desarrollo (INACAP)', 'Arhon Espinoza · Luis Duran · Vicente Cayuqueo'],
        ['Contraparte NUAM (Entrevista)', 'María Valentina Labra y Eduardo Leiva'],
        ['Metodología & Duración', 'Scrum · 7 Sprints · 9 Semanas de ejecución'],
        ['Problema Elegido', 'Automatización de la carga y validación de información tributaria'],
        ['Stack Tecnológico', 'React 19 + TypeScript + Express 5 + Python/Django + PostgreSQL (Supabase) + JWT'],
        ['Fecha de Presentación', 'Noviembre de 2026'],
      ],
      [34, 66]
    ),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const bodyChildren: Array<Paragraph | Table> = [
    // 1. ELEVATOR PITCH (PRECISO Y RESUMIDO)
    h1('1.', 'Elevator Pitch — Estructura Precisa y Resumida'),
    p(
      'Guion ejecutivo directo de 60–90 segundos estructurado en los 6 pilares solicitados para responder con precisión ante la contraparte de NUAM y la comisión evaluadora:'
    ),

    callout(
      '1. Pregunta Ancla Referenciando la Problemática',
      '¿Sabían que cada cierre tributario anual los equipos y brokers de NUAM invierten semanas digitando y cruzando manualmente miles de registros desde DJ1948, certificados PDF heterogéneos, IRS y emisores de dividendos, exponiéndose a que un solo error de factor o formato invalide toda una declaración fiscal?',
      PALETTE.rosegold,
      PALETTE.rosegoldSoft
    ),
    spacer(90),
    callout(
      '2. Impacto del Problema',
      'Este procesamiento manual y descentralizado genera altos tiempos operativos, inconsistencias entre fuentes, errores de digitación y conversión de montos a factores, reprocesos completos por fallas aisladas, dificultad para ubicar calificaciones históricas y brechas críticas en control de acceso y trazabilidad ante SII, SUNAT y DIAN.',
      PALETTE.galaxy,
      PALETTE.galaxyLight
    ),
    spacer(90),
    callout(
      '3. Presentación del Equipo de Desarrollo',
      'Somos el equipo de ingeniería de INACAP integrado por Arhon Espinoza (interfaz de usuario, CRUD de calificaciones, carga masiva, autenticación e integración final), Luis Duran (análisis de requerimientos, modelo de datos, búsqueda/visualización, procesamiento DJ1948, permisos, corrección de errores y documentación) y Vicente Cayuqueo (Product Backlog, arquitectura inicial, validaciones, conversión de montos a factores, auditoría, seguridad y demo final), trabajando bajo Scrum en 7 sprints durante 9 semanas.',
      PALETTE.celeste,
      PALETTE.celesteSoft
    ),
    spacer(90),
    callout(
      '4. Presentación de la Solución',
      'Creamos el Mantenedor de Calificaciones Tributarias NUAM: una plataforma web centralizada que unifica autenticación JWT con control de acceso por roles (RBAC), gestión y consulta multi-criterio de calificaciones, conversión automática de montos a factores tributarios (F8, F10, F15), carga masiva DJ1948 con pre-validación y reprocesamiento exclusivo de registros con error, administración de usuarios y bitácora inmutable de auditoría.',
      PALETTE.galaxy,
      PALETTE.galaxyLight
    ),
    spacer(90),
    callout(
      '5. Beneficios de la Solución',
      'Reduce drásticamente los errores de digitación mediante validación automática (RUT Módulo 11, RUC SUNAT, NIT DIAN y tope de factores ≤ 1.0); permite corregir únicamente las filas erróneas sin detener el lote; garantiza seguridad mediante consultas parametrizadas, hashing criptográfico y sesiones JWT; y entrega trazabilidad completa y reportes en tiempo real para Santiago, Lima y Colombia.',
      PALETTE.rosegold,
      PALETTE.rosegoldSoft
    ),
    spacer(90),
    callout(
      '6. Invitación a Experimentar el Valor Agregado',
      'Los invitamos a probar hoy mismo el Mantenedor NUAM en vivo: carguen un archivo DJ1948 con errores intencionales, observen cómo el sistema aísla y corrige solo las filas observadas, conviertan montos a factores en segundos y verifiquen cada operación registrada en nuestra bitácora auditada con sellos SHA-256.',
      PALETTE.celeste,
      PALETTE.celesteSoft
    ),

    spacer(120),
    h2('1.1 Tabla Síntesis del Pitch (Referencia Rápida de Exposición)'),
    makeTable(
      ['Paso del Pitch', 'Idea Fuerza (1 frase)', 'Duración Sugerida'],
      [
        ['1. Pregunta Ancla', 'Cruce manual anual de DJ1948, PDFs, IRS y emisores con riesgo de error fiscal.', '10 seg'],
        ['2. Impacto', 'Demoras operativas, reprocesos, errores de factores y falta de trazabilidad.', '12 seg'],
        ['3. Equipo', 'Arhon Espinoza, Luis Duran y Vicente Cayuqueo (INACAP · Scrum 9 semanas).', '12 seg'],
        ['4. Solución', 'Mantenedor web NUAM: DJ1948 masivo, conversor de factores, RBAC y auditoría.', '18 seg'],
        ['5. Beneficios', 'Validación automática, corrección selectiva de errores, seguridad y trazabilidad.', '15 seg'],
        ['6. Invitación', 'Demo en vivo: carga DJ1948, conversión de montos y auditoría SHA-256.', '10 seg'],
      ],
      [22, 62, 16]
    ),

    new Paragraph({ children: [new PageBreak()] }),

    // 2. CONTEXTO DEL PROBLEMA, ENTREVISTA Y PRIORIZACIÓN
    h1('2.', 'Contexto de Negocio, Entrevista y Matriz de Priorización'),
    h2('2.1 Levantamiento de Requerimientos (Entrevista Contraparte NUAM)'),
    p(
      'Durante la sesión de levantamiento de requerimientos con María Valentina Labra y Eduardo Leiva (Contraparte NUAM), conducida por el Equipo de Análisis de Requerimientos TI, se identificaron los cuellos de botella críticos del proceso anual de calificaciones tributarias para brokers:'
    ),
    bullet(
      'Múltiples fuentes heterogéneas: ',
      'La información proviene de Declaraciones Juradas (DJ1948), certificados emitidos por corredores en PDF sin estructura estándar, reportes del IRS y empresas emisoras de dividendos.'
    ),
    bullet(
      'Trabajo manual y errores frecuentes: ',
      'La extracción, digitación y cruce entre fuentes genera inconsistencias, registros duplicados y errores al convertir montos tributarios en factores con reglas de redondeo.'
    ),
    bullet(
      'Reprocesamiento selectivo y fuente trazable: ',
      'Se requiere conservar la trazabilidad de la fuente original, identificar con claridad los errores de formato o lógica y permitir corregir únicamente las filas con error para volver a procesarlas.'
    ),
    bullet(
      'Seguridad y búsquedas combinadas: ',
      'Es indispensable restringir quién puede modificar o eliminar calificaciones, auditar cada cambio y buscar registros combinando múltiples criterios (emisor, identificador fiscal, mercado, ejercicio y estado).'
    ),

    h2('2.2 Problemas Identificados y Problema Elegido'),
    p(
      'A partir del análisis del impacto en las necesidades TI de NUAM, el equipo identificó dos problemáticas clave ("Carga y validación de información" y "Control de acceso y trazabilidad") y seleccionó como problema central: Automatización de la carga y validación de información tributaria.'
    ),
    ...embedImageIfExists(
      problemImg,
      'png',
      500,
      306,
      'Figura 1. Definición de problemas identificados y problema elegido del proyecto NUAM.'
    ),

    h2('2.3 Matriz de Priorización de Soluciones'),
    p(
      'Cada funcionalidad candidata fue evaluada en escala 1 a 5 según Importancia, Urgencia, Viabilidad e Impacto (puntaje máximo 20):'
    ),
    makeTable(
      ['Funcionalidad / Solución Propuesta', 'Importancia', 'Urgencia', 'Viabilidad', 'Impacto', 'Total'],
      [
        ['Validación automática de información', '5', '5', '5', '5', '20'],
        ['Carga masiva de archivos (DJ1948)', '5', '5', '5', '5', '20'],
        ['Conversión de montos a factores', '5', '5', '5', '5', '20'],
        ['Autenticación y permisos por usuario (RBAC)', '5', '5', '5', '4', '19'],
        ['Mantenedor de calificaciones tributarias', '5', '5', '4', '5', '19'],
        ['Registro de auditoría', '4', '4', '5', '4', '17'],
        ['Reporte de errores en cargas', '4', '4', '5', '4', '17'],
        ['Búsqueda y filtros multi-criterio', '4', '4', '5', '4', '17'],
      ],
      [44, 11, 11, 11, 11, 12]
    ),
    spacer(90),
    ...embedImageIfExists(
      matrixImg,
      'png',
      580,
      290,
      'Figura 2. Matriz de Priorización de Soluciones del proyecto NUAM.'
    ),

    new Paragraph({ children: [new PageBreak()] }),

    // 3. SOLUCIÓN PROPUESTA Y MODELO DE DATOS
    h1('3.', 'Solución Propuesta, Modelo de Datos y Cronograma Scrum'),
    h2('3.1 Descripción de la Solución Propuesta'),
    p(
      'Se implementa el Mantenedor de Calificaciones Tributarias NUAM, una solución informática orientada a centralizar y facilitar la gestión de información tributaria regional (Chile, Perú y Colombia). El sistema incorpora interfaces para inicio de sesión, gestión y consulta de calificaciones tributarias, carga masiva de archivos DJ1948, administración de usuarios y visualización de registros de auditoría.'
    ),
    p(
      'La arquitectura modela explícitamente las relaciones entre usuarios, roles, calificaciones, cargas de archivos y registros de auditoría, incorporando autenticación JWT, control de acceso basado en roles y permisos (RBAC: Administrador, Operador, Consultor y Cliente), validación automática de datos (RUT Módulo 11, RUC SUNAT, NIT DIAN y factores), consultas parametrizadas mediante ORM, manejo seguro de sesiones y protección de información sensible.'
    ),
    p(
      'Asimismo, la solución valida y procesa cargas masivas DJ1948, almacena los resultados fila a fila, informa errores de manera comprensible permitiendo corregir y reprocesar únicamente los registros observados, convierte montos tributarios a factores (F8, F10, F15) y registra todas las operaciones relevantes en una bitácora auditable con sello criptográfico SHA-256.'
    ),

    h2('3.2 Modelo de Datos Normalizado (Entidades y Relaciones)'),
    makeTable(
      ['Entidad del Modelo', 'Rol y Relaciones Principales', 'Implementación en Plataforma'],
      [
        ['USUARIO', 'Cuentas corporativas con email único, hash scrypt/PBKDF2, mercado y estado activo.', 'Tabla nuam_users (UUID PK)'],
        ['ROL & USUARIO_ROL', 'Catálogo de roles (admin, operador, consultor, cliente) y matriz de permisos RBAC.', 'Campo role + permisos + políticas RLS'],
        ['CALIFICACION_TRIBUTARIA', 'Emisor, RUT/RUC/NIT, mercado (CL/PE/CO), ejercicio, monto bruto y factores 8/10/15.', 'Tabla tax_qualifications (DECIMAL 16,2 / 10,6)'],
        ['CARGA_ARCHIVO', 'Cabecera de lotes masivos DJ1948: archivo, ejercicio, totales y estado.', 'Tabla dj1948_batches'],
        ['DETALLE_CARGA', 'Resultado fila por fila de cada carga masiva, errores detectados y estado de corrección.', 'Endpoint /validate-preview & /reprocess'],
        ['AUDITORIA', 'Bitácora inmutable de acciones, módulo, usuario, IP, detalle y huella SHA-256.', 'Tabla audit_logs + verificación Merkle Root'],
      ],
      [25, 45, 30]
    ),

    h2('3.3 Cronograma de Trabajo Scrum (7 Sprints · 9 Semanas)'),
    makeTable(
      ['Sprint', 'Etapa', 'Duración', 'Responsables y Actividades Principales'],
      [
        ['Sprint 1', 'Análisis y planificación', 'Sem. 1', 'Arhon Espinoza (diagnóstico y alcance) · Luis Duran (requisitos) · Vicente Cayuqueo (Product Backlog y priorización).'],
        ['Sprint 2', 'Diseño de la solución', 'Sem. 2', 'Arhon Espinoza (diseño de interfaz) · Luis Duran (modelo de datos) · Vicente Cayuqueo (flujo ingreso/consulta y arquitectura).'],
        ['Sprint 3', 'Gestión de calificaciones', 'Sem. 3–4', 'Arhon Espinoza (creación/modificación) · Luis Duran (búsqueda/visualización) · Vicente Cayuqueo (eliminación y validaciones).'],
        ['Sprint 4', 'Carga y procesamiento tributario', 'Sem. 5–6', 'Arhon Espinoza (carga masiva) · Luis Duran (procesamiento DJ1948) · Vicente Cayuqueo (conversión montos a factores y validación).'],
        ['Sprint 5', 'Seguridad y trazabilidad', 'Sem. 7', 'Arhon Espinoza (autenticación) · Luis Duran (permisos y controles) · Vicente Cayuqueo (registro de operaciones y auditoría).'],
        ['Sprint 6', 'Pruebas y correcciones', 'Sem. 8', 'Arhon Espinoza (pruebas funcionales) · Luis Duran (validación datos y corrección) · Vicente Cayuqueo (rendimiento, seguridad y UX).'],
        ['Sprint 7', 'Integración y entrega', 'Sem. 9', 'Arhon Espinoza (integración final) · Luis Duran (documentación) · Vicente Cayuqueo (demostración y versión final).'],
      ],
      [12, 22, 12, 54]
    ),
    spacer(90),
    ...embedImageIfExists(
      ganttImg,
      'png',
      580,
      288,
      'Figura 3. Cronograma de trabajo Scrum (9 semanas) y asignación de responsabilidades del equipo.'
    ),

    new Paragraph({ children: [new PageBreak()] }),

    // 4. PLAN DE PRUEBAS
    h1('4.', 'Plan de Pruebas Integral del Sistema'),
    h2('4.1 Objetivo General'),
    callout(
      'Objetivo General del Plan de Pruebas',
      'Validar el funcionamiento integral del Mantenedor de Calificaciones Tributarias NUAM, comprobando que la solución sea funcional, segura, estable, eficiente y fácil de utilizar, garantizando el correcto procesamiento, almacenamiento y consulta de la información tributaria.',
      PALETTE.galaxy,
      PALETTE.galaxyLight
    ),

    h2('4.2 Objetivos Específicos'),
    bullet('Objetivo 1: ', 'Verificar el correcto funcionamiento del inicio de sesión, gestión de calificaciones, carga masiva DJ1948, consultas, validaciones y auditoría.'),
    bullet('Objetivo 2: ', 'Comprobar la correcta integración entre la interfaz de usuario, lógica de negocio, procesamiento de información y base de datos.'),
    bullet('Objetivo 3: ', 'Evaluar la seguridad del sistema mediante autenticación, roles, permisos, sesiones, validación de entradas y prevención de inyección SQL.'),
    bullet('Objetivo 4: ', 'Comprobar que el sistema mantenga un rendimiento adecuado durante las consultas y el procesamiento de cargas masivas.'),
    bullet('Objetivo 5: ', 'Evaluar la usabilidad de las interfaces, verificando que los usuarios puedan realizar sus tareas de manera clara, sencilla y sin errores.'),

    h2('4.3 Protocolo de Aplicación y Resultado Esperado'),
    p(
      'Las pruebas se realizarán en un ambiente controlado utilizando usuarios con diferentes roles (Administrador, Operador, Consultor y Cliente), datos tributarios de prueba y archivos DJ1948 válidos e inválidos. Los resultados obtenidos serán comparados con los resultados esperados. Cada prueba será registrada como aprobada o rechazada y se guardarán evidencias. Los errores detectados serán documentados, corregidos y probados nuevamente.',
      { boldPrefix: 'Protocolo de Aplicación: ' }
    ),
    p(
      'Se espera comprobar que la solución funcione correctamente, proteja la información, integre adecuadamente sus componentes, mantenga un rendimiento apropiado y proporcione una experiencia de usuario clara y confiable. El cumplimiento conjunto de los objetivos específicos permitirá alcanzar el objetivo general del plan de pruebas.',
      { boldPrefix: 'Resultado Esperado: ' }
    ),

    h2('4.4 Evidencia de Pruebas Ejecutadas sobre la Plataforma'),
    makeTable(
      ['Objetivo Cubierto', 'Casos de Prueba Verificados', 'Estado', 'Evidencia Técnica'],
      [
        ['Obj. 1 — Funcionalidad Core', 'Login JWT, CRUD calificaciones, conversor montos→factores, carga masiva DJ1948, pre-validación, reprocesamiento de errores y auditoría.', 'APROBADO', 'Suite E2E TC-06, TC-09, TC-10, TC-11 (100% PASS).'],
        ['Obj. 2 — Integración Full-Stack', 'Sincronización Frontend React ↔ API Gateway Express ↔ Django ORM / PostgreSQL Supabase + OpenAPI 3.0.3.', 'APROBADO', 'TC-01, TC-02, TC-03, TC-08, TC-12 (HTTP 200 OK).'],
        ['Obj. 3 — Seguridad & SQLi', 'Bloqueo 401 sin token, rechazo credenciales inválidas, bloqueo RBAC 403 por rol, sesiones JWT, hashing scrypt, RLS y ORM parametrizado.', 'APROBADO', 'TC-04, TC-05, TC-07, TC-13 (Merkle SHA-256 verificado).'],
        ['Obj. 4 — Rendimiento & Estrés', 'Consultas filtradas multi-criterio, cargas DJ1948 y 20 solicitudes concurrentes simultáneas sobre endpoints críticos.', 'APROBADO', 'TC-15: 20/20 peticiones HTTP 200 en 24.8 ms sin degradación.'],
        ['Obj. 5 — Usabilidad & UX', 'Flujo guiado en 3 pasos DJ1948, constructor visual de filas, mensajes claros de error por línea y modo Claro/Oscuro.', 'APROBADO', 'Validado en flujo operativo completo y portal /backend-portal.'],
      ],
      [22, 42, 13, 23]
    ),
  ];

  const doc = new Document({
    creator: 'Equipo NUAM — Arhon Espinoza, Luis Duran, Vicente Cayuqueo',
    title: 'Presentación Pitch — Mantenedor de Calificaciones Tributarias NUAM',
    description:
      'Presentación Pitch ejecutiva con Elevator Pitch de 6 puntos, contexto de entrevista, matriz de priorización, solución propuesta, cronograma Scrum y plan de pruebas.',
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            margin: { top: 1050, right: 1000, bottom: 1050, left: 1000 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 6, color: PALETTE.rosegold, space: 4 },
                },
                children: [
                  new TextRun({
                    text: 'NUAM · Mantenedor de Calificaciones Tributarias  |  Presentación Pitch & Plan de Pruebas',
                    font: FONT_MAIN,
                    size: 17,
                    color: PALETTE.graphiteMuted,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: PALETTE.border, space: 4 },
                },
                children: [
                  new TextRun({
                    text: 'Arhon Espinoza · Luis Duran · Vicente Cayuqueo  |  INACAP — NUAM  |  Página ',
                    font: FONT_MAIN,
                    size: 17,
                    color: PALETTE.graphiteMuted,
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT_MAIN,
                    size: 17,
                    bold: true,
                    color: PALETTE.galaxy,
                  }),
                  new TextRun({
                    text: ' de ',
                    font: FONT_MAIN,
                    size: 17,
                    color: PALETTE.graphiteMuted,
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT_MAIN,
                    size: 17,
                    bold: true,
                    color: PALETTE.galaxy,
                  }),
                ],
              }),
            ],
          }),
        },
        children: [...coverChildren, ...bodyChildren],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outPath, buffer);
  console.log(`Pitch Word generado en: ${outPath} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

void generatePitchDocx();
