import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../../", import.meta.url));
const endpoint = "**/api/simular";
let server, browser, url;

before(async () => {
  // Mismo adaptador y Handler que local.py, sin ocupar el puerto de la usuaria.
  const python = process.env.RENDEI_PYTHON || join(root, ".venv",
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  server = spawn(python, ["-B", "-u", "-c", [
    "import sys, threading",
    "from frontend.local import Handler, ThreadingHTTPServer",
    "with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as http:",
    "    print(http.server_port, flush=True)",
    "    threading.Thread(target=http.serve_forever, daemon=True).start()",
    "    sys.stdin.read()",
    "    http.shutdown()",
  ].join("\n")], { cwd: root, windowsHide: true, env: { ...process.env, RENDEI_CATALOG_SOURCE: "local" } });
  server.stderr.resume();
  const port = await Promise.race([
    once(server.stdout, "data").then(([chunk]) => Number(chunk.toString().trim())),
    once(server, "exit").then(() => { throw Error("Revisa el intérprete RENDEI_PYTHON."); }),
  ]);
  url = "http://127.0.0.1:" + port;
  browser = await chromium.launch({ channel: "chrome", headless: true });
});

after(async () => {
  await browser?.close();
  server?.stdin.end();
});

const field = (p, name) => p.locator("#field-" + name);
const button = (p, name) => p.getByRole("button", { name, exact: true });
const supplier = (p, id) => p.getByRole("button", { name: new RegExp("^Proveedor " + id) });
const step = (p, n) => p.locator("nav button").nth(n - 1).click();
const ready = p => p.getByRole("status").filter({ hasText: "Los Mochis" }).waitFor();
const reset = p => button(p, "Restablecer ejemplo").click();

async function open(t, stage = 4) {
  const p = await browser.newPage({ locale: "es-MX" });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  t.after(async () => {
    await p.close();
    assert.deepEqual(errors, []);
  });
  p.setDefaultTimeout(6000);
  await p.goto(url);
  // Inicio no presenta el estado del cálculo. Esperar en Tu idea y regresar.
  await step(p, stage === 1 ? 2 : stage);
  await ready(p);
  if (stage === 1) await step(p, 1);
  return p;
}

test("Cuentas desactivadas · invitado conserva el cálculo y las ocho etapas", async t => {
  const p = await open(t, 6);
  await button(p, "Mis emprendimientos").click();
  await p.getByText(/acceso a cuentas está desactivado/).waitFor();
  assert.equal(await button(p, "Iniciar sesión").count(), 0);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("nav button").count(), 8);
  assert.match(await p.locator("main article").innerText(), /800\.00/);
});

// Retiene una respuesta real hasta que la prueba permita entregarla.
async function holdNext(p) {
  const received = Promise.withResolvers();
  const release = Promise.withResolvers();
  await p.route(endpoint, async route => {
    const response = await route.fetch();
    received.resolve(route.request().postDataJSON());
    await release.promise;
    await route.fulfill({ response });
  }, { times: 1 });
  return { received: received.promise, release: release.resolve };
}

test("P0.1 · A → B → A, bloqueo durante el cambio y precio independiente de B", async t => {
  const p = await open(t);
  for (const id of ["B", "A"]) {
    const response = await holdNext(p);
    await supplier(p, id).click();
    assert.equal((await response.received).supplier, id);
    for (const key of ["price_" + id + "_base", "pack_" + id + "_base", "ship_" + id]) {
      assert.equal(await field(p, key).isDisabled(), true);
    }
    assert.equal(await field(p, "price_" + (id === "A" ? "B" : "A") + "_base").count(), 0);
    assert.equal(await p.locator(".items h3").count(), 0);
    response.release();
    await ready(p);
    if (id === "B") {
      assert.match(await supplier(p, "B").innerText(), /620\.00/);
      await field(p, "price_B_base").fill("215");
      await ready(p);
    }
    assert.match(await supplier(p, "A").innerText(), /600\.00/);
    assert.match(await supplier(p, "B").innerText(), /605\.00/);
  }
  assert.equal(await field(p, "price_A_base").inputValue(), "240");
  await supplier(p, "B").click();
  await ready(p);
  assert.equal(await field(p, "price_B_base").inputValue(), "215");
});

