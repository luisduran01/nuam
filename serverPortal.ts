export function renderBackendPortalHtml(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NUAM Backend · Portal Operativo y Gateway Regional</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #F1F4F8;
      --surface: #FFFFFF;
      --surface-soft: #E5E8EF;
      --text: #11141C;
      --text-soft: #454F63;
      --text-muted: #667289;
      --border: #CBD2DF;
      --galaxy: #0B184B;
      --galaxy-mid: #152E96;
      --graphite: #0B0D13;
      --rosegold: #B96A60;
      --rosegold-bright: #E6A79B;
      --celeste: #0284C7;
      --celeste-bright: #38BDF8;
      --crimson: #E11D48;
      --crimson-soft: #FFF1F2;
      --shadow-card: 0 10px 30px -10px rgba(11, 24, 75, 0.10);
      --ease: cubic-bezier(0.16, 1, 0.3, 1);
    }
    html.dark {
      --bg: #0B0D13;
      --surface: #121621;
      --surface-soft: #1B2130;
      --text: #F1F5F9;
      --text-soft: #CBD2DF;
      --text-muted: #9AA4B8;
      --border: #252D40;
      --galaxy: #0B184B;
      --galaxy-mid: #1D3C96;
      --rosegold: #E6A79B;
      --rosegold-bright: #F3CBC3;
      --celeste: #38BDF8;
      --celeste-bright: #7DD3FC;
      --crimson: #FB7185;
      --crimson-soft: rgba(225, 29, 72, 0.16);
      --shadow-card: 0 18px 40px -14px rgba(0, 0, 0, 0.6);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
    }
    .font-display { font-family: 'Manrope', sans-serif; letter-spacing: -0.025em; }
    .font-mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    .top-bar-accent {
      position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 80;
      background: linear-gradient(90deg, #0B0D13 0%, #152E96 28%, #38BDF8 52%, #E6A79B 76%, #E11D48 100%);
    }
    .container { max-width: 1320px; margin: 0 auto; padding: 0 24px; }
    header.site-header {
      position: sticky; top: 0; z-index: 50; height: 64px;
      background: color-mix(in srgb, var(--surface) 90%, transparent);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
    }
    .header-inner {
      height: 100%; display: flex; align-items: center; justify-content: space-between; gap: 32px;
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px; text-decoration: none;
      color: var(--text); font-family: 'Manrope', sans-serif; font-weight: 800; font-size: 19px;
      white-space: nowrap; flex-shrink: 0;
    }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 9px;
      background: linear-gradient(135deg, #0B184B, #152E96);
      color: #F3CBC3; display: inline-flex; align-items: center; justify-content: center;
      border: 1px solid rgba(230, 167, 155, 0.45); font-size: 15px; font-weight: 800;
    }
    nav.header-nav { display: flex; align-items: center; gap: 24px; }
    nav.header-nav a {
      font-size: 13px; font-weight: 600; color: var(--text-soft); text-decoration: none;
      white-space: nowrap; transition: color 160ms ease;
    }
    nav.header-nav a:hover { color: var(--rosegold); text-decoration: underline; text-underline-offset: 5px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 9px 16px; border-radius: 9px; font-size: 12.5px; font-weight: 600;
      border: 1px solid transparent; cursor: pointer; text-decoration: none;
      white-space: nowrap; transition: transform 160ms var(--ease), filter 160ms ease, background-color 160ms ease;
    }
    .btn:active { transform: scale(0.98); }
    .btn-galaxy { background: linear-gradient(135deg, #0B184B, #152E96); color: #FFFFFF; border-color: rgba(125, 211, 252, 0.25); }
    .btn-galaxy:hover { filter: brightness(1.12); }
    .btn-rosegold { background: linear-gradient(135deg, #B96A60, #E6A79B); color: #0B0D13; font-weight: 700; }
    .btn-rosegold:hover { filter: brightness(1.05); }
    .btn-outline { background: var(--surface); color: var(--text); border-color: var(--border); }
    .btn-outline:hover { background: var(--surface-soft); }
    .hero {
      position: relative; overflow: hidden; padding: 44px 0 52px; border-bottom: 1px solid var(--border);
      background:
        radial-gradient(circle at 12% 10%, rgba(56, 189, 248, 0.10), transparent 36%),
        radial-gradient(circle at 86% 20%, rgba(230, 167, 155, 0.14), transparent 38%),
        radial-gradient(circle at 60% 90%, rgba(225, 29, 72, 0.06), transparent 36%);
    }
    .hero-grid { display: grid; grid-template-columns: 1.3fr 1fr; gap: 28px; align-items: stretch; }
    .eyebrow {
      font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 600;
      color: var(--celeste); letter-spacing: 0.06em; text-transform: uppercase;
    }
    h1.hero-title {
      font-family: 'Manrope', sans-serif; font-size: clamp(30px, 3.6vw, 44px); font-weight: 800;
      line-height: 1.1; margin-top: 10px; max-width: 18ch; text-wrap: balance;
    }
    .hero-accent { color: var(--rosegold); }
    .hero-lead { margin-top: 14px; font-size: 15px; color: var(--text-soft); max-width: 58ch; }
    .galaxy-showcase {
      margin-top: 24px; border-radius: 16px; overflow: hidden; position: relative;
      background: linear-gradient(135deg, #0B0D13 0%, #0B184B 60%, #152E96 100%);
      border: 1px solid rgba(125, 211, 252, 0.25); color: #F1F5F9; box-shadow: var(--shadow-card);
    }
    .galaxy-showcase-img {
      position: relative; height: 170px; overflow: hidden; border-bottom: 1px solid rgba(125, 211, 252, 0.18);
    }
    .galaxy-showcase-img img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.72; }
    .galaxy-showcase-scrim {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(11, 13, 19, 0.2) 0%, rgba(11, 24, 75, 0.88) 100%);
      display: flex; align-items: flex-end; justify-content: space-between; padding: 16px 20px; gap: 12px;
    }
    .topology-wrap { padding: 18px 20px; }
    @keyframes dashMove { to { stroke-dashoffset: -36; } }
    .flow-dash { stroke-dasharray: 6 6; animation: dashMove 1.4s linear infinite; }
    .login-card, .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 16px;
      padding: 26px; box-shadow: var(--shadow-card);
    }
    .login-card { display: flex; flex-direction: column; justify-content: space-between; }
    .accent-bar {
      width: 64px; height: 4px; border-radius: 99px; margin-bottom: 14px;
      background: linear-gradient(90deg, #152E96, #38BDF8, #E6A79B, #E11D48);
    }
    label.field-label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 6px; color: var(--text); }
    .input, .select {
      width: 100%; height: 42px; padding: 0 12px; border-radius: 9px;
      border: 1px solid var(--border); background: var(--bg); color: var(--text);
      font-family: inherit; font-size: 13px;
    }
    .input:focus, .select:focus {
      outline: none; border-color: var(--celeste);
      box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.18);
    }
    .section { padding: 48px 0; border-bottom: 1px solid var(--border); }
    .bento { display: grid; grid-template-columns: repeat(12, 1fr); gap: 20px; }
    .kpi-strip {
      margin-top: 20px; display: grid; grid-template-columns: repeat(4, 1fr);
      border: 1px solid var(--border); border-radius: 14px; background: var(--surface);
      overflow: hidden;
    }
    .kpi-cell { padding: 14px 16px; border-right: 1px solid var(--border); }
    .kpi-cell:last-child { border-right: none; }
    .alert { padding: 11px 14px; border-radius: 10px; font-size: 12.5px; border: 1px solid; margin-top: 12px; }
    .alert-ok { background: rgba(56, 189, 248, 0.1); border-color: rgba(2, 132, 199, 0.35); color: var(--celeste); }
    .alert-err { background: var(--crimson-soft); border-color: rgba(225, 29, 72, 0.35); color: var(--crimson); }
    .hidden { display: none !important; }
    .tab-group {
      display: inline-flex; gap: 4px; padding: 4px; border-radius: 10px;
      background: var(--surface-soft); border: 1px solid var(--border);
    }
    .tab-btn {
      padding: 6px 12px; border-radius: 7px; border: none; background: transparent;
      color: var(--text-soft); font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .tab-btn.active {
      background: linear-gradient(135deg, #0B184B, #152E96); color: #FFFFFF;
    }
    .deadline-row {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px 14px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg);
    }
    footer.site-footer { padding: 26px 0; background: var(--surface); font-size: 12.5px; color: var(--text-muted); }
    @media (max-width: 960px) {
      .hero-grid { grid-template-columns: 1fr; }
      .kpi-strip { grid-template-columns: repeat(2, 1fr); }
      nav.header-nav { display: none; }
      .span-7, .span-5, .span-6, .span-4, .span-12 { grid-column: span 12 !important; }
    }
    @media (prefers-reduced-motion: reduce) {
      .flow-dash { animation: none !important; }
    }
  </style>
</head>
<body>
  <div class="top-bar-accent" aria-hidden="true"></div>

  <header class="site-header">
    <div class="container header-inner">
      <a href="#top" class="brand">
        <span class="brand-mark">N</span>
        <span>NUAM Backend</span>
      </a>
      <nav class="header-nav" aria-label="Navegación del backend">
        <a href="#topologia">Topología</a>
        <a href="#validador">Validador &amp; FX</a>
        <a href="#vencimientos">Vencimientos</a>
        <a href="#servicios">Servicios API</a>
      </nav>
      <div style="display:flex;align-items:center;gap:10px;">
        <button id="theme-toggle" type="button" class="btn btn-outline">Modo Oscuro</button>
        <a href="/" class="btn btn-galaxy">Consola Frontend →</a>
      </div>
    </div>
  </header>

  <main id="top">
    <section class="hero" id="topologia">
      <div class="container">
        <div class="hero-grid">
          <div>
            <div class="eyebrow">Portal Backend Corporativo · Santiago · Lima · Bogotá</div>
            <h1 class="hero-title">
              Núcleo Tributario <span class="hero-accent">Multi-Plaza</span> de Alta Precisión
            </h1>
            <p class="hero-lead">
              Infraestructura backend unificada para calificaciones tributarias, validación algorítmica RUT/RUC/NIT,
              conversión FX regional, vencimientos regulatorios y auditoría SHA-256.
            </p>

            <div class="galaxy-showcase">
              <div class="galaxy-showcase-img">
                <img src="/src/assets/images/nuam_galaxy_exchange_1795973161893.jpg" alt="Pabellón bursátil NUAM" referrerpolicy="no-referrer" />
                <div class="galaxy-showcase-scrim">
                  <div>
                    <div class="font-mono" style="font-size:11px;color:#7DD3FC;">GALAXIA NUAM · BCS · BVL · BVC</div>
                    <div class="font-display" style="font-size:17px;font-weight:700;color:#FFFFFF;">Enrutamiento Regional &amp; DJ1948</div>
                  </div>
                  <div class="font-mono" id="backend-health-text" style="font-size:11.5px;color:#E6A79B;">Verificando...</div>
                </div>
              </div>
              <div class="topology-wrap">
                <svg viewBox="0 0 380 128" width="100%" height="auto" role="img" aria-label="Flujo de datos Santiago Lima Bogotá hacia Núcleo Backend">
                  <defs>
                    <linearGradient id="backendFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stop-color="#38BDF8" />
                      <stop offset="55%" stop-color="#E6A79B" />
                      <stop offset="100%" stop-color="#FB7185" />
                    </linearGradient>
                    <path id="bePath1" d="M 118 22 C 174 22, 188 64, 240 64" />
                    <path id="bePath2" d="M 118 64 L 240 64" />
                    <path id="bePath3" d="M 118 106 C 174 106, 188 64, 240 64" />
                  </defs>
                  <use href="#bePath1" fill="none" stroke="url(#backendFlowGrad)" stroke-width="1.8" class="flow-dash" />
                  <use href="#bePath2" fill="none" stroke="url(#backendFlowGrad)" stroke-width="1.8" class="flow-dash" />
                  <use href="#bePath3" fill="none" stroke="url(#backendFlowGrad)" stroke-width="1.8" class="flow-dash" />

                  <rect x="8" y="7" width="110" height="30" rx="7" fill="#121621" stroke="#38BDF8" stroke-opacity="0.7" />
                  <text x="63" y="26" text-anchor="middle" fill="#F1F5F9" font-size="10" font-family="JetBrains Mono, monospace">Santiago · SII</text>

                  <rect x="8" y="49" width="110" height="30" rx="7" fill="#121621" stroke="#E6A79B" stroke-opacity="0.8" />
                  <text x="63" y="68" text-anchor="middle" fill="#F1F5F9" font-size="10" font-family="JetBrains Mono, monospace">Lima · SUNAT</text>

                  <rect x="8" y="91" width="110" height="30" rx="7" fill="#121621" stroke="#FB7185" stroke-opacity="0.75" />
                  <text x="63" y="110" text-anchor="middle" fill="#F1F5F9" font-size="10" font-family="JetBrains Mono, monospace">Bogotá · DIAN</text>

                  <rect x="240" y="30" width="132" height="68" rx="11" fill="#152E96" stroke="#E6A79B" stroke-width="1.4" />
                  <text x="306" y="60" text-anchor="middle" fill="#FFFFFF" font-size="12" font-weight="800" font-family="Manrope, sans-serif">NUAM BACKEND</text>
                  <text x="306" y="78" text-anchor="middle" fill="#7DD3FC" font-size="9" font-family="JetBrains Mono, monospace">REST · JWT · SHA-256</text>
                </svg>
              </div>
            </div>
          </div>

          <div class="login-card">
            <div>
              <div class="accent-bar"></div>
              <div class="font-mono" style="font-size:11px;font-weight:600;color:var(--rosegold);text-transform:uppercase;">
                Autenticación de Servidor
              </div>
              <h2 class="font-display" style="font-size:24px;font-weight:800;margin-top:4px;">
                Portal Backend NUAM
              </h2>
              <p style="font-size:12.5px;color:var(--text-soft);margin-top:4px;margin-bottom:18px;">
                Valide credenciales corporativas contra el servidor para inspeccionar métricas y auditoría en vivo.
              </p>

              <form id="be-login-form" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <label class="field-label" for="be-email">Correo Corporativo</label>
                  <input id="be-email" type="email" required placeholder="admin@nuam.com" class="input" />
                </div>
                <div>
                  <label class="field-label" for="be-password">Contraseña</label>
                  <input id="be-password" type="password" required placeholder="••••••••" class="input" />
                </div>
                <button type="submit" class="btn btn-rosegold" style="height:44px;width:100%;">
                  Autenticar en Backend
                </button>
              </form>
              <div id="be-login-status"></div>
            </div>

            <div id="be-live-snapshot" class="hidden" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);">
              <div class="font-mono" style="font-size:11px;color:var(--celeste);margin-bottom:8px;">RESUMEN DEL SERVIDOR</div>
              <div id="be-snapshot-body" class="font-mono" style="font-size:12px;color:var(--text-soft);display:grid;gap:6px;"></div>
            </div>
          </div>
        </div>

        <div class="kpi-strip">
          <div class="kpi-cell">
            <div class="font-mono" style="font-size:11px;color:var(--celeste);">VALIDACIÓN TRIBUTARIA</div>
            <div class="font-display" style="font-size:15px;font-weight:700;margin-top:3px;">RUT · RUC · NIT</div>
            <div style="font-size:12px;color:var(--text-muted);">Módulo 11 y dígito verificador DIAN</div>
          </div>
          <div class="kpi-cell">
            <div class="font-mono" style="font-size:11px;color:var(--rosegold);">MOTOR FX REGIONAL</div>
            <div class="font-display" style="font-size:15px;font-weight:700;margin-top:3px;">CLP · PEN · COP · USD</div>
            <div style="font-size:12px;color:var(--text-muted);">Normalización de dividendos multi-moneda</div>
          </div>
          <div class="kpi-cell">
            <div class="font-mono" style="font-size:11px;color:var(--crimson);">CONTROL DE RIESGO</div>
            <div class="font-display" style="font-size:15px;font-weight:700;margin-top:3px;">Detector de Anomalías</div>
            <div style="font-size:12px;color:var(--text-muted);">Tope de factores y duplicados</div>
          </div>
          <div class="kpi-cell">
            <div class="font-mono" style="font-size:11px;color:var(--galaxy-mid);">ESPECIFICACIÓN API</div>
            <div class="font-display" style="font-size:15px;font-weight:700;margin-top:3px;">OpenAPI 3.0.3</div>
            <div style="font-size:12px;color:var(--text-muted);">Catálogo vivo + Webhooks + API Keys</div>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="validador">
      <div class="container">
        <div class="bento">
          <article class="card span-7" style="grid-column: span 7;">
            <div class="font-mono" style="font-size:11px;color:var(--celeste);text-transform:uppercase;">01. Validador Tributario en Servidor</div>
            <h2 class="font-display" style="font-size:21px;font-weight:800;margin-top:4px;">Verificador Algorítmico RUT / RUC / NIT &amp; Factores</h2>
            <p style="font-size:13px;color:var(--text-soft);margin-top:4px;margin-bottom:16px;">
              Consulta el endpoint <span class="font-mono">POST /api/qualifications/validate-tax-id</span> en tiempo real.
            </p>
            <div style="display:grid;grid-template-columns:130px 1fr;gap:10px;margin-bottom:10px;">
              <select id="val-market" class="select">
                <option value="CL">CL · Chile</option>
                <option value="PE">PE · Perú</option>
                <option value="CO">CO · Colombia</option>
              </select>
              <input id="val-taxid" type="text" value="97.004.000-5" class="input font-mono" />
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px;">
              <input id="val-f8" type="number" step="0.000001" value="0.273972" class="input font-mono" aria-label="Factor 8" />
              <input id="val-f10" type="number" step="0.000001" value="0.145000" class="input font-mono" aria-label="Factor 10" />
              <input id="val-f15" type="number" step="0.000001" value="0.050000" class="input font-mono" aria-label="Factor 15" />
            </div>
            <button id="val-submit" type="button" class="btn btn-galaxy">Validar en Servidor</button>
            <div id="val-result"></div>
          </article>

          <article class="card span-5" style="grid-column: span 5;">
            <div class="font-mono" style="font-size:11px;color:var(--rosegold);text-transform:uppercase;">02. Conversor Multi-Moneda FX</div>
            <h2 class="font-display" style="font-size:21px;font-weight:800;margin-top:4px;">Normalización de Capitales</h2>
            <p style="font-size:13px;color:var(--text-soft);margin-top:4px;margin-bottom:16px;">
              Endpoint <span class="font-mono">POST /api/fx/convert</span> para consolidar bolsas regionales.
            </p>
            <div style="display:grid;gap:10px;margin-bottom:14px;">
              <input id="fx-amount" type="number" value="185000000" class="input font-mono" />
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <select id="fx-from" class="select font-mono">
                  <option value="CLP">CLP (Chile)</option>
                  <option value="PEN">PEN (Perú)</option>
                  <option value="COP">COP (Colombia)</option>
                  <option value="USD">USD (Dólar)</option>
                </select>
                <select id="fx-to" class="select font-mono">
                  <option value="USD">USD (Dólar)</option>
                  <option value="CLP">CLP (Chile)</option>
                  <option value="PEN">PEN (Perú)</option>
                  <option value="COP">COP (Colombia)</option>
                </select>
              </div>
            </div>
            <button id="fx-submit" type="button" class="btn btn-rosegold" style="width:100%;">Convertir Divisa</button>
            <div id="fx-result" style="margin-top:12px;"></div>
          </article>
        </div>
      </div>
    </section>

    <section class="section" id="vencimientos">
      <div class="container">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:22px;">
          <div>
            <div class="eyebrow">Calendario Regulatorio SII · SUNAT · DIAN</div>
            <h2 class="font-display" style="font-size:26px;font-weight:800;margin-top:4px;">Vencimientos Tributarios Oficiales</h2>
          </div>
          <div class="tab-group" id="deadline-filters">
            <button type="button" class="tab-btn active" data-market="ALL">Todas</button>
            <button type="button" class="tab-btn" data-market="CL">CL</button>
            <button type="button" class="tab-btn" data-market="PE">PE</button>
            <button type="button" class="tab-btn" data-market="CO">CO</button>
          </div>
        </div>
        <div id="deadlines-list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;"></div>
      </div>
    </section>

    <section class="section" id="servicios" style="border-bottom:none;">
      <div class="container">
        <div class="bento">
          <div class="card span-4" style="grid-column: span 4;">
            <div class="font-mono" style="font-size:11px;color:var(--rosegold);">OPENAPI 3.0.3</div>
            <h3 class="font-display" style="font-size:18px;font-weight:700;margin:6px 0;">Esquema REST Exportable</h3>
            <p style="font-size:13px;color:var(--text-soft);margin-bottom:14px;">Descarga la especificación OpenAPI completa de endpoints protegidos, DJ1948, Webhooks y FX.</p>
            <a href="/api/openapi.json" target="_blank" class="btn btn-outline">Abrir /api/openapi.json →</a>
          </div>
          <div class="card span-4" style="grid-column: span 4;">
            <div class="font-mono" style="font-size:11px;color:var(--celeste);">PLANTILLA DJ1948</div>
            <h3 class="font-display" style="font-size:18px;font-weight:700;margin:6px 0;">Formato CSV UTF-8</h3>
            <p style="font-size:13px;color:var(--text-soft);margin-bottom:14px;">Plantilla oficial delimitada por punto y coma para carga masiva validada en Santiago, Lima y Bogotá.</p>
            <a href="/api/dj1948/template" class="btn btn-outline">Descargar Plantilla CSV →</a>
          </div>
          <div class="card span-4" style="grid-column: span 4;">
            <div class="font-mono" style="font-size:11px;color:var(--crimson);">WORKSPACE REACT</div>
            <h3 class="font-display" style="font-size:18px;font-weight:700;margin:6px 0;">Consola Operativa Completa</h3>
            <p style="font-size:13px;color:var(--text-soft);margin-bottom:14px;">Accede al tablero ejecutivo, acciones masivas, API keys, webhooks y consola API interactiva.</p>
            <a href="/" class="btn btn-galaxy">Ir a Consola Frontend →</a>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
      <div>© 2026 NUAM · Portal Backend Corporativo (Santiago · Lima · Bogotá)</div>
      <div class="font-mono" style="display:flex;gap:18px;">
        <a href="/api/health" style="color:var(--text-soft);text-decoration:none;">/api/health</a>
        <a href="/api/openapi.json" style="color:var(--text-soft);text-decoration:none;">/api/openapi.json</a>
        <a href="/" style="color:var(--rosegold);text-decoration:none;">Frontend Principal</a>
      </div>
    </div>
  </footer>

  <script>
    (function () {
      var isDark = false;
      try { isDark = localStorage.getItem('nuam_dark_mode') === 'true'; } catch (e) {}
      if (isDark) document.documentElement.classList.add('dark');
      var themeBtn = document.getElementById('theme-toggle');
      function syncThemeBtn() {
        themeBtn.textContent = document.documentElement.classList.contains('dark') ? 'Modo Claro' : 'Modo Oscuro';
      }
      syncThemeBtn();
      themeBtn.addEventListener('click', function () {
        var dark = document.documentElement.classList.toggle('dark');
        try { localStorage.setItem('nuam_dark_mode', String(dark)); } catch (e) {}
        syncThemeBtn();
      });

      fetch('/api/health').then(function (r) { return r.json(); }).then(function (d) {
        document.getElementById('backend-health-text').textContent = (d.status === 'ok' ? 'Operativo' : 'Degradado') + ' · ' + new Date(d.timestamp).toLocaleTimeString('es-CL', { hour12: false });
      }).catch(function () {
        document.getElementById('backend-health-text').textContent = 'Sin conexión';
      });

      var allDeadlines = [];
      function renderDeadlines(market) {
        var list = document.getElementById('deadlines-list');
        list.innerHTML = '';
        var filtered = market === 'ALL' ? allDeadlines : allDeadlines.filter(function (d) { return d.market === market; });
        filtered.forEach(function (d) {
          var row = document.createElement('div');
          row.className = 'deadline-row';
          var tone = d.status === 'URGENTE' ? 'var(--crimson)' : (d.status === 'PROXIMO' ? 'var(--rosegold)' : 'var(--celeste)');
          row.innerHTML = '<div><div class="font-mono" style="font-size:11px;font-weight:700;color:' + tone + ';">' + d.market + ' · ' + d.formCode + ' · ' + d.authority + '</div><div style="font-size:13.5px;font-weight:700;margin-top:2px;">' + d.title + '</div><div class="font-mono" style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">Vence: ' + d.dueDate + '</div></div><div class="font-mono" style="text-align:right;font-weight:700;font-size:13px;color:' + tone + ';">' + d.daysRemaining + ' d</div>';
          list.appendChild(row);
        });
      }
      fetch('/api/compliance/deadlines').then(function (r) { return r.json(); }).then(function (d) {
        allDeadlines = d || [];
        renderDeadlines('ALL');
      });
      document.querySelectorAll('#deadline-filters button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          document.querySelectorAll('#deadline-filters button').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          renderDeadlines(btn.getAttribute('data-market'));
        });
      });

      document.getElementById('val-submit').addEventListener('click', function () {
        var payload = {
          mercado: document.getElementById('val-market').value,
          rutEmisor: document.getElementById('val-taxid').value,
          factor8: Number(document.getElementById('val-f8').value) || 0,
          factor10: Number(document.getElementById('val-f10').value) || 0,
          factor15: Number(document.getElementById('val-f15').value) || 0
        };
        fetch('/api/qualifications/validate-tax-id', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        }).then(function (r) { return r.json(); }).then(function (res) {
          var box = document.getElementById('val-result');
          box.className = 'alert ' + (res.valid && !res.factorWarning ? 'alert-ok' : 'alert-err');
          box.innerHTML = '<strong>' + (res.valid ? 'Válido' : 'Inválido') + ' (' + res.authority + ')</strong> · ' + res.message + ' · Suma factores: <span class="font-mono">' + Number(res.factorSum).toFixed(6) + '</span>' + (res.factorWarning ? ' — ' + res.factorWarning : '');
        });
      });

      document.getElementById('fx-submit').addEventListener('click', function () {
        var payload = {
          amount: Number(document.getElementById('fx-amount').value) || 0,
          from: document.getElementById('fx-from').value,
          to: document.getElementById('fx-to').value
        };
        fetch('/api/fx/convert', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        }).then(function (r) { return r.json(); }).then(function (res) {
          var box = document.getElementById('fx-result');
          box.className = 'alert alert-ok font-mono';
          box.textContent = Number(res.amount).toLocaleString('es-CL') + ' ' + res.from + ' = ' + Number(res.converted).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' ' + res.to + ' (USD ' + Number(res.usdEquivalent).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ')';
        });
      });

      document.getElementById('be-login-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var email = document.getElementById('be-email').value;
        var password = document.getElementById('be-password').value;
        var statusEl = document.getElementById('be-login-status');
        fetch('/api/auth/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, password: password })
        }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (res) {
          if (!res.ok) {
            statusEl.className = 'alert alert-err';
            statusEl.textContent = res.j.error || 'Error de autenticación.';
            return;
          }
          statusEl.className = 'alert alert-ok';
          statusEl.textContent = 'Sesión verificada: ' + res.j.user.fullName + ' (' + res.j.user.role.toUpperCase() + ')';
          fetch('/api/dashboard/summary', { headers: { Authorization: 'Bearer ' + res.j.accessToken } })
            .then(function (r) { return r.json(); })
            .then(function (sum) {
              document.getElementById('be-live-snapshot').classList.remove('hidden');
              document.getElementById('be-snapshot-body').innerHTML =
                '<div>Calificaciones: <strong>' + sum.totalCalificaciones + '</strong> (' + sum.vigentes + ' vigentes / ' + sum.borrador + ' borrador)</div>' +
                '<div>Lotes DJ1948: <strong>' + sum.cargasDj1948 + '</strong></div>' +
                '<div>Capital Declarado: <strong>$' + Number(sum.totalMontoBruto).toLocaleString('es-CL') + '</strong></div>';
            });
        });
      });
    })();
  </script>
</body>
</html>`;
}
