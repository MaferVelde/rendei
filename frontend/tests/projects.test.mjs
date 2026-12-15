import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { build } from "vite";

const root = fileURLToPath(new URL("../../", import.meta.url));
const base = "http://127.0.0.1:5173/";
const domain = "https://us-east-2je2uas8oc.auth.us-east-2.amazoncognito.com";
const client = "46fgkaoubi9vuu3g9ksj8frm3c";
const issuer = "https://cognito-idp.us-east-2.amazonaws.com/us-east-2_Je2Uas8oc";
const token = "opaque-access-for-test";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const open = p => p.locator(".project-button").click();
let browser, assets, calculation;

before(async () => {
  const python = process.env.RENDEI_PYTHON || (process.platform === "win32" ?
    ".venv/Scripts/python.exe" : ".venv/bin/python");
  calculation = JSON.parse(execFileSync(python, ["-B", "-c",
    "import json; from frontend.adapter import evaluate; print(json.dumps(evaluate({})))"],
    { cwd: root, env: { ...process.env, RENDEI_CATALOG_SOURCE: "local" } }));
  const config = {
    VITE_AUTH_ENABLED: "true", VITE_AI_ENABLED: "true", VITE_COGNITO_SIGNUP_ENABLED: "true", VITE_COGNITO_DOMAIN: domain,
    VITE_COGNITO_AUTHORITY: issuer, VITE_COGNITO_CLIENT_ID: client,
    VITE_COGNITO_SCOPE: "openid email rendei-api/access", VITE_API_BASE_URL: "",
  };
  const bundle = await build({ logLevel: "error", envFile: false, build: { write: false },
    define: Object.fromEntries(Object.entries(config).map(([k,v]) => ["import.meta.env." + k, JSON.stringify(v)])),
  });
  assets = new Map(bundle.output.map(file => ["/" + file.fileName, file.code ?? file.source]));
  browser = await chromium.launch({ channel: "chrome", headless: true });
});

after(async () => browser?.close());