test("P0.1 · respuestas fuera de orden, escritura rápida y retorno A → B → A", async t => {
  const p = await open(t);
  // Emular transporte que ignora la cancelación para comprobar el control de versión.
  await p.evaluate(() => {
    const nativeFetch = window.fetch;
    window.fetch = (url, options) => nativeFetch(url, { ...options, signal: undefined });
  });
  for (const action of ["precio", "proveedor"]) {
    const held = await holdNext(p);
    if (action === "precio") await field(p, "price_A_base").fill("300");
    else await supplier(p, "B").click();
    await held.received;
    if (action === "proveedor") await supplier(p, "A").click();
    const price = field(p, "price_A_base");
    assert.equal(await price.isEditable(), true);
    await price.fill("250");
    await price.fill("245");
    await ready(p);
    const late = p.waitForResponse(endpoint);
    held.release();
    await (await late).finished();
    await p.waitForTimeout(100);
    assert.match(await p.locator(".items h3").innerText(), /605\.00/);
    assert.equal(await price.inputValue(), "245");
  }
});

test("M10/M12/M14 · vacío, cero, coma decimal, cambio de presentación y precio inválido", async t => {
  const p = await open(t);
  const price = field(p, "price_A_base");
  const sent = [];
  p.on("request", req => { if (req.method() === "POST") sent.push(req.postDataJSON()); });
  for (const draft of ["-", "12,", "1.000,50", "-8"]) {
    await price.fill(draft);
    await p.waitForTimeout(220);
    assert.equal(await price.getAttribute("aria-invalid"), "true");
    assert.equal(await price.inputValue(), draft);
    assert.equal(await p.locator(".items h3").count(), 0);
  }
  assert.equal(sent.length, 0);
  await supplier(p, "B").click();
  assert.equal(await field(p, "price_B_base").inputValue(), "");
  await button(p, "Ir al primer error").click();
  await p.waitForFunction(() => document.activeElement.name === "price_A_base");
  assert.equal(await price.inputValue(), "-8");
  for (const [input, total] of [["0", "360.00"], ["", "610.00"], ["240,50", "600.50"]]) {
    await price.fill(input);
    await ready(p);
    assert.ok((await p.locator(".items h3").innerText()).includes(total));
  }
  await field(p, "pack_A_base").fill("0,5");
  await ready(p);
  assert.equal(await price.inputValue(), "");
  assert.match(await p.locator("section").first().innerText(), /125\.00/);
  assert.match(await supplier(p, "B").innerText(), /620\.00/);
});

test("P0.2 · margen 100 y superior, corrección manual y restablecimiento", async t => {
  const p = await open(t, 5);
  await field(p, "wage").fill("90");
  for (const invalid of ["100", "105"]) {
    await field(p, "margin").fill(invalid);
    assert.equal(await field(p, "margin").getAttribute("aria-invalid"), "true");
    assert.equal(await p.locator("aside").count(), 0);
    assert.ok(await p.locator(".foot button").last().isDisabled());
    await field(p, "margin").fill("20");
    await ready(p);
    assert.equal(await field(p, "wage").inputValue(), "90");
  }
  await field(p, "margin").fill("100");
  await reset(p);
  await ready(p);
  assert.ok(await p.locator(".foot button").last().isEnabled());
  await step(p, 5);
  assert.equal(await field(p, "wage").inputValue(), "80");
  assert.equal(await field(p, "margin").inputValue(), "20");
});

test("P0.2 · restablecer durante una solicitud cancela los datos anteriores", async t => {
  const p = await open(t);
  await supplier(p, "B").click();
  await ready(p);
  await step(p, 7);
  await field(p, "discount").fill("10");
  await ready(p);
  await step(p, 3);
  const held = await holdNext(p);
  await field(p, "pieces").fill("5");
  await held.received;
  await reset(p);
  await ready(p);
  held.release();
  assert.equal(await field(p, "pieces").inputValue(), "4");
  assert.ok(await p.locator(".foot button").last().isEnabled());
  await step(p, 4);
  assert.equal(await field(p, "price_A_base").inputValue(), "240");
  await step(p, 7);
  assert.equal(await field(p, "discount").inputValue(), "0");
  assert.match(await p.locator("article").innerText(), /800\.00/);
});

