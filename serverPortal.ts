export function renderBackendPortalHtml(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NUAM Backend API · Consola REST y Flujos E2E</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #F8FAFC;
      --surface: #FFFFFF;
      --surface-soft: #F1F4F8;
      --terminal: #0B0F17;
      --terminal-head: #0F1521;
      --terminal-inner: #070A0F;
      --text: #11141C;
      --text-soft: #454F63;
      --text-muted: #667289;
      --border: #DCE2EC;
      --border-strong: #CBD2DF;
      --celeste: #0284C7;
      --celeste-bright: #38BDF8;
      --celeste-soft: #F0F9FF;
      --rosegold: #B96A60;
      --rosegold-bright: #E6A79B;
      --galaxy: #10236E;
      --crimson: #E11D48;
      --crimson-soft: #FFF1F2;
      --emerald: #10B981;
      --ease: cubic-bezier(0.16, 1, 0.3, 1);
    }
    html.dark {
      --bg: #090C12;
      --surface: #0E131D;
      --surface-soft: #151C2B;
      --terminal: #0B0F17;
      --terminal-head: #0F1521;
      --terminal-inner: #070A0F;
      --text: #F1F5F9;
      --text-soft: #CBD2DF;
      --text-muted: #9AA4B8;
      --border: #1E2638;
      --border-strong: #2A354D;
      --celeste: #38BDF8;
      --celeste-bright: #7DD3FC;
      --celeste-soft: rgba(56, 189, 248, 0.12);
      --rosegold: #E6A79B;
      --rosegold-bright: #F3CBC3;
      --galaxy: #7DD3FC;
      --crimson: #FB7185;
      --crimson-soft: rgba(225, 29, 72, 0.14);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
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
    .hidden { display: none !important; }

    .top-hairline {
      position: fixed; top: 0; left: 0; right: 0; height: 2.5px; z-index: 80;
      background: linear-gradient(90deg, #0EA5E9 0%, #152E96 50%, #D4897F 100%);
      pointer-events: none;
    }
    .container { max-width: 1360px; margin: 0 auto; padding: 0 24px; }
    .login-container { max-width: 1160px; margin: 0 auto; padding: 0 24px; width: 100%; }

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
      font-family: 'Manrope', sans-serif; font-weight: 800; font-size: 19px;
      letter-spacing: -0.02em; color: var(--text); text-decoration: none;
      white-space: nowrap; flex-shrink: 0;
    }
    nav.header-nav { display: flex; align-items: center; gap: 26px; }
    nav.header-nav a {
      font-size: 13px; font-weight: 500; color: var(--text-soft); text-decoration: none;
      white-space: nowrap; flex-shrink: 0; transition: color 150ms ease;
    }
    nav.header-nav a:hover { color: var(--celeste); text-decoration: underline; text-underline-offset: 5px; }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      padding: 8px 15px; border-radius: 8px; font-size: 12px; font-weight: 600;
      border: 1px solid transparent; cursor: pointer; text-decoration: none;
      white-space: nowrap; flex-shrink: 0; font-family: inherit;
      transition: transform 140ms var(--ease), background-color 140ms ease, border-color 140ms ease;
    }
    .btn:active { transform: scale(0.98); }
    .btn:disabled { opacity: 0.58; cursor: not-allowed; }
    .btn-primary {
      background: #11141C; color: #FFFFFF;
    }
    html.dark .btn-primary {
      background: #38BDF8; color: #090C12;
    }
    .btn-primary:hover { opacity: 0.92; }
    .btn-celeste {
      background: var(--celeste-soft); color: var(--celeste);
      border-color: color-mix(in srgb, var(--celeste) 35%, transparent);
    }
    .btn-celeste:hover { filter: brightness(0.97); }
    .btn-outline {
      background: var(--surface); color: var(--text); border-color: var(--border-strong);
    }
    .btn-outline:hover { background: var(--surface-soft); }
    .btn-danger {
      background: var(--surface); color: var(--crimson);
      border-color: color-mix(in srgb, var(--crimson) 32%, transparent);
    }
    .btn-danger:hover { background: var(--crimson-soft); }

    .input, .textarea, .select {
      width: 100%; border-radius: 8px; border: 1px solid var(--border-strong);
      background: var(--surface-soft); color: var(--text);
      font-family: inherit; font-size: 13px; transition: border-color 150ms ease, box-shadow 150ms ease;
    }
    html.dark .input, html.dark .textarea, html.dark .select { background: #090C12; }
    .input, .select { height: 42px; padding: 0 12px; }
    .textarea { padding: 12px; font-family: 'JetBrains Mono', monospace; font-size: 12px; resize: vertical; }
    .input:focus, .textarea:focus, .select:focus {
      outline: none; border-color: var(--celeste);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--celeste) 20%, transparent);
    }

    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
    }
    .terminal-card {
      background: var(--terminal); border: 1px solid #1E2638; border-radius: 12px;
      color: #F1F5F9; overflow: hidden;
    }
    .terminal-head {
      padding: 10px 16px; background: var(--terminal-head); border-bottom: 1px solid #1E2638;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    }
    .terminal-pre {
      padding: 14px 16px; font-family: 'JetBrains Mono', monospace; font-size: 11.5px;
      line-height: 1.6; overflow-x: auto; max-height: 320px; color: #CBD2DF;
      white-space: pre;
    }
    .segmented {
      display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 9px;
      background: var(--surface-soft); border: 1px solid var(--border);
    }
    .segmented-dark {
      background: #090C12; border-color: #1E2638;
    }
    .seg-btn {
      padding: 6px 11px; border-radius: 6px; border: none; background: transparent;
      color: var(--text-soft); font-size: 11.5px; font-weight: 500; cursor: pointer;
      white-space: nowrap; font-family: inherit; transition: background-color 140ms ease, color 140ms ease;
    }
    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: #11141C; color: #FFFFFF; font-weight: 600;
    }
    html.dark .seg-btn.active {
      background: #38BDF8; color: #090C12;
    }
    .segmented-dark .seg-btn { color: #9AA4B8; font-family: 'JetBrains Mono', monospace; }
    .segmented-dark .seg-btn:hover { color: #FFFFFF; }
    .segmented-dark .seg-btn.active { background: #38BDF8; color: #090C12; font-weight: 600; }

    .login-stage {
      min-height: calc(100vh - 64px);
      display: flex; align-items: center; justify-content: center;
      padding: 40px 0;
    }
    .grid-12 { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 28px; }
    .col-7 { grid-column: span 7; }
    .col-5 { grid-column: span 5; }
    .col-12 { grid-column: span 12; }

    .strip-grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
      border: 1px solid var(--border); border-radius: 12px; overflow: hidden;
      background: var(--surface-soft);
    }
    .strip-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); background: var(--surface); }
    .strip-grid-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); background: var(--celeste-soft); border-color: color-mix(in srgb, var(--celeste) 30%, transparent); }
    .strip-cell {
      padding: 14px 16px; border-right: 1px solid var(--border);
    }
    .strip-cell:last-child { border-right: none; }

    .workflow-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px;
    }
    .workflow-step {
      text-align: left; padding: 16px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--surface-soft);
      cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
      transition: border-color 140ms ease; font-family: inherit;
    }
    html.dark .workflow-step { background: #090C12; }
    .workflow-step:hover { border-color: var(--celeste); }

    .endpoint-list {
      max-height: 620px; overflow-y: auto;
    }
    .endpoint-row {
      width: 100%; text-align: left; padding: 13px 16px; border: none;
      border-bottom: 1px solid var(--border); background: transparent;
      cursor: pointer; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      font-family: inherit; transition: background-color 120ms ease;
    }
    .endpoint-row:last-child { border-bottom: none; }
    .endpoint-row:hover { background: var(--surface-soft); }
    .endpoint-row.active { background: var(--celeste-soft); }

    .method-GET { color: var(--celeste); }
    .method-POST { color: var(--rosegold); }
    .method-PUT { color: var(--galaxy); }
    .method-DELETE { color: var(--crimson); }

    .rbac-grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px;
    }
    .rbac-cell {
      padding: 9px 12px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--surface-soft); display: flex; align-items: center; justify-content: space-between; gap: 8px;
      font-size: 12px;
    }
    html.dark .rbac-cell { background: #090C12; }

    table.api-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; }
    table.api-table th {
      padding: 11px 16px; border-bottom: 1px solid var(--border);
      font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--text-muted); font-weight: 600;
    }
    table.api-table td {
      padding: 11px 16px; border-bottom: 1px solid var(--border); color: var(--text-soft); vertical-align: middle;
    }
    table.api-table tr:last-child td { border-bottom: none; }
    table.api-table tbody tr:hover { background: var(--surface-soft); }

    .alert-err {
      padding: 11px 14px; border-radius: 8px; font-size: 12px;
      border: 1px solid color-mix(in srgb, var(--crimson) 35%, transparent);
      background: var(--crimson-soft); color: var(--crimson); margin-bottom: 14px;
    }
    footer.site-footer {
      border-top: 1px solid var(--border); background: var(--surface); padding: 22px 0;
      font-size: 12px; color: var(--text-muted);
    }

    @media (max-width: 980px) {
      .col-7, .col-5 { grid-column: span 12; }
      .workflow-grid { grid-template-columns: 1fr; }
      .strip-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .strip-grid-3 { grid-template-columns: 1fr; }
      .strip-grid-5 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .rbac-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      nav.header-nav { display: none; }
    }
  </style>