async function fixture(t, options = {}) {
  const p = await browser.newPage({ locale: "es-MX", serviceWorkers: "block" });
  p.setDefaultTimeout(6500);
  const errors = [], writes = [], calls = [];
  let nonce, project;
  p.on("pageerror", e => errors.push(e.message));
  t.after(async () => { await p.close(); assert.deepEqual(errors, []); });
  // Toda navegación, hasta los recursos estáticos, se resuelve en memoria.
  await p.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    const params = url.searchParams;
    if (url.origin === domain) {
      if (path === "/oauth2/authorize" || path === "/signup") {
        nonce = params.get("nonce");
        assert.ok(nonce && params.get("state") && params.get("code_challenge"));
        assert.equal(params.get("code_challenge_method"), "S256");
        assert.equal(params.get("response_type"), "code");
        assert.equal(params.get("redirect_uri"), base);
        // Nueva navegación interceptable incluso si no hay servidor en el puerto 5173.
        const callback = base + "?code=mock&state=" + encodeURIComponent(params.get("state"));
        return route.fulfill({ contentType: "text/html",
          body: "<script>location.replace(" + JSON.stringify(callback) + ")</script>" });
      }
      if (path === "/oauth2/token") {
        const values = new URLSearchParams(req.postData());
        if (values.get("grant_type") === "refresh_token") {
          options.renewed = true;
          return route.fulfill({ headers: { "Access-Control-Allow-Origin": new URL(base).origin },
            json: { access_token: token, token_type: "Bearer", expires_in: 3600 } });
        }
        assert.ok(values.get("code_verifier"));
        const payload = Buffer.from(JSON.stringify({ sub: options.subject ?? "alice", iss: issuer, aud: client,
          nonce: options.badNonce ? "bad" : nonce, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
        return route.fulfill({ headers: { "Access-Control-Allow-Origin": new URL(base).origin },
          json: { access_token: token, id_token: "e30." + payload + ".test", token_type: "Bearer",
            refresh_token: options.refresh ? "opaque-refresh" : undefined, expires_in: options.seconds ?? 3600 } });
      }
      if (path === "/logout") {
        assert.equal(params.get("logout_uri"), base);
        assert.equal(params.get("client_id"), client);
        return route.fulfill({ contentType: "text/html",
          body: "<script>location.replace(" + JSON.stringify(base) + ")</script>" });
      }
      return route.abort();
    }
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (path === "/api/simular") {
      assert.equal(req.headers().authorization, undefined);
      return route.fulfill({ json: calculation });
    }
    if (path.startsWith("/api/ia/")) {
      assert.equal(req.headers().authorization, "Bearer " + token);
      const body = req.postDataJSON();
      assert.match(body.requestId, /^[a-f0-9-]{36}$/);
      calls.push({ path, body });
      if (options.aiHold) await options.aiHold.promise;
      if (options.aiFailure) return route.fulfill({ status: options.aiFailure, headers: options.aiHeaders,
        json: { error: token, code: options.aiCode } });
      return route.fulfill({ json: { version: 1, operation: path.split("/").pop(),
        source: "bedrock", ...options.ai } });
    }
    if (path.startsWith("/api/proyectos")) {
      assert.equal(req.headers().authorization, "Bearer " + token);
      if (options.hold) await options.hold.promise;
      if (options.failure) return route.fulfill({ status: options.failure, json: { error: token } });
      if (req.method() === "GET") return route.fulfill({ json: path.endsWith("/one") ?
        project : { items: project ? [project] : [], nextCursor: null } });
      writes.push(req.method());
      if (req.method() === "DELETE") {
        assert.equal(params.get("revision"), String(project.revision));
        project = undefined;
        return route.fulfill({ json: { deleted: true } });
      }
      const body = req.postDataJSON();
      assert.equal(body.revision, project?.revision);
      assert.ok(!body.simulation && !body.ownerId && !body.savedQueries);
      const now = new Date().toISOString();
      const summary = { salePrice: "200.00", profit: "800.00", scenarioProfit: "800.00" };
      const savedQueries = project?.savedQueries ?? [];
      if (body.saveQuery) savedQueries.push({ createdAt: now, formData: body.formData, summary });
      project = { ...body, savedQueries, projectId: "one", updatedAt: now,
        category: body.formData.category, revision: (body.revision ?? 0) + 1, summary };
      return route.fulfill({ json: project });
    }
    const file = path === "/" ? "/index.html" : path;
    const contentType = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ?
      "text/css" : file.endsWith(".html") ? "text/html" : "application/octet-stream";
    if (!assets.has(file)) return route.abort();
    return route.fulfill({ contentType, body: Buffer.from(assets.get(file)) });
  });
  await p.goto(options.url ?? base);
  return { p, writes, calls };
}

async function login(p, label = "Iniciar sesión") {
  await open(p);
  await button(p, label).click();
  await p.locator(".signed").waitFor();
  assert.equal(p.url(), base);
}

test("PKCE, callback, borrador, sesión y cierre gestionado", async t => {
  const { p } = await fixture(t);
  await button(p, "Crear mi emprendimiento").click();
  await p.locator("#field-business").fill("Mi tienda");
  await open(p);
  await p.getByRole("checkbox").check();
  await button(p, "Iniciar sesión").click();
  await button(p, "Restaurar borrador").click();
  assert.equal(p.url(), base);
  assert.equal(await p.locator("#field-business").inputValue(), "Mi tienda");
  assert.equal(await p.evaluate(() => sessionStorage.getItem("rendei.draft.v1")), null);
  await open(p);
  assert.ok(!(await p.locator("body").innerText()).includes(token));
  assert.equal(await p.evaluate(() => JSON.stringify(localStorage).includes("opaque-access")), false);
  await button(p, "Cerrar sesión").click();
  await p.waitForURL(base, { waitUntil: "load" });
  await button(p, "Crear mi emprendimiento").click();
  assert.equal(await p.locator("#field-business").inputValue(), "");
  assert.equal(await p.evaluate(() => JSON.stringify(sessionStorage).includes("opaque-access")), false);
});

test("Guardar, actualizar, abrir, recuperar consulta y confirmar eliminación", async t => {
  const { p, writes } = await fixture(t);
  await login(p, "Crear cuenta");
  await open(p);
  await p.getByText("Aún no tienes emprendimientos guardados.").waitFor();
  await p.getByLabel("Nombre del proyecto").fill("Mi negocio");
  await button(p, "Guardar simulación").click();
  await p.getByText("Simulación guardada en el proyecto.").waitFor();
  await button(p, "Actualizar emprendimiento").click();
  await p.getByText("Emprendimiento guardado.").waitFor();
  await button(p, "Abrir y continuar").click();
  await p.getByText("Tu mes en números").waitFor();
  await open(p);
  await button(p, "Recuperar simulación 1").click();
  await p.getByText("Ganancia simulada").waitFor();
  await open(p);
  p.once("dialog", d => d.dismiss());
  await button(p, "Eliminar").click();
  assert.deepEqual(writes, ["POST", "PUT"]);
  p.once("dialog", d => d.accept());
  await button(p, "Eliminar").click();
  await p.getByText("Aún no tienes emprendimientos guardados.").waitFor();
  assert.deepEqual(writes, ["POST", "PUT", "DELETE"]);
});

test("Carga, error seguro, teclado, 360 px y sesión inválida", async t => {
  const options = { hold: Promise.withResolvers(), failure: 503 };
  const { p } = await fixture(t, options);
  await login(p);
  await p.setViewportSize({ width: 360, height: 800 });
  await open(p);
  const dialog = p.getByRole("dialog", { name: "Mis emprendimientos" });
  await dialog.getByRole("status").waitFor();
  options.hold.resolve();
  await dialog.getByRole("alert").waitFor();
  assert.ok(!(await dialog.innerText()).includes(token));
  assert.ok(await dialog.evaluate(el => el.contains(document.activeElement) && el.scrollWidth <= el.clientWidth));
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  options.failure = 401;
  await open(p);
  await p.locator(".signed").waitFor({ state: "detached" });
  await p.getByText("Tu sesión terminó. Vuelve a iniciar sesión.").waitFor();
  await button(p, "Iniciar sesión").waitFor();
});

test("Callback con nonce incorrecto limpia la URL y permite continuar", async t => {
  const { p } = await fixture(t, { badNonce: true });
  await open(p);
  await button(p, "Iniciar sesión").click();
  await p.getByRole("alert").waitFor();
  assert.equal(p.url(), base);
  assert.equal(await p.locator(".signed").count(), 0);
  await p.keyboard.press("Escape");
  await button(p, "Crear mi emprendimiento").click();
  await p.locator("#field-product").waitFor();
});

test("Origen no autorizado mantiene el modo invitado", async t => {
  const { p } = await fixture(t, { url: "http://127.0.0.1:8765/" });
  await open(p);
  await p.getByText(/acceso no está disponible/).waitFor();
  assert.equal(await button(p, "Iniciar sesión").count(), 0);
});

test("Expiración sin refresh y renovación con refresh", async t => {
  const { p } = await fixture(t, { seconds: 2 });
  await login(p);
  await p.locator(".signed").waitFor({ state: "detached" });
  const options = { seconds: 4, refresh: true };
  const { p: renewable } = await fixture(t, options);
  await login(renewable);
  await renewable.waitForTimeout(2100);
  assert.equal(options.renewed, true);
  assert.ok(await renewable.locator(".signed").isVisible());
});

const step = (p, n) => p.locator("nav button").nth(n - 1).click();
const panel = p => p.getByRole("region", { name: "Asistentes de Rendei" });

test("IA · invitado, debounce y ediciones descriptivas sin consultas adicionales", async t => {
  const { p, calls } = await fixture(t);
  await step(p, 4);
  await panel(p).getByText(/como invitado/).waitFor();
  assert.equal(await button(p, "Sugerir materiales").count(), 0);
  await p.locator(".items h3").waitFor();
  let count = 0;
  p.on("request", req => { if (req.url().endsWith("/api/simular")) count++; });
  await step(p, 2);
  await p.locator("#field-business").fill("Mi idea");
  await p.locator("#field-city").fill("Ciudad");
  await p.locator("#recipe-notes").fill("Otro texto");
  await step(p, 4);
  await p.getByRole("button", { name: /^Proveedor A/ }).click();
  await p.waitForTimeout(650);
  assert.equal(count, 0);
  await p.locator("#field-price_A_base").fill("230");
  await p.locator("#field-price_A_base").fill("238");
  await p.locator(".items h3").waitFor();
  assert.equal(count, 1);
  assert.equal(calls.length, 0);
});

test("IA · solicitud única, alta revisada, equipo separado y vista móvil", async t => {
  const options = { aiHold: Promise.withResolvers(), ai: { data: {
    summary: "Pastel · Lista para revisar", observations: ["Comprueba el consumo."],
    items: [{ name: "Harina", type: "principal", unit: "g", requiresReview: true, reason: "Mide el consumo." },
      { name: "Batidora", type: "herramienta", unit: "pieza", requiresReview: true, reason: "Reutilizable." }],
  } } };
  const { p, calls, writes } = await fixture(t, options);
  await login(p);
  await step(p, 4);
  const before = await p.locator(".items section").count();
  await p.setViewportSize({ width: 360, height: 820 });
  await button(p, "Sugerir materiales").click();
  await panel(p).getByRole("status").waitFor();
  assert.ok(await button(p, "Sugerir materiales").isDisabled());
  assert.ok(await button(p, "Estimar precios de A").isDisabled());
  options.aiHold.resolve();
  await panel(p).getByText(/Batidora/).waitFor();
  assert.equal(await button(p, "Agregar Batidora").count(), 0);
  assert.equal(await p.locator(".items section").count(), before);
  assert.ok(await panel(p).evaluate(el => el.scrollWidth <= el.clientWidth));
  await panel(p).getByLabel("Nombre").fill("Harina integral");
  await panel(p).getByLabel("Unidad").selectOption("kg");
  await button(p, "Agregar Harina integral").click();
  assert.equal(await p.locator(".items section").count(), before + 1);
  assert.equal(await p.getByLabel("Unidad de consumo de harina integral").inputValue(), "kg");
  const id = (await p.locator('input[value="Harina integral"][name^="name_"]').getAttribute("name")).slice(5);
  assert.equal(await p.locator("#field-use_" + id).inputValue(), "");
  assert.equal(await p.locator("#field-price_A_" + id).inputValue(), "");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "/api/ia/materiales");
  assert.equal(writes.length, 0);
});