test("C04/C07 · rendimiento cero, confirmación, cero lotes y navegación", async t => {
  const p = await open(t, 3);
  await field(p, "pieces").fill("0");
  assert.ok(await button(p, "Confirmar rendimiento").isDisabled());
  await field(p, "pieces").fill("1");
  await p.getByRole("status").filter({ hasText: "Confirma" }).waitFor();
  await button(p, "Confirmar rendimiento").click();
  await field(p, "batches").fill("1");
  await ready(p);
  assert.match(await p.locator("aside h2").innerText(), /1 pieza al mes/);
  await field(p, "batches").fill("0");
  await ready(p);
  await step(p, 6);
  assert.match(await p.locator(".grid").innerText(), /-\$200\.00/);
  assert.match(await p.locator("aside h2").innerText(), /Sin definir/);
  await step(p, 7);
  assert.ok(await field(p, "discount").isDisabled());
});

test("P0.2 · desconexión, reintento y cambio de proveedor tras error HTTP", async t => {
  const p = await open(t);
  await p.context().setOffline(true);
  await field(p, "price_A_base").fill("247");
  await button(p, "Reintentar").waitFor();
  assert.equal(await p.locator(".items h3").count(), 0);
  await p.context().setOffline(false);
  await button(p, "Reintentar").click();
  await ready(p);
  assert.match(await p.locator(".items h3").innerText(), /607\.00/);
  await p.route(endpoint, route => route.fulfill({ status: 500 }), { times: 1 });
  await supplier(p, "B").click();
  await button(p, "Reintentar").waitFor();
  await supplier(p, "A").click();
  await ready(p);
  assert.equal(await field(p, "price_A_base").inputValue(), "247");
  assert.ok(await p.locator(".foot button").last().isEnabled());
});

for (const code of [400, 422, 429, 500]) {
  test("P0.3 · HTTP " + code + " sin filtrar texto interno y reintento", async t => {
    const p = await open(t);
    await p.route(endpoint, route => route.fulfill({
      status: code, json: { error: "Traceback /private/path", field: "price_A_base" },
    }), { times: 1 });
    await field(p, "price_A_base").fill("249");
    await button(p, "Reintentar").waitFor();
    assert.doesNotMatch(await p.locator("body").innerText(), /Traceback|private/);
    assert.equal(await p.locator(".items h3").count(), 0);
    await button(p, "Reintentar").click();
    await ready(p);
    assert.match(await p.locator(".items h3").innerText(), /609\.00/);
  });
}

test("P0.3 · respuesta vacía, JSON inválido y contratos incompatibles", async t => {
  const p = await open(t);
  const good = await (await p.request.post(url + "/api/simular", { data: {} })).json();
  const invalid = [
    "", "not JSON", { ...good, version: 2 }, { ...good, kind: "calculation" },
    { version: 1, kind: "simulation" }, { ...good, data: {} },
    { ...good, data: { ...good.data, original: null } },
    { ...good, data: { ...good.data, scenario: {} } },
  ];
  for (const mutate of [
    data => { data.original.monthly.profit = 800; },
    data => { data.original.supplier_id = "B"; },
    data => { data.scenario.production.labor = null; },
    data => { data.original.comparison.orders[0].lines[0].material = {}; },
  ]) {
    const copy = structuredClone(good);
    mutate(copy.data);
    invalid.push(copy);
  }
  for (const [i, value] of invalid.entries()) {
    const body = typeof value === "string" ? value : JSON.stringify(value);
    await p.route(endpoint, route => route.fulfill({ body }), { times: 1 });
    await field(p, "price_A_base").fill(String(250 + i));
    await button(p, "Reintentar").waitFor();
    assert.equal(await p.locator("h1").count(), 1);
    assert.equal(await p.locator(".items h3").count(), 0);
  }
  await button(p, "Reintentar").click();
  await ready(p);
  assert.match(await p.locator(".items h3").innerText(), /621\.00/);
});

test("P0.3 · tiempo de espera y recuperación manual", async t => {
  const p = await open(t);
  await p.route(endpoint, () => {}, { times: 1 });
  await field(p, "price_A_base").fill("251");
  await p.getByRole("status").filter({ hasText: "tiempo de espera" }).waitFor({ timeout: 16000 });
  await button(p, "Reintentar").click();
  await ready(p);
  assert.match(await p.locator(".items h3").innerText(), /611\.00/);
});