</head>
<body>
  <div class="top-hairline" aria-hidden="true"></div>

  <!-- ========================== -->
  <!-- VIEW 1: BACKEND LOGIN GATE -->
  <!-- ========================== -->
  <div id="be-login-view">
    <header class="site-header">
      <div class="container header-inner">
        <a href="#login-top" class="brand">NUAM BACKEND API</a>
        <nav class="header-nav" aria-label="Navegación rápida">
          <a href="#be-probe">Banco de Pruebas</a>
          <a href="/api/health" target="_blank" rel="noopener noreferrer">Estado /api/health</a>
          <a href="/api/openapi.json" target="_blank" rel="noopener noreferrer">OpenAPI 3.0</a>
        </nav>
        <div>
          <a href="/" class="btn btn-primary">Ir al Frontend &#8599;</a>
        </div>
      </div>
    </header>

    <main id="login-top" class="login-stage">
      <div class="login-container">
        <div class="grid-12" style="align-items:stretch;">
          <!-- Left: Developer Workbench & Live Public HTTP Probe -->
          <section id="be-probe" class="col-7" style="display:flex;flex-direction:column;justify-content:space-between;gap:22px;">
            <div style="display:flex;flex-direction:column;gap:14px;">
              <div class="font-mono" style="font-size:12px;font-weight:600;color:var(--celeste);">
                Backend Developer Console · REST JSON · OpenAPI 3.0 · JWT HS256
              </div>
              <h1 class="font-display" style="font-size:clamp(30px,3.6vw,42px);font-weight:800;line-height:1.1;text-wrap:balance;max-width:19ch;">
                Puerta de acceso a la <span style="color:var(--celeste);">Consola REST API</span> del Backend
              </h1>
              <p style="font-size:14.5px;color:var(--text-soft);max-width:58ch;line-height:1.6;">
                Este portal backend está dedicado exclusivamente a pruebas de endpoints, flujos E2E encadenados, benchmarking de latencia y generación de interfaces TypeScript. Para operar la plataforma completa, accede al Frontend principal.
              </p>
            </div>

            <!-- Live Public Probe Terminal -->
            <div class="terminal-card">
              <div class="terminal-head">
                <div class="segmented segmented-dark" id="probe-tabs">
                  <button type="button" class="seg-btn active" data-probe="health">Salud Gateway</button>
                  <button type="button" class="seg-btn" data-probe="fx">Tasas FX Regional</button>
                  <button type="button" class="seg-btn" data-probe="auth">Emisión JWT</button>
                </div>
                <button type="button" id="probe-run-btn" class="btn" style="background:rgba(255,255,255,0.09);border-color:rgba(255,255,255,0.16);color:#7DD3FC;padding:6px 12px;font-family:'JetBrains Mono',monospace;font-size:11.5px;">
                  &#9654; Probar en vivo
                </button>
              </div>
              <div style="padding:10px 16px;border-bottom:1px solid #1E2638;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;" class="font-mono">
                <div>
                  <span id="probe-method" style="font-weight:700;color:#E6A79B;margin-right:8px;">GET</span>
                  <span id="probe-path" style="color:#FFFFFF;">/api/health</span>
                </div>
                <div id="probe-meta" style="font-size:11px;color:#9AA4B8;">Ejemplo de contrato</div>
              </div>
              <div style="padding:14px 16px;display:flex;flex-direction:column;gap:10px;">
                <p id="probe-summary" style="font-size:12px;color:#CBD2DF;"></p>
                <pre id="probe-req-preview" class="terminal-pre hidden" style="background:var(--terminal-inner);border:1px solid #1E2638;border-radius:8px;padding:10px 12px;color:#F3CBC3;"></pre>
                <pre id="probe-res-preview" class="terminal-pre" style="background:var(--terminal-inner);border:1px solid #1E2638;border-radius:8px;padding:12px;color:#7DD3FC;max-height:200px;"></pre>
              </div>
            </div>

            <!-- 3-Column Unboxed Specs -->
            <div class="strip-grid strip-grid-3">
              <div class="strip-cell">
                <div style="font-size:11px;color:var(--text-muted);font-weight:500;">Flujos E2E</div>
                <div class="font-mono" style="font-size:13.5px;font-weight:700;margin-top:2px;">Encadenados</div>
              </div>
              <div class="strip-cell">
                <div style="font-size:11px;color:var(--text-muted);font-weight:500;">Benchmarking</div>
                <div class="font-mono" style="font-size:13.5px;font-weight:700;margin-top:2px;">Ráfaga x5 ms</div>
              </div>
              <div class="strip-cell">
                <div style="font-size:11px;color:var(--text-muted);font-weight:500;">Tipado Automático</div>
                <div class="font-mono" style="font-size:13.5px;font-weight:700;margin-top:2px;">SDK TypeScript</div>
              </div>
            </div>
          </section>

          <!-- Right: Clean API Authentication Card -->
          <section class="col-5 card" style="padding:28px;display:flex;flex-direction:column;justify-content:space-between;">
            <div>
              <div style="padding-bottom:18px;margin-bottom:20px;border-bottom:1px solid var(--border);">
                <div class="font-mono" style="font-size:12px;font-weight:600;color:var(--celeste);">
                  Autenticación Bearer JWT
                </div>
                <h2 class="font-display" style="font-size:24px;font-weight:800;margin-top:4px;">
                  Abrir Consola Backend API
                </h2>
                <p style="font-size:12.5px;color:var(--text-soft);margin-top:6px;">
                  Inicia sesión con tus credenciales autorizadas para emitir un token JWT y habilitar pruebas sobre rutas protegidas.
                </p>
              </div>

              <div id="be-login-err" class="alert-err hidden" role="alert"></div>

              <form id="be-login-form" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <label for="be-email" style="display:block;font-size:12px;font-weight:600;margin-bottom:6px;">Correo Corporativo</label>
                  <input id="be-email" type="email" required autocomplete="username" placeholder="correo@institucion.com" class="input" />
                </div>
                <div>
                  <label for="be-password" style="display:block;font-size:12px;font-weight:600;margin-bottom:6px;">Contraseña</label>
                  <div style="position:relative;">
                    <input id="be-password" type="password" required autocomplete="current-password" placeholder="••••••••••••" class="input" style="padding-right:64px;" />
                    <button type="button" id="be-toggle-pw" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:none;font-size:11px;font-weight:600;color:var(--text-muted);cursor:pointer;">
                      Mostrar
                    </button>
                  </div>
                </div>
                <button type="submit" id="be-login-submit" class="btn btn-primary" style="height:44px;width:100%;font-size:12.5px;">
                  Autenticar y Entrar a Backend API &#8594;
                </button>
              </form>

              <div style="margin-top:20px;padding-top:18px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;">
                <span style="color:var(--text-muted);">¿Buscas los paneles operativos?</span>
                <a href="/" style="color:var(--celeste);font-weight:600;text-decoration:none;white-space:nowrap;">Abrir Consola Frontend &#8599;</a>
              </div>
            </div>

            <div style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;color:var(--text-muted);">
              <span>RBAC · JWT HS256</span>
              <button type="button" class="btn btn-outline theme-toggle-btn" style="padding:5px 11px;font-size:11.5px;">Oscuro</button>
            </div>
          </section>
        </div>
      </div>
    </main>
  </div>

  <!-- ================================== -->
  <!-- VIEW 2: BACKEND API STUDIO WORKBENCH -->
  <!-- ================================== -->
  <div id="be-hub-view" class="hidden" style="min-height:100vh;display:flex;flex-direction:column;">
    <header class="site-header">
      <div class="container header-inner">
        <a href="#hub-top" class="brand">NUAM BACKEND API</a>
        <nav class="header-nav" aria-label="Navegación API Backend">
          <a href="#flujos">Flujos E2E</a>
          <a href="#consola">Consola API</a>
          <a href="#autenticacion">Token &amp; RBAC</a>
          <a href="#catalogo">Catálogo REST</a>
        </nav>
        <div>
          <a href="/" class="btn btn-primary">Consola Frontend &#8599;</a>
        </div>
      </div>
    </header>

    <main id="hub-top" style="flex:1;">
      <!-- Hero & Live HTTP Monitor -->
      <section style="background:var(--surface);border-bottom:1px solid var(--border);padding:38px 0 42px;">
        <div class="container" style="display:flex;flex-direction:column;gap:28px;">
          <div class="grid-12" style="align-items:stretch;">
            <div class="col-7" style="display:flex;flex-direction:column;justify-content:space-between;gap:22px;">
              <div>
                <div class="font-mono" style="font-size:12px;font-weight:600;color:var(--celeste);margin-bottom:10px;">
                  NUAM Backend API Studio · Solo Endpoints REST · OpenAPI 3.0 · JWT HS256
                </div>
                <h1 class="font-display" style="font-size:clamp(30px,3.6vw,40px);font-weight:800;line-height:1.1;max-width:20ch;text-wrap:balance;">
                  Consola API Gateway y <span style="color:var(--celeste);">Flujos E2E en Vivo</span>
                </h1>
                <p style="margin-top:12px;font-size:14.5px;color:var(--text-soft);max-width:58ch;line-height:1.6;">
                  Entorno backend dedicado exclusivamente al consumo y diagnóstico de APIs: encadena flujos multi-paso, mide latencia por ráfaga, inspecciona tu matriz RBAC y genera tipos TypeScript desde respuestas reales.
                </p>
              </div>

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:9px;">
                <button type="button" id="hub-refresh-health" class="btn btn-primary">&#8635; Verificar /api/health</button>
                <a href="/api/openapi.json" download="nuam-openapi-3.0.json" target="_blank" rel="noopener noreferrer" class="btn btn-celeste">OpenAPI 3.0</a>
                <a href="/api/dj1948/template" class="btn btn-outline">CSV DJ1948</a>
                <a href="/" class="btn btn-outline">Abrir Consola Frontend &#8599;</a>
                <button type="button" class="btn btn-outline theme-toggle-btn">Oscuro</button>
                <button type="button" id="hub-logout-btn" class="btn btn-danger">Salir</button>
              </div>
            </div>

            <div class="col-5 terminal-card" style="padding:22px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #1E2638;font-size:12px;" class="font-mono">
                <span style="color:#7DD3FC;">Monitor HTTP en Vivo</span>
                <span id="hub-health-badge" style="color:#E2E8F0;">Verificando...</span>
              </div>
              <div style="padding:16px 0;display:flex;flex-direction:column;gap:10px;font-size:12px;">
                <div style="display:flex;justify-content:space-between;gap:10px;">
                  <span style="color:#9AA4B8;">Sesión Bearer activa</span>
                  <span id="hub-owner-label" class="font-mono" style="color:#F3CBC3;">—</span>
                </div>
                <div style="display:flex;justify-content:space-between;gap:10px;">
                  <span style="color:#9AA4B8;">Alcance de mercado</span>
                  <span id="hub-market-label" class="font-mono" style="color:#FFFFFF;">REGIONAL</span>
                </div>
                <div style="display:flex;justify-content:space-between;gap:10px;">
                  <span style="color:#9AA4B8;">Motor activo</span>
                  <span id="hub-engine-label" class="font-mono" style="color:#7DD3FC;">NUAM API Gateway</span>
                </div>
              </div>
              <div style="padding-top:12px;border-top:1px solid #1E2638;display:flex;align-items:center;justify-content:space-between;gap:14px;font-size:12px;" class="font-mono">
                <div>
                  <div id="hub-routes-count-sub" style="color:#CBD2DF;">0 endpoints REST</div>
                  <div id="hub-checked-at" style="font-size:11px;color:#667289;margin-top:2px;">Sincronizado</div>
                </div>
                <svg viewBox="0 0 160 34" style="width:140px;height:32px;flex-shrink:0;" aria-label="Curva de latencia">
                  <path id="hub-sparkline-path" d="M 0 24 L 160 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </div>
            </div>
          </div>

          <!-- 4-Column Architectural Metric Strip -->
          <div class="strip-grid">
            <div class="strip-cell">
              <div style="font-size:12px;color:var(--text-muted);font-weight:500;">Disponibilidad</div>
              <div id="kpi-health-status" class="font-mono" style="font-size:20px;font-weight:700;color:var(--celeste);margin-top:4px;">Verificando</div>
              <div id="kpi-health-lat" style="font-size:12px;color:var(--text-muted);margin-top:2px;">—</div>
            </div>
            <div class="strip-cell">
              <div style="font-size:12px;color:var(--text-muted);font-weight:500;">Rutas Publicadas</div>
              <div id="kpi-routes-count" class="font-mono" style="font-size:20px;font-weight:700;margin-top:4px;">0</div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">REST JSON · OpenAPI 3.0 · CSV</div>
            </div>
            <div class="strip-cell">
              <div style="font-size:12px;color:var(--text-muted);font-weight:500;">Autorización Bearer</div>
              <div id="kpi-token-status" class="font-mono" style="font-size:20px;font-weight:700;color:var(--rosegold);margin-top:4px;">JWT Activo</div>
              <div id="kpi-token-owner" style="font-size:12px;color:var(--text-muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">—</div>
            </div>
            <div class="strip-cell">
              <div style="font-size:12px;color:var(--text-muted);font-weight:500;">Ejecuciones en Sesión</div>
              <div id="kpi-exec-count" class="font-mono" style="font-size:20px;font-weight:700;margin-top:4px;">0</div>
              <div id="kpi-last-lat" style="font-size:12px;color:var(--text-muted);margin-top:2px;">Listo para ejecutar</div>
            </div>
          </div>
        </div>
      </section>

      <!-- INNOVATION 1: Flujos E2E Encadenados -->
      <section id="flujos" class="container" style="padding-top:36px;">
        <div class="card" style="padding:24px;display:flex;flex-direction:column;gap:18px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding-bottom:16px;border-bottom:1px solid var(--border);">
            <div>
              <div class="font-mono" style="font-size:12px;font-weight:600;color:var(--celeste);">Orquestador de Flujos API</div>
              <h2 class="font-display" style="font-size:20px;font-weight:800;margin-top:2px;">Flujos E2E Encadenados</h2>
              <p style="font-size:12.5px;color:var(--text-soft);margin-top:4px;">
                Ejecuta secuencias completas de validación normativa, conversión FX y auditoría con un clic e inspecciona el JSON de cada etapa.
              </p>
            </div>
            <button type="button" id="wf-run-btn" class="btn btn-primary" style="height:40px;">&#9654; Ejecutar Flujo E2E</button>
          </div>

          <div class="segmented" id="wf-tabs"></div>
          <p id="wf-subtitle" style="font-size:12.5px;color:var(--text-soft);"></p>
          <div id="wf-steps-grid" class="workflow-grid"></div>
        </div>
      </section>

      <!-- INNOVATION 2 & 3: Live Console + Benchmark x5 + TypeScript SDK Generator -->
      <section id="consola" class="container" style="padding-top:36px;padding-bottom:36px;display:flex;flex-direction:column;gap:18px;">
        <div style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;">
          <div>
            <div class="font-mono" style="font-size:12px;font-weight:600;color:var(--celeste);">Explorador Interactivo</div>
            <h2 class="font-display" style="font-size:24px;font-weight:800;margin-top:2px;">Consola de Peticiones, Benchmark y Generador SDK</h2>
          </div>
          <input id="console-search" type="text" placeholder="Filtrar ruta o módulo..." class="input" style="width:260px;height:36px;font-size:12px;" />
        </div>

        <div class="segmented" id="category-tabs"></div>

        <div class="grid-12" style="align-items:start;">
          <!-- Left Endpoints List -->
          <div class="col-5 card" style="overflow:hidden;">
            <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:var(--text-soft);">
              <span id="endpoints-count-label">Endpoints (0)</span>
              <span class="font-mono" style="font-size:11px;color:var(--celeste);">REST JSON</span>
            </div>
            <div id="endpoints-list" class="endpoint-list"></div>
          </div>

          <!-- Right Request Runner & Inspector -->
          <div class="col-7 card" style="padding:22px;display:flex;flex-direction:column;gap:16px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-bottom:14px;border-bottom:1px solid var(--border);">
              <div style="display:flex;align-items:center;gap:8px;">
                <span id="runner-method" class="font-mono method-GET" style="font-size:12px;font-weight:700;">GET</span>
                <span style="color:var(--border-strong);">·</span>
                <span id="runner-category" class="font-display" style="font-size:15px;font-weight:700;">Salud</span>
              </div>
              <div id="runner-auth" class="font-mono" style="font-size:12px;color:var(--text-muted);">Autorización: Público</div>
            </div>

            <p id="runner-desc" style="font-size:12.5px;color:var(--text-soft);"></p>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <input id="runner-path" type="text" class="input font-mono" style="flex:1;min-width:200px;height:40px;font-size:12px;" aria-label="Ruta del endpoint" />
              <button type="button" id="runner-exec-btn" class="btn btn-primary" style="height:40px;">&#9654; Ejecutar</button>
              <button type="button" id="runner-bench-btn" class="btn btn-celeste" style="height:40px;">Benchmark x5</button>
              <button type="button" id="runner-headers-toggle" class="btn btn-outline" style="height:40px;">Headers (1)</button>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button type="button" id="copy-curl-btn" class="btn btn-outline" style="padding:5px 11px;font-size:11.5px;">Copiar cURL</button>
              <button type="button" id="copy-fetch-btn" class="btn btn-outline" style="padding:5px 11px;font-size:11.5px;">Copiar Fetch</button>
            </div>

            <!-- Custom Headers Editor -->
            <div id="custom-headers-panel" class="hidden" style="padding:14px;border-radius:10px;border:1px solid var(--border);background:var(--surface-soft);display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span class="font-mono" style="font-size:11px;font-weight:600;color:var(--text-soft);">Encabezados HTTP Personalizados</span>
                <button type="button" id="add-header-btn" style="background:none;border:none;font-size:11.5px;font-weight:600;color:var(--celeste);cursor:pointer;">+ Agregar Header</button>
              </div>
              <div id="custom-headers-rows" style="display:flex;flex-direction:column;gap:8px;"></div>
            </div>

            <!-- Benchmark x5 Results -->
            <div id="benchmark-strip" class="hidden strip-grid strip-grid-5 font-mono" style="font-size:12px;">
              <div class="strip-cell" style="padding:10px 12px;">
                <div style="font-size:10px;color:var(--text-muted);">Éxito</div>
                <div id="bm-ok" style="font-weight:700;color:var(--celeste);margin-top:2px;">5/5 OK</div>
              </div>
              <div class="strip-cell" style="padding:10px 12px;">
                <div style="font-size:10px;color:var(--text-muted);">Mín</div>
                <div id="bm-min" style="font-weight:700;margin-top:2px;">0 ms</div>
              </div>
              <div class="strip-cell" style="padding:10px 12px;">
                <div style="font-size:10px;color:var(--text-muted);">Promedio</div>
                <div id="bm-avg" style="font-weight:700;margin-top:2px;">0 ms</div>
              </div>
              <div class="strip-cell" style="padding:10px 12px;">
                <div style="font-size:10px;color:var(--text-muted);">P95</div>
                <div id="bm-p95" style="font-weight:700;margin-top:2px;">0 ms</div>
              </div>
              <div class="strip-cell" style="padding:10px 12px;">
                <div style="font-size:10px;color:var(--text-muted);">Máx</div>
                <div id="bm-max" style="font-weight:700;margin-top:2px;">0 ms</div>
              </div>
            </div>

            <!-- JSON Body Input -->
            <div id="runner-body-wrap" class="hidden">
              <div class="font-mono" style="font-size:11px;font-weight:600;color:var(--text-muted);margin-bottom:6px;">Cuerpo de Petición (JSON)</div>
              <textarea id="runner-body" rows="5" class="textarea"></textarea>
            </div>

            <!-- 4-Tab Response & TypeScript SDK Inspector -->
            <div class="terminal-card">
              <div class="terminal-head font-mono" style="font-size:12px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                  <span style="color:#E6A79B;">Inspector</span>
                  <div style="display:flex;align-items:center;gap:4px;" id="inspector-tabs">
                    <button type="button" class="seg-btn active" data-tab="json" style="padding:3px 9px;font-size:11px;color:#090C12;background:#38BDF8;">JSON</button>
                    <button type="button" class="seg-btn" data-tab="typescript" style="padding:3px 9px;font-size:11px;color:#9AA4B8;">TypeScript</button>
                    <button type="button" class="seg-btn" data-tab="snippets" style="padding:3px 9px;font-size:11px;color:#9AA4B8;">Snippets</button>
                    <button type="button" class="seg-btn" data-tab="headers" style="padding:3px 9px;font-size:11px;color:#9AA4B8;">Headers</button>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:10px;font-size:11.5px;">
                  <span id="inspector-status"></span>
                  <span id="inspector-lat" style="color:#9AA4B8;"></span>
                  <button type="button" id="inspector-copy-btn" style="background:none;border:none;color:#E6A79B;cursor:pointer;font-family:inherit;font-size:11.5px;">Copiar</button>
                </div>
              </div>
              <div id="json-filter-bar" class="hidden" style="padding:7px 14px;border-bottom:1px solid #1E2638;background:#0E131D;display:flex;align-items:center;gap:8px;">
                <input id="json-filter-input" type="text" placeholder="Filtrar líneas dentro de la respuesta JSON..." style="width:100%;background:transparent;border:none;color:#E2E8F0;font-family:'JetBrains Mono',monospace;font-size:11px;outline:none;" />
                <button type="button" id="json-filter-clear" class="hidden" style="background:none;border:none;color:#7DD3FC;font-family:'JetBrains Mono',monospace;font-size:11px;cursor:pointer;">Limpiar</button>
              </div>
              <pre id="inspector-output" class="terminal-pre"></pre>
            </div>

            <!-- Recent History with Replay -->
            <div id="history-wrap" class="hidden" style="padding-top:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">
              <div class="font-mono" style="font-size:11px;color:var(--text-muted);">Historial reciente en sesión</div>
              <div id="history-list" style="border:1px solid var(--border);border-radius:9px;overflow:hidden;"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- INNOVATION 4: JWT Token Issuer & Live RBAC Decoder -->
      <section id="autenticacion" class="container" style="padding-bottom:36px;">
        <div class="card" style="padding:24px;display:flex;flex-direction:column;gap:18px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px;">
            <div style="max-width:540px;">
              <div class="font-mono" style="font-size:12px;font-weight:600;color:var(--rosegold);">Autorización JWT y Matriz RBAC</div>
              <h2 class="font-display" style="font-size:20px;font-weight:800;margin-top:2px;">Token Bearer y Permisos Verificados en Servidor</h2>
              <p style="font-size:12.5px;color:var(--text-soft);margin-top:4px;">
                Inspecciona los permisos concedidos al token actual mediante GET /api/auth/me o emite un nuevo Bearer JWT para probar otro rol corporativo.
              </p>
            </div>

            <form id="hub-token-form" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <input id="hub-token-email" type="email" required placeholder="correo@institucion.com" class="input font-mono" style="width:210px;height:40px;font-size:12px;" />
              <input id="hub-token-pw" type="password" required placeholder="••••••••" class="input font-mono" style="width:140px;height:40px;font-size:12px;" />
              <button type="submit" id="hub-token-submit" class="btn btn-primary" style="height:40px;">Emitir Token JWT</button>
              <button type="button" id="hub-verify-me-btn" class="btn btn-outline" style="height:40px;">Validar /api/auth/me</button>
              <button type="button" id="hub-clear-token-btn" class="btn btn-outline" style="height:40px;">Limpiar</button>
            </form>
          </div>

          <div id="hub-token-err" class="hidden" style="font-size:12px;color:var(--crimson);font-weight:600;"></div>

          <div style="padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:12px;">
            <div class="font-mono" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-size:12px;">
              <span id="hub-bearer-summary" style="color:var(--celeste);"></span>
              <span id="hub-bearer-preview" style="color:var(--text-muted);"></span>
            </div>
            <div id="hub-rbac-grid" class="rbac-grid"></div>
          </div>
        </div>
      </section>

      <!-- Complete REST Endpoint Matrix -->
      <section id="catalogo" class="container" style="padding-bottom:56px;">
        <div class="card" style="overflow:hidden;">
          <div style="padding:16px 22px;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
            <h3 class="font-display" style="font-size:16px;font-weight:800;">Matriz Completa de Endpoints REST</h3>
            <div class="font-mono" style="font-size:12px;color:var(--text-muted);">JSON / OpenAPI / CSV · Express Gateway</div>
          </div>
          <div style="overflow-x:auto;">
            <table class="api-table">
              <thead>
                <tr>
                  <th>Método</th>
                  <th>Ruta</th>
                  <th>Módulo</th>
                  <th>Autorización</th>
                  <th>Descripción</th>
                  <th style="text-align:right;">Acción</th>
                </tr>
              </thead>
              <tbody id="catalog-tbody"></tbody>
            </table>
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="container" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div>© 2026 NUAM Backend API Studio · Consola REST para Santiago (CL), Lima (PE) y Colombia (CO).</div>
        <div class="font-mono" style="display:flex;gap:18px;">
          <a href="/api/health" target="_blank" rel="noopener noreferrer" style="color:var(--text-muted);text-decoration:none;">/api/health</a>
          <a href="/api/openapi.json" target="_blank" rel="noopener noreferrer" style="color:var(--text-muted);text-decoration:none;">/api/openapi.json</a>
          <a href="/" style="color:var(--celeste);text-decoration:none;font-weight:600;">Ir a Consola Frontend &#8599;</a>
        </div>
      </div>
    </footer>
  </div>

  <script>
    (function () {
      var SESSION_KEY = 'nuam_backend_jwt_session';
      var HISTORY_KEY = 'nuam_backend_api_history';

      // Theme init
      var isDark = false;
      try { isDark = localStorage.getItem('nuam_dark_mode') === 'true'; } catch (e) {}
      if (isDark) document.documentElement.classList.add('dark');
      function syncThemeBtns() {
        var label = document.documentElement.classList.contains('dark') ? 'Claro' : 'Oscuro';
        document.querySelectorAll('.theme-toggle-btn').forEach(function (b) { b.textContent = label; });
      }
      syncThemeBtns();
      document.querySelectorAll('.theme-toggle-btn').forEach(function (b) {
        b.addEventListener('click', function () {
          var dark = document.documentElement.classList.toggle('dark');
          try { localStorage.setItem('nuam_dark_mode', String(dark)); } catch (e) {}
          syncThemeBtns();
        });
      });

      // State
      var state = {
        session: null,
        apiToken: '',
        ownerLabel: '',
        marketScope: 'REGIONAL',
        permissions: {},
        endpoints: [
          { id: 'health', category: 'Salud', method: 'GET', path: '/api/health', auth: 'Público', description: 'Verifica disponibilidad, motor activo y marca temporal del servidor API.' },
          { id: 'openapi', category: 'Salud', method: 'GET', path: '/api/openapi.json', auth: 'Público', description: 'Especificación OpenAPI 3.0.3 para Postman, Swagger o SDKs.' },
          { id: 'endpoints', category: 'Salud', method: 'GET', path: '/api/endpoints', auth: 'Público', description: 'Catálogo completo de endpoints REST disponibles.' }
        ],
        selectedCategory: 'Todos',
        searchQuery: '',
        selectedEndpoint: null,
        customHeaders: [{ id: 'hdr-1', key: 'X-Nuam-Client', value: 'backend-api-studio' }],
        showHeaders: false,
        inspectorTab: 'json',
        responseStatus: null,
        responseLatencyMs: null,
        responseBody: '',
        responseHeaders: [],
        responseFilter: '',
        latencySamples: [18, 22, 16, 19, 15],
        history: [],
        selectedWorkflowId: 'tax-fx-flow',
        workflowResults: {}
      };
      state.selectedEndpoint = state.endpoints[0];

      try {
        var rawHist = sessionStorage.getItem(HISTORY_KEY);
        if (rawHist) {
          var parsedHist = JSON.parse(rawHist);
          if (Array.isArray(parsedHist)) state.history = parsedHist;
        }
      } catch (e) {}

      // Public Probe Specs for Login Gate
      var PROBE_SPECS = {
        health: {
          id: 'health', method: 'GET', path: '/api/health', live: true,
          summary: 'Verifica disponibilidad del servidor Express y marca temporal UTC en tiempo real.',
          res: JSON.stringify({ status: 'ok', engine: 'express-node + nuam-api-gateway', timestamp: '2026-11-29T21:30:00.000Z' }, null, 2)
        },
        fx: {
          id: 'fx', method: 'GET', path: '/api/fx/rates', live: true,
          summary: 'Consulta paridades referenciales CLP, PEN y COP respecto a USD sin requerir sesión.',
          res: JSON.stringify({ base: 'USD', ratesToUsd: { USD: 1, CLP: 965.4, PEN: 3.74, COP: 4385 } }, null, 2)
        },
        auth: {
          id: 'auth', method: 'POST', path: '/api/auth/login', live: false,
          summary: 'Canjea credenciales corporativas por un Bearer Token JWT y matriz de permisos RBAC.',
          req: JSON.stringify({ email: 'correo@institucion.com', password: '••••••••' }, null, 2),
          res: JSON.stringify({ accessToken: 'nuam_jwt_4f9b...e81c', expiresIn: 3600, user: { role: 'admin', market: 'REGIONAL' } }, null, 2)
        }
      };
      var activeProbeId = 'health';
      var probeLiveResults = {};

      function renderProbe() {
        var spec = PROBE_SPECS[activeProbeId];
        document.getElementById('probe-method').textContent = spec.method;
        document.getElementById('probe-path').textContent = spec.path;
        document.getElementById('probe-summary').textContent = spec.summary;
        var runBtn = document.getElementById('probe-run-btn');
        var metaEl = document.getElementById('probe-meta');
        var reqEl = document.getElementById('probe-req-preview');
        var resEl = document.getElementById('probe-res-preview');

        if (spec.live) {
          runBtn.classList.remove('hidden');
        } else {
          runBtn.classList.add('hidden');
        }
        if (spec.req) {
          reqEl.classList.remove('hidden');
          reqEl.textContent = '// Request Body\\n' + spec.req;
        } else {
          reqEl.classList.add('hidden');
        }

        var liveRes = probeLiveResults[spec.id];
        if (liveRes) {
          metaEl.innerHTML = '<span style="color:' + (liveRes.status >= 200 && liveRes.status < 300 ? '#34D399' : '#FB7185') + ';font-weight:700;">HTTP ' + liveRes.status + '</span> · <span style="color:#7DD3FC;">' + liveRes.latencyMs + ' ms</span>';
          resEl.textContent = liveRes.body;
        } else {
          metaEl.textContent = 'Ejemplo de contrato';
          resEl.textContent = spec.res;
        }
      }

      document.querySelectorAll('#probe-tabs button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          document.querySelectorAll('#probe-tabs button').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          activeProbeId = btn.getAttribute('data-probe');
          renderProbe();
        });
      });

      document.getElementById('probe-run-btn').addEventListener('click', function () {
        var spec = PROBE_SPECS[activeProbeId];
        if (!spec || !spec.live) return;
        var btn = document.getElementById('probe-run-btn');
        btn.disabled = true;
        btn.textContent = 'Consultando...';
        var t0 = performance.now();
        fetch(spec.path).then(function (r) {
          var ms = Math.max(1, Math.round(performance.now() - t0));
          return r.text().then(function (txt) {
            var formatted = txt;
            try { formatted = JSON.stringify(JSON.parse(txt), null, 2); } catch (e) {}
            probeLiveResults[spec.id] = { status: r.status, latencyMs: ms, body: formatted };
            renderProbe();
          });
        }).catch(function (err) {
          var ms = Math.max(1, Math.round(performance.now() - t0));
          probeLiveResults[spec.id] = { status: 0, latencyMs: ms, body: JSON.stringify({ error: err.message }, null, 2) };
          renderProbe();
        }).finally(function () {
          btn.disabled = false;
          btn.innerHTML = '&#9654; Probar en vivo';
        });
      });
      renderProbe();

      // Password toggle
      document.getElementById('be-toggle-pw').addEventListener('click', function () {
        var pw = document.getElementById('be-password');
        var isHidden = pw.type === 'password';
        pw.type = isHidden ? 'text' : 'password';
        this.textContent = isHidden ? 'Ocultar' : 'Mostrar';
      });

      // Workflows catalog
      var WORKFLOWS = [
        {
          id: 'tax-fx-flow',
          title: 'Validación Tributaria + FX Regional',
          subtitle: 'Valida RUT Módulo 11, convierte capital CLP a USD y consulta vencimientos SII/SUNAT/DIAN.',
          steps: [
            { id: 'step-tax', title: 'Validar RUT Emisor', method: 'POST', path: '/api/qualifications/validate-tax-id', body: { mercado: 'CL', rutEmisor: '97.004.000-5', factor8: 0.273972, factor10: 0.145, factor15: 0.05 } },
            { id: 'step-fx', title: 'Convertir CLP → USD', method: 'POST', path: '/api/fx/convert', body: { amount: 185000000, from: 'CLP', to: 'USD' } },
            { id: 'step-deadlines', title: 'Consultar Vencimientos', method: 'GET', path: '/api/compliance/deadlines' }
          ]
        },
        {
          id: 'dj1948-merkle-flow',
          title: 'Pre-validación DJ1948 + Auditoría Merkle',
          subtitle: 'Simula ingestión CSV DJ1948 fila a fila, verifica hashes SHA-256 y detecta anomalías.',
          steps: [
            { id: 'step-csv', title: 'Pre-validar CSV DJ1948', method: 'POST', path: '/api/dj1948/validate-preview', body: { ejercicio: 2025, content: 'EMISOR;RUT_EMISOR;MERCADO;EJERCICIO;TIPO_RENTA;MONTO_BRUTO;FACTOR_8;FACTOR_10;FACTOR_15;ESTADO\\nBanco de Chile;97.004.000-5;CL;2025;Dividendos Ordinarios;120000000;0.273972;0.145;0.05;VIGENTE' } },
            { id: 'step-merkle', title: 'Verificar Integridad SHA-256', method: 'GET', path: '/api/audit/verify' },
            { id: 'step-anomalies', title: 'Escanear Anomalías', method: 'GET', path: '/api/compliance/anomalies' }
          ]
        },
        {
          id: 'gateway-rbac-flow',
          title: 'Diagnóstico Gateway + RBAC + Resumen',
          subtitle: 'Comprueba salud del servidor, inspecciona permisos JWT activos y obtiene KPIs consolidados.',
          steps: [
            { id: 'step-health', title: 'Salud del Gateway', method: 'GET', path: '/api/health' },
            { id: 'step-me', title: 'Perfil y Permisos JWT', method: 'GET', path: '/api/auth/me' },
            { id: 'step-summary', title: 'Resumen Ejecutivo', method: 'GET', path: '/api/dashboard/summary' }
          ]
        }
      ];

      var PERMISSION_LABELS = [
        { key: 'viewDashboard', label: 'Lectura API y Resúmenes' },
        { key: 'createQualification', label: 'Crear Calificaciones' },
        { key: 'editQualification', label: 'Editar Calificaciones' },
        { key: 'deleteQualification', label: 'Eliminar Calificaciones' },
        { key: 'uploadDj1948', label: 'Carga Masiva DJ1948' },
        { key: 'presentDj1948', label: 'Emitir Folio DJ1948' },
        { key: 'exportReports', label: 'Exportar Reportes y Auditoría' },
        { key: 'manageUsers', label: 'Administrar Usuarios RBAC' }
      ];

      function escapeHtml(str) {
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function toPascalCase(input) {
        var clean = String(input || '').replace(/^\\/?api\\//i, '').replace(/[^a-zA-Z0-9]+/g, ' ').trim();
        if (!clean) return 'ApiResponse';
        return clean.split(/\\s+/).map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(); }).join('') + 'Response';
      }

      function inferTypeScriptFromJson(rawJson, rootName) {
        var parsed;
        try { parsed = JSON.parse(rawJson); } catch (e) {
          return '// Ejecuta una petición con respuesta JSON válida para generar interfaces TypeScript.';
        }
        var extraInterfaces = [];
        var usedNames = {};
        usedNames[rootName] = true;

        function uniqueName(hint) {
          var base = hint.charAt(0).toUpperCase() + hint.slice(1).replace(/[^a-zA-Z0-9]/g, '');
          var candidate = base || 'NestedItem';
          var counter = 2;
          while (usedNames[candidate]) { candidate = (base || 'NestedItem') + counter; counter++; }
          usedNames[candidate] = true;
          return candidate;
        }
        function inferType(val, keyHint, depth) {
          if (val === null) return 'null';
          if (Array.isArray(val)) {
            if (val.length === 0) return 'unknown[]';
            var first = val[0];
            if (first && typeof first === 'object' && !Array.isArray(first) && depth < 3) {
              var ifaceName = uniqueName(keyHint + 'Item');
              buildInterface(first, ifaceName, depth + 1);
              return ifaceName + '[]';
            }
            var t = inferType(first, keyHint, depth + 1);
            return t + '[]';
          }
          if (typeof val === 'object') {
            if (depth >= 3) return 'Record<string, unknown>';
            var objName = uniqueName(keyHint);
            buildInterface(val, objName, depth + 1);
            return objName;
          }
          if (typeof val === 'string') return 'string';
          if (typeof val === 'number') return 'number';
          if (typeof val === 'boolean') return 'boolean';
          return 'unknown';
        }
        function buildInterface(obj, name, depth) {
          var keys = Object.keys(obj);
          if (keys.length === 0) {
            extraInterfaces.push('export interface ' + name + ' {\\n  [key: string]: unknown;\\n}');
            return;
          }
          var lines = keys.map(function (k) {
            var safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : ("'" + k + "'");
            return '  ' + safeKey + ': ' + inferType(obj[k], k, depth) + ';';
          });
          extraInterfaces.push('export interface ' + name + ' {\\n' + lines.join('\\n') + '\\n}');
        }
        if (Array.isArray(parsed)) {
          if (parsed.length > 0 && parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])) {
            var itemName = rootName + 'Item';
            usedNames[itemName] = true;
            buildInterface(parsed[0], itemName, 0);
            return extraInterfaces.reverse().join('\\n\\n') + '\\n\\nexport type ' + rootName + ' = ' + itemName + '[];';
          }
          return 'export type ' + rootName + ' = ' + inferType(parsed, rootName, 0) + ';';
        }
        if (parsed && typeof parsed === 'object') {
          buildInterface(parsed, rootName, 0);
          return extraInterfaces.reverse().join('\\n\\n');
        }
        return 'export type ' + rootName + ' = ' + typeof parsed + ';';
      }

      function renderSparkline() {
        var samples = state.latencySamples;
        if (samples.length < 2) return;
        var maxVal = Math.max.apply(null, samples.concat([30]));
        var minVal = Math.min.apply(null, samples.concat([0]));
        var span = Math.max(10, maxVal - minVal);
        var d = samples.map(function (val, idx) {
          var x = (idx / (samples.length - 1)) * 160;
          var y = 30 - ((val - minVal) / span) * 24;
          return (idx === 0 ? 'M ' : 'L ') + x.toFixed(1) + ' ' + y.toFixed(1);
        }).join(' ');
        document.getElementById('hub-sparkline-path').setAttribute('d', d);
      }

      function loadHealthAndCatalog() {
        var t0 = performance.now();
        Promise.all([fetch('/api/health'), fetch('/api/endpoints')]).then(function (results) {
          var ms = Math.max(1, Math.round(performance.now() - t0));
          var hRes = results[0];
          var cRes = results[1];
          if (hRes.ok) {
            hRes.json().then(function (h) {
              var st = h.status === 'ok' ? 'Operativo' : 'Degradado';
              var timeStr = new Date().toLocaleTimeString('es-CL', { hour12: false });
              document.getElementById('hub-health-badge').textContent = st + ' · ' + ms + ' ms';
              document.getElementById('hub-engine-label').textContent = h.engine || 'NUAM API Gateway';
              document.getElementById('hub-checked-at').textContent = 'Verificado ' + timeStr;
              document.getElementById('kpi-health-status').textContent = st;
              document.getElementById('kpi-health-lat').textContent = 'Latencia ' + ms + ' ms';
              state.latencySamples = state.latencySamples.slice(-11).concat([ms]);
              renderSparkline();
            });
          }
          if (cRes.ok) {
            cRes.json().then(function (c) {
              if (Array.isArray(c.endpoints) && c.endpoints.length > 0) {
                state.endpoints = c.endpoints;
                if (!state.selectedEndpoint) state.selectedEndpoint = state.endpoints[0];
                document.getElementById('kpi-routes-count').textContent = String(state.endpoints.length);
                document.getElementById('hub-routes-count-sub').textContent = state.endpoints.length + ' endpoints REST';
                renderCategoryTabs();
                renderEndpointsList();
                renderCatalogTable();
              }
            });
          }
        }).catch(function () {
          document.getElementById('hub-health-badge').textContent = 'Sin conexión';
          document.getElementById('kpi-health-status').textContent = 'Sin conexión';
        });
      }

      function syncAuthUI() {
        document.getElementById('hub-owner-label').textContent = state.apiToken ? state.ownerLabel : 'Sin token activo';
        document.getElementById('hub-market-label').textContent = state.marketScope || 'REGIONAL';
        document.getElementById('kpi-token-status').textContent = state.apiToken ? 'JWT Activo' : 'Sin token';
        document.getElementById('kpi-token-owner').textContent = state.apiToken ? state.ownerLabel : 'Solicita un token abajo';
        document.getElementById('hub-bearer-summary').textContent = state.apiToken
          ? 'Bearer activo: ' + state.ownerLabel + ' · Mercado ' + state.marketScope
          : 'Sin token Bearer en consola';
        document.getElementById('hub-bearer-preview').textContent = state.apiToken
          ? state.apiToken.slice(0, 34) + '...'
          : '';
        var rbacEl = document.getElementById('hub-rbac-grid');
        rbacEl.innerHTML = '';
        PERMISSION_LABELS.forEach(function (perm) {
          var granted = Boolean(state.permissions && state.permissions[perm.key]);
          var cell = document.createElement('div');
          cell.className = 'rbac-cell';
          cell.innerHTML = '<span style="color:var(--text-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(perm.label) + '</span>' +
            '<span class="font-mono" style="font-size:11px;font-weight:700;color:' + (granted ? 'var(--celeste)' : 'var(--text-muted)') + ';">' + (granted ? 'Sí' : 'No') + '</span>';
          rbacEl.appendChild(cell);
        });
      }

      function renderCategoryTabs() {
        var cats = ['Todos'];
        state.endpoints.forEach(function (ep) {
          if (cats.indexOf(ep.category) === -1) cats.push(ep.category);
        });
        var container = document.getElementById('category-tabs');
        container.innerHTML = '';
        cats.forEach(function (cat) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'seg-btn' + (state.selectedCategory === cat ? ' active' : '');
          btn.textContent = cat;
          btn.addEventListener('click', function () {
            state.selectedCategory = cat;
            renderCategoryTabs();
            renderEndpointsList();
          });
          container.appendChild(btn);
        });
      }

      function selectEndpoint(ep) {
        state.selectedEndpoint = ep;
        document.getElementById('runner-method').textContent = ep.method;
        document.getElementById('runner-method').className = 'font-mono method-' + ep.method;
        document.getElementById('runner-category').textContent = ep.category;
        document.getElementById('runner-auth').textContent = 'Autorización: ' + ep.auth;
        document.getElementById('runner-desc').textContent = ep.description;
        document.getElementById('runner-path').value = ep.path;
        var bodyWrap = document.getElementById('runner-body-wrap');
        var bodyInput = document.getElementById('runner-body');
        if (ep.method === 'POST' || ep.method === 'PUT') {
          bodyWrap.classList.remove('hidden');
          bodyInput.value = ep.sampleBody ? JSON.stringify(ep.sampleBody, null, 2) : '{}';
        } else {
          bodyWrap.classList.add('hidden');
          bodyInput.value = '';
        }
        state.responseStatus = null;
        state.responseLatencyMs = null;
        state.responseBody = '';
        state.responseHeaders = [];
        document.getElementById('benchmark-strip').classList.add('hidden');
        renderInspector();
      }

      function renderEndpointsList() {
        var q = state.searchQuery.trim().toLowerCase();
        var filtered = state.endpoints.filter(function (ep) {
          if (state.selectedCategory !== 'Todos' && ep.category !== state.selectedCategory) return false;
          if (!q) return true;
          return ep.path.toLowerCase().indexOf(q) !== -1 ||
            ep.method.toLowerCase().indexOf(q) !== -1 ||
            ep.description.toLowerCase().indexOf(q) !== -1 ||
            ep.category.toLowerCase().indexOf(q) !== -1;
        });
        document.getElementById('endpoints-count-label').textContent = 'Endpoints (' + filtered.length + ')';
        var list = document.getElementById('endpoints-list');
        list.innerHTML = '';
        if (filtered.length === 0) {
          list.innerHTML = '<div style="padding:28px;text-align:center;font-size:12px;color:var(--text-muted);">No hay endpoints que coincidan con el filtro aplicado.</div>';
          return;
        }
        filtered.forEach(function (ep) {
          var row = document.createElement('button');
          row.type = 'button';
          row.className = 'endpoint-row' + (state.selectedEndpoint && state.selectedEndpoint.id === ep.id ? ' active' : '');
          row.innerHTML =
            '<div style="min-width:0;flex:1;">' +
              '<div style="display:flex;align-items:center;gap:8px;">' +
                '<span class="font-mono method-' + ep.method + '" style="font-size:11px;font-weight:700;width:44px;flex-shrink:0;">' + ep.method + '</span>' +
                '<span class="font-mono" style="font-size:12px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escapeHtml(ep.path) + '</span>' +
              '</div>' +
              '<div style="font-size:11.5px;color:var(--text-soft);margin-top:4px;line-height:1.45;">' + escapeHtml(ep.description) + '</div>' +
            '</div>' +
            '<span class="font-mono" style="font-size:10.5px;color:var(--text-muted);flex-shrink:0;">' + escapeHtml(ep.auth) + '</span>';
          row.addEventListener('click', function () {
            selectEndpoint(ep);
            renderEndpointsList();
          });
          list.appendChild(row);
        });
      }

      function renderCatalogTable() {
        var tbody = document.getElementById('catalog-tbody');
        tbody.innerHTML = '';
        state.endpoints.forEach(function (ep) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td class="font-mono method-' + ep.method + '" style="font-weight:700;white-space:nowrap;">' + ep.method + '</td>' +
            '<td class="font-mono" style="font-weight:600;color:var(--text);white-space:nowrap;">' + escapeHtml(ep.path) + '</td>' +
            '<td style="white-space:nowrap;">' + escapeHtml(ep.category) + '</td>' +
            '<td class="font-mono" style="color:var(--rosegold);white-space:nowrap;">' + escapeHtml(ep.auth) + '</td>' +
            '<td>' + escapeHtml(ep.description) + '</td>' +
            '<td style="text-align:right;white-space:nowrap;"><button type="button" class="try-btn" style="background:none;border:none;color:var(--celeste);font-weight:600;font-size:12px;cursor:pointer;">Probar &#8594;</button></td>';
          tr.querySelector('.try-btn').addEventListener('click', function () {
            selectEndpoint(ep);
            renderEndpointsList();
            document.getElementById('consola').scrollIntoView({ behavior: 'smooth' });
          });
          tbody.appendChild(tr);
        });
      }

      function buildRequestHeaders(method) {
        var headers = {};
        if (method !== 'GET' && method !== 'DELETE') headers['Content-Type'] = 'application/json';
        state.customHeaders.forEach(function (row) {
          if (row.key.trim() && row.value.trim()) headers[row.key.trim()] = row.value.trim();
        });
        if (state.apiToken.trim()) headers.Authorization = 'Bearer ' + state.apiToken.trim();
        return headers;
      }

      function buildSnippets() {
        var origin = window.location.origin;
        var rawPath = document.getElementById('runner-path').value || '/';
        var path = rawPath.charAt(0) === '/' ? rawPath : '/' + rawPath;
        var method = state.selectedEndpoint ? state.selectedEndpoint.method : 'GET';
        var bodyText = document.getElementById('runner-body').value || '{}';
        var hasBody = method === 'POST' || method === 'PUT';

        var curlParts = ['curl -X ' + method + ' "' + origin + path + '"'];
        if (state.apiToken) curlParts.push('  -H "Authorization: Bearer ' + state.apiToken.slice(0, 18) + '..."');
        state.customHeaders.forEach(function (r) {
          if (r.key.trim() && r.value.trim()) curlParts.push('  -H "' + r.key.trim() + ': ' + r.value.trim() + '"');
        });
        if (hasBody) {
          curlParts.push('  -H "Content-Type: application/json"');
          curlParts.push("  -d '" + bodyText.replace(/\\s+/g, ' ').trim() + "'");
        }
        var curl = curlParts.join(' \\\\\\n');

        var fetchLines = [
          "const res = await fetch('" + path + "', {",
          "  method: '" + method + "',",
          "  headers: {"
        ];
        if (hasBody) fetchLines.push("    'Content-Type': 'application/json',");
        state.customHeaders.forEach(function (r) {
          if (r.key.trim() && r.value.trim()) fetchLines.push("    '" + r.key.trim() + "': '" + r.value.trim() + "',");
        });
        if (state.apiToken) fetchLines.push("    Authorization: 'Bearer ' + token,");
        fetchLines.push("  },");
        if (hasBody) fetchLines.push("  body: JSON.stringify(" + bodyText.replace(/\\s+/g, ' ').trim() + "),");
        fetchLines.push("});", "const data = await res.json();");
        var fetchCode = fetchLines.join('\\n');

        var pyLines = [
          'import requests',
          'res = requests.' + method.toLowerCase() + '(',
          '    "' + origin + path + '",',
          state.apiToken ? '    headers={"Authorization": f"Bearer {token}"},' : '',
          hasBody ? '    json=' + bodyText.replace(/\\s+/g, ' ').trim() + ',' : '',
          ')',
          'print(res.status_code, res.json())'
        ].filter(Boolean).join('\\n');

        var httpie = 'http ' + method + ' "' + origin + path + '"' + (state.apiToken ? ' "Authorization:Bearer ' + state.apiToken.slice(0, 14) + '..."' : '');
        return { curl: curl, fetch: fetchCode, python: pyLines, httpie: httpie };
      }

      function getInspectorOutputText() {
        var snips = buildSnippets();
        if (state.inspectorTab === 'typescript') {
          return inferTypeScriptFromJson(state.responseBody, toPascalCase(document.getElementById('runner-path').value));
        }
        if (state.inspectorTab === 'snippets') {
          return '# cURL\\n' + snips.curl + '\\n\\n# JavaScript Fetch\\n' + snips.fetch + '\\n\\n# Python requests\\n' + snips.python + '\\n\\n# HTTPie\\n' + snips.httpie;
        }
        if (state.inspectorTab === 'headers') {
          if (state.responseHeaders.length === 0) return 'Ejecuta una petición para inspeccionar los encabezados HTTP de respuesta.';
          return state.responseHeaders.map(function (kv) { return kv[0] + ': ' + kv[1]; }).join('\\n');
        }
        if (!state.responseBody) {
          return 'Presiona "Ejecutar" (o Ctrl/Cmd + Enter) para invocar el endpoint.\\n\\n' + snips.curl;
        }
        var q = state.responseFilter.trim().toLowerCase();
        if (!q) return state.responseBody;
        var matched = state.responseBody.split('\\n').filter(function (l) { return l.toLowerCase().indexOf(q) !== -1; });
        return matched.length > 0 ? matched.join('\\n') : 'Sin coincidencias para "' + state.responseFilter.trim() + '" en la respuesta JSON.';
      }

      function renderInspector() {
        var stEl = document.getElementById('inspector-status');
        var latEl = document.getElementById('inspector-lat');
        if (state.responseStatus !== null) {
          stEl.textContent = 'HTTP ' + state.responseStatus;
          stEl.style.color = (state.responseStatus >= 200 && state.responseStatus < 300) ? '#7DD3FC' : '#FB7185';
          stEl.style.fontWeight = '700';
        } else {
          stEl.textContent = '';
        }
        latEl.textContent = state.responseLatencyMs !== null ? (state.responseLatencyMs + ' ms') : '';

        var filterBar = document.getElementById('json-filter-bar');
        if (state.inspectorTab === 'json' && state.responseBody) {
          filterBar.classList.remove('hidden');
        } else {
          filterBar.classList.add('hidden');
        }

        document.querySelectorAll('#inspector-tabs button').forEach(function (btn) {
          var isAct = btn.getAttribute('data-tab') === state.inspectorTab;
          btn.style.background = isAct ? '#38BDF8' : 'transparent';
          btn.style.color = isAct ? '#090C12' : '#9AA4B8';
          btn.style.fontWeight = isAct ? '700' : '500';
        });

        document.getElementById('inspector-output').textContent = getInspectorOutputText();
      }

      function renderHistory() {
        document.getElementById('kpi-exec-count').textContent = String(state.history.length);
        document.getElementById('kpi-last-lat').textContent = state.responseLatencyMs !== null
          ? ('Última respuesta ' + state.responseLatencyMs + ' ms')
          : 'Listo para ejecutar';

        var wrap = document.getElementById('history-wrap');
        var list = document.getElementById('history-list');
        if (state.history.length === 0) { wrap.classList.add('hidden'); return; }
        wrap.classList.remove('hidden');
        list.innerHTML = '';
        state.history.forEach(function (item) {
          var row = document.createElement('div');
          row.style.cssText = 'padding:8px 12px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:11.5px;';
          row.className = 'font-mono';
          row.innerHTML =
            '<div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">' +
              '<span class="method-' + item.method + '" style="font-weight:700;">' + item.method + '</span>' +
              '<span style="color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escapeHtml(item.path) + '</span>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">' +
              '<span style="color:' + (item.status >= 200 && item.status < 300 ? 'var(--celeste)' : 'var(--crimson)') + ';">HTTP ' + item.status + '</span>' +
              '<span style="color:var(--text-muted);">' + item.latencyMs + ' ms</span>' +
              '<button type="button" class="replay-btn btn btn-celeste" style="padding:3px 9px;font-size:11px;">Replay</button>' +
            '</div>';
          row.querySelector('.replay-btn').addEventListener('click', function () {
            var matched = state.endpoints.find(function (e) { return e.path === item.path && e.method === item.method; }) || {
              id: 'replay', category: 'Replay', method: item.method, path: item.path, auth: 'Bearer JWT', description: 'Re-ejecución desde historial.'
            };
            selectEndpoint(matched);
            document.getElementById('runner-path').value = item.path;
            if (item.body !== undefined) document.getElementById('runner-body').value = item.body;
            executeSingleRequest(item.method, item.path, item.body || '');
          });
          list.appendChild(row);
        });
        if (list.lastChild) list.lastChild.style.borderBottom = 'none';
      }

      function executeSingleRequest(method, rawPath, bodyText) {
        var btn = document.getElementById('runner-exec-btn');
        btn.disabled = true;
        btn.textContent = 'Ejecutando...';
        document.getElementById('benchmark-strip').classList.add('hidden');
        var path = rawPath.charAt(0) === '/' ? rawPath : '/' + rawPath;
        var t0 = performance.now();
        var init = { method: method, headers: buildRequestHeaders(method) };
        if (method === 'POST' || method === 'PUT') init.body = bodyText.trim() || '{}';

        fetch(path, init).then(function (res) {
          var ms = Math.max(1, Math.round(performance.now() - t0));
          state.responseStatus = res.status;
          state.responseLatencyMs = ms;
          state.responseHeaders = Array.from(res.headers.entries());
          state.latencySamples = state.latencySamples.slice(-11).concat([ms]);
          renderSparkline();
          state.history = [{
            id: String(Date.now()),
            method: method,
            path: path,
            body: (method === 'POST' || method === 'PUT') ? bodyText : undefined,
            status: res.status,
            latencyMs: ms,
            timestamp: new Date().toLocaleTimeString('es-CL', { hour12: false })
          }].concat(state.history.slice(0, 7));
          try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(state.history)); } catch (e) {}
          return res.text().then(function (rawText) {
            try {
              var parsed = JSON.parse(rawText);
              state.responseBody = JSON.stringify(parsed, null, 2);
              if (path === '/api/auth/login' && res.ok && parsed && parsed.accessToken) {
                state.apiToken = String(parsed.accessToken);
                state.ownerLabel = (parsed.user ? parsed.user.email : 'JWT') + ' · ' + String(parsed.user ? parsed.user.role : '').toUpperCase();
                if (parsed.permissions) state.permissions = parsed.permissions;
                if (parsed.user && parsed.user.market) state.marketScope = parsed.user.market;
                syncAuthUI();
              }
            } catch (e) {
              state.responseBody = rawText || '(Respuesta vacía)';
            }
            renderInspector();
            renderHistory();
          });
        }).catch(function (err) {
          state.responseStatus = 0;
          state.responseBody = JSON.stringify({ error: err.message || 'Fallo de red.' }, null, 2);
          renderInspector();
        }).finally(function () {
          btn.disabled = false;
          btn.innerHTML = '&#9654; Ejecutar';
        });
      }

      // Benchmark x5
      document.getElementById('runner-bench-btn').addEventListener('click', function () {
        var btn = this;
        var method = state.selectedEndpoint ? state.selectedEndpoint.method : 'GET';
        var rawPath = document.getElementById('runner-path').value || '/';
        var path = rawPath.charAt(0) === '/' ? rawPath : '/' + rawPath;
        var bodyText = document.getElementById('runner-body').value || '{}';
        btn.disabled = true;
        btn.textContent = 'Midiendo...';

        var samples = [];
        var okCount = 0;
        var lastText = '';
        var lastStatus = 0;
        var lastHeaders = [];

        function runStep(idx) {
          if (idx >= 5) {
            var sorted = samples.slice().sort(function (a, b) { return a - b; });
            var avg = Math.round(samples.reduce(function (a, b) { return a + b; }, 0) / samples.length);
            var p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
            document.getElementById('bm-ok').textContent = okCount + '/5 OK';
            document.getElementById('bm-min').textContent = sorted[0] + ' ms';
            document.getElementById('bm-avg').textContent = avg + ' ms';
            document.getElementById('bm-p95').textContent = p95 + ' ms';
            document.getElementById('bm-max').textContent = sorted[sorted.length - 1] + ' ms';
            document.getElementById('benchmark-strip').classList.remove('hidden');

            state.latencySamples = state.latencySamples.slice(-7).concat(samples).slice(-12);
            renderSparkline();
            state.responseStatus = lastStatus;
            state.responseLatencyMs = avg;
            state.responseHeaders = lastHeaders;
            try { state.responseBody = JSON.stringify(JSON.parse(lastText), null, 2); } catch (e) { state.responseBody = lastText; }
            renderInspector();
            btn.disabled = false;
            btn.textContent = 'Benchmark x5';
            return;
          }
          var init = { method: method, headers: buildRequestHeaders(method) };
          if (method === 'POST' || method === 'PUT') init.body = bodyText.trim() || '{}';
          var t0 = performance.now();
          fetch(path, init).then(function (r) {
            var ms = Math.max(1, Math.round(performance.now() - t0));
            samples.push(ms);
            lastStatus = r.status;
            if (r.ok) okCount++;
            if (idx === 4) {
              lastHeaders = Array.from(r.headers.entries());
              return r.text().then(function (t) { lastText = t; });
            }
            return r.arrayBuffer();
          }).then(function () {
            runStep(idx + 1);
          }).catch(function () {
            samples.push(Math.max(1, Math.round(performance.now() - t0)));
            runStep(idx + 1);
          });
        }
        runStep(0);
      });

      // Custom Headers Editor
      function renderCustomHeaders() {
        var count = state.customHeaders.filter(function (h) { return h.key.trim(); }).length;
        document.getElementById('runner-headers-toggle').textContent = 'Headers (' + count + ')';
        var container = document.getElementById('custom-headers-rows');
        container.innerHTML = '';
        state.customHeaders.forEach(function (row) {
          var div = document.createElement('div');
          div.style.cssText = 'display:flex;align-items:center;gap:8px;';
          div.innerHTML =
            '<input type="text" value="' + escapeHtml(row.key) + '" placeholder="Header-Name" class="input font-mono hdr-k" style="height:32px;font-size:11px;flex:1;" />' +
            '<input type="text" value="' + escapeHtml(row.value) + '" placeholder="valor" class="input font-mono hdr-v" style="height:32px;font-size:11px;flex:1;" />' +
            '<button type="button" class="btn btn-danger hdr-del" style="padding:4px 9px;font-size:11px;">&#215;</button>';
          div.querySelector('.hdr-k').addEventListener('input', function (e) { row.key = e.target.value; renderCustomHeadersCountOnly(); });
          div.querySelector('.hdr-v').addEventListener('input', function (e) { row.value = e.target.value; });
          div.querySelector('.hdr-del').addEventListener('click', function () {
            state.customHeaders = state.customHeaders.filter(function (r) { return r.id !== row.id; });
            renderCustomHeaders();
          });
          container.appendChild(div);
        });
      }
      function renderCustomHeadersCountOnly() {
        var count = state.customHeaders.filter(function (h) { return h.key.trim(); }).length;
        document.getElementById('runner-headers-toggle').textContent = 'Headers (' + count + ')';
      }
      document.getElementById('runner-headers-toggle').addEventListener('click', function () {
        state.showHeaders = !state.showHeaders;
        document.getElementById('custom-headers-panel').classList.toggle('hidden', !state.showHeaders);
      });
      document.getElementById('add-header-btn').addEventListener('click', function () {
        state.customHeaders.push({ id: 'hdr-' + Date.now(), key: '', value: '' });
        renderCustomHeaders();
      });

      // Workflows UI
      function renderWorkflows() {
        var wf = WORKFLOWS.find(function (w) { return w.id === state.selectedWorkflowId; }) || WORKFLOWS[0];
        var tabsEl = document.getElementById('wf-tabs');
        tabsEl.innerHTML = '';
        WORKFLOWS.forEach(function (item) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'seg-btn' + (item.id === wf.id ? ' active' : '');
          btn.textContent = item.title;
          btn.addEventListener('click', function () {
            state.selectedWorkflowId = item.id;
            state.workflowResults = {};
            renderWorkflows();
          });
          tabsEl.appendChild(btn);
        });
        document.getElementById('wf-subtitle').textContent = wf.subtitle;
        var grid = document.getElementById('wf-steps-grid');
        grid.innerHTML = '';
        wf.steps.forEach(function (step, idx) {
          var r = state.workflowResults[step.id];
          var statusText = 'Pendiente';
          var statusColor = 'var(--text-muted)';
          if (r && r.status === 'running') { statusText = 'Ejecutando...'; }
          else if (r && r.status === 'ok') { statusText = 'HTTP ' + r.httpStatus + ' · ' + r.latencyMs + ' ms'; statusColor = 'var(--celeste)'; }
          else if (r && r.status === 'error') { statusText = 'Error HTTP ' + (r.httpStatus || 0); statusColor = 'var(--crimson)'; }

          var card = document.createElement('button');
          card.type = 'button';
          card.className = 'workflow-step';
          card.innerHTML =
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<div class="font-mono" style="display:flex;justify-content:space-between;gap:8px;font-size:11px;">' +
                '<span style="color:var(--text-muted);">Paso 0' + (idx + 1) + '</span>' +
                '<span style="font-weight:700;color:' + statusColor + ';">' + statusText + '</span>' +
              '</div>' +
              '<div style="font-size:13.5px;font-weight:700;color:var(--text);">' + escapeHtml(step.title) + '</div>' +
              '<div class="font-mono" style="font-size:11px;color:var(--text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                '<span class="method-' + step.method + '" style="font-weight:700;margin-right:6px;">' + step.method + '</span>' + escapeHtml(step.path) +
              '</div>' +
            '</div>' +
            '<div style="font-size:11px;font-weight:600;color:var(--celeste);">Cargar en inspector &#8594;</div>';
          card.addEventListener('click', function () {
            var matched = state.endpoints.find(function (e) { return e.path === step.path && e.method === step.method; }) || {
              id: 'wf-' + step.id, category: 'Flujo E2E', method: step.method, path: step.path, auth: 'Bearer JWT', description: step.title, sampleBody: step.body
            };
            selectEndpoint(matched);
            renderEndpointsList();
            if (r && r.responseText) {
              state.responseBody = r.responseText;
              state.responseStatus = r.httpStatus;
              state.responseLatencyMs = r.latencyMs;
              state.inspectorTab = 'json';
              renderInspector();
            }
            document.getElementById('consola').scrollIntoView({ behavior: 'smooth' });
          });
          grid.appendChild(card);
        });
      }

      document.getElementById('wf-run-btn').addEventListener('click', function () {
        var btn = this;
        var wf = WORKFLOWS.find(function (w) { return w.id === state.selectedWorkflowId; }) || WORKFLOWS[0];
        btn.disabled = true;
        btn.textContent = 'Ejecutando Cadena...';
        state.workflowResults = {};
        wf.steps.forEach(function (s) { state.workflowResults[s.id] = { status: 'pending' }; });
        renderWorkflows();

        function execNext(idx) {
          if (idx >= wf.steps.length) {
            btn.disabled = false;
            btn.innerHTML = '&#9654; Ejecutar Flujo E2E';
            return;
          }
          var step = wf.steps[idx];
          state.workflowResults[step.id] = { status: 'running' };
          renderWorkflows();
          var init = { method: step.method, headers: buildRequestHeaders(step.method) };
          if (step.body) init.body = JSON.stringify(step.body);
          var t0 = performance.now();
          fetch(step.path, init).then(function (res) {
            var ms = Math.max(1, Math.round(performance.now() - t0));
            state.latencySamples = state.latencySamples.slice(-11).concat([ms]);
            renderSparkline();
            return res.text().then(function (txt) {
              var pretty = txt;
              try { pretty = JSON.stringify(JSON.parse(txt), null, 2); } catch (e) {}
              state.workflowResults[step.id] = {
                status: res.ok ? 'ok' : 'error',
                httpStatus: res.status,
                latencyMs: ms,
                responseText: pretty
              };
              renderWorkflows();
              execNext(idx + 1);
            });
          }).catch(function (err) {
            var ms = Math.max(1, Math.round(performance.now() - t0));
            state.workflowResults[step.id] = {
              status: 'error', httpStatus: 0, latencyMs: ms,
              responseText: JSON.stringify({ error: err.message || 'Fallo de red' }, null, 2)
            };
            renderWorkflows();
            execNext(idx + 1);
          });
        }
        execNext(0);
      });

      // Console Event Wiring
      document.getElementById('console-search').addEventListener('input', function (e) {
        state.searchQuery = e.target.value;
        renderEndpointsList();
      });
      document.getElementById('runner-exec-btn').addEventListener('click', function () {
        var method = state.selectedEndpoint ? state.selectedEndpoint.method : 'GET';
        executeSingleRequest(method, document.getElementById('runner-path').value, document.getElementById('runner-body').value);
      });
      document.getElementById('runner-path').addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          var method = state.selectedEndpoint ? state.selectedEndpoint.method : 'GET';
          executeSingleRequest(method, document.getElementById('runner-path').value, document.getElementById('runner-body').value);
        }
      });

      document.querySelectorAll('#inspector-tabs button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.inspectorTab = btn.getAttribute('data-tab');
          renderInspector();
        });
      });

      document.getElementById('json-filter-input').addEventListener('input', function (e) {
        state.responseFilter = e.target.value;
        document.getElementById('json-filter-clear').classList.toggle('hidden', !state.responseFilter);
        renderInspector();
      });
      document.getElementById('json-filter-clear').addEventListener('click', function () {
        state.responseFilter = '';
        document.getElementById('json-filter-input').value = '';
        this.classList.add('hidden');
        renderInspector();
      });

      function copyWithFeedback(text, btn, origText) {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = 'Copiado';
          setTimeout(function () { btn.textContent = origText; }, 1600);
        }).catch(function () {});
      }
      document.getElementById('copy-curl-btn').addEventListener('click', function () {
        copyWithFeedback(buildSnippets().curl, this, 'Copiar cURL');
      });
      document.getElementById('copy-fetch-btn').addEventListener('click', function () {
        copyWithFeedback(buildSnippets().fetch, this, 'Copiar Fetch');
      });
      document.getElementById('inspector-copy-btn').addEventListener('click', function () {
        copyWithFeedback(getInspectorOutputText(), this, 'Copiar');
      });

      document.getElementById('hub-refresh-health').addEventListener('click', loadHealthAndCatalog);

      // Token Issuer & /api/auth/me verifier
      document.getElementById('hub-token-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var errEl = document.getElementById('hub-token-err');
        errEl.classList.add('hidden');
        var btn = document.getElementById('hub-token-submit');
        btn.disabled = true;
        btn.textContent = 'Emitiendo...';
        fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: document.getElementById('hub-token-email').value.trim(),
            password: document.getElementById('hub-token-pw').value
          })
        }).then(function (r) {
          return r.json().then(function (d) { return { ok: r.ok, d: d }; });
        }).then(function (res) {
          if (!res.ok || !res.d.accessToken) throw new Error(res.d.error || 'Credenciales inválidas.');
          applyAuthenticatedSession(res.d);
          document.getElementById('hub-token-pw').value = '';
        }).catch(function (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }).finally(function () {
          btn.disabled = false;
          btn.textContent = 'Emitir Token JWT';
        });
      });

      document.getElementById('hub-verify-me-btn').addEventListener('click', function () {
        var errEl = document.getElementById('hub-token-err');
        errEl.classList.add('hidden');
        if (!state.apiToken) {
          errEl.textContent = 'No hay token Bearer activo para verificar.';
          errEl.classList.remove('hidden');
          return;
        }
        var btn = this;
        btn.disabled = true;
        btn.textContent = 'Validando...';
        fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + state.apiToken } })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (res) {
            if (!res.ok || !res.d.user) throw new Error(res.d.error || 'Token inválido.');
            state.ownerLabel = res.d.user.email + ' · ' + String(res.d.user.role).toUpperCase();
            state.marketScope = res.d.user.market || 'REGIONAL';
            if (res.d.permissions) state.permissions = res.d.permissions;
            syncAuthUI();
          })
          .catch(function (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
          })
          .finally(function () {
            btn.disabled = false;
            btn.textContent = 'Validar /api/auth/me';
          });
      });

      document.getElementById('hub-clear-token-btn').addEventListener('click', function () {
        state.apiToken = '';
        state.ownerLabel = '';
        syncAuthUI();
      });

      function applyAuthenticatedSession(sessionObj) {
        state.session = sessionObj;
        state.apiToken = sessionObj.accessToken || '';
        state.ownerLabel = (sessionObj.user ? sessionObj.user.email : '') + ' · ' + String(sessionObj.user ? sessionObj.user.role : '').toUpperCase();
        state.marketScope = (sessionObj.user && sessionObj.user.market) || 'REGIONAL';
        state.permissions = sessionObj.permissions || {};
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj)); } catch (e) {}
        document.getElementById('be-login-view').classList.add('hidden');
        document.getElementById('be-hub-view').classList.remove('hidden');
        syncAuthUI();
        renderWorkflows();
        renderCategoryTabs();
        renderCustomHeaders();
        selectEndpoint(state.endpoints[0]);
        renderEndpointsList();
        renderHistory();
        loadHealthAndCatalog();
      }

      document.getElementById('be-login-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var errEl = document.getElementById('be-login-err');
        errEl.classList.add('hidden');
        var btn = document.getElementById('be-login-submit');
        btn.disabled = true;
        btn.textContent = 'Autenticando...';
        fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: document.getElementById('be-email').value.trim(),
            password: document.getElementById('be-password').value
          })
        }).then(function (r) {
          return r.json().then(function (d) { return { ok: r.ok, d: d }; });
        }).then(function (res) {
          if (!res.ok || !res.d.accessToken) throw new Error(res.d.error || 'Credenciales inválidas.');
          applyAuthenticatedSession(res.d);
        }).catch(function (err) {
          errEl.textContent = err.message || 'Error de autenticación.';
          errEl.classList.remove('hidden');
        }).finally(function () {
          btn.disabled = false;
          btn.innerHTML = 'Autenticar y Entrar a Backend API &#8594;';
        });
      });

      document.getElementById('hub-logout-btn').addEventListener('click', function () {
        var tok = state.apiToken;
        state.session = null;
        state.apiToken = '';
        try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
        if (tok) {
          fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } }).catch(function () {});
        }
        document.getElementById('be-hub-view').classList.add('hidden');
        document.getElementById('be-login-view').classList.remove('hidden');
      });

      // Restore backend session if present
      try {
        var saved = sessionStorage.getItem(SESSION_KEY);
        if (saved) {
          var parsedSess = JSON.parse(saved);
          if (parsedSess && parsedSess.accessToken && parsedSess.user) {
            applyAuthenticatedSession(parsedSess);
          }
        }
      } catch (e) {}
    })();
  </script>
</body>
</html>`;
}
