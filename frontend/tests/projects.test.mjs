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
    VITE_AUTH_ENABLED: "true", VITE_COGNITO_SIGNUP_ENABLED: "true", VITE_COGNITO_DOMAIN: domain,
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
  const errors = [], writes = [];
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
        return route.fulfill({ status: 302, headers: {
          location: base + "?code=mock&state=" + params.get("state"),
        } });
      }
      if (path === "/oauth2/token") {
        const values = new URLSearchParams(req.postData());
        if (values.get("grant_type") === "refresh_token") {
          options.renewed = true;
          return route.fulfill({ headers: { "Access-Control-Allow-Origin": new URL(base).origin },
            json: { access_token: token, token_type: "Bearer", expires_in: 3600 } });
        }
        assert.ok(values.get("code_verifier"));
        const payload = Buffer.from(JSON.stringify({ sub: "alice", iss: issuer, aud: client,
          nonce: options.badNonce ? "bad" : nonce, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
        return route.fulfill({ headers: { "Access-Control-Allow-Origin": new URL(base).origin },
          json: { access_token: token, id_token: "e30." + payload + ".test", token_type: "Bearer",
            refresh_token: options.refresh ? "opaque-refresh" : undefined, expires_in: options.seconds ?? 3600 } });
      }
      if (path === "/logout") {
        assert.equal(params.get("logout_uri"), base);
        assert.equal(params.get("client_id"), client);
        return route.fulfill({ status: 302, headers: { location: base } });
      }
      return route.abort();
    }
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (path === "/api/simular") {
      assert.equal(req.headers().authorization, undefined);
      return route.fulfill({ json: calculation });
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
  return { p, writes };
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