test("P0.3 · costo pendiente conserva el formulario sin presentar ceros", async t => {
  const p = await open(t);
  await supplier(p, "B").click();
  await ready(p);
  for (const price of await p.locator('[name^="price_B_"]').all()) await price.fill("0");
  await p.getByRole("status").filter({ hasText: "pendiente" }).waitFor();
  assert.match(await p.locator(".items p").last().innerText(), /Consumo Pendiente/);
  assert.match(await p.locator(".items h3").innerText(), /50\.00/);
  await step(p, 6);
  assert.equal(await p.locator(".grid").count(), 0);
  await button(p, "Revisar materiales").click();
  await field(p, "price_B_base").fill("");
  await ready(p);
  assert.match(await p.locator(".items h3").innerText(), /280\.00/);
});

test("C01/S01/S03 · cifras originales de A, descuento con teclado y selección de B", async t => {
  const p = await open(t);
  assert.match(await p.locator(".items p").last().innerText(), /400\.00.*200\.00.*200\.00/);
  await step(p, 6);
  assert.match(await p.locator("article").innerText(), /160\.00[\s\S]+800\.00/);
  assert.match(await p.locator("aside h2").innerText(), /200\.00/);
  await step(p, 7);
  await field(p, "discount").focus();
  for (let i = 0; i < 10; i++) await p.keyboard.press("ArrowRight");
  assert.equal(await field(p, "discount").inputValue(), "10");
  assert.equal(await p.evaluate(() => document.activeElement.id), "field-discount");
  await ready(p);
  assert.match(await p.locator("article").innerText(), /800\.00[\s\S]+400\.00/);
  assert.match(await p.locator("aside").innerText(), /180\.00[\s\S]+11\.11/);
  await step(p, 8);
  assert.match(await p.locator("article").innerText(), /34 ventas.*36 piezas.*9 lotes/);
  await step(p, 4);
  await supplier(p, "B").click();
  await ready(p);
  assert.match(await p.locator(".items p").last().innerText(), /412\.25.*207\.75/);
  await step(p, 5);
  assert.match(await p.locator("aside h2").innerText(), /612\.25/);
  await step(p, 6);
  assert.match(await p.locator("article").innerText(), /163\.06[\s\S]+815\.31/);
  assert.match(await p.locator("aside h2").innerText(), /203\.83/);
});

test("V04/V05 · nombres accesibles, error móvil y localización por teclado", async t => {
  const p = await open(t);
  assert.equal(await p.getByLabel("Precio propio de base de brownie del proveedor A").count(), 1);
  await p.setViewportSize({ width: 360, height: 800 });
  const input = field(p, "use_empaque");
  await input.fill("-1");
  assert.equal(await input.getAttribute("aria-invalid"), "true");
  const description = await input.getAttribute("aria-describedby");
  assert.match(await p.locator("#" + description).innerText(), /negativo/);
  const notice = await p.locator("#" + description).boundingBox();
  assert.ok(notice.y >= 0 && notice.y + notice.height <= 801);
  await button(p, "Localizar campo inválido").press("Enter");
  await p.waitForFunction(() => document.activeElement.name === "use_empaque");
  const box = await input.boundingBox();
  assert.ok(box.y > 0 && box.y < 800);
  await input.fill("1");
  await ready(p);
  assert.equal(await input.getAttribute("aria-invalid"), "false");
});

test("V05 · ocho pasos, seis anchos y ambos temas", async t => {
  const p = await open(t, 1);
  for (const theme of ["claro", "oscuro"]) {
    if (theme === "oscuro") await button(p, "Modo oscuro").click();
    for (const width of [1440, 1280, 1024, 768, 390, 360]) {
      await p.setViewportSize({ width, height: 860 });
      for (let i = 1; i <= 8; i++) {
        await p.evaluate(() => document.fonts.ready);
        assert.equal(await p.locator("h1").count(), 1);
        assert.equal(await p.locator("nav button").nth(i - 1).getAttribute("aria-current"), "step");
        assert.equal(await p.locator(".app.dark").count(), theme === "oscuro" ? 1 : 0);
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0, [theme, width, i].join(" "));
        if (i === 1) await p.locator(".actions button").first().click();
        else await p.locator(".foot button").last().click();
      }
    }
  }
});

const calculated = p => p.getByRole("status").filter({ hasText: "Referencias simuladas" }).waitFor();
const materialRow = (p, name) => p.locator("section").filter({ has: p.getByLabel("Cantidad utilizada de " + name, { exact: true }) });

