import { useLayoutEffect, useState } from "react";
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

import { MaterialRow } from "./components/MaterialRow";
import { NumberField } from "./components/NumberField";
import { cash, lots, pieces, sales } from "./format";
import { useSimulation } from "./hooks/useSimulation";
import { fieldPage } from "./validation";

const initialIdea = "Cheesecake con base de brownie, crema batida, fresas y chocolate.";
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
  const [destination, navigate] = useState<{ page: number; field?: string }>({ page: 0 });
  const page = destination.page;
  const [dark, setDark] = useState(localStorage.theme === "dark");
  const [idea, setIdea] = useState(initialIdea);
  const [confirmed, confirm] = useState(true);
  const { form, orders, change, retry, reset, result, busy, error, errors, switching } =
    useSimulation();
  const firstError = Object.keys(errors)[0];
  const order = orders.find(o => o.supplier_id === form.supplier);
  const monthly = result?.original.monthly;
  const sim = result?.scenario.monthly;
  const production = result?.original.production;
  const ready = confirmed && !!result;
  const incomplete = ready && (!monthly || !production || !sim);
  const noSales = monthly?.units_sold === 0;

  function go(i: number, field?: string) {
    navigate({ page: i, field });
  }

  // Mover el foco al montar el destino, antes de que se pueda editar el nuevo paso.
  useLayoutEffect(() => {
    const input = destination.field && document.getElementById("field-" + destination.field);
    if (input) {
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: "center" });
    } else {
      window.scrollTo(0, 0);
      document.querySelector("h1")?.focus({ preventScroll: true });
    }
  }, [destination]);

  function showError() {
    const supplier = /^(?:pack|price|ship)_([^_]+)/.exec(firstError)?.[1];
    if (supplier && supplier !== form.supplier) change({ supplier });
    go(fieldPage(firstError), firstError);
  }

  function restoreExample() {
    reset();
    confirm(true);
    setIdea(initialIdea);
    go(2);
  }

  function field(key: string, label: string, def = "", unit = "") {
    return (
      <NumberField
        name={key}
        label={label}
        unit={unit}
        value={form[key] ?? def}
        error={errors[key]}
        disabled={key.startsWith("ship_") && switching}
        onChange={value => {
          if (key === "size" || key === "pieces") confirm(false);
          change({ [key]: value });
        }}
      />
    );
  }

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
  const status = error || (firstError && "Revisa los campos señalados.") ||
    (busy && "Actualizando…") ||
    (!confirmed && "Confirma el rendimiento en Producto.") ||
    (incomplete && "Cálculo pendiente. Revisa los insumos, sus precios y el envío.") ||
    "Repostería   /   Los Mochis, Sinaloa   /   MXN de prueba";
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
        {page > 0 && (
          <>
            <p role="status" aria-atomic="true">{status}</p>
            {(error || firstError || incomplete) && (
              <div className="actions recovery">
                {firstError && <button onClick={showError}>Ir al primer error</button>}
                {error && <button onClick={retry}>Reintentar</button>}
                {incomplete && page !== 3 && (
                  <button onClick={() => go(3)}>Revisar materiales</button>
                )}
                <button className="light" onClick={restoreExample}>Restablecer ejemplo</button>
              </div>
            )}
          </>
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
                <button className="light" onClick={restoreExample}>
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
              <label htmlFor="recipe-notes">
                Notas de tu receta
                <textarea
                  id="recipe-notes"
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
                <button disabled={!result} onClick={() => confirm(true)}>
                  <Check />
                  Confirmar rendimiento
                </button>
              )}
            </article>
            <aside>
              <CakeSlice />
              <h2>
                {ready && production ? pieces(production.planned_monthly_units) : "—"} al mes
              </h2>
              <p>
                Cambiar el diámetro no ajusta la receta automáticamente.
                Confirma cuántas piezas obtienes y revisa las cantidades.
              </p>
              <p>Suponemos que vendes todas las piezas que produces.</p>
            </aside>
          </div>
        )}
        {page === 3 && order && (
          <>
            <div className="offers" aria-busy={switching}>
              {orders.map((o) => (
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
                "ship_" + form.supplier,
                "Envío de " + form.supplier,
                order.shipping ?? "",
                "MXN",
              )}
            </div>
            <article className="items">
              <p>
                Mi precio sustituye al estimado por paquete. Borra tu precio
                para recuperar la referencia. Un cambio de paquete borra el
                precio propio.
              </p>
              {order.lines.map(line => (
                <MaterialRow
                  key={form.supplier + "_" + line.material.id}
                  line={line}
                  form={form}
                  change={change}
                  errors={errors}
                  switching={switching}
                  ready={ready}
                />
              ))}
              {ready && (
                <>
                  <h3>Primer pedido de {cash(order.total)} con envío</h3>
                  <p>
                    Consumo {cash(order.consumed)} · Inventario{" "}
                    {cash(order.inventory_value)} ·{" "}
                    {order.shortfall !== null && Number(order.shortfall) > 0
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
              {value("Costo por pieza", noSales ? "Sin definir" : cash(production.full_cost_per_piece))}
              {value("Piezas vendidas", String(monthly.units_sold))}
              {value("Ingresos", cash(monthly.revenue))}
              {value("Costos", cash(monthly.monthly_cost))}
              {value("Ganancia antes de impuestos", cash(monthly.profit))}
            </article>
            <aside>
              <ChartNoAxesCombined />
              <p>Precio sugerido por pieza</p>
              <h2>{monthly.sale_price === null ? "Sin definir" : cash(monthly.sale_price)}</h2>
              <p>
                Margen{" "}
                {monthly.actual_margin === null
                  ? "sin definir"
                  : monthly.actual_margin + " %"}
              </p>
              <p>
                Equilibrio mensual ·{" "}
                {monthly.break_even_units === null ? "Sin meta alcanzable" : pieces(monthly.break_even_units)}
              </p>
            </aside>
          </div>
        )}
        {page === 6 && (
          <div className="grid">
            <article>
              <h2>Descuento del {form.discount} %</h2>
              <input
                id="field-discount"
                aria-label="Descuento"
                disabled={noSales || incomplete || Number(form.batches.replace(",", ".")) === 0}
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
              {noSales && <p>Para simular un descuento se necesitan ventas.</p>}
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
                <h2>{sim.sale_price === null ? "Sin definir" : cash(sim.sale_price)}</h2>
                {value(
                  "Margen",
                  sim.actual_margin === null
                    ? "Sin definir"
                    : sim.actual_margin + " %",
                )}
                {value("Diferencia mensual", cash(result.profit_change))}
                <p>Con {sales(monthly.units_sold)} al mes.</p>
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
                {noSales
                  ? "Sin ventas, los gastos fijos siguen a cargo del negocio."
                  : result.required_units === null ||
                      result.required_units_full_batches === null ||
                      result.required_batches === null
                    ? "El precio no cubre la contribución necesaria. Prueba un descuento menor."
                    : "Para alcanzar al menos " +
                      cash(monthly.profit) +
                      " al mes necesitas " +
                      sales(result.required_units) +
                      " con producción ajustable, o " +
                      pieces(result.required_units_full_batches) +
                      " en " + lots(result.required_batches) +
                      (result.required_batches === 1 ? " completo." : " completos.")}
              </p>
              {result.required_units_full_batches !== null &&
                result.required_units_full_batches > monthly.units_sold && (
                  <p>
                    Tu plan actual es de {pieces(monthly.units_sold)}. Confirma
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
                {order.capacity === null ? "Capacidad pendiente." : "Alcanza para " + pieces(order.capacity) + "."} El límite lo marca la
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
                (!ready || incomplete) && page !== 7 && !(page === 1 && !confirmed && result)
              }
              onClick={() => go((page + 1) % 8)}
            >
              {next[page]}
              <ArrowRight />
            </button>
          </div>
        )}
        {page > 0 && firstError && (
          <button className="light" onClick={showError}>Localizar campo inválido</button>
        )}
        {page > 0 && !error && !firstError && !incomplete && (
          <button className="reset-example" onClick={restoreExample}>Restablecer ejemplo</button>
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
