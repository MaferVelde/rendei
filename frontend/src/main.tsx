import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Moon,
  Sun,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  ChartNoAxesCombined,
  CakeSlice,
  Check,
  Lightbulb,
  Package,
  Coins,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";

type Line = {
  material: {
    id: string;
    name: string;
    usage: string;
    unit: string;
    packaging: boolean;
  };
  offer: { unit: string; quantity: string; reference_price: string };
  usage_per_piece: string;
  consumed: string;
  capacity: number;
};
type Order = {
  capacity: number;
  supplier_id: string;
  total: string;
  shipping: string;
  consumed: string;
  inventory_value: string;
  shortfall: string;
  cash_remaining: string;
  lines: Line[];
  limiting_ids: string[];
};
type Result = {
  comparison: { orders: Order[] };
  supplier_id: string;
  production: {
    planned_monthly_units: number;
    variable_per_batch: string;
    variable_per_piece: string;
    full_cost_per_piece: string;
    labor: string;
    other_variable_costs: string;
  };
  monthly: {
    sale_price: string;
    profit: string;
    break_even_units: number | null;
    revenue: string;
    monthly_cost: string;
    actual_margin: string | null;
    units_sold: number;
  };
};
type Simulation = {
  original: Result;
  scenario: Result;
  profit_change: string;
  required_units: number | null;
  required_units_full_batches: number | null;
  required_batches: number | null;
};
type Form = Record<string, string>;
const initial: Form = {
  supplier: "A",
  price_A_base: "240",
  size: "10",
  pieces: "4",
  batches: "5",
  budget: "800",
  margin: "20",
  discount: "0",
  hours: "2",
  wage: "80",
  fixed: "200",
  energy: "40",
};
const names = [
  "Inicio",
  "Tu idea",
  "Producto",
  "Materiales",
  "Producción",
  "Resultados",
  "Simulador",
  "Consejos",
];
const titles = [
  "",
  "Cuéntanos qué quieres preparar",
  "Elige tu presentación",
  "¿Qué necesitas comprar?",
  "¿Cuánto cuesta producir un lote?",
  "¿Cuánto ganas por cheesecake?",
  "¿Conviene dar un descuento?",
  "Antes de aceptar el pedido",
];
const next = [
  "",
  "Definir producto",
  "Revisar materiales",
  "Calcular producción",
  "Ver rentabilidad",
  "Simular descuento",
  "Ver recomendaciones",
  "Volver al inicio",
];
const cash = (s: string) =>
  Number(s).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  });