test("3.3 · plantillas, cancelación, solicitud anterior y restauración", async t => {
  const p = await open(t, 2);
  const category = field(p, "category");
  const pending = await holdNext(p);
  await field(p, "business").fill("Taller del centro");
  // El texto local ya no recalcula. Cambiar un dato financiero para retener la petición.
  await field(p, "budget").fill("751");
  const body = await pending.received;
  for (const key of ["business", "city", "description"]) assert.ok(!(key in body));
  p.once("dialog", d => d.dismiss());
  await category.selectOption("artesanias");
  assert.equal(await category.inputValue(), "reposteria");
  assert.equal(await field(p, "business").inputValue(), "Taller del centro");
  p.once("dialog", d => d.accept());
  await category.selectOption("corte_y_confeccion");
  await calculated(p);
  pending.release();
  assert.equal(await field(p, "business").inputValue(), "");
  assert.equal(await field(p, "product").inputValue(), "Vestido casual");
  await step(p, 3);
  assert.equal(await field(p, "variant").inputValue(), "M");
  assert.equal(await p.locator(".photo").count(), 0);
  await step(p, 4);
  assert.equal(await p.locator("section").count(), 6);
  assert.equal(await field(p, "name_tela").inputValue(), "Tela");
  assert.doesNotMatch(await p.locator("body").innerText(), /cheesecake|brownie/i);
  await step(p, 2);
  await category.selectOption("artesanias");
  await calculated(p);
  await step(p, 3);
  assert.equal(await field(p, "weight").inputValue(), "150");
  await field(p, "weight").fill("200");
  assert.equal(await field(p, "pieces").inputValue(), "6");
  await button(p, "Confirmar rendimiento").click();
  await calculated(p);
  await step(p, 4);
  assert.equal(await field(p, "name_cera").inputValue(), "Cera");
  p.once("dialog", d => d.accept());
  await reset(p);
  await ready(p);
  await step(p, 4);
  assert.match(await p.locator(".items h3").innerText(), /600\.00/);
  assert.equal(await field(p, "price_A_base").inputValue(), "240");
});