test("IA · precios simulados, conservación, descarte y aceptación individual", async t => {
  const row = { origin: "simulated", price: "160.00", range: { minimum: "150.00", base: "160.00", maximum: "160.00" },
    referenceName: "Mezcla de cheesecake", source: "catalog_v1.json" };
  const { p, calls } = await fixture(t, { ai: { data: { method: "Precios simulados", uncertainty: "Demostración",
    items: [{ index: 0, price: null, origin: "confirmed" }, { ...row, index: 1 },
      { index: 2, origin: "pending", price: null }, { index: 3, origin: "pending", price: null }] } } });
  await login(p);
  await step(p, 4);
  await button(p, "Estimar precios de A").click();
  await panel(p).getByText(/Precio confirmado/).waitFor();
  await panel(p).getByText(/Precios del catálogo · Equivalencias revisadas por IA/).waitFor();
  assert.equal(await p.locator("#field-price_A_base").inputValue(), "240");
  assert.equal(await p.locator("#field-price_A_mezcla").inputValue(), "");
  assert.equal(calls[0].body.items[0].confirmed, true);
  assert.equal(calls[0].body.items[0].price, undefined);
  await button(p, "Descartar").click();
  await panel(p).getByText("Referencia descartada.").waitFor();
  await button(p, "Estimar precios de A").click();
  await panel(p).getByLabel(/Precio para/).fill("155");
  await button(p, "Aceptar precio").click();
  assert.equal(await p.locator("#field-price_A_mezcla").inputValue(), "155");
  assert.notEqual(calls[0].body.requestId, calls[1].body.requestId);
});

