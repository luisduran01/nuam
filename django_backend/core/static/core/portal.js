(function () {
  'use strict';

  var MARKET_PAYLOADS = {
    CL: {
      title: 'POST /api/qualifications · Santiago (CL)',
      meta: 'Bolsa de Santiago (BCS) · SII Chile · CLP',
      rule: 'Validación estricta de créditos IDPC con derecho a devolución y retenciones DJ1948 Art. 14.',
      payload: {
        emisor: 'Banco de Chile S.A.',
        rutEmisor: '97.004.000-5',
        mercado: 'CL',
        ejercicio: 2025,
        tipoRenta: 'Dividendos Ordinarios DJ1948',
        montoBruto: 120000000,
        factor8: 0.273972,
        factor10: 0.145000,
        factor15: 0.050000,
        estado: 'VIGENTE'
      }
    },
    PE: {
      title: 'POST /api/qualifications · Lima (PE)',
      meta: 'Bolsa de Valores de Lima (BVL) · SUNAT · PEN',
      rule: 'Control de tasas diferenciadas de retención por distribución societaria y conciliación BVL.',
      payload: {
        emisor: 'Ferreycorp S.A.A.',
        rutEmisor: '20100028698',
        mercado: 'PE',
        ejercicio: 2025,
        tipoRenta: 'Dividendos Acciones Comunes',
        montoBruto: 84500000,
        factor8: 0.050000,
        factor10: 0.295000,
        factor15: 0.000000,
        estado: 'VIGENTE'
      }
    },
    CO: {
      title: 'POST /api/qualifications · Colombia (CO)',
      meta: 'Bolsa de Valores de Colombia (BVC) · DIAN · COP',
      rule: 'Separación tributaria entre dividendos INCRNGO y utilidades gravadas conforme a DIAN.',
      payload: {
        emisor: 'Grupo Energía Bogotá S.A.',
        rutEmisor: '899.999.082-3',
        mercado: 'CO',
        ejercicio: 2025,
        tipoRenta: 'Dividendos Gravados DIAN',
        montoBruto: 145000000,
        factor8: 0.100000,
        factor10: 0.350000,
        factor15: 0.075000,
        estado: 'BORRADOR'
      }
    }
  };

  var PIPELINE_STEPS = [
    {
      step: '01',
      title: '01. Autenticación JWT',
      summary: 'Envíe credenciales institucionales a /api/auth/portal-login para obtener accessToken HS256, refreshToken y matriz RBAC.',
      rule: 'Header requerido en rutas protegidas: Authorization: Bearer <accessToken>',
      snippet: 'POST /api/auth/portal-login\nContent-Type: application/json\n\n{\n  "email": "usuario@nuam.com",\n  "password": "••••••••",\n  "remember": true\n}'
    },
    {
      step: '02',
      title: '02. Calificación Tributaria',
      summary: 'Cree y apruebe calificaciones por plaza con factores de hasta 6 decimales mediante /api/qualifications.',
      rule: 'Permisos: ADMIN u OPERADOR para escritura; CONSULTOR solo lectura.',
      snippet: 'POST /api/qualifications\nAuthorization: Bearer <accessToken>\n\n{\n  "emisor": "Banco de Chile S.A.",\n  "mercado": "CL",\n  "ejercicio": 2025,\n  "factor8": 0.273972,\n  "estado": "VIGENTE"\n}'
    },
    {
      step: '03',
      title: '03. Carga Masiva DJ1948',
      summary: 'Procese archivos CSV delimitados por punto y coma en /api/dj1948/batches/upload y emita folios en /api/dj1948/present.',
      rule: 'Descargue el formato oficial desde GET /api/dj1948/template.',
      snippet: 'POST /api/dj1948/present\nAuthorization: Bearer <accessToken>\n\n{\n  "year": 2025\n}'
    },
    {
      step: '04',
      title: '04. Auditoría SHA-256',
      summary: 'Cada mutación queda sellada con hash SHA-256 en /api/audit y disponible en tiempo real vía /api/reports/realtime.',
      rule: 'Trazabilidad inmutable en base de datos Django y sincronización regional.',
      snippet: 'GET /api/reports/realtime\nAuthorization: Bearer <accessToken>\n\n-> Retorna summary, recentBatches, recentAudit y generatedAt'
    }
  ];

  var API_CATALOG = [
    { id: 'health', category: 'Reportes', method: 'GET', path: '/api/health', auth: 'Pública', desc: 'Estado del motor Django REST Framework y base de datos.' },
    { id: 'openapi', category: 'Reportes', method: 'GET', path: '/api/openapi.json', auth: 'Pública', desc: 'Especificación OpenAPI 3.0.3 de los endpoints Django.' },
    { id: 'dj-template', category: 'DJ1948', method: 'GET', path: '/api/dj1948/template', auth: 'Pública', desc: 'Descarga de plantilla CSV oficial DJ1948.' },
    { id: 'auth-info', category: 'Auth', method: 'GET', path: '/api/auth/login', auth: 'Pública', desc: 'Esquema de intercambio de token Supabase Auth.' },
    { id: 'auth-me', category: 'Auth', method: 'GET', path: '/api/auth/me', auth: 'Bearer JWT', desc: 'Perfil del usuario autenticado y permisos RBAC efectivos.' },
    { id: 'auth-session', category: 'Auth', method: 'GET', path: '/api/auth/portal-session', auth: 'Sesión / JWT', desc: 'Verifica sesión activa en Django y renueva token.' },
    { id: 'auth-refresh', category: 'Auth', method: 'POST', path: '/api/auth/refresh', auth: 'Refresh Token', desc: 'Renueva accessToken JWT usando refreshToken.', sampleBody: { refreshToken: '' } },
    { id: 'roles', category: 'Admin', method: 'GET', path: '/api/roles', auth: 'Bearer JWT', desc: 'Catálogo completo de roles y permisos RBAC.' },
    { id: 'summary', category: 'Reportes', method: 'GET', path: '/api/dashboard/summary', auth: 'Bearer JWT', desc: 'Consolidado ejecutivo por mercado y ejercicio tributario.' },
    { id: 'realtime', category: 'Reportes', method: 'GET', path: '/api/reports/realtime', auth: 'Bearer JWT', desc: 'Snapshot en tiempo real con lotes recientes y bitácora.' },
    { id: 'quals-list', category: 'Calificaciones', method: 'GET', path: '/api/qualifications', auth: 'Operador / Admin', desc: 'Lista todas las calificaciones tributarias registradas.' },
    {
      id: 'quals-create',
      category: 'Calificaciones',
      method: 'POST',
      path: '/api/qualifications',
      auth: 'Operador / Admin',
      desc: 'Registra una nueva calificación tributaria en borrador o vigente.',
      sampleBody: {
        emisor: 'Emisor Demo API S.A.',
        rutEmisor: '76.543.210-K',
        mercado: 'CL',
        ejercicio: 2025,
        tipoRenta: 'Dividendos Ordinarios DJ1948',
        montoBruto: 45000000,
        factor8: 0.25,
        factor10: 0.12,
        factor15: 0.03,
        estado: 'BORRADOR'
      }
    },
    { id: 'batches-list', category: 'DJ1948', method: 'GET', path: '/api/dj1948/batches', auth: 'Operador / Admin', desc: 'Historial de lotes procesados de carga masiva DJ1948.' },
    {
      id: 'batches-upload',
      category: 'DJ1948',
      method: 'POST',
      path: '/api/dj1948/batches/upload',
      auth: 'Operador / Admin',
      desc: 'Procesa un payload CSV DJ1948 y registra calificaciones.',
      sampleBody: {
        fileName: 'DJ1948_API_TEST.csv',
        ejercicio: 2025,
        processType: 'Declaración Jurada 1948',
        content: 'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO\nBanco de Chile;97.004.000-5;CL;2025;Dividendos Ordinarios;50000000;0.25;0.12;0.04;VIGENTE'
      }
    },
    { id: 'dj-present', category: 'DJ1948', method: 'POST', path: '/api/dj1948/present', auth: 'Operador / Admin', desc: 'Consolida vigentes del año indicado y emite folio oficial.', sampleBody: { year: 2025 } },
    { id: 'users-list', category: 'Admin', method: 'GET', path: '/api/users', auth: 'Bearer JWT', desc: 'Lista usuarios registrados y su rol/mercado asignado.' },
    { id: 'audit-list', category: 'Reportes', method: 'GET', path: '/api/audit', auth: 'Bearer JWT', desc: 'Bitácora inmutable de eventos con hash SHA-256.' },
    { id: 'ai-assistant', category: 'IA', method: 'POST', path: '/api/ai/assistant', auth: 'Bearer JWT', desc: 'Consulta al asistente operativo sobre calificaciones del mercado.', sampleBody: { message: 'Resume el estado actual de mis calificaciones y lotes DJ1948.' } }
  ];

  var E2E_WORKFLOWS = [
    {
      id: 'audit-session',
      title: 'Auditoría Completa de Sesión',
      desc: 'Verifica salud del servidor, identidad JWT, catálogo de roles RBAC y reporte en tiempo real en secuencia.',
      steps: [
        { method: 'GET', path: '/api/health' },
        { method: 'GET', path: '/api/auth/me' },
        { method: 'GET', path: '/api/roles' },
        { method: 'GET', path: '/api/reports/realtime' }
      ]
    },
    {
      id: 'tax-cycle',
      title: 'Ciclo Tributario & Lotes DJ1948',
      desc: 'Inspecciona el resumen ejecutivo, calificaciones activas, lotes procesados y trazabilidad SHA-256.',
      steps: [
        { method: 'GET', path: '/api/dashboard/summary' },
        { method: 'GET', path: '/api/qualifications' },
        { method: 'GET', path: '/api/dj1948/batches' },
        { method: 'GET', path: '/api/audit' }
      ]
    },
    {
      id: 'ai-ops',
      title: 'Consulta Operativa IA en Vivo',
      desc: 'Combina métricas consolidadas de Django con una consulta real al endpoint /api/ai/assistant.',
      hasPrompt: true,
      steps: [
        { method: 'GET', path: '/api/dashboard/summary' },
        { method: 'POST', path: '/api/ai/assistant', usePrompt: true }
      ]
    }
  ];

  var state = {
    session: null,
    activeSection: 'monitor',
    searchQuery: '',
    summary: null,
    realtime: null,
    roles: [],
    auditLogs: [],
    selectedEndpointId: 'health',
    categoryFilter: 'Todos',
    reqMethod: 'GET',
    reqPath: '/api/health',
    reqHeadersText: '{\n  "Accept": "application/json"\n}',
    reqBodyText: '',
    showHeadersEditor: false,
    inspectorTab: 'json',
    jsonFilter: '',
    includeTokenInSnippet: false,
    snippetLang: 'curl',
    lastResponse: null,
    benchmarkStats: null,
    history: [],
    showTokens: false,
    workflowResults: {},
    aiPrompt: 'Resume el estado actual de calificaciones vigentes y lotes DJ1948.'
  };

  function getCookie(name) {
    var cookies = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < cookies.length; i++) {
      var part = cookies[i].trim();
      if (part.indexOf(name + '=') === 0) {
        return decodeURIComponent(part.slice(name.length + 1));
      }
    }
    return '';
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var val = attrs[k];
        if (k === 'className') {
          node.className = val;
        } else if (k === 'textContent') {
          node.textContent = val;
        } else if (k.indexOf('on') === 0 && typeof val === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), val);
        } else if (val !== null && val !== undefined && val !== false) {
          node.setAttribute(k, val === true ? '' : String(val));
        }
      });
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (ch) {
        if (ch === null || ch === undefined || ch === false) return;
        if (typeof ch === 'string' || typeof ch === 'number') {
          node.appendChild(document.createTextNode(String(ch)));
        } else {
          node.appendChild(ch);
        }
      });
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function methodBadgeClass(m) {
    var up = String(m || 'GET').toUpperCase();
    if (up === 'POST') return 'http-method method-post';
    if (up === 'PUT' || up === 'PATCH') return 'http-method method-put';
    if (up === 'DELETE') return 'http-method method-delete';
    return 'http-method method-get';
  }

  function copyText(text, btn) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      if (!btn) return;
      var prev = btn.textContent;
      btn.textContent = 'Copiado';
      setTimeout(function () { btn.textContent = prev; }, 1400);
    }).catch(function () {});
  }

  async function rawHttpCall(method, path, bodyText, customHeaders) {
    var headers = Object.assign({}, customHeaders || {});
    if (state.session && state.session.accessToken && !headers.Authorization) {
      headers.Authorization = 'Bearer ' + state.session.accessToken;
    }
    var m = String(method || 'GET').toUpperCase();
    if (m !== 'GET' && m !== 'HEAD') {
      if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      var csrf = getCookie('csrftoken');
      if (csrf) headers['X-CSRFToken'] = csrf;
    }
    var t0 = performance.now();
    var res = await fetch(path, {
      method: m,
      headers: headers,
      body: m !== 'GET' && m !== 'HEAD' && bodyText ? bodyText : undefined,
      credentials: 'same-origin'
    });
    var elapsed = Math.max(1, Math.round(performance.now() - t0));
    var text = await res.text();
    var parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (e) {
      parsed = null;
    }
    var respHeaders = [];
    res.headers.forEach(function (v, k) {
      respHeaders.push({ key: k, value: v });
    });
    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText || (res.ok ? 'OK' : 'Error'),
      latencyMs: elapsed,
      sizeBytes: text.length,
      rawText: text,
      json: parsed,
      headers: respHeaders,
      method: m,
      path: path,
      timestamp: new Date().toISOString()
    };
  }

  async function apiJson(path, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (state.session && state.session.accessToken) headers.Authorization = 'Bearer ' + state.session.accessToken;
    var method = (opts.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      var csrf = getCookie('csrftoken');
      if (csrf) headers['X-CSRFToken'] = csrf;
    }
    var res = await fetch(path, {
      method: method,
      headers: headers,
      body: opts.body,
      credentials: 'same-origin'
    });
    if (res.status === 401 && state.session && state.session.refreshToken && !opts._retried) {
      var r2 = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify({ refreshToken: state.session.refreshToken }),
        credentials: 'same-origin'
      });
      if (r2.ok) {
        state.session = await r2.json();
        return apiJson(path, Object.assign({}, opts, { _retried: true }));
      }
    }
    var txt = await res.text();
    var data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = { rawText: txt }; }
    if (!res.ok) {
      var msg = (data && (data.error || data.detail)) || ('HTTP ' + res.status);
      throw new Error(msg);
    }
    return data;
  }

  function generateTsInterface(data, rootName) {
    if (data === null || data === undefined) return '// Sin payload JSON para tipar';
    var lines = [];
    var seen = {};
    function inferType(val, hint) {
      if (val === null) return 'null';
      if (Array.isArray(val)) {
        if (val.length === 0) return 'unknown[]';
        return inferType(val[0], hint + 'Item') + '[]';
      }
      if (typeof val === 'object') {
        var name = hint.replace(/[^a-zA-Z0-9]/g, '');
        name = name.charAt(0).toUpperCase() + name.slice(1);
        if (!seen[name]) {
          seen[name] = true;
          var props = Object.keys(val).map(function (k) {
            var safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
            return '  ' + safeKey + ': ' + inferType(val[k], k) + ';';
          });
          lines.push('export interface ' + name + ' {\n' + props.join('\n') + '\n}');
        }
        return name;
      }
      return typeof val;
    }
    var top = inferType(data, rootName || 'NuamApiResponse');
    if (lines.length === 0) return 'export type NuamApiResponse = ' + top + ';';
    return lines.reverse().join('\n\n');
  }

  function buildSnippet(lang) {
    var origin = window.location.origin;
    var url = origin + state.reqPath;
    var token = state.includeTokenInSnippet && state.session && state.session.accessToken
      ? state.session.accessToken
      : '<NUAM_BEARER_TOKEN>';
    var m = state.reqMethod.toUpperCase();
    var hasBody = m !== 'GET' && m !== 'HEAD' && state.reqBodyText.trim();

    if (lang === 'fetch') {
      var opts = ['  method: "' + m + '"', '  headers: {\n    "Authorization": "Bearer ' + token + '"' + (hasBody ? ',\n    "Content-Type": "application/json"' : '') + '\n  }'];
      if (hasBody) opts.push('  body: JSON.stringify(' + state.reqBodyText.trim() + ')');
      return 'const res = await fetch("' + url + '", {\n' + opts.join(',\n') + '\n});\nconst data = await res.json();\nconsole.log(data);';
    }
    if (lang === 'python') {
      var py = 'import requests\n\nheaders = {"Authorization": "Bearer ' + token + '"}\n';
      if (hasBody) {
        py += 'payload = ' + state.reqBodyText.trim() + '\n';
        py += 'res = requests.' + m.toLowerCase() + '("' + url + '", headers=headers, json=payload)\n';
      } else {
        py += 'res = requests.' + m.toLowerCase() + '("' + url + '", headers=headers)\n';
      }
      return py + 'print(res.status_code, res.json())';
    }
    if (lang === 'httpie') {
      var cmd = 'http ' + m + ' "' + url + '" \\\n  "Authorization:Bearer ' + token + '"';
      if (hasBody) cmd += ' \\\n  <<< \'' + state.reqBodyText.trim().replace(/\s+/g, ' ') + '\'';
      return cmd;
    }
    var curl = 'curl -X ' + m + ' "' + url + '" \\\n  -H "Authorization: Bearer ' + token + '"';
    if (hasBody) {
      curl += ' \\\n  -H "Content-Type: application/json" \\\n  -d \'' + state.reqBodyText.trim().replace(/\s+/g, ' ') + '\'';
    }
    return curl;
  }

  function initTheme() {
    try {
      var isDark = localStorage.getItem('nuam_dark_mode') === 'true';
      if (isDark) document.documentElement.classList.add('dark');
      document.querySelectorAll('[data-toggle-theme]').forEach(function (b) {
        b.textContent = isDark ? 'Modo Claro' : 'Modo Oscuro';
      });
    } catch (e) {}

    document.querySelectorAll('[data-toggle-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextDark = document.documentElement.classList.toggle('dark');
        try { localStorage.setItem('nuam_dark_mode', String(nextDark)); } catch (e) {}
        document.querySelectorAll('[data-toggle-theme]').forEach(function (b) {
          b.textContent = nextDark ? 'Modo Claro' : 'Modo Oscuro';
        });
      });
    });
  }

  function initScrollAndReveals() {
    var bar = document.getElementById('scroll-progress');
    window.addEventListener('scroll', function () {
      if (!bar) return;
      var doc = document.documentElement;
      var max = (doc.scrollHeight - window.innerHeight) || 1;
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, window.scrollY / max)) + ')';
    }, { passive: true });

    var targets = document.querySelectorAll('[data-reveal]');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1 });
      targets.forEach(function (t) { io.observe(t); });
    } else {
      targets.forEach(function (t) { t.classList.add('is-visible'); });
    }
  }

  function initPublicShowcase() {
    // Public Probe
    var selectedRoute = '/api/health';
    var routeButtons = document.querySelectorAll('[data-probe-route]');
    var urlEl = document.getElementById('probe-current-url');
    var runBtn = document.getElementById('probe-run-btn');
    var metaEl = document.getElementById('probe-meta');
    var outEl = document.getElementById('probe-output');
    var latEl = document.getElementById('latency-display');

    async function runPublicProbe(route) {
      selectedRoute = route || selectedRoute;
      routeButtons.forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-probe-route') === selectedRoute);
      });
      if (urlEl) urlEl.textContent = selectedRoute;
      if (runBtn) { runBtn.disabled = true; runBtn.textContent = 'Consultando...'; }
      try {
        var r = await rawHttpCall('GET', selectedRoute);
        if (latEl && selectedRoute === '/api/health') latEl.textContent = r.latencyMs + ' ms · OK';
        if (metaEl) metaEl.textContent = 'Estado: ' + r.status + ' ' + r.statusText + ' · Latencia: ' + r.latencyMs + ' ms · Payload: ' + r.sizeBytes + ' B';
        if (outEl) outEl.textContent = r.json ? JSON.stringify(r.json, null, 2) : (r.rawText || '(vacío)');
      } catch (err) {
        if (metaEl) metaEl.textContent = 'Error de conexión con ' + selectedRoute;
        if (outEl) outEl.textContent = String(err.message || err);
      } finally {
        if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Ejecutar Sonda'; }
      }
    }

    routeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        void runPublicProbe(btn.getAttribute('data-probe-route'));
      });
    });
    if (runBtn) runBtn.addEventListener('click', function () { void runPublicProbe(selectedRoute); });
    void runPublicProbe('/api/health');

    // Market Payload Switcher
    var jButtons = document.querySelectorAll('[data-jurisdiction]');
    function renderJurisdiction(code) {
      var spec = MARKET_PAYLOADS[code] || MARKET_PAYLOADS.CL;
      jButtons.forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-jurisdiction') === code);
      });
      var issuerEl = document.getElementById('jur-issuer');
      var metaNode = document.getElementById('jur-meta');
      var jsonEl = document.getElementById('jur-json');
      var ruleEl = document.getElementById('jur-rule');
      if (issuerEl) issuerEl.textContent = spec.title;
      if (metaNode) metaNode.textContent = spec.meta;
      if (jsonEl) jsonEl.textContent = JSON.stringify(spec.payload, null, 2);
      if (ruleEl) ruleEl.textContent = spec.rule;
    }
    jButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { renderJurisdiction(btn.getAttribute('data-jurisdiction')); });
    });
    renderJurisdiction('CL');

    // Pipeline Steps
    var pButtons = document.querySelectorAll('[data-pipeline-step]');
    function renderPipeline(idx) {
      var item = PIPELINE_STEPS[idx] || PIPELINE_STEPS[0];
      pButtons.forEach(function (b) {
        b.classList.toggle('active', Number(b.getAttribute('data-pipeline-step')) === idx);
      });
      var titleEl = document.getElementById('pipe-title');
      var sumEl = document.getElementById('pipe-summary');
      var ruleEl = document.getElementById('pipe-rule');
      var snipEl = document.getElementById('pipe-snippet');
      var badgeEl = document.getElementById('pipe-step-badge');
      var fillEl = document.getElementById('pipe-progress-fill');
      if (titleEl) titleEl.textContent = item.title;
      if (sumEl) sumEl.textContent = item.summary;
      if (ruleEl) ruleEl.textContent = item.rule;
      if (snipEl) snipEl.textContent = item.snippet;
      if (badgeEl) badgeEl.textContent = 'Paso ' + item.step + ' / 04';
      if (fillEl) fillEl.style.width = (((idx + 1) / PIPELINE_STEPS.length) * 100) + '%';
    }
    pButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { renderPipeline(Number(btn.getAttribute('data-pipeline-step'))); });
    });
    renderPipeline(0);
  }

  function initLoginForm() {
    var form = document.getElementById('portal-login-form');
    var emailInp = document.getElementById('login-email');
    var passInp = document.getElementById('login-password');
    var rememberInp = document.getElementById('login-remember');
    var togglePass = document.getElementById('toggle-password');
    var errBox = document.getElementById('login-error');
    var submitBtn = document.getElementById('login-submit');

    if (togglePass && passInp) {
      togglePass.addEventListener('click', function () {
        var next = passInp.type === 'password' ? 'text' : 'password';
        passInp.type = next;
        togglePass.textContent = next === 'password' ? 'Mostrar' : 'Ocultar';
      });
    }

    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (errBox) errBox.classList.add('hidden');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Autenticando JWT...';
        }
        try {
          var session = await apiJson('/api/auth/portal-login', {
            method: 'POST',
            body: JSON.stringify({
              email: emailInp.value.trim(),
              password: passInp.value,
              remember: rememberInp ? rememberInp.checked : true
            })
          });
          enterWorkspace(session);
        } catch (err) {
          if (errBox) {
            errBox.textContent = err.message || 'No fue posible iniciar sesión.';
            errBox.classList.remove('hidden');
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Generar Token y Abrir Estudio API';
          }
        }
      });
    }
  }

  function showStage(authenticated) {
    var pub = document.getElementById('public-portal-stage');
    var app = document.getElementById('workspace-stage');
    if (pub) pub.classList.toggle('hidden', authenticated);
    if (app) app.classList.toggle('hidden', !authenticated);
  }

  async function refreshAllWorkspaceData() {
    if (!state.session) return;
    var syncBar = document.getElementById('sync-bar');
    if (syncBar) syncBar.classList.add('active');
    try {
      var res = await Promise.all([
        apiJson('/api/dashboard/summary'),
        apiJson('/api/reports/realtime'),
        apiJson('/api/roles'),
        apiJson('/api/audit')
      ]);
      state.summary = res[0];
      state.realtime = res[1];
      state.roles = Array.isArray(res[2]) ? res[2] : [];
      state.auditLogs = Array.isArray(res[3]) ? res[3] : [];
      renderWorkspace();
    } catch (err) {
      if (String(err.message).indexOf('401') !== -1) {
        state.session = null;
        showStage(false);
      }
    } finally {
      if (syncBar) syncBar.classList.remove('active');
    }
  }

  function enterWorkspace(session) {
    state.session = session;
    state.activeSection = 'monitor';
    showStage(true);
    updateSidebarUser();
    renderWorkspace();
    void refreshAllWorkspaceData();
  }

  function updateSidebarUser() {
    if (!state.session) return;
    var u = state.session.user || {};
    var nameEl = document.getElementById('ws-user-name');
    var roleEl = document.getElementById('ws-user-role');
    if (nameEl) nameEl.textContent = u.fullName || u.email || 'Usuario NUAM';
    if (roleEl) roleEl.textContent = String(u.role || 'CONSULTOR').toUpperCase() + ' · ' + (u.market || 'REGIONAL');
  }

  function renderWorkspace() {
    var titles = {
      monitor: 'Resumen API & Monitor',
      console: 'Consola de Peticiones REST',
      workflows: 'Flujos E2E Encadenados',
      auth: 'Token Bearer & Matriz RBAC',
      catalog: 'Catálogo de Endpoints Django'
    };
    var titleEl = document.getElementById('ws-section-title');
    if (titleEl) titleEl.textContent = titles[state.activeSection] || 'API Studio';

    document.querySelectorAll('[data-nav-section]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav-section') === state.activeSection);
    });

    var container = document.getElementById('ws-viewport');
    if (!container) return;
    clearNode(container);

    if (state.activeSection === 'monitor') renderMonitor(container);
    else if (state.activeSection === 'console') renderConsole(container);
    else if (state.activeSection === 'workflows') renderWorkflows(container);
    else if (state.activeSection === 'auth') renderAuthInspector(container);
    else if (state.activeSection === 'catalog') renderCatalog(container);
  }

  function renderMonitor(container) {
    var s = state.summary || { totalCalificaciones: 0, vigentes: 0, cargasDj1948: 0, totalMontoBruto: 0 };
    var latencies = state.history.map(function (h) { return h.latencyMs; });
    var avgMs = latencies.length ? Math.round(latencies.reduce(function (a, b) { return a + b; }, 0) / latencies.length) : 0;

    container.appendChild(el('div', { className: 'kpi-grid' }, [
      { label: 'Endpoints Catalogados', value: API_CATALOG.length, sub: 'Django REST Framework' },
      { label: 'Calificaciones en BD', value: s.totalCalificaciones, sub: s.vigentes + ' vigentes · ' + s.cargasDj1948 + ' lotes DJ1948' },
      { label: 'Peticiones Ejecutadas', value: state.history.length, sub: 'En esta sesión del estudio' },
      { label: 'Latencia Media HTTP', value: latencies.length ? (avgMs + ' ms') : '—', sub: latencies.length ? 'Basado en llamadas reales' : 'Ejecuta una petición en consola' }
    ].map(function (k) {
      return el('div', { className: 'kpi-card' }, [
        el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);text-transform:uppercase;', textContent: k.label }),
        el('div', { className: 'font-mono tabular-nums', style: 'font-size:24px;font-weight:700;margin-top:6px;', textContent: k.value }),
        el('div', { style: 'font-size:11.5px;color:var(--text-soft);margin-top:4px;', textContent: k.sub })
      ]);
    })));

    var grid = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px;' });

    // Sparkline card
    var sparkCard = el('div', { className: 'card' });
    sparkCard.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;' }, [
      el('h3', { className: 'font-display', style: 'font-size:17px;font-weight:700;', textContent: 'Telemetría de Latencia Real' }),
      el('button', {
        type: 'button',
        className: 'btn btn-accent btn-sm',
        textContent: 'Abrir Consola REST',
        onClick: function () { state.activeSection = 'console'; renderWorkspace(); }
      })
    ]));

    if (latencies.length === 0) {
      sparkCard.appendChild(el('p', { style: 'font-size:12.5px;color:var(--text-soft);margin-bottom:12px;', textContent: 'Aún no hay peticiones en el historial de esta sesión. Ejecuta la sonda o abre la Consola de Peticiones.' }));
    } else {
      var recent = state.history.slice(0, 12).reverse();
      var maxL = Math.max.apply(null, recent.map(function (r) { return r.latencyMs; }).concat([10]));
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 360 90');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '90');
      var pts = recent.map(function (r, idx) {
        var x = recent.length === 1 ? 180 : Math.round((idx / (recent.length - 1)) * 340 + 10);
        var y = Math.round(78 - (r.latencyMs / maxL) * 62);
        return x + ',' + y;
      }).join(' ');
      var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', 'var(--olive)');
      poly.setAttribute('stroke-width', '2.4');
      poly.setAttribute('points', pts);
      svg.appendChild(poly);
      sparkCard.appendChild(svg);
    }

    sparkCard.appendChild(el('pre', {
      className: 'code-viewer font-mono',
      style: 'margin-top:10px;max-height:190px;',
      textContent: JSON.stringify(state.realtime ? {
        generatedAt: state.realtime.generatedAt,
        activeUsers: state.realtime.activeUsers,
        summary: state.realtime.summary
      } : { status: 'Sincronizando /api/reports/realtime...' }, null, 2)
    }));
    grid.appendChild(sparkCard);

    // Recent Audit JSON card
    var auditCard = el('div', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;' }, [
        el('h3', { className: 'font-display', style: 'font-size:17px;font-weight:700;', textContent: 'Últimos Eventos SHA-256 (/api/audit)' }),
        el('button', {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          textContent: 'Probar /api/audit',
          onClick: function () {
            selectCatalogEndpoint('audit-list');
            state.activeSection = 'console';
            renderWorkspace();
          }
        })
      ]),
      el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, (state.auditLogs || []).slice(0, 6).map(function (a) {
        return el('div', { style: 'padding-bottom:8px;border-bottom:1px solid var(--border-soft);display:flex;justify-content:space-between;gap:10px;' }, [
          el('div', null, [
            el('div', { className: 'font-mono', style: 'font-size:12px;font-weight:600;', textContent: a.action + ' · ' + a.module }),
            el('div', { style: 'font-size:11.5px;color:var(--text-soft);', textContent: a.detail || a.userName })
          ]),
          el('span', { className: 'font-mono', style: 'font-size:11px;color:var(--accent);white-space:nowrap;', textContent: a.hashCode })
        ]);
      }))
    ]);
    grid.appendChild(auditCard);
    container.appendChild(grid);
  }

  function selectCatalogEndpoint(id) {
    var item = API_CATALOG.find(function (x) { return x.id === id; });
    if (!item) return;
    state.selectedEndpointId = item.id;
    state.reqMethod = item.method;
    state.reqPath = item.path;
    if (item.id === 'auth-refresh' && state.session && state.session.refreshToken) {
      state.reqBodyText = JSON.stringify({ refreshToken: state.session.refreshToken }, null, 2);
    } else if (item.sampleBody) {
      state.reqBodyText = JSON.stringify(item.sampleBody, null, 2);
    } else {
      state.reqBodyText = '';
    }
  }

  async function executeConsoleRequest() {
    var customHeaders = {};
    try {
      if (state.reqHeadersText.trim()) customHeaders = JSON.parse(state.reqHeadersText);
    } catch (e) {
      state.lastResponse = { ok: false, status: 0, statusText: 'JSON Headers Inválido', latencyMs: 0, sizeBytes: 0, rawText: e.message, headers: [] };
      renderWorkspace();
      return;
    }
    var result = await rawHttpCall(state.reqMethod, state.reqPath, state.reqBodyText, customHeaders);
    state.lastResponse = result;
    state.benchmarkStats = null;
    state.history.unshift(result);
    if (state.history.length > 25) state.history.pop();
    renderWorkspace();
  }

  async function runBenchmarkX5() {
    var samples = [];
    for (var i = 0; i < 5; i++) {
      var res = await rawHttpCall(state.reqMethod, state.reqPath, state.reqBodyText);
      samples.push(res.latencyMs);
      state.lastResponse = res;
    }
    var sorted = samples.slice().sort(function (a, b) { return a - b; });
    var sum = samples.reduce(function (a, b) { return a + b; }, 0);
    state.benchmarkStats = {
      runs: samples,
      min: sorted[0],
      avg: Math.round(sum / samples.length),
      p95: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
      max: sorted[sorted.length - 1]
    };
    renderWorkspace();
  }

  function renderConsole(container) {
    var categories = ['Todos', 'Auth', 'Calificaciones', 'DJ1948', 'Reportes', 'Admin', 'IA'];
    var catBar = el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;' }, [
      el('div', { className: 'segmented' }, categories.map(function (c) {
        return el('button', {
          type: 'button',
          className: 'seg-btn' + (state.categoryFilter === c ? ' active' : ''),
          textContent: c,
          onClick: function () { state.categoryFilter = c; renderWorkspace(); }
        });
      }))
    ]);
    container.appendChild(catBar);

    var q = state.searchQuery.trim().toLowerCase();
    var filtered = API_CATALOG.filter(function (item) {
      if (state.categoryFilter !== 'Todos' && item.category !== state.categoryFilter) return false;
      if (q) {
        return item.path.toLowerCase().indexOf(q) !== -1 || item.desc.toLowerCase().indexOf(q) !== -1;
      }
      return true;
    });

    var leftList = el('div', { className: 'card' }, [
      el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);text-transform:uppercase;margin-bottom:10px;', textContent: 'Endpoints Django (' + filtered.length + ')' }),
      el('div', { className: 'endpoint-list' }, filtered.map(function (item) {
        return el('button', {
          type: 'button',
          className: 'endpoint-btn' + (state.selectedEndpointId === item.id ? ' active' : ''),
          onClick: function () { selectCatalogEndpoint(item.id); renderWorkspace(); }
        }, [
          el('div', { style: 'display:flex;align-items:center;gap:8px;' }, [
            el('span', { className: methodBadgeClass(item.method), textContent: item.method }),
            el('span', { className: 'font-mono', style: 'font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', textContent: item.path })
          ]),
          el('div', { style: 'font-size:11px;color:var(--text-soft);margin-top:4px;', textContent: item.desc })
        ]);
      }))
    ]);

    // Right Builder + Inspector
    var rightCol = el('div', { style: 'display:flex;flex-direction:column;gap:16px;' });
    var methodSel = el('select', {
      className: 'form-select font-mono',
      style: 'width:110px;',
      onChange: function (e) { state.reqMethod = e.target.value; }
    }, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(function (m) {
      return el('option', { value: m, textContent: m, selected: state.reqMethod === m });
    }));
    var pathInp = el('input', {
      type: 'text',
      className: 'form-input font-mono',
      style: 'flex:1;',
      value: state.reqPath,
      onInput: function (e) { state.reqPath = e.target.value; }
    });
    var sendBtn = el('button', {
      type: 'button',
      className: 'btn btn-primary',
      textContent: 'Enviar',
      onClick: function () { void executeConsoleRequest(); }
    });
    var benchBtn = el('button', {
      type: 'button',
      className: 'btn btn-accent',
      textContent: 'Benchmark x5',
      onClick: function () { void runBenchmarkX5(); }
    });

    var builderCard = el('div', { className: 'card' }, [
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;' }, [methodSel, pathInp, sendBtn, benchBtn]),
      el('div', { style: 'display:flex;gap:10px;align-items:center;margin-top:10px;' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          textContent: state.showHeadersEditor ? 'Ocultar Headers' : 'Headers Personalizados',
          onClick: function () { state.showHeadersEditor = !state.showHeadersEditor; renderWorkspace(); }
        }),
        el('span', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);', textContent: state.session ? 'Bearer JWT + Cookie CSRF activos' : 'Sin sesión' })
      ]),
      state.showHeadersEditor ? el('div', { style: 'margin-top:10px;' }, [
        el('label', { className: 'form-label font-mono', textContent: 'Headers JSON' }),
        el('textarea', {
          rows: 3,
          className: 'form-textarea font-mono',
          value: state.reqHeadersText,
          onInput: function (e) { state.reqHeadersText = e.target.value; }
        })
      ]) : null,
      state.reqMethod !== 'GET' && state.reqMethod !== 'HEAD' ? el('div', { style: 'margin-top:12px;' }, [
        el('label', { className: 'form-label font-mono', textContent: 'Request Body (JSON)' }),
        el('textarea', {
          rows: 6,
          className: 'form-textarea font-mono',
          value: state.reqBodyText,
          placeholder: '{\n  "key": "value"\n}',
          onInput: function (e) { state.reqBodyText = e.target.value; }
        })
      ]) : null
    ]);
    rightCol.appendChild(builderCard);

    if (state.benchmarkStats) {
      var b = state.benchmarkStats;
      var maxBar = Math.max.apply(null, b.runs.concat([1]));
      rightCol.appendChild(el('div', { className: 'card' }, [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;' }, [
          el('h4', { className: 'font-display', style: 'font-size:15px;font-weight:700;', textContent: 'Resultados Benchmark x5' }),
          el('span', { className: 'font-mono tabular-nums', style: 'font-size:12px;color:var(--accent);', textContent: 'Min ' + b.min + ' ms · Prom ' + b.avg + ' ms · P95 ' + b.p95 + ' ms · Max ' + b.max + ' ms' })
        ]),
        el('div', { style: 'display:flex;flex-direction:column;gap:6px;' }, b.runs.map(function (ms, idx) {
          return el('div', { style: 'display:flex;align-items:center;gap:10px;' }, [
            el('span', { className: 'font-mono', style: 'width:56px;font-size:11px;color:var(--text-muted);', textContent: 'Run #' + (idx + 1) }),
            el('div', { className: 'bench-bar-track', style: 'flex:1;' }, [
              el('div', { className: 'bench-bar-fill', style: 'width:' + Math.max(6, Math.round((ms / maxBar) * 100)) + '%;' })
            ]),
            el('span', { className: 'font-mono tabular-nums', style: 'width:54px;text-align:right;font-size:11.5px;', textContent: ms + ' ms' })
          ]);
        }))
      ]));
    }

    // Response Inspector Card
    var respCard = el('div', { className: 'card' });
    var r = state.lastResponse;
    respCard.appendChild(el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;' }, [
      el('div', { className: 'segmented' }, [
        { id: 'json', label: 'JSON / Texto' },
        { id: 'ts', label: 'TypeScript' },
        { id: 'snippets', label: 'Snippets' },
        { id: 'headers', label: 'Headers' }
      ].map(function (tab) {
        return el('button', {
          type: 'button',
          className: 'seg-btn' + (state.inspectorTab === tab.id ? ' active' : ''),
          textContent: tab.label,
          onClick: function () { state.inspectorTab = tab.id; renderWorkspace(); }
        });
      })),
      el('div', { className: 'font-mono tabular-nums', style: 'font-size:11.5px;color:' + (r ? (r.ok ? 'var(--olive)' : 'var(--crimson)') : 'var(--text-muted)') + ';' }, [
        r ? ('HTTP ' + r.status + ' · ' + r.latencyMs + ' ms · ' + r.sizeBytes + ' B') : 'Esperando ejecución'
      ])
    ]));

    if (state.inspectorTab === 'json') {
      var rawFormatted = r ? (r.json ? JSON.stringify(r.json, null, 2) : r.rawText) : '// Presiona Enviar para inspeccionar la respuesta de Django.';
      var filterInp = el('input', {
        type: 'search',
        className: 'form-input font-mono',
        style: 'height:34px;font-size:11.5px;margin-bottom:10px;',
        placeholder: 'Filtrar líneas en JSON (ej: emisor, folio, role)...',
        value: state.jsonFilter
      });
      var preOut = el('pre', { className: 'code-viewer font-mono', style: 'max-height:360px;' });
      function paintFilteredJson() {
        var f = state.jsonFilter.trim().toLowerCase();
        if (!f) preOut.textContent = rawFormatted;
        else {
          var lines = rawFormatted.split('\n').filter(function (l) { return l.toLowerCase().indexOf(f) !== -1; });
          preOut.textContent = lines.length ? lines.join('\n') : '// Sin coincidencias para "' + state.jsonFilter + '"';
        }
      }
      filterInp.addEventListener('input', function () { state.jsonFilter = filterInp.value; paintFilteredJson(); });
      paintFilteredJson();

      var copyJsonBtn = el('button', { type: 'button', className: 'btn btn-outline btn-sm', textContent: 'Copiar Respuesta' });
      copyJsonBtn.addEventListener('click', function () { copyText(rawFormatted, copyJsonBtn); });
      respCard.appendChild(el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:6px;' }, [
        el('div', { style: 'flex:1;' }, filterInp),
        copyJsonBtn
      ]));
      respCard.appendChild(preOut);
    } else if (state.inspectorTab === 'ts') {
      var tsCode = r && r.json ? generateTsInterface(r.json, 'NuamResponse') : '// Ejecuta una petición con respuesta JSON para generar interfaces TypeScript.';
      var copyTsBtn = el('button', { type: 'button', className: 'btn btn-outline btn-sm', textContent: 'Copiar TypeScript' });
      copyTsBtn.addEventListener('click', function () { copyText(tsCode, copyTsBtn); });
      respCard.appendChild(el('div', { style: 'display:flex;justify-content:flex-end;margin-bottom:8px;' }, copyTsBtn));
      respCard.appendChild(el('pre', { className: 'code-viewer font-mono', style: 'max-height:360px;', textContent: tsCode }));
    } else if (state.inspectorTab === 'snippets') {
      var snippet = buildSnippet(state.snippetLang);
      var copySnipBtn = el('button', { type: 'button', className: 'btn btn-outline btn-sm', textContent: 'Copiar Snippet' });
      copySnipBtn.addEventListener('click', function () { copyText(snippet, copySnipBtn); });
      respCard.appendChild(el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;' }, [
        el('div', { className: 'segmented' }, ['curl', 'fetch', 'python', 'httpie'].map(function (lg) {
          return el('button', {
            type: 'button',
            className: 'seg-btn' + (state.snippetLang === lg ? ' active' : ''),
            textContent: lg.toUpperCase(),
            onClick: function () { state.snippetLang = lg; renderWorkspace(); }
          });
        })),
        el('div', { style: 'display:flex;align-items:center;gap:10px;' }, [
          el('label', { style: 'display:inline-flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer;' }, [
            el('input', {
              type: 'checkbox',
              checked: state.includeTokenInSnippet,
              onChange: function (e) { state.includeTokenInSnippet = Boolean(e.target.checked); renderWorkspace(); }
            }),
            'Incluir Token Bearer'
          ]),
          copySnipBtn
        ])
      ]));
      respCard.appendChild(el('pre', { className: 'code-viewer font-mono', style: 'max-height:320px;', textContent: snippet }));
    } else {
      var hdrs = (r && r.headers && r.headers.length)
        ? r.headers.map(function (h) { return h.key + ': ' + h.value; }).join('\n')
        : '// Sin encabezados HTTP capturados aún.';
      respCard.appendChild(el('pre', { className: 'code-viewer font-mono', style: 'max-height:320px;', textContent: hdrs }));
    }
    rightCol.appendChild(respCard);

    if (state.history.length > 0) {
      rightCol.appendChild(el('div', { className: 'card' }, [
        el('h4', { className: 'font-display', style: 'font-size:15px;font-weight:700;margin-bottom:10px;', textContent: 'Historial Reciente de Sesión' }),
        el('div', { style: 'display:flex;flex-direction:column;gap:6px;' }, state.history.slice(0, 6).map(function (h) {
          return el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border-soft);' }, [
            el('div', { style: 'display:flex;align-items:center;gap:8px;min-width:0;' }, [
              el('span', { className: methodBadgeClass(h.method), textContent: h.method }),
              el('span', { className: 'font-mono', style: 'font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', textContent: h.path })
            ]),
            el('div', { style: 'display:flex;align-items:center;gap:10px;flex-shrink:0;' }, [
              el('span', { className: 'font-mono tabular-nums', style: 'font-size:11px;color:' + (h.ok ? 'var(--olive)' : 'var(--crimson)'), textContent: h.status + ' · ' + h.latencyMs + ' ms' }),
              el('button', {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                textContent: 'Replay',
                onClick: function () {
                  state.reqMethod = h.method;
                  state.reqPath = h.path;
                  void executeConsoleRequest();
                }
              })
            ])
          ]);
        }))
      ]));
    }

    container.appendChild(el('div', { className: 'studio-split' }, [leftList, rightCol]));
  }

  async function runWorkflow(wf) {
    var logs = [];
    state.workflowResults[wf.id] = { running: true, steps: logs };
    renderWorkspace();
    for (var i = 0; i < wf.steps.length; i++) {
      var st = wf.steps[i];
      var body = st.usePrompt ? JSON.stringify({ message: state.aiPrompt }) : undefined;
      var res = await rawHttpCall(st.method, st.path, body);
      logs.push({
        method: st.method,
        path: st.path,
        status: res.status,
        ok: res.ok,
        latencyMs: res.latencyMs,
        preview: res.json ? JSON.stringify(res.json, null, 2) : res.rawText
      });
      state.workflowResults[wf.id] = { running: i < wf.steps.length - 1, steps: logs.slice() };
      renderWorkspace();
    }
  }

  function renderWorkflows(container) {
    container.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:18px;' }, E2E_WORKFLOWS.map(function (wf) {
      var runState = state.workflowResults[wf.id];
      var card = el('div', { className: 'card' });
      card.appendChild(el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;' }, [
        el('div', null, [
          el('h3', { className: 'font-display', style: 'font-size:18px;font-weight:700;', textContent: wf.title }),
          el('p', { style: 'font-size:12.5px;color:var(--text-soft);margin-top:2px;', textContent: wf.desc })
        ]),
        el('button', {
          type: 'button',
          className: 'btn btn-accent',
          disabled: Boolean(runState && runState.running),
          textContent: runState && runState.running ? 'Ejecutando...' : 'Ejecutar Flujo E2E',
          onClick: function () { void runWorkflow(wf); }
        })
      ]));

      if (wf.hasPrompt) {
        card.appendChild(el('div', { style: 'margin-bottom:12px;' }, [
          el('label', { className: 'form-label', textContent: 'Consulta para POST /api/ai/assistant' }),
          el('input', {
            type: 'text',
            className: 'form-input',
            value: state.aiPrompt,
            onInput: function (e) { state.aiPrompt = e.target.value; }
          })
        ]));
      }

      card.appendChild(el('div', { className: 'font-mono', style: 'font-size:11.5px;color:var(--text-muted);margin-bottom:10px;', textContent: wf.steps.map(function (s) { return s.method + ' ' + s.path; }).join('  →  ') }));

      if (runState && runState.steps && runState.steps.length) {
        card.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:10px;margin-top:12px;' }, runState.steps.map(function (st, idx) {
          return el('div', { style: 'border-top:1px solid var(--border-soft);padding-top:10px;' }, [
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;' }, [
              el('span', { className: 'font-mono', style: 'font-size:12px;font-weight:600;', textContent: 'Paso 0' + (idx + 1) + ' · ' + st.method + ' ' + st.path }),
              el('span', { className: 'font-mono tabular-nums', style: 'font-size:11.5px;color:' + (st.ok ? 'var(--olive)' : 'var(--crimson)'), textContent: 'HTTP ' + st.status + ' · ' + st.latencyMs + ' ms' })
            ]),
            el('pre', { className: 'code-viewer font-mono', style: 'max-height:170px;', textContent: st.preview })
          ]);
        })));
      }
      return card;
    })));
  }

  function renderAuthInspector(container) {
    var s = state.session || {};
    var u = s.user || {};
    var perms = s.permissions || {};
    var acc = s.accessToken || '';
    var ref = s.refreshToken || '';

    var tokenCard = el('div', { className: 'card', style: 'margin-bottom:20px;' }, [
      el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;' }, [
        el('div', null, [
          el('h3', { className: 'font-display', style: 'font-size:18px;font-weight:700;', textContent: (u.fullName || 'Usuario') + ' (' + (u.email || '') + ')' }),
          el('div', { className: 'font-mono', style: 'font-size:12px;color:var(--accent);margin-top:2px;', textContent: 'ROL: ' + String(u.role || '').toUpperCase() + ' · MERCADO: ' + (u.market || 'REGIONAL') })
        ]),
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            textContent: state.showTokens ? 'Ocultar Tokens' : 'Revelar Tokens',
            onClick: function () { state.showTokens = !state.showTokens; renderWorkspace(); }
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            textContent: 'Renovar JWT (/api/auth/refresh)',
            onClick: async function () {
              try {
                var next = await apiJson('/api/auth/refresh', {
                  method: 'POST',
                  body: JSON.stringify({ refreshToken: ref })
                });
                state.session = next;
                renderWorkspace();
              } catch (e) {}
            }
          })
        ])
      ]),
      el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;' }, [
        el('div', null, [
          el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;' }, [
            el('span', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);', textContent: 'ACCESS TOKEN (HS256)' }),
            el('button', { type: 'button', className: 'btn btn-outline btn-sm', textContent: 'Copiar', onClick: function (ev) { copyText(acc, ev.currentTarget); } })
          ]),
          el('pre', { className: 'code-viewer font-mono', style: 'max-height:110px;', textContent: state.showTokens ? acc : (acc.slice(0, 24) + '••••••••••••••••••••' + acc.slice(-12)) })
        ]),
        el('div', null, [
          el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;' }, [
            el('span', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);', textContent: 'REFRESH TOKEN' }),
            el('button', { type: 'button', className: 'btn btn-outline btn-sm', textContent: 'Copiar', onClick: function (ev) { copyText(ref, ev.currentTarget); } })
          ]),
          el('pre', { className: 'code-viewer font-mono', style: 'max-height:110px;', textContent: state.showTokens ? ref : (ref.slice(0, 24) + '••••••••••••••••••••' + ref.slice(-12)) })
        ])
      ])
    ]);
    container.appendChild(tokenCard);

    var permKeys = Object.keys(perms);
    container.appendChild(el('div', { className: 'data-table-wrap', style: 'margin-bottom:20px;' }, [
      el('table', { className: 'data-table' }, [
        el('thead', null, el('tr', null, [el('th', { textContent: 'Permiso RBAC Efectivo' }), el('th', { textContent: 'Estado' })])),
        el('tbody', null, permKeys.map(function (k) {
          return el('tr', null, [
            el('td', { className: 'font-mono', textContent: k }),
            el('td', { className: 'font-mono', style: 'font-weight:700;color:' + (perms[k] ? 'var(--olive)' : 'var(--text-muted)'), textContent: perms[k] ? 'PERMITIDO' : 'DENEGADO' })
          ]);
        }))
      ])
    ]));

    if (state.roles && state.roles.length) {
      container.appendChild(el('div', { className: 'kpi-grid' }, state.roles.map(function (roleItem) {
        return el('div', { className: 'kpi-card' }, [
          el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--accent);text-transform:uppercase;', textContent: roleItem.role }),
          el('div', { className: 'font-display', style: 'font-size:16px;font-weight:700;margin-top:4px;', textContent: roleItem.label }),
          el('p', { style: 'font-size:12px;color:var(--text-soft);margin-top:6px;', textContent: roleItem.description })
        ]);
      })));
    }
  }

  function renderCatalog(container) {
    var q = state.searchQuery.trim().toLowerCase();
    var rows = API_CATALOG.filter(function (item) {
      if (!q) return true;
      return item.path.toLowerCase().indexOf(q) !== -1 || item.desc.toLowerCase().indexOf(q) !== -1 || item.category.toLowerCase().indexOf(q) !== -1;
    });

    container.appendChild(el('div', { className: 'data-table-wrap' }, [
      el('div', { style: 'overflow-x:auto;' }, [
        el('table', { className: 'data-table' }, [
          el('thead', null, el('tr', null, [
            el('th', { textContent: 'Método' }),
            el('th', { textContent: 'Endpoint' }),
            el('th', { textContent: 'Categoría' }),
            el('th', { textContent: 'Autorización' }),
            el('th', { textContent: 'Descripción' }),
            el('th', { style: 'text-align:right;', textContent: 'Acción' })
          ])),
          el('tbody', null, rows.map(function (item) {
            return el('tr', null, [
              el('td', null, el('span', { className: methodBadgeClass(item.method), textContent: item.method })),
              el('td', { className: 'font-mono', style: 'font-weight:600;', textContent: item.path }),
              el('td', null, item.category),
              el('td', { className: 'font-mono', textContent: item.auth }),
              el('td', null, item.desc),
              el('td', { style: 'text-align:right;' }, el('button', {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                textContent: 'Probar en Consola',
                onClick: function () {
                  selectCatalogEndpoint(item.id);
                  state.activeSection = 'console';
                  renderWorkspace();
                }
              }))
            ]);
          }))
        ])
      ])
    ]));
  }

  function initWorkspaceControls() {
    document.querySelectorAll('[data-nav-section]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeSection = btn.getAttribute('data-nav-section');
        var sb = document.getElementById('ws-sidebar');
        if (sb) sb.classList.remove('mobile-open');
        renderWorkspace();
      });
    });

    var searchInp = document.getElementById('ws-search');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        state.searchQuery = searchInp.value;
        renderWorkspace();
      });
    }

    var syncBtn = document.getElementById('ws-btn-sync');
    if (syncBtn) syncBtn.addEventListener('click', function () { void refreshAllWorkspaceData(); });

    var mobileMenuBtn = document.getElementById('ws-mobile-menu');
    if (mobileMenuBtn) {
      mobileMenuBtn.addEventListener('click', function () {
        var sb = document.getElementById('ws-sidebar');
        if (sb) sb.classList.toggle('mobile-open');
      });
    }

    var logoutBtn = document.getElementById('ws-btn-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        try { await apiJson('/api/auth/portal-logout', { method: 'POST' }); } catch (e) {}
        state.session = null;
        showStage(false);
      });
    }
  }

  async function restoreDjangoSession() {
    try {
      var res = await fetch('/api/auth/portal-session', { credentials: 'same-origin' });
      if (res.ok) {
        var data = await res.json();
        if (data && data.authenticated && data.accessToken) {
          enterWorkspace(data);
        }
      }
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initScrollAndReveals();
    initPublicShowcase();
    initLoginForm();
    initWorkspaceControls();
    void restoreDjangoSession();
  });
})();