test("3.3 · proyecto vacío, alta, precio cero, existencias, eliminación y móvil", async t => {
  const p = await open(t, 2);
  await p.setViewportSize({ width: 360, height: 800 });
  await field(p, "category").selectOption("personalizado");
  await field(p, "product").fill("Pulsera");
  const next = () => p.locator(".foot button").last().click();
  await next();
  await next();
  assert.equal(await p.locator("section").count(), 0);
  assert.equal(await p.locator(".items h3").count(), 0);
  await button(p, "Agregar material").click();
  const row = p.locator("section");
  await row.locator('[name^="name_"]').fill("Cordón");
  await row.locator('[name^="use_"]').fill("1,5");
  assert.equal(await row.locator('[name^="use_"]').getAttribute("aria-invalid"), "true");
  await row.locator('[id^="field-unit_"]').selectOption("cm");
  await row.locator('[id^="field-packUnit_A"]').selectOption("m");
  await row.locator('[name^="use_"]').fill("25");
  await row.locator('[name^="price_A"]').fill("0");
  await calculated(p);
  assert.match(await p.locator(".items h3").innerText(), /0\.00/);
  assert.match(await supplier(p, "B").innerText(), /Incompleto/);
  await row.locator("summary").click();
  await row.locator('[name^="stock_"]').fill("100");
  await p.getByRole("status").filter({ hasText: "pendiente" }).waitFor();
  assert.match(await row.innerText(), /valoración histórica/);
  await row.locator('[name^="value_"]').fill("80");
  await calculated(p);
  assert.match(await p.locator(".items p").last().innerText(), /20\.00.*60\.00/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await button(p, "Eliminar cordón").click();
  assert.equal(await p.locator("section").count(), 0);
  assert.equal(await p.locator(".items h3").count(), 0);
  assert.ok(await button(p, "Agregar material").isEnabled());
});

test("3.3 · vainilla, proveedor incompleto, edición independiente y eliminación", async t => {
  const p = await open(t);
  await button(p, "Agregar ingrediente").click();
  const name = p.locator('[name^="name_"]').last();
  const id = (await name.getAttribute("name")).slice(5);
  await name.fill("Aroma");
  await name.fill("Vainilla");
  await field(p, "unit_" + id).selectOption("ml");
  await field(p, "pack_A_" + id).fill("100");
  await field(p, "use_" + id).fill("10");
  await field(p, "price_A_" + id).fill("50");
  await ready(p);
  assert.match(await materialRow(p, "vainilla").innerText(), /5\.00[\s\S]+1\.25[\s\S]+90 ml/);
  assert.match(await p.locator(".items h3").innerText(), /650\.00/);
  assert.match(await p.locator(".items p").last().innerText(), /405\.00.*245\.00/);
  assert.match(await supplier(p, "B").innerText(), /Incompleto/);
  assert.doesNotMatch(await p.locator(".items").innerText(), /Menor desembolso/);
  await step(p, 5);
  assert.match(await p.locator("aside").innerText(), /151\.25/);
  await step(p, 6);
  assert.match(await p.locator("article").innerText(), /161\.25/);
  await step(p, 4);
  await supplier(p, "B").click();
  await p.getByRole("status").filter({ hasText: "pendiente" }).waitFor();
  assert.equal(await field(p, "price_B_" + id).inputValue(), "");
  await supplier(p, "A").click();
  await ready(p);
  assert.equal(await field(p, "price_A_" + id).inputValue(), "50");
  await button(p, "Eliminar vainilla").click();
  await ready(p);
  assert.match(await supplier(p, "A").innerText(), /600\.00/);
  assert.match(await supplier(p, "B").innerText(), /620\.00/);
  assert.match(await p.locator(".items p").last().innerText(), /400\.00.*200\.00/);
});

test("3.3 · precio comercial, comparación a 20 ventas y avisos", async t => {
  const p = await open(t, 5);
  await field(p, "priceMode").selectOption("commercial");
  await field(p, "commercial").fill("200");
  await ready(p);
  for (const [id, profit] of [["A", "800.00"], ["B", "738.77"]]) {
    await step(p, 4);
    await supplier(p, id).click();
    await ready(p);
    await step(p, 6);
    assert.match(await p.locator("aside h2").innerText(), /200\.00/);
    assert.match(await p.locator("article").innerText(), /4,000\.00/);
    assert.ok((await p.locator("article").innerText()).includes(profit));
  }
  assert.match(await p.locator("aside").innerText(), /203\.83[\s\S]+-1\.53 pp[\s\S]+No alcanzas/);
  await supplier(p, "A").click();
  await ready(p);
  assert.match(await p.locator("article").innerText(), /800\.00/);
  await supplier(p, "B").click();
  await ready(p);
  assert.match(await p.locator("article").innerText(), /738\.77/);
  await step(p, 5);
  await field(p, "commercial").fill("100");
  await ready(p);
  assert.match(await p.locator("aside").innerText(), /no cubre[\s\S]+pérdida/);
  await p.locator(".expenses summary").click();
  await field(p, "gas").fill("15");
  await ready(p);
  assert.match(await p.locator("aside h2").innerText(), /627\.25/);
});

test("3.3 · proyección, capacidad mensual y escenario independiente", async t => {
  const p = await open(t, 7);
  await field(p, "scenarioPrice").fill("220");
  await field(p, "scenarioSales").fill("25");
  await field(p, "discount").fill("10");
  await ready(p);
  assert.match(await p.locator("article").innerText(), /800\.00[\s\S]+1,000\.00/);
  assert.match(await p.locator("aside").innerText(), /198\.00[\s\S]+4,950\.00[\s\S]+2 lotes más/);
  await button(p, "Restablecer").click();
  await ready(p);
  assert.equal(await field(p, "scenarioSales").inputValue(), "");
  assert.equal(await field(p, "scenarioPrice").inputValue(), "");
  assert.match(await p.locator("article").innerText(), /800\.00[\s\S]+800\.00/);
  await step(p, 3);
  await field(p, "sales").fill("21");
  await ready(p);
  assert.match(await p.locator("aside").innerText(), /20 piezas[\s\S]+1 lote más/);
});

test("3.3 · ocho vistas a 1366 y 360 px con una plantilla de artesanías", async t => {
  const p = await open(t, 2);
  await field(p, "category").selectOption("artesanias");
  await calculated(p);
  await step(p, 1);
  for (const width of [1366, 360]) {
    await p.setViewportSize({ width, height: 820 });
    for (let i = 1; i <= 8; i++) {
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      assert.doesNotMatch(await p.locator("body").innerText(), /cheesecake|brownie/i);
      if (i === 1) await button(p, "Crear mi emprendimiento").click();
      else await p.locator(".foot button").last().click();
    }
  }
});
