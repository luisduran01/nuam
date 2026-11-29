(function () {
  'use strict';

  var MARKET_SPECS = {
    CL: {
      country: 'Chile',
      exchange: 'Bolsa de Santiago (BCS)',
      authority: 'SII — Servicio de Impuestos Internos',
      currency: 'CLP · Peso Chileno',
      sampleIssuer: 'Banco de Chile S.A.',
      sampleRut: '97.004.000-5',
      factor8: '0.273972',
      factor10: '0.145000',
      factor15: '0.050000',
      rule: 'Validación estricta de créditos IDPC con derecho a devolución y retenciones DJ1948 Art. 14.'
    },
    PE: {
      country: 'Perú',
      exchange: 'Bolsa de Valores de Lima (BVL)',
      authority: 'SUNAT — Superintendencia Nacional',
      currency: 'PEN · Sol Peruano',
      sampleIssuer: 'Ferreycorp S.A.A.',
      sampleRut: '20100028698',
      factor8: '0.050000',
      factor10: '0.295000',
      factor15: '0.000000',
      rule: 'Control de tasas diferenciadas de retención por distribución societaria y conciliación BVL.'
    },
    CO: {
      country: 'Colombia',
      exchange: 'Bolsa de Valores de Colombia (BVC)',
      authority: 'DIAN — Dirección de Impuestos y Aduanas',
      currency: 'COP · Peso Colombiano',
      sampleIssuer: 'Grupo Energía Bogotá S.A.',
      sampleRut: '899.999.082-3',
      factor8: '0.100000',
      factor10: '0.350000',
      factor15: '0.075000',
      rule: 'Separación tributaria entre dividendos INCRNGO y utilidades gravadas conforme a DIAN.'
    }
  };

  var PIPELINE_STEPS = [
    {
      step: '01',
      title: 'Ingesta CSV / TXT',
      summary: 'Lectura estructurada de emisores, mercados y montos brutos delimitados por punto y coma.',
      rule: 'Soporte nativo UTF-8 para plantillas SII, BVL y BVC.'
    },
    {
      step: '02',
      title: 'Factores 6 Decimales',
      summary: 'Validación determinística de Factor 8 (IDPC), Factor 10 (Retención) y Factor 15 (Créditos).',
      rule: 'Verificación estricta en rango 0.000000 – 1.000000 por fila.'
    },
    {
      step: '03',
      title: 'Aprobación RBAC',
      summary: 'Revisión dual de borradores mediante tokens JWT HS256 entre Operador y Administrador.',
      rule: 'Control de permisos validado en servidor Django REST.'
    },
    {
      step: '04',
      title: 'Folio y Hash SHA-256',
      summary: 'Emisión del folio oficial DJ1948 y sellado criptográfico en bitácora de auditoría.',
      rule: 'Trazabilidad inmutable en base de datos institucional.'
    }
  ];

  // In-memory auth session only (backed server-side by Django HttpOnly session cookie)
  var state = {
    session: null,
    activeSection: 'dashboard',
    searchQuery: '',
    qualMarketFilter: 'ALL',
    qualStatusFilter: 'ALL',
    summary: null,
    qualifications: [],
    batches: [],
    auditLogs: [],
    users: [],
    roles: [],
    loading: false,
    chatMessages: [
      {
        sender: 'assistant',
        text: 'Asistente operativo NUAM conectado al backend Django. Consulta sobre calificaciones vigentes, borradores o lotes DJ1948.'
      }
    ]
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
    if (children) {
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

  function formatMoney(num) {
    return '$' + Math.round(Number(num) || 0).toLocaleString('es-CL');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('es-CL', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return String(iso);
    }
  }

  async function apiFetch(path, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    if (opts.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (state.session && state.session.accessToken) {
      headers.Authorization = 'Bearer ' + state.session.accessToken;
    }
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
      var refRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken')
        },
        body: JSON.stringify({ refreshToken: state.session.refreshToken }),
        credentials: 'same-origin'
      });
      if (refRes.ok) {
        var nextSession = await refRes.json();
        state.session = nextSession;
        return apiFetch(path, Object.assign({}, opts, { _retried: true }));
      }
    }

    var text = await res.text();
    var data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (e) {
      data = { rawText: text };
    }

    if (!res.ok) {
      var msg = '';
      if (data && typeof data === 'object') {
        if (typeof data.error === 'string' && data.error) {
          msg = data.error;
        } else if (typeof data.detail === 'string' && data.detail) {
          msg = data.detail;
        } else {
          var keys = Object.keys(data).filter(function (k) { return k !== 'rawText'; });
          if (keys.length > 0) {
            var firstVal = data[keys[0]];
            if (Array.isArray(firstVal) && firstVal.length > 0) {
              msg = String(firstVal[0]);
            } else if (typeof firstVal === 'string') {
              msg = firstVal;
            }
          }
        }
      }
      throw new Error(msg || ('Error HTTP ' + res.status));
    }
    return data;
  }

  // Dark mode
  function initTheme() {
    try {
      if (localStorage.getItem('nuam_dark_mode') === 'true') {
        document.documentElement.classList.add('dark');
      }
    } catch (e) {}

    document.querySelectorAll('[data-toggle-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var isDark = document.documentElement.classList.toggle('dark');
        try {
          localStorage.setItem('nuam_dark_mode', String(isDark));
        } catch (e) {}
        document.querySelectorAll('[data-toggle-theme]').forEach(function (b) {
          b.textContent = isDark ? 'Modo Claro' : 'Modo Oscuro';
        });
      });
    });
  }

  // Scroll progress hairline & intersection reveal
  function initScrollAndReveals() {
    var bar = document.getElementById('scroll-progress');
    window.addEventListener('scroll', function () {
      if (!bar) return;
      var doc = document.documentElement;
      var max = (doc.scrollHeight - window.innerHeight) || 1;
      var ratio = Math.min(1, Math.max(0, window.scrollY / max));
      bar.style.transform = 'scaleX(' + ratio + ')';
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

  // Public Interactive Widgets (Jurisdiction, Validator, Pipeline, Health Ping)
  function initPublicShowcase() {
    // Health latency ping
    var display = document.getElementById('latency-display');
    if (display) {
      var start = performance.now();
      fetch('/api/health').then(function (r) {
        if (!r.ok) {
          display.textContent = 'Operativo';
          return;
        }
        var targetMs = Math.max(1, Math.round(performance.now() - start));
        var cur = 0;
        var step = Math.max(1, Math.ceil(targetMs / 14));
        var timer = setInterval(function () {
          cur = Math.min(targetMs, cur + step);
          display.textContent = cur + ' ms · OK';
          if (cur >= targetMs) clearInterval(timer);
        }, 18);
      }).catch(function () {
        display.textContent = 'Operativo';
      });
    }

    // Jurisdiction switcher
    var jButtons = document.querySelectorAll('[data-jurisdiction]');
    function renderJurisdiction(code) {
      var spec = MARKET_SPECS[code] || MARKET_SPECS.CL;
      jButtons.forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-jurisdiction') === code);
      });
      var issuerEl = document.getElementById('jur-issuer');
      var metaEl = document.getElementById('jur-meta');
      var f8El = document.getElementById('jur-f8');
      var f10El = document.getElementById('jur-f10');
      var f15El = document.getElementById('jur-f15');
      var sumEl = document.getElementById('jur-sum');
      var bar8El = document.getElementById('jur-bar-8');
      var bar10El = document.getElementById('jur-bar-10');
      var bar15El = document.getElementById('jur-bar-15');
      var ruleEl = document.getElementById('jur-rule');
      if (issuerEl) issuerEl.textContent = spec.sampleIssuer + ' (' + spec.currency + ')';
      if (metaEl) metaEl.textContent = spec.sampleRut + ' · ' + spec.exchange + ' · ' + spec.authority;
      if (f8El) f8El.textContent = spec.factor8;
      if (f10El) f10El.textContent = spec.factor10;
      if (f15El) f15El.textContent = spec.factor15;
      var v8 = parseFloat(spec.factor8) || 0;
      var v10 = parseFloat(spec.factor10) || 0;
      var v15 = parseFloat(spec.factor15) || 0;
      if (sumEl) sumEl.textContent = (v8 + v10 + v15).toFixed(6) + ' / 1.000000';
      if (bar8El) bar8El.style.width = Math.max(2, v8 * 100) + '%';
      if (bar10El) bar10El.style.width = Math.max(2, v10 * 100) + '%';
      if (bar15El) bar15El.style.width = (v15 > 0 ? Math.max(2, v15 * 100) : 0) + '%';
      if (ruleEl) ruleEl.textContent = spec.rule;
    }
    jButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderJurisdiction(btn.getAttribute('data-jurisdiction'));
      });
    });
    renderJurisdiction('CL');

    // Pipeline steps
    var pButtons = document.querySelectorAll('[data-pipeline-step]');
    function renderPipeline(idx) {
      var item = PIPELINE_STEPS[idx] || PIPELINE_STEPS[0];
      pButtons.forEach(function (b) {
        b.classList.toggle('active', Number(b.getAttribute('data-pipeline-step')) === idx);
      });
      var titleEl = document.getElementById('pipe-title');
      var sumEl = document.getElementById('pipe-summary');
      var ruleEl = document.getElementById('pipe-rule');
      var badgeEl = document.getElementById('pipe-step-badge');
      var fillEl = document.getElementById('pipe-progress-fill');
      if (titleEl) titleEl.textContent = item.step + '. ' + item.title;
      if (sumEl) sumEl.textContent = item.summary;
      if (ruleEl) ruleEl.textContent = item.rule;
      if (badgeEl) badgeEl.textContent = 'Paso ' + item.step + ' / 04';
      if (fillEl) fillEl.style.width = (((idx + 1) / PIPELINE_STEPS.length) * 100) + '%';
    }
    pButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderPipeline(Number(btn.getAttribute('data-pipeline-step')));
      });
    });
    renderPipeline(0);

    // Tax Validator
    var valMarket = document.getElementById('val-market');
    var valTaxId = document.getElementById('val-taxid');
    var valF8 = document.getElementById('val-f8');
    var valF10 = document.getElementById('val-f10');
    var valF15 = document.getElementById('val-f15');
    var valOutput = document.getElementById('val-output');
    function updateValidator() {
      if (!valMarket || !valTaxId || !valOutput) return;
      var m = valMarket.value;
      var cleaned = valTaxId.value.trim().toUpperCase();
      var validId = false;
      var msg = 'Ingrese un identificador tributario.';
      if (cleaned) {
        if (m === 'CL') {
          var norm = cleaned.replace(/[.\-\s]/g, '');
          if (/^\d{7,8}[0-9K]$/.test(norm)) {
            var body = norm.slice(0, -1);
            var dv = norm.slice(-1);
            var sum = 0, mul = 2;
            for (var i = body.length - 1; i >= 0; i--) {
              sum += Number(body[i]) * mul;
              mul = mul === 7 ? 2 : mul + 1;
            }
            var rem = 11 - (sum % 11);
            var exp = rem === 11 ? '0' : rem === 10 ? 'K' : String(rem);
            validId = dv === exp;
            msg = validId ? ('RUT Módulo 11 válido (DV ' + exp + ')') : ('DV esperado: ' + exp);
          } else {
            msg = 'Formato RUT inválido (ej. 97.004.000-5)';
          }
        } else if (m === 'PE') {
          var d = cleaned.replace(/\D/g, '');
          validId = d.length === 11 && /^(10|15|17|20)/.test(d);
          msg = validId ? 'RUC SUNAT 11 dígitos conforme' : 'RUC debe tener 11 dígitos (10/15/17/20)';
        } else {
          var n = cleaned.replace(/[.\-\s]/g, '');
          validId = /^\d{8,11}$/.test(n);
          msg = validId ? 'NIT DIAN estructuralmente conforme' : 'NIT requiere 8 a 11 dígitos';
        }
      }
      var f8 = parseFloat(valF8.value) || 0;
      var f10 = parseFloat(valF10.value) || 0;
      var f15 = parseFloat(valF15.value) || 0;
      var total = f8 + f10 + f15;
      var factorsOk = f8 >= 0 && f10 >= 0 && f15 >= 0 && total <= 1.000001;
      valOutput.textContent = msg + ' · Suma factores: ' + total.toFixed(6) + (factorsOk ? ' (Conforme)' : ' (Excede 1.0)');
      valOutput.className = 'alert-box ' + (validId && factorsOk ? 'alert-success' : 'alert-error');
    }
    [valMarket, valTaxId, valF8, valF10, valF15].forEach(function (inp) {
      if (inp) inp.addEventListener('input', updateValidator);
    });
    updateValidator();
  }

  // Login Form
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
          submitBtn.textContent = 'Validando credenciales...';
        }
        try {
          var session = await apiFetch('/api/auth/portal-login', {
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
            submitBtn.textContent = 'Ingresar a la Plataforma';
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
    state.loading = true;
    var syncBar = document.getElementById('sync-bar');
    if (syncBar) syncBar.classList.add('active');

    try {
      var results = await Promise.all([
        apiFetch('/api/dashboard/summary'),
        apiFetch('/api/qualifications'),
        apiFetch('/api/dj1948/batches'),
        apiFetch('/api/audit'),
        apiFetch('/api/users'),
        apiFetch('/api/roles')
      ]);
      state.summary = results[0];
      state.qualifications = Array.isArray(results[1]) ? results[1] : [];
      state.batches = Array.isArray(results[2]) ? results[2] : [];
      state.auditLogs = Array.isArray(results[3]) ? results[3] : [];
      state.users = Array.isArray(results[4]) ? results[4] : [];
      state.roles = Array.isArray(results[5]) ? results[5] : [];
      renderWorkspace();
    } catch (err) {
      if (String(err.message).indexOf('401') !== -1) {
        state.session = null;
        showStage(false);
      }
    } finally {
      state.loading = false;
      if (syncBar) syncBar.classList.remove('active');
    }
  }

  function enterWorkspace(session) {
    state.session = session;
    state.activeSection = 'dashboard';
    showStage(true);
    updateSidebarUser();
    renderWorkspace();
    void refreshAllWorkspaceData();
  }

  function updateSidebarUser() {
    if (!state.session) return;
    var u = state.session.user;
    var perms = state.session.permissions || {};
    var nameEl = document.getElementById('ws-user-name');
    var roleEl = document.getElementById('ws-user-role');
    var btnNewQual = document.getElementById('ws-btn-new-qual');
    var btnPresent = document.getElementById('ws-btn-present');

    if (nameEl) nameEl.textContent = u.fullName || u.email;
    if (roleEl) roleEl.textContent = String(u.role || '').toUpperCase() + ' · ' + (u.market || 'REGIONAL');
    if (btnNewQual) btnNewQual.classList.toggle('hidden', !perms.createQualification);
    if (btnPresent) btnPresent.classList.toggle('hidden', !perms.presentDj1948);
  }

  function renderWorkspace() {
    var titles = {
      dashboard: 'Resumen Ejecutivo NUAM',
      qualifications: 'Calificaciones Tributarias',
      dj1948: 'Carga Masiva y Presentación DJ1948',
      reports: 'Reportes en Tiempo Real',
      users: 'Usuarios y Roles RBAC',
      assistant: 'Asistente Operativo IA'
    };
    var titleEl = document.getElementById('ws-section-title');
    if (titleEl) titleEl.textContent = titles[state.activeSection] || 'Consola NUAM';

    document.querySelectorAll('[data-nav-section]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav-section') === state.activeSection);
    });

    var container = document.getElementById('ws-viewport');
    if (!container) return;
    clearNode(container);

    if (state.activeSection === 'dashboard') renderDashboard(container);
    else if (state.activeSection === 'qualifications') renderQualifications(container);
    else if (state.activeSection === 'dj1948') renderDj1948(container);
    else if (state.activeSection === 'reports') renderReports(container);
    else if (state.activeSection === 'users') renderUsers(container);
    else if (state.activeSection === 'assistant') renderAssistant(container);
  }

  function renderDashboard(container) {
    var s = state.summary || {
      totalCalificaciones: 0,
      vigentes: 0,
      borrador: 0,
      presentadas: 0,
      cargasDj1948: 0,
      totalMontoBruto: 0,
      byMarket: [],
      byYear: []
    };

    var kpis = [
      { label: 'Calificaciones Totales', value: s.totalCalificaciones, sub: 'Multi-plaza CL · PE · CO' },
      { label: 'Vigentes', value: s.vigentes, sub: 'Aprobadas para DJ1948' },
      { label: 'En Borrador', value: s.borrador, sub: 'Pendientes de revisión' },
      { label: 'Presentadas', value: s.presentadas, sub: 'Folio emitido' },
      { label: 'Monto Bruto Consolidado', value: formatMoney(s.totalMontoBruto), sub: s.cargasDj1948 + ' lotes DJ1948' }
    ];

    var kpiGrid = el('div', { className: 'kpi-grid' }, kpis.map(function (k) {
      return el('div', { className: 'kpi-card' }, [
        el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);text-transform:uppercase;', textContent: k.label }),
        el('div', { className: 'font-mono tabular-nums', style: 'font-size:24px;font-weight:700;margin-top:6px;', textContent: k.value }),
        el('div', { style: 'font-size:11.5px;color:var(--text-soft);margin-top:4px;', textContent: k.sub })
      ]);
    }));
    container.appendChild(kpiGrid);

    // Market Donut & Year Bars
    var chartsGrid = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px;margin-bottom:24px;' });

    var byMarket = s.byMarket || [];
    var totalM = byMarket.reduce(function (acc, m) { return acc + (m.count || 0); }, 0) || 1;
    var colors = { CL: '#B45309', PE: '#F59E0B', CO: '#059669' };
    var circumference = 2 * Math.PI * 54;
    var offsetAcc = 0;

    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 140 140');
    svg.setAttribute('width', '140');
    svg.setAttribute('height', '140');
    var bgCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bgCircle.setAttribute('cx', '70');
    bgCircle.setAttribute('cy', '70');
    bgCircle.setAttribute('r', '54');
    bgCircle.setAttribute('fill', 'none');
    bgCircle.setAttribute('stroke', 'var(--border)');
    bgCircle.setAttribute('stroke-width', '16');
    svg.appendChild(bgCircle);

    byMarket.forEach(function (m) {
      var ratio = (m.count || 0) / totalM;
      var dash = ratio * circumference;
      var seg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      seg.setAttribute('cx', '70');
      seg.setAttribute('cy', '70');
      seg.setAttribute('r', '54');
      seg.setAttribute('fill', 'none');
      seg.setAttribute('stroke', colors[m.market] || '#B45309');
      seg.setAttribute('stroke-width', '16');
      seg.setAttribute('stroke-dasharray', dash + ' ' + circumference);
      seg.setAttribute('stroke-dashoffset', String(-offsetAcc));
      seg.setAttribute('transform', 'rotate(-90 70 70)');
      seg.setAttribute('class', 'donut-segment');
      svg.appendChild(seg);
      offsetAcc += dash;
    });

    var legendList = el('div', { style: 'flex:1;display:flex;flex-direction:column;gap:10px;' }, byMarket.map(function (m) {
      return el('div', { style: 'display:flex;justify-content:space-between;align-items:center;font-size:12.5px;' }, [
        el('span', { style: 'display:inline-flex;align-items:center;gap:8px;' }, [
          el('span', { style: 'width:10px;height:10px;border-radius:3px;background:' + (colors[m.market] || '#B45309') }),
          m.label
        ]),
        el('span', { className: 'font-mono tabular-nums', textContent: m.count + ' · ' + formatMoney(m.montoTotal) })
      ]);
    }));

    var donutCard = el('div', { className: 'card' }, [
      el('h3', { className: 'font-display', style: 'font-size:18px;font-weight:600;margin-bottom:14px;', textContent: 'Distribución por Plaza Regional' }),
      el('div', { style: 'display:flex;align-items:center;gap:24px;flex-wrap:wrap;' }, [svg, legendList])
    ]);
    chartsGrid.appendChild(donutCard);

    // Audit Timeline Card
    var recentAudits = (state.auditLogs || []).slice(0, 5);
    var auditCard = el('div', { className: 'card' }, [
      el('h3', { className: 'font-display', style: 'font-size:18px;font-weight:600;margin-bottom:14px;', textContent: 'Bitácora Reciente (SHA-256)' }),
      recentAudits.length === 0
        ? el('p', { style: 'font-size:12.5px;color:var(--text-muted);', textContent: 'Sin eventos registrados.' })
        : el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, recentAudits.map(function (a) {
            return el('div', { style: 'padding-bottom:10px;border-bottom:1px solid var(--border-soft);display:flex;justify-content:space-between;gap:12px;' }, [
              el('div', null, [
                el('div', { style: 'font-size:12.5px;font-weight:600;', textContent: a.action + ' · ' + a.module }),
                el('div', { style: 'font-size:11.5px;color:var(--text-soft);', textContent: a.detail || a.userName })
              ]),
              el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--accent);text-align:right;white-space:nowrap;', textContent: a.hashCode })
            ]);
          }))
    ]);
    chartsGrid.appendChild(auditCard);
    container.appendChild(chartsGrid);
  }

  function renderQualifications(container) {
    var perms = (state.session && state.session.permissions) || {};
    var q = state.searchQuery.trim().toLowerCase();

    var toolbar = el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;' }, [
      el('div', { className: 'segmented' }, ['ALL', 'CL', 'PE', 'CO'].map(function (m) {
        return el('button', {
          type: 'button',
          className: 'seg-btn' + (state.qualMarketFilter === m ? ' active' : ''),
          textContent: m === 'ALL' ? 'Todas' : m,
          onClick: function () { state.qualMarketFilter = m; renderWorkspace(); }
        });
      })),
      el('div', { className: 'segmented' }, ['ALL', 'VIGENTE', 'BORRADOR', 'PRESENTADO'].map(function (st) {
        return el('button', {
          type: 'button',
          className: 'seg-btn' + (state.qualStatusFilter === st ? ' active' : ''),
          textContent: st === 'ALL' ? 'Todos' : st,
          onClick: function () { state.qualStatusFilter = st; renderWorkspace(); }
        });
      }))
    ]);
    container.appendChild(toolbar);

    var filtered = state.qualifications.filter(function (item) {
      if (state.qualMarketFilter !== 'ALL' && item.mercado !== state.qualMarketFilter) return false;
      if (state.qualStatusFilter !== 'ALL' && item.estado !== state.qualStatusFilter) return false;
      if (q) {
        return (
          String(item.emisor || '').toLowerCase().indexOf(q) !== -1 ||
          String(item.rutEmisor || '').toLowerCase().indexOf(q) !== -1 ||
          String(item.tipoRenta || '').toLowerCase().indexOf(q) !== -1
        );
      }
      return true;
    });

    var actionErr = el('div', { className: 'alert-box alert-error hidden' });
    container.appendChild(actionErr);

    var tbody = el('tbody', null, filtered.map(function (item, idx) {
      var actionsCell = el('td', { style: 'text-align:right;white-space:nowrap;' });
      if (perms.editQualification && item.estado === 'BORRADOR') {
        actionsCell.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          style: 'margin-right:6px;',
          textContent: 'Aprobar',
          onClick: async function () {
            try {
              actionErr.classList.add('hidden');
              await apiFetch('/api/qualifications/' + item.id, {
                method: 'PUT',
                body: JSON.stringify({ estado: 'VIGENTE' })
              });
              await refreshAllWorkspaceData();
            } catch (err) {
              actionErr.textContent = err.message || 'No se pudo aprobar la calificación.';
              actionErr.classList.remove('hidden');
            }
          }
        }));
      }
      if (perms.editQualification) {
        actionsCell.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          style: 'margin-right:6px;',
          textContent: 'Editar',
          onClick: function () { openQualificationModal(item); }
        }));
      }
      if (perms.deleteQualification) {
        actionsCell.appendChild(el('button', {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          textContent: 'Eliminar',
          onClick: async function () {
            try {
              actionErr.classList.add('hidden');
              await apiFetch('/api/qualifications/' + item.id, { method: 'DELETE' });
              await refreshAllWorkspaceData();
            } catch (err) {
              actionErr.textContent = err.message || 'No se pudo eliminar la calificación.';
              actionErr.classList.remove('hidden');
            }
          }
        }));
      }
      if (!actionsCell.firstChild) {
        actionsCell.appendChild(el('span', { textContent: 'Solo lectura' }));
      }

      return el('tr', { style: 'animation-delay:' + Math.min(idx * 25, 220) + 'ms' }, [
        el('td', null, [
          el('div', { style: 'font-weight:600;', textContent: item.emisor }),
          el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);', textContent: item.rutEmisor })
        ]),
        el('td', { className: 'font-mono', textContent: item.mercado }),
        el('td', { className: 'font-mono tabular-nums', textContent: item.ejercicio }),
        el('td', { className: 'font-mono tabular-nums', textContent: formatMoney(item.montoBruto) }),
        el('td', { className: 'font-mono tabular-nums', textContent: Number(item.factor8).toFixed(4) + ' / ' + Number(item.factor10).toFixed(4) }),
        el('td', { className: 'font-mono', style: 'font-weight:600;color:var(--accent);', textContent: item.estado }),
        actionsCell
      ]);
    }));

    var table = el('div', { className: 'data-table-wrap' }, [
      el('div', { style: 'overflow-x:auto;' }, [
        el('table', { className: 'data-table' }, [
          el('thead', null, el('tr', null, [
            el('th', { textContent: 'Emisor / ID' }),
            el('th', { textContent: 'Plaza' }),
            el('th', { textContent: 'Año' }),
            el('th', { textContent: 'Monto Bruto' }),
            el('th', { textContent: 'F8 / F10' }),
            el('th', { textContent: 'Estado' }),
            el('th', { style: 'text-align:right;', textContent: 'Acciones' })
          ])),
          tbody
        ])
      ])
    ]);
    container.appendChild(table);
  }

  function renderDj1948(container) {
    var perms = (state.session && state.session.permissions) || {};
    var fileInput = el('input', { type: 'file', accept: '.csv,.txt', className: 'hidden' });
    var statusBanner = el('div', { className: 'alert-box hidden' });
    var selectedFile = null;

    var yearSel = el('select', { className: 'form-select', style: 'max-width:140px;' }, [2026, 2025, 2024, 2023].map(function (yr) {
      return el('option', { value: yr, textContent: 'Año ' + yr, selected: yr === 2025 });
    }));

    var fileLabel = el('div', { style: 'font-size:13px;font-weight:600;', textContent: 'Arrastra un archivo CSV DJ1948 o haz clic para seleccionar' });
    var dropzone = el('div', { className: 'dropzone' }, [
      fileLabel,
      el('div', { style: 'font-size:11.5px;color:var(--text-muted);margin-top:6px;', textContent: 'Formato delimitador ; (EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO)' }),
      fileInput
    ]);

    dropzone.addEventListener('click', function () { fileInput.click(); });
    dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.classList.add('drag-over'); });
    dropzone.addEventListener('dragleave', function () { dropzone.classList.remove('drag-over'); });
    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        selectedFile = e.dataTransfer.files[0];
        fileLabel.textContent = 'Archivo listo: ' + selectedFile.name;
      }
    });
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) {
        selectedFile = fileInput.files[0];
        fileLabel.textContent = 'Archivo listo: ' + selectedFile.name;
      }
    });

    var uploadCard = el('div', { className: 'card', style: 'margin-bottom:24px;' }, [
      el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;' }, [
        el('h3', { className: 'font-display', style: 'font-size:19px;font-weight:600;', textContent: 'Carga Masiva DJ1948' }),
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
          el('a', { href: '/api/dj1948/template', className: 'btn btn-outline btn-sm', textContent: 'Descargar Plantilla CSV' }),
          yearSel,
          perms.uploadDj1948 ? el('button', {
            type: 'button',
            className: 'btn btn-accent btn-sm',
            textContent: 'Procesar Lote CSV',
            onClick: async function () {
              if (!selectedFile) {
                statusBanner.textContent = 'Seleccione un archivo CSV primero.';
                statusBanner.className = 'alert-box alert-error';
                return;
              }
              try {
                var content = await selectedFile.text();
                var batch = await apiFetch('/api/dj1948/batches/upload', {
                  method: 'POST',
                  body: JSON.stringify({
                    fileName: selectedFile.name,
                    ejercicio: Number(yearSel.value),
                    processType: 'Declaración Jurada 1948',
                    content: content
                  })
                });
                statusBanner.textContent = 'Lote #' + batch.displayId + ' procesado: ' + batch.successCount + ' exitosos, ' + batch.errorCount + ' errores.';
                statusBanner.className = 'alert-box alert-success';
                await refreshAllWorkspaceData();
              } catch (err) {
                statusBanner.textContent = err.message;
                statusBanner.className = 'alert-box alert-error';
              }
            }
          }) : null
        ])
      ]),
      statusBanner,
      dropzone
    ]);
    container.appendChild(uploadCard);

    var table = el('div', { className: 'data-table-wrap' }, [
      el('div', { style: 'overflow-x:auto;' }, [
        el('table', { className: 'data-table' }, [
          el('thead', null, el('tr', null, [
            el('th', { textContent: 'Lote' }),
            el('th', { textContent: 'Archivo' }),
            el('th', { textContent: 'Año' }),
            el('th', { textContent: 'Procesados' }),
            el('th', { textContent: 'Estado' }),
            el('th', { textContent: 'Fecha' })
          ])),
          el('tbody', null, state.batches.map(function (b) {
            return el('tr', null, [
              el('td', { className: 'font-mono', textContent: '#' + b.displayId }),
              el('td', { style: 'font-weight:600;', textContent: b.fileName }),
              el('td', { className: 'font-mono', textContent: b.ejercicio }),
              el('td', { className: 'font-mono tabular-nums', textContent: b.successCount + ' / ' + b.processedCount }),
              el('td', { className: 'font-mono', textContent: b.estado }),
              el('td', { className: 'font-mono', textContent: formatDate(b.createdAt) })
            ]);
          }))
        ])
      ])
    ]);
    container.appendChild(table);
  }

  function renderReports(container) {
    var topCard = el('div', { className: 'card', style: 'margin-bottom:20px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;' }, [
      el('div', null, [
        el('h3', { className: 'font-display', style: 'font-size:19px;font-weight:600;', textContent: 'Trazabilidad Institucional y Exportación' }),
        el('p', { style: 'font-size:12.5px;color:var(--text-soft);margin-top:4px;', textContent: 'Consolidado en tiempo real con sellado criptográfico SHA-256 por evento.' })
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        textContent: 'Exportar Auditoría CSV',
        onClick: function () {
          var rows = ['ACCION;MODULO;USUARIO;IP;HASH;DETALLE;FECHA'];
          state.auditLogs.forEach(function (a) {
            rows.push([a.action, a.module, a.userName, a.ipAddress, a.hashCode, a.detail, a.createdAt].join(';'));
          });
          var blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'nuam_auditoria_regional.csv';
          link.click();
          URL.revokeObjectURL(url);
        }
      })
    ]);
    container.appendChild(topCard);

    var table = el('div', { className: 'data-table-wrap' }, [
      el('div', { style: 'overflow-x:auto;' }, [
        el('table', { className: 'data-table' }, [
          el('thead', null, el('tr', null, [
            el('th', { textContent: 'Acción' }),
            el('th', { textContent: 'Módulo' }),
            el('th', { textContent: 'Usuario' }),
            el('th', { textContent: 'Hash' }),
            el('th', { textContent: 'Detalle' }),
            el('th', { textContent: 'Fecha' })
          ])),
          el('tbody', null, state.auditLogs.map(function (a) {
            return el('tr', null, [
              el('td', { className: 'font-mono', style: 'font-weight:600;', textContent: a.action }),
              el('td', { className: 'font-mono', textContent: a.module }),
              el('td', { textContent: a.userName }),
              el('td', { className: 'font-mono', style: 'color:var(--accent);', textContent: a.hashCode }),
              el('td', { textContent: a.detail }),
              el('td', { className: 'font-mono', textContent: formatDate(a.createdAt) })
            ]);
          }))
        ])
      ])
    ]);
    container.appendChild(table);
  }

  function renderUsers(container) {
    var perms = (state.session && state.session.permissions) || {};
    var rolesGrid = el('div', { className: 'kpi-grid' }, (state.roles || []).map(function (r) {
      return el('div', { className: 'kpi-card' }, [
        el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--accent);text-transform:uppercase;', textContent: r.role }),
        el('div', { className: 'font-display', style: 'font-size:17px;font-weight:600;margin-top:4px;', textContent: r.label }),
        el('div', { style: 'font-size:12px;color:var(--text-soft);margin-top:6px;', textContent: r.description })
      ]);
    }));
    container.appendChild(rolesGrid);

    if (perms.manageUsers) {
      container.appendChild(el('div', { style: 'margin-bottom:16px;display:flex;justify-content:flex-end;' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          textContent: '+ Registrar Usuario',
          onClick: function () { openUserModal(null); }
        })
      ]));
    }

    var userErrBanner = el('div', { className: 'alert-box alert-error hidden' });
    container.appendChild(userErrBanner);

    var table = el('div', { className: 'data-table-wrap' }, [
      el('div', { style: 'overflow-x:auto;' }, [
        el('table', { className: 'data-table' }, [
          el('thead', null, el('tr', null, [
            el('th', { textContent: 'Usuario' }),
            el('th', { textContent: 'Rol RBAC' }),
            el('th', { textContent: 'Plaza' }),
            el('th', { textContent: 'Estado' }),
            el('th', { style: 'text-align:right;', textContent: 'Acciones' })
          ])),
          el('tbody', null, state.users.map(function (u) {
            var act = el('td', { style: 'text-align:right;white-space:nowrap;' });
            if (perms.manageUsers) {
              act.appendChild(el('button', {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                style: 'margin-right:6px;',
                textContent: 'Editar',
                onClick: function () { openUserModal(u); }
              }));
              if (state.session && u.id !== state.session.user.id) {
                act.appendChild(el('button', {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  style: 'margin-right:6px;',
                  textContent: u.active ? 'Desactivar' : 'Activar',
                  onClick: async function () {
                    try {
                      userErrBanner.classList.add('hidden');
                      await apiFetch('/api/users/' + u.id, {
                        method: 'PUT',
                        body: JSON.stringify({ active: !u.active })
                      });
                      await refreshAllWorkspaceData();
                    } catch (err) {
                      userErrBanner.textContent = err.message || 'No se pudo actualizar el usuario.';
                      userErrBanner.classList.remove('hidden');
                    }
                  }
                }));
                act.appendChild(el('button', {
                  type: 'button',
                  className: 'btn btn-outline btn-sm',
                  textContent: 'Eliminar',
                  onClick: async function () {
                    try {
                      userErrBanner.classList.add('hidden');
                      await apiFetch('/api/users/' + u.id, { method: 'DELETE' });
                      await refreshAllWorkspaceData();
                    } catch (err) {
                      userErrBanner.textContent = err.message || 'No se pudo eliminar el usuario.';
                      userErrBanner.classList.remove('hidden');
                    }
                  }
                }));
              }
            } else {
              act.appendChild(el('span', { textContent: 'Solo lectura' }));
            }
            return el('tr', null, [
              el('td', null, [
                el('div', { style: 'font-weight:600;', textContent: u.fullName }),
                el('div', { className: 'font-mono', style: 'font-size:11px;color:var(--text-muted);', textContent: u.email })
              ]),
              el('td', { className: 'font-mono', textContent: u.role }),
              el('td', { className: 'font-mono', textContent: u.market }),
              el('td', { className: 'font-mono', textContent: u.active ? 'ACTIVO' : 'INACTIVO' }),
              act
            ]);
          }))
        ])
      ])
    ]);
    container.appendChild(table);
  }

  function renderAssistant(container) {
    var chatBox = el('div', { className: 'chat-box' });
    function repaintMessages() {
      clearNode(chatBox);
      state.chatMessages.forEach(function (m) {
        chatBox.appendChild(el('div', {
          className: 'chat-bubble ' + m.sender,
          textContent: m.text
        }));
      });
      chatBox.scrollTop = chatBox.scrollHeight;
    }
    repaintMessages();

    var msgInput = el('input', {
      type: 'text',
      className: 'form-input',
      placeholder: 'Consulta sobre calificaciones vigentes, borradores o DJ1948...'
    });

    function buildLocalAssistantReply(queryText) {
      var lower = String(queryText || '').toLowerCase();
      var quals = state.qualifications || [];
      var batches = state.batches || [];
      if (lower.indexOf('borrador') !== -1) {
        var drafts = quals.filter(function (q) { return q.estado === 'BORRADOR'; });
        return 'Existen ' + drafts.length + ' calificaciones en estado BORRADOR en el sistema:\n' +
          (drafts.length
            ? drafts.slice(0, 6).map(function (q) { return '- ' + q.emisor + ' (' + q.mercado + ' ' + q.ejercicio + '): ' + formatMoney(q.montoBruto); }).join('\n')
            : 'Sin borradores pendientes.');
      }
      if (lower.indexOf('1948') !== -1 || lower.indexOf('lote') !== -1 || lower.indexOf('carga') !== -1) {
        return 'Lotes DJ1948 registrados (' + batches.length + '):\n' +
          (batches.length
            ? batches.slice(0, 5).map(function (b) { return '- #' + b.displayId + ' ' + b.fileName + ': ' + b.successCount + '/' + b.processedCount + ' (' + b.estado + ')'; }).join('\n')
            : 'No hay lotes cargados aún.');
      }
      var s = state.summary || {};
      return 'Resumen operativo local (sin API externa de pago):\n' +
        '• Total calificaciones: ' + (s.totalCalificaciones || quals.length) +
        ' (' + (s.vigentes || 0) + ' vigentes, ' + (s.borrador || 0) + ' en borrador, ' + (s.presentadas || 0) + ' presentadas)\n' +
        '• Monto bruto consolidado: ' + formatMoney(s.totalMontoBruto || 0) + '\n' +
        '• Lotes DJ1948: ' + batches.length;
    }

    async function sendPrompt(text) {
      var trimmed = (text || '').trim();
      if (!trimmed) return;
      state.chatMessages.push({ sender: 'user', text: trimmed });
      msgInput.value = '';
      repaintMessages();
      try {
        var res = await apiFetch('/api/ai/assistant', {
          method: 'POST',
          body: JSON.stringify({ message: trimmed })
        });
        state.chatMessages.push({ sender: 'assistant', text: res.response || 'Sin respuesta.' });
      } catch (err) {
        state.chatMessages.push({
          sender: 'assistant',
          text: buildLocalAssistantReply(trimmed)
        });
      }
      repaintMessages();
    }

    var form = el('form', {
      style: 'display:flex;gap:10px;margin-top:12px;',
      onSubmit: function (e) {
        e.preventDefault();
        void sendPrompt(msgInput.value);
      }
    }, [
      msgInput,
      el('button', { type: 'submit', className: 'btn btn-primary', textContent: 'Consultar' })
    ]);

    var prompts = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;' }, [
      'Resume las calificaciones vigentes',
      '¿Qué registros están en borrador?',
      'Estado de lotes DJ1948'
    ].map(function (p) {
      return el('button', {
        type: 'button',
        className: 'btn btn-outline btn-sm',
        textContent: p,
        onClick: function () { void sendPrompt(p); }
      });
    }));

    container.appendChild(el('div', { className: 'card' }, [
      el('h3', { className: 'font-display', style: 'font-size:19px;font-weight:600;margin-bottom:10px;', textContent: 'Asistente Operativo Tributario' }),
      prompts,
      chatBox,
      form
    ]));
  }

  // Modals
  function openModal(title, bodyBuilder) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    clearNode(root);
    function close() { clearNode(root); }

    var backdrop = el('div', {
      className: 'modal-backdrop',
      onClick: function (e) { if (e.target === backdrop) close(); }
    });
    var card = el('div', { className: 'modal-card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;margin-bottom:16px;border-bottom:1px solid var(--border);' }, [
        el('h3', { className: 'font-display', style: 'font-size:18px;font-weight:600;', textContent: title }),
        el('button', { type: 'button', className: 'btn btn-ghost btn-sm', textContent: 'Cerrar', onClick: close })
      ]),
      bodyBuilder(close)
    ]);
    backdrop.appendChild(card);
    root.appendChild(backdrop);
  }

  function openQualificationModal(editing) {
    openModal(editing ? 'Editar Calificación Tributaria' : 'Nueva Calificación Tributaria', function (close) {
      var emisor = el('input', { className: 'form-input', required: true, value: editing ? editing.emisor : '' });
      var rut = el('input', { className: 'form-input font-mono', required: true, value: editing ? editing.rutEmisor : '' });
      var mercado = el('select', { className: 'form-select' }, ['CL', 'PE', 'CO'].map(function (m) {
        return el('option', { value: m, textContent: m, selected: editing ? editing.mercado === m : m === 'CL' });
      }));
      var ejercicio = el('input', { type: 'number', className: 'form-input font-mono', value: editing ? editing.ejercicio : 2025 });
      var monto = el('input', { type: 'number', className: 'form-input font-mono', value: editing ? editing.montoBruto : 75000000 });
      var estado = el('select', { className: 'form-select' }, ['VIGENTE', 'BORRADOR', 'PRESENTADO'].map(function (st) {
        return el('option', { value: st, textContent: st, selected: editing ? editing.estado === st : st === 'VIGENTE' });
      }));
      var errBox = el('div', { className: 'alert-box alert-error hidden' });
      var saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', textContent: 'Guardar' });

      return el('form', {
        onSubmit: async function (e) {
          e.preventDefault();
          errBox.classList.add('hidden');
          saveBtn.disabled = true;
          saveBtn.textContent = 'Guardando...';
          try {
            var payload = {
              emisor: emisor.value.trim(),
              rutEmisor: rut.value.trim(),
              mercado: mercado.value,
              ejercicio: Number(ejercicio.value),
              tipoRenta: editing ? editing.tipoRenta : 'Dividendos Ordinarios DJ1948',
              montoBruto: Number(monto.value),
              factor8: editing ? editing.factor8 : 0.273972,
              factor10: editing ? editing.factor10 : 0.145,
              factor15: editing ? editing.factor15 : 0.05,
              estado: estado.value
            };
            if (editing) {
              await apiFetch('/api/qualifications/' + editing.id, { method: 'PUT', body: JSON.stringify(payload) });
            } else {
              await apiFetch('/api/qualifications', { method: 'POST', body: JSON.stringify(payload) });
            }
            close();
            await refreshAllWorkspaceData();
          } catch (err) {
            errBox.textContent = err.message || 'No se pudo guardar la calificación.';
            errBox.classList.remove('hidden');
          } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Guardar';
          }
        }
      }, [
        errBox,
        el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Razón Social Emisor' }), emisor]),
        el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'RUT / RUC / NIT' }), rut]),
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px;' }, [
          el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Plaza' }), mercado]),
          el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Año' }), ejercicio])
        ]),
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px;' }, [
          el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Monto Bruto' }), monto]),
          el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Estado' }), estado])
        ]),
        el('div', { style: 'display:flex;justify-content:flex-end;gap:8px;margin-top:8px;' }, [
          el('button', { type: 'button', className: 'btn btn-outline', textContent: 'Cancelar', onClick: close }),
          saveBtn
        ])
      ]);
    });
  }

  function openPresentModal() {
    openModal('Presentar Declaración Jurada DJ1948', function (close) {
      var yearSel = el('select', { className: 'form-select font-mono' }, [2026, 2025, 2024, 2023].map(function (y) {
        return el('option', { value: y, textContent: y, selected: y === 2025 });
      }));
      var out = el('div', { className: 'alert-box hidden' });
      var submitBtn = el('button', {
        type: 'button',
        className: 'btn btn-accent',
        textContent: 'Emitir Presentación',
        onClick: async function () {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Emitiendo...';
          try {
            var res = await apiFetch('/api/dj1948/present', {
              method: 'POST',
              body: JSON.stringify({ year: Number(yearSel.value) })
            });
            out.textContent = 'Folio emitido: ' + res.folio + ' (' + res.presentedCount + ' registros).';
            out.className = 'alert-box alert-success';
            await refreshAllWorkspaceData();
          } catch (err) {
            out.textContent = err.message || 'No se pudo emitir la presentación.';
            out.className = 'alert-box alert-error';
          } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Emitir Presentación';
          }
        }
      });

      return el('div', null, [
        el('p', { style: 'font-size:12.5px;color:var(--text-soft);margin-bottom:14px;', textContent: 'Consolida las calificaciones vigentes del año tributario y emite folio oficial regional.' }),
        el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Ejercicio Tributario' }), yearSel]),
        out,
        el('div', { style: 'display:flex;justify-content:flex-end;gap:8px;' }, [
          el('button', { type: 'button', className: 'btn btn-outline', textContent: 'Cerrar', onClick: close }),
          submitBtn
        ])
      ]);
    });
  }

  function openUserModal(editing) {
    openModal(editing ? 'Editar Usuario Corporativo' : 'Registrar Nuevo Usuario', function (close) {
      var fullName = el('input', { className: 'form-input', required: true, value: editing ? editing.fullName : '' });
      var email = el('input', { type: 'email', className: 'form-input', required: true, disabled: Boolean(editing), value: editing ? editing.email : '' });
      var pass = el('input', { type: 'password', className: 'form-input', required: !editing, placeholder: editing ? 'Dejar vacío para mantener' : 'Contraseña inicial' });
      var role = el('select', { className: 'form-select' }, ['admin', 'operador', 'consultor', 'cliente'].map(function (r) {
        return el('option', { value: r, textContent: r.toUpperCase(), selected: editing ? editing.role === r : r === 'operador' });
      }));
      var market = el('select', { className: 'form-select' }, ['REGIONAL', 'CL', 'PE', 'CO'].map(function (m) {
        return el('option', { value: m, textContent: m, selected: editing ? editing.market === m : m === 'REGIONAL' });
      }));
      var activeChk = el('input', { type: 'checkbox', checked: editing ? Boolean(editing.active) : true });
      var errBox = el('div', { className: 'alert-box alert-error hidden' });
      var saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', textContent: 'Guardar Usuario' });

      return el('form', {
        onSubmit: async function (e) {
          e.preventDefault();
          errBox.classList.add('hidden');
          saveBtn.disabled = true;
          saveBtn.textContent = 'Guardando...';
          try {
            var payload = {
              fullName: fullName.value.trim(),
              role: role.value,
              market: market.value,
              active: Boolean(activeChk.checked)
            };
            if (!editing) payload.email = email.value.trim().toLowerCase();
            if (pass.value.trim()) payload.password = pass.value.trim();

            if (editing) {
              await apiFetch('/api/users/' + editing.id, { method: 'PUT', body: JSON.stringify(payload) });
            } else {
              await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(payload) });
            }
            close();
            await refreshAllWorkspaceData();
          } catch (err) {
            errBox.textContent = err.message || 'No se pudo guardar el usuario.';
            errBox.classList.remove('hidden');
          } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Guardar Usuario';
          }
        }
      }, [
        errBox,
        el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Nombre Completo' }), fullName]),
        el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Correo Institucional' }), email]),
        el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Contraseña' }), pass]),
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px;' }, [
          el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Rol' }), role]),
          el('div', { className: 'form-field' }, [el('label', { className: 'form-label', textContent: 'Plaza' }), market])
        ]),
        el('label', { style: 'display:inline-flex;align-items:center;gap:8px;font-size:12.5px;margin:4px 0 12px;cursor:pointer;' }, [
          activeChk,
          el('span', { textContent: 'Cuenta activa para iniciar sesión' })
        ]),
        el('div', { style: 'display:flex;justify-content:flex-end;gap:8px;margin-top:8px;' }, [
          el('button', { type: 'button', className: 'btn btn-outline', textContent: 'Cancelar', onClick: close }),
          saveBtn
        ])
      ]);
    });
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

    var newQualBtn = document.getElementById('ws-btn-new-qual');
    if (newQualBtn) newQualBtn.addEventListener('click', function () { openQualificationModal(null); });

    var presentBtn = document.getElementById('ws-btn-present');
    if (presentBtn) presentBtn.addEventListener('click', function () { openPresentModal(); });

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
        try {
          await apiFetch('/api/auth/portal-logout', { method: 'POST' });
        } catch (e) {}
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