function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 60 44" width="50" aria-hidden>
        <path
          fill="var(--bright)"
          d="M0 44V33L9 27V44ZM11 44V26L20 20V44ZM22 44V19L31 13V44ZM19 0H41C61 0 61 29 41 29H33V19H41C48 19 48 10 41 10H19Z"
        />
        <path fill="var(--tail)" d="M33 29H46L60 44H46Z" />
      </svg>
      Rendei
    </span>
  );
}
function App() {
  const [page, setPage] = useState(0),
    [dark, setDark] = useState(localStorage.theme === "dark");
  const [form, setForm] = useState(initial),
    [result, setResult] = useState<Simulation>(),
    [err, error] = useState(""),
    [busy, setBusy] = useState(true);
  const [idea, setIdea] = useState(
    "Cheesecake con base de brownie, crema batida, fresas y chocolate.",
  );
  const [confirmed, confirm] = useState(true);
  function change(p: Form) {
    setBusy(true);
    error("");
    setForm((f) => ({ ...f, ...p }));
  }
  useEffect(() => {
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const response = await fetch("/api/simular", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok) throw Error(payload.error);
        if (!controller.signal.aborted) setResult(payload.data);
      } catch (e) {
        if (!controller.signal.aborted)
          error(
            e instanceof Error &&
              !(e instanceof SyntaxError || e instanceof TypeError)
              ? e.message
              : "No se pudo conectar al motor local. Revisa local.py.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 160);
    return () => {
      controller.abort();
      clearTimeout(t);
    };
  }, [form]);
  function go(i: number) {
    setPage(i);
    window.scrollTo(0, 0);
    setTimeout(
      () => document.querySelector("h1")?.focus({ preventScroll: true }),
      0,
    );
  }
  function field(key: string, label: string, def = "", unit = "") {
    return (
      <label>
        <span>{label}</span>
        <div className="input">
          <input
            aria-label={label}
            type="number"
            min="0"
            step="any"
            placeholder="—"
            value={form[key] ?? def}
            onChange={(e) => {
              const val = e.target.value;
              if (key === "size" || key === "pieces") confirm(false);
              change(
                key.startsWith("pack_")
                  ? { [key]: val, ["price_" + key.slice(5)]: "" }
                  : { [key]: val },
              );
            }}
          />
          {unit}
        </div>
      </label>
    );
  }
  const base = result?.original,
    monthly = base?.monthly,
    production = base?.production;
  const order = base?.comparison.orders.find(
    (o) => o.supplier_id === base.supplier_id,
  );
  const sim = result?.scenario.monthly,
    ready = !err && !busy && result && confirmed;
  const photo = (
    <div
      className="photo"
      role="img"
      aria-label="Cheesecake con base de brownie, fresas y chocolate"
    />
  );
  const value = (label: string, v: string) => (
    <div className="row">
      <span>{label}</span>
      <b>{v}</b>
    </div>
  );
  const invalid =
    err || (!confirmed ? "Confirma el rendimiento en Producto." : "");
  return (
    <div className={dark ? "app dark" : "app"}>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => go(0)}>
            <Logo />
          </button>
          <span className="demo">Datos simulados · MXN</span>
          <button
            className="light"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              setDark(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}Modo {dark ? "claro" : "oscuro"}
          </button>
        </div>
      </header>
      <main className="wrap">
        <nav aria-label="Etapas">
          {names.map((n, i) => (
            <button
              key={n}
              aria-current={i === page ? "step" : undefined}
              onClick={() => go(i)}
            >
              <small>0{i + 1}</small>
              {n}
            </button>
          ))}
        </nav>
        <div className="mobile">
          Paso {page + 1} de 8 · {names[page]}
        </div>
        {page > 0 && <h1 tabIndex={-1}>{titles[page]}</h1>}
        {page > 0 && err && (
          <button
            className="light"
            onClick={() => {
              setForm({ ...initial });
              setBusy(true);
              confirm(true);
              go(2);
            }}
          >
            Recuperar ejemplo original
          </button>
        )}
        {page > 0 && (
          <p role="status">
            {invalid ||
              (busy
                ? "Actualizando…"
                : "Repostería   /   Los Mochis, Sinaloa   /   MXN de prueba")}
          </p>
        )}
        {page === 0 && (
          <div className="hero">
            <div>
              <strong className="eyebrow">
                Rendimiento y decisiones inteligentes
              </strong>
              <h1 tabIndex={-1}>
                Haz que tus
                <br />
                <em>ideas rindan.</em>
              </h1>
              <p>
                Calcula cuánto necesitas para empezar, qué precio cobrar y
                cuánto te queda después de pagar tu trabajo.
              </p>
              <div className="actions">
                <button onClick={() => go(1)}>
                  Ajustar mi receta <ArrowRight />
                </button>
                <button
                  className="light"
                  onClick={() => {
                    setForm({ ...initial });
                    setBusy(true);
                    confirm(true);
                    setIdea(
                      "Cheesecake con base de brownie, crema batida, fresas y chocolate.",
                    );
                    go(2);
                  }}
                >
                  Probar el ejemplo
                </button>
              </div>
            </div>
            <article>
              {photo}
              <strong className="eyebrow">
                <CakeSlice /> Repostería · Los Mochis
              </strong>
              <h2>Cheesecake con base de brownie</h2>
            </article>
          </div>
        )}
        {page === 1 && (
          <div className="grid">
            <article>
              <label>
                Notas de tu receta
                <textarea
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                />
              </label>
              <p>
                Solo para tu referencia. Las notas no cambian los ingredientes.
              </p>
              {field("budget", "Presupuesto para compras", "", "MXN")}
            </article>
            <aside>
              <Coins />
              <h2>Tu primera compra</h2>
              <p>
                En esta prueba partes de una receta de repostería. Ya cuentas
                con horno y batidora.
              </p>
              <p>Luego sumarás tus horas, la energía y los gastos fijos.</p>
            </aside>
          </div>
        )}
        {page === 2 && (
          <div className="grid">
            <article>
              {photo}
              <h2>Cheesecake con base de brownie</h2>
              <div className="fields">
                {field("size", "Diámetro", "", "cm")}
                {field("pieces", "Piezas por lote")}
                {field("batches", "Lotes al mes")}
              </div>
              {!confirmed && (
                <button disabled={busy || !!err} onClick={() => confirm(true)}>
                  <Check />
                  Confirmar rendimiento
                </button>
              )}
            </article>
            <aside>
              <CakeSlice />
              <h2>
                {ready ? production?.planned_monthly_units : "—"} piezas al mes
              </h2>
              <p>
                Cambiar el diámetro no ajusta la receta automáticamente.
                Confirma cuántas piezas obtienes y revisa las cantidades.
              </p>
              <p>Suponemos que vendes todas las piezas que produces.</p>
            </aside>
          </div>
        )}
        {page === 3 && order && base && (
          <>
            <div className="offers">
              {base.comparison.orders.map((o) => (
                <button
                  key={o.supplier_id}
                  aria-pressed={form.supplier === o.supplier_id}
                  className={form.supplier === o.supplier_id ? "" : "light"}
                  onClick={() => change({ supplier: o.supplier_id })}
                >
                  Proveedor {o.supplier_id} {ready && cash(o.total)}{" "}
                  {form.supplier === o.supplier_id && <Check />}
                </button>
              ))}
              {field(
                "ship_" + order.supplier_id,
                "Envío de " + order.supplier_id,
                order.shipping,
                "MXN",
              )}
            </div>
            <article className="items">
              <p>
                Mi precio sustituye al estimado por paquete. Borra tu precio
                para recuperar la referencia. Un cambio de paquete borra el
                precio propio.
              </p>
              {order.lines.map((l) => {
                const m = l.material,
                  k = order.supplier_id + "_" + m.id;
                return (
                  <section key={m.id}>
                    <b>{m.name}</b>
                    {field(
                      "pack_" + k,
                      "Paquete",
                      l.offer.quantity,
                      l.offer.unit,
                    )}
                    {field(
                      "use_" + m.id,
                      m.packaging ? "Por pieza" : "Por lote",
                      m.usage,
                      m.unit,
                    )}
                    <div>
                      Estimado
                      <b>{ready ? cash(l.offer.reference_price) : "—"}</b>
                    </div>
                    {field("price_" + k, "Mi precio")}
                    <div>
                      Consumo<b>{ready ? cash(l.consumed) : "—"}</b>
                    </div>
                  </section>
                );
              })}
              {ready && (
                <>
                  <h3>Primer pedido de {cash(order.total)} con envío</h3>
                  <p>
                    Consumo {cash(order.consumed)} · Inventario{" "}
                    {cash(order.inventory_value)} ·{" "}
                    {+order.shortfall
                      ? "Faltan " + cash(order.shortfall)
                      : "Disponible " + cash(order.cash_remaining)}
                  </p>
                </>
              )}
            </article>
          </>
        )}
        {page === 4 && (
          <div className="grid">
            <article>
              <div className="fields">
                {field("hours", "Horas por lote")}
                {field("wage", "Pago por hora")}
                {field("energy", "Energía y frío por lote")}
                {field("fixed", "Fijos al mes")}
                {field("margin", "Margen deseado", "", "%")}
              </div>
              <p>Los costos fijos se reparten entre las piezas del mes.</p>
            </article>
            {ready && production && order && (
              <aside>
                <Package />
                <h2>{cash(production.variable_per_batch)} por lote</h2>
                {value("Insumos", cash(order.consumed))}
                {value("Trabajo", cash(production.labor))}
                {value("Energía", cash(production.other_variable_costs))}
              </aside>
            )}
          </div>
        )}
        {page === 5 && ready && production && monthly && (
          <div className="grid">
            <article>
              <h2>Tu mes en números</h2>
              {value("Costo por pieza", cash(production.full_cost_per_piece))}
              {value("Piezas vendidas", String(monthly.units_sold))}
              {value("Ingresos", cash(monthly.revenue))}
              {value("Costos", cash(monthly.monthly_cost))}
              {value("Ganancia antes de impuestos", cash(monthly.profit))}
            </article>
            <aside>
              <ChartNoAxesCombined />
              <p>Precio sugerido por pieza</p>
              <h2>{cash(monthly.sale_price)}</h2>
              <p>
                Margen{" "}
                {monthly.actual_margin === null
                  ? "sin definir"
                  : monthly.actual_margin + " %"}
              </p>
              <p>
                Equilibrio mensual ·{" "}
                {monthly.break_even_units ?? "Sin meta alcanzable"}{" "}
                {monthly.break_even_units !== null && "piezas"}
              </p>
            </aside>
          </div>
        )}
        {page === 6 && (
          <div className="grid">
            <article>
              <h2>Descuento del {form.discount} %</h2>
              <input
                aria-label="Descuento"
                type="range"
                min="0"
                max="50"
                value={form.discount}
                onChange={(e) => change({ discount: e.target.value })}
              />
              <button
                className="light"
                onClick={() => change({ discount: "0" })}
              >
                <RotateCcw />
                Restablecer
              </button>
              {ready &&
                monthly &&
                sim &&
                [monthly, sim].map((s, i) => (
                  <div key={i}>
                    {value(
                      i ? "Con descuento" : "Ganancia original",
                      cash(s.profit),
                    )}
                    <div className="track">
                      <div
                        style={{
                          width:
                            (Math.abs(+s.profit) /
                              Math.max(
                                1,
                                Math.abs(+monthly.profit),
                                Math.abs(+sim.profit),
                              )) *
                              100 +
                            "%",
                          background:
                            +s.profit < 0 ? "#D67552" : "var(--green)",
                        }}
                      />
                    </div>
                  </div>
                ))}
            </article>
            {ready && sim && monthly && (
              <aside>
                <p>Precio con descuento</p>
                <h2>{cash(sim.sale_price)}</h2>
                {value(
                  "Margen",
                  sim.actual_margin === null
                    ? "Sin definir"
                    : sim.actual_margin + " %",
                )}
                {value("Diferencia mensual", cash(result.profit_change))}
                <p>Con las mismas {monthly.units_sold} ventas al mes.</p>
              </aside>
            )}
          </div>
        )}
        {page === 7 && ready && monthly && order && (
          <div className="grid">
            <article>
              <strong className="eyebrow">
                <Lightbulb />
                Consejos por reglas de cálculo
              </strong>
              <h2>
                {+form.discount
                  ? "Descuento del " + form.discount + " %"
                  : "Sin descuento"}
              </h2>
              <p>
                {result.required_units === null
                  ? "El precio no cubre la contribución necesaria. Prueba un descuento menor."
                  : "Para alcanzar al menos " +
                    cash(monthly.profit) +
                    " al mes necesitas " +
                    result.required_units +
                    " ventas con producción ajustable, o " +
                    result.required_units_full_batches +
                    " piezas en " +
                    result.required_batches +
                    " lotes completos."}
              </p>
              {result.required_units_full_batches !== null &&
                result.required_units_full_batches > monthly.units_sold && (
                  <p>
                    Tu plan actual es de {monthly.units_sold} piezas. Confirma
                    que puedes producir más y que hay pedidos antes de ofrecer
                    el descuento.
                  </p>
                )}
              <button onClick={() => go(3)}>Revisar insumos</button>
            </article>
            <aside>
              <Package />
              <h2>Primer pedido</h2>
              <p>
                Alcanza para {order.capacity} piezas. El límite lo marca la
                cantidad disponible de cada insumo.
              </p>
              <p>
                {order.lines
                  .filter((l) => order.limiting_ids.includes(l.material.id))
                  .map((l) => l.material.name)
                  .join(", ")}
              </p>
            </aside>
          </div>
        )}
        {page > 0 && (
          <div className="foot">
            <button className="light" onClick={() => go(page - 1)}>
              <ArrowLeft />
              Volver
            </button>
            <button
              disabled={
                !ready && page !== 7 && !(page === 1 && !confirmed && !err)
              }
              onClick={() => go((page + 1) % 8)}
            >
              {next[page]}
              <ArrowRight />
            </button>
          </div>
        )}
        <footer>
          Rendei · Ejemplo con datos simulados · MXN · Importes antes de
          impuestos. Los totales conservan la precisión del cálculo antes de
          redondearse.
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