test("IA · procedencia de las referencias sin inferencia y del respaldo", async t => {
  const options = { ai: { source: "rules", data: { method: "Precios simulados", items: [] } } };
  const { p } = await fixture(t, options);
  await login(p);
  await step(p, 4);
  for (const [reason, label] of [
    ["catalog", "Referencias del catálogo · Sin consumo de cuota de IA"],
    ["no_candidates", "Sin referencias aplicables · Sin consumo de cuota de IA"],
    ["invalid_output", "Respuesta de IA descartada · Respaldo por reglas"],
  ]) {
    options.ai.reason = reason;
    await button(p, "Estimar precios de A").click();
    await panel(p).getByText(label, { exact: true }).waitFor();
  }
});

test("IA · cierre con solicitud pendiente y cambio de cuenta", async t => {
  const options = { ai: { data: { summary: "Consulta privada de Alice", items: [], observations: [] } } };
  const { p } = await fixture(t, options);
  await login(p);
  await step(p, 4);
  await button(p, "Sugerir materiales").click();
  await panel(p).getByText(options.ai.data.summary).waitFor();
  assert.equal(await p.evaluate(() => JSON.stringify([sessionStorage, localStorage]).includes("privada de Alice")), false);
  await p.evaluate(() => {
    const original = window.fetch;
    window.fetch = (url, init) => {
      if (!String(url).includes("/api/ia/")) return original(url, init);
      return new Promise(resolve => {
        init.signal.addEventListener("abort", () => {
          sessionStorage.setItem("test-aborted", "yes");
          resolve(Response.json({ version: 1, source: "bedrock", operation: "materiales",
            data: { summary: "Respuesta tardía", items: [], observations: [] } }));
        });
      });
    };
  });
  await button(p, "Sugerir materiales").click();
  await panel(p).getByText(/Preparando/).waitFor();
  await open(p);
  await button(p, "Cerrar sesión").click();
  await p.locator(".signed").waitFor({ state: "detached" });
  await p.waitForURL(base);
  await step(p, 4);
  await panel(p).getByText(/como invitado/).waitFor();
  assert.equal(await p.evaluate(() => sessionStorage.getItem("test-aborted")), "yes");
  options.subject = "bob";
  await login(p);
  await step(p, 4);
  assert.doesNotMatch(await panel(p).innerText(), /Alice|tardía|Preparando/);
  assert.equal(await panel(p).getByRole("alert").count(), 0);
  assert.ok(await button(p, "Sugerir materiales").isEnabled());
});

test("IA · una nueva identidad no recupera la respuesta ni el error de la anterior", async t => {
  const options = { ai: { data: { summary: "Solo Alice", items: [], observations: [] } } };
  const { p } = await fixture(t, options);
  await login(p);
  for (const subject of ["bob", "carol"]) {
    await step(p, 4);
    await button(p, "Sugerir materiales").click();
    if (options.aiFailure) await panel(p).getByRole("alert").waitFor();
    else await panel(p).getByText("Solo Alice").waitFor();
    await open(p);
    const logout = p.waitForEvent("framenavigated", frame => frame.url() === base);
    await button(p, "Cerrar sesión").click();
    await logout;
    await p.waitForURL(base);
    await p.locator(".signed").waitFor({ state: "detached" });
    options.subject = subject;
    await login(p);
    await step(p, 4);
    assert.equal(await panel(p).locator(".ai-response, [role=alert], [role=status]").count(), 0);
    options.aiFailure = 503;
  }
});

test("IA · expiración descarta errores y respuestas tardías sin recargar la página", async t => {
  const options = { aiFailure: 503 };
  const { p } = await fixture(t, options);
  await login(p);
  await step(p, 4);
  await button(p, "Sugerir materiales").click();
  await panel(p).getByRole("alert").waitFor();
  await p.evaluate(() => {
    const original = window.fetch;
    window.fetch = (url, init) => {
      if (!String(url).includes("/api/ia/")) return original(url, init);
      window.pendingSignal = init.signal;
      return new Promise(resolve => {
        window.deliver = () => resolve(Response.json({ version: 1, source: "bedrock", operation: "materiales",
          data: { summary: "Respuesta tardía", items: [], observations: [] } }));
      });
    };
  });
  await button(p, "Sugerir materiales").click();
  await panel(p).getByText(/Preparando/).waitFor();
  options.failure = 401;
  await open(p);
  await p.locator(".signed").waitFor({ state: "detached" });
  assert.ok(await p.evaluate(() => { window.deliver(); return window.pendingSignal.aborted; }));
  await p.keyboard.press("Escape");
  await step(p, 4);
  await panel(p).getByText(/como invitado/).waitFor();
  assert.doesNotMatch(await panel(p).innerText(), /tardía|Preparando|temporalmente/);
});

test("IA · aviso de privacidad disponible antes de crear cuenta", async t => {
  const { p, calls } = await fixture(t);
  await open(p);
  await p.getByText(/Privacidad, uso de IA/).click();
  const notice = await p.getByRole("dialog").innerText();
  for (const term of ["Bedrock", "eliminar cada proyecto", "soporte", "datos personales",
    "simulados", "no garantizan ganancias", "procedimiento de eliminación"])
    assert.ok(notice.includes(term), term);
  assert.ok(await button(p, "Crear cuenta").isVisible());
  assert.equal(calls.length, 0);
});

test("IA · 429 sin código y límite de frecuencia de la API", async t => {
  const options = { aiFailure: 429 };
  const { p, calls } = await fixture(t, options);
  await login(p);
  await step(p, 4);
  await button(p, "Sugerir materiales").click();
  await panel(p).getByText(/No se pudo confirmar/).waitFor();
  options.aiHeaders = { "x-amzn-errortype": "TooManyRequestsException" };
  await button(p, "Sugerir materiales").click();
  await panel(p).getByText(/limitando la frecuencia/).waitFor();
  assert.ok(!(await panel(p).innerText()).includes(token));
  assert.equal(calls.length, 2);
});

test("IA · sensibilidad separada, pérdidas, base cero y pantalla pequeña", async t => {
  const { p, calls } = await fixture(t, { ai: { data: { metrics: {}, recommendations: [],
    ranges: { minimum: "80.00", base: "0.00", maximum: "0.00" },
    sensitivity: { percent: 20,
      favorable: { profit: "400.00", difference: "400.00", percentChange: null },
      base: { profit: "0.00", difference: "0.00", percentChange: null },
      adverse: { profit: "-400.00", difference: "-400.00", percentChange: null } },
  } } });
  await login(p);
  await button(p, "Modo oscuro").click();
  await step(p, 8);
  await p.setViewportSize({ width: 360, height: 800 });
  const variation = panel(p).getByLabel("Variación hipotética de costos");
  assert.equal(await variation.inputValue(), "10");
  await variation.selectOption("20");
  await panel(p).getByRole("checkbox").check();
  await button(p, "Consultar al asesor").click();
  await panel(p).getByText(/Pérdida ·/).waitFor();
  await panel(p).getByText(/según referencias de proveedores/).waitFor();
  assert.equal(await panel(p).getByText(/Sin porcentaje con base cero/).count(), 3);
  assert.equal(await p.locator(".dark .cost-track").count(), 3);
  assert.ok(await panel(p).evaluate(el => el.scrollWidth <= el.clientWidth));
  const chart = p.locator(".cost-chart");
  const boxes = () => chart.locator(":scope > *").evaluateAll(nodes =>
    nodes.map(n => n.getBoundingClientRect().toJSON()));
  const mobile = await boxes();
  assert.ok(mobile[2].bottom <= mobile[3].top && mobile[3].bottom <= mobile[4].top);
  await p.setViewportSize({ width: 1366, height: 850 });
  for (const mode of ["oscuro", "claro"]) {
    if (mode === "claro") await button(p, "Modo claro").click();
    const [title, detail, ...rows] = await boxes();
    assert.equal(title.width, detail.width);
    assert.ok(title.bottom <= detail.top && detail.bottom <= rows[0].top);
    assert.equal(rows.length, 3);
    assert.ok(rows.every(r => r.top === rows[0].top && r.width > 250));
    assert.ok(rows[0].right < rows[1].left && rows[1].right < rows[2].left);
    assert.ok(Math.abs(title.width - (rows[2].right - rows[0].left)) < 1);
  }
  assert.equal(calls[0].body.costVariationPct, 20);
  await variation.selectOption("10");
  assert.equal(await p.locator(".cost-chart").count(), 0);
  assert.equal(calls.length, 1);
});

test("IA · cuotas, respaldo y asesor con cifras verificadas", async t => {
  const options = { aiFailure: 429, aiCode: "ai_quota_exceeded" };
  const { p, calls } = await fixture(t, options);
  await login(p);
  await step(p, 8);
  await button(p, "Consultar al asesor").click();
  await panel(p).getByText(/agotó una cuota/).waitFor();
  assert.ok(!(await panel(p).innerText()).includes(token));
  options.aiFailure = 503;
  await button(p, "Consultar al asesor").click();
  await panel(p).getByText(/temporalmente no disponible/).waitFor();
  options.aiFailure = 0;
  options.ai = { source: "rules", reason: "disabled", data: { metrics: { profit: "800.00" },
    recommendations: [{ metric: "profit", text: "Comprueba tus ventas." }], ranges: null } };
  await button(p, "Consultar al asesor").click();
  await panel(p).getByText(/Respaldo por reglas/).waitFor();
  options.ai.source = "bedrock";
  await panel(p).getByRole("checkbox").check();
  await button(p, "Consultar al asesor").click();
  await panel(p).getByText("Consejo priorizado por IA").waitFor();
  assert.match(await panel(p).innerText(), /800\.00/);
  assert.equal(calls.at(-1).body.compareRanges, true);
  assert.equal(calls.at(-1).body.formData.description, undefined);
  assert.equal(calls.at(-1).body.simulation, undefined);
  assert.equal(calls.length, 4);
});
