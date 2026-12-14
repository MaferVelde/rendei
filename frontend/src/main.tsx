import { useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Plus,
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
import { Accounts } from "./auth";
import { Projects } from "./components/Projects";
import { Assistants } from "./components/Assistants";
import { NumberField } from "./components/NumberField";
import { cash, lots, pieces, sales } from "./format";
import { useSimulation } from "./hooks/useSimulation";
import { fieldPage, zeroSales } from "./validation";
import { categories, newMaterial, suppliers, type Category } from "./templates";
import { TextField } from "./components/TextField";
import example from "../../data/examples/cheesecake_brownie.json";
import type { Result } from "./types";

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
  "Cuéntanos sobre tu emprendimiento",
  "Elige tu presentación",
  "¿Qué necesitas comprar?",
  "¿Cuánto cuesta producir un lote?",
  "¿Cuánto ganas por pieza?",
  "¿Qué cambia si ajustas tus ventas?",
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
function Warnings({ data, capacityOnly = false }: { data: Result; capacityOnly?: boolean }) {
  const extra = data.production?.additional_batches;
  const warnings = data.monthly?.warnings ?? [];
  return (
    <>
      {!!extra && <p>Las ventas superan la capacidad del mes. Necesitas {lots(extra)} más.</p>}
      {!capacityOnly && warnings.includes("below_variable") && <p>El precio no cubre el costo variable por pieza.</p>}
      {!capacityOnly && warnings.includes("loss") && <p>Hay una pérdida mensual a este volumen.</p>}
      {!capacityOnly && warnings.includes("below_target") && <p>No alcanzas el margen objetivo.</p>}
    </>
  );
}

function App() {
  const [destination, navigate] = useState<{ page: number; field?: string }>({ page: 0 });
  const page = destination.page;
  const [dark, setDark] = useState(localStorage.theme === "dark");
  const [confirmed, confirm] = useState(true);
  const { form, ids, dirty, change, remove, retry, reset, load, result, busy, error, errors, switching } =
    useSimulation();
  const category = form.category as Category;
  const firstError = Object.keys(errors)[0];
  const ready = confirmed && !!result;
  const comparison = ready ? result.original.comparison : undefined;
  const orders = comparison?.orders ?? [];
  const order = orders.find(o => o.supplier_id === form.supplier);
  const monthly = result?.original.monthly;
  const sim = result?.scenario.monthly;
  const production = result?.original.production;
  const incomplete = ready && (!monthly || !production || !sim);
  const noSales = zeroSales(form);
  const empty = ids.length === 0;

  function selectTemplate(next: Category) {
    if (dirty && !window.confirm("Cambiar de plantilla reemplazará los materiales, precios y ajustes de este proyecto. ¿Continuar?")) return;
    reset(next);
    confirm(true);
  }

  function addMaterial() {
    const id = crypto.randomUUID();
    change(newMaterial(id));
    go(3, "name_" + id);
  }

  function textField(key: string, label: string) {
    return <TextField name={key} label={label} error={errors[key]} value={form[key]}
      onChange={v => {
        if (key === "variant") confirm(false);
        change({ [key]: v });
      }} />;
  }

  function go(i: number, field?: string) {
    navigate({ page: i, field });
  }

  // Mover el foco al montar el destino, antes de que se pueda editar el nuevo paso.
  useLayoutEffect(() => {
    const input = destination.field && document.getElementById("field-" + destination.field);
    if (input) {
      const details = input.closest("details");
      if (details) details.open = true;
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: "center" });
    } else {
      window.scrollTo(0, 0);
      document.querySelector("h1")?.focus({ preventScroll: true });
    }
  }, [destination]);

  function showError() {
    const supplier = /^(?:pack|packUnit|price|ship)_([^_]+)/.exec(firstError)?.[1];
    if (supplier && supplier !== form.supplier) change({ supplier });
    go(fieldPage(firstError), firstError);
  }

  function restoreExample() {
    if (category !== "reposteria" && dirty && !window.confirm("Se reemplazará tu proyecto por el ejemplo original. ¿Continuar?")) return;
    reset();
    confirm(true);
    go(2);
  }

  function field(key: string, label: string, placeholder = "", unit = "") {
    return (
      <NumberField
        name={key}
        label={label}
        unit={unit}
        value={form[key]}
        placeholder={placeholder || "—"}
        error={errors[key]}
        disabled={key.startsWith("ship_") && switching}
        onChange={value => {
          if (key === "size" || key === "weight" || key === "pieces") confirm(false);
          change({ [key]: value });
        }}
      />
    );
  }

  const photo = category === "reposteria" && form.product === example.product.name && (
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
    (empty && "Agrega materiales para comenzar a calcular.") ||
    (incomplete && "Cálculo pendiente. Revisa los insumos, sus precios y el envío.") ||
    [categories[category].label, form.product, form.city, "MXN · Referencias simuladas"].filter(Boolean).join(" / ");
  return (
    <div className={dark ? "app dark" : "app"}>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => go(0)}>
            <Logo />
          </button>
          <span className="demo">Referencias simuladas · MXN</span>
          <Projects form={form} complete={ready && !incomplete} dirty={dirty}
            restore={(saved, stage, verified) => {
              load(saved);
              confirm(verified);
              go(stage);
            }} />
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
        <Assistants page={page} form={form} ready={ready && !incomplete} change={change} />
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
                  Crear mi emprendimiento <ArrowRight />
                </button>
                <button className="light" onClick={restoreExample}>
                  Probar el ejemplo
                </button>
              </div>
            </div>
            <article>
              {photo}
              <strong className="eyebrow">
                {photo ? <CakeSlice /> : <Package />} {categories[category].label} {form.city && "· " + form.city}
              </strong>
              <h2>{form.product || "Tu producto"}</h2>
            </article>
          </div>
        )}
        {page === 1 && (
          <div className="grid">
            <article>
              <label>Categoría y plantilla
                <select className="input" id="field-category" value={form.category}
                  onChange={e => selectTemplate(e.target.value as Category)}>
                  {Object.entries(categories).map(([key, t]) =>
                    <option key={key} value={key}>{t.label}{key === "personalizado" ? " · Desde cero" : ""}</option>)}
                </select>
              </label>
              <div className="fields">
                {textField("business", "Emprendimiento (opcional)")}
                {textField("product", "Nombre del producto")}
                {textField("city", "Ciudad o región (opcional)")}
                {field("budget", "Presupuesto para compras", "", "MXN")}
              </div>
              <label>Descripción
                <textarea id="recipe-notes" maxLength={500} value={form.description}
                  onChange={e => change({ description: e.target.value })} />
              </label>
            </article>
            <aside>
              <Coins />
              <h2>{form.business.trim() || "Tu primera compra"}</h2>
              <p>{category === "personalizado"
                ? "Comienza sin materiales. En Materiales agrega lo que necesitas y el precio de cada proveedor."
                : "La plantilla incluye insumos y precios simulados. Puedes ajustar cada dato a tu negocio."}</p>
              <p>Elige Producto personalizado para comenzar desde cero. Luego sumarás tus horas y gastos.</p>
            </aside>
          </div>
        )}
        {page === 2 && (
          <div className="grid">
            <article>
              {photo}
              <h2>{form.product || "Tu producto"}</h2>
              <div className="fields">
                {category === "reposteria" ? field("size", "Diámetro", "", "cm")
                  : category === "artesanias" ? field("weight", "Peso", "", "g")
                  : textField("variant", category === "corte_y_confeccion" ? "Talla" : "Variante")}
                {field("pieces", "Piezas por lote")}
                {field("batches", "Lotes al mes")}
                {field("sales", "Ventas previstas al mes", "Toda la capacidad")}
              </div>
              {!confirmed && (
                <button disabled={!!errors.pieces || !!errors.size || !!errors.weight}
                  onClick={() => confirm(true)}>
                  <Check /> Confirmar rendimiento
                </button>
              )}
            </article>
            <aside>
              <Package />
              <h2>{ready && production ? pieces(production.planned_monthly_units) : "—"} al mes</h2>
              <p>El tamaño no cambia el rendimiento automáticamente. Confirma cuántas piezas obtienes y revisa los consumos.</p>
              <p>Si dejas las ventas vacías, se usará toda la capacidad prevista. La proyección ajusta la producción a las ventas y no garantiza demanda.</p>
              {ready && monthly && <p>Plan mensual · {sales(monthly.units_sold)}</p>}
              {ready && <Warnings data={result.original} capacityOnly />}
            </aside>
          </div>
        )}
        {page === 3 && (
          <>
            <div className="offers" aria-busy={switching}>
              {suppliers.map(id => {
                const quote = orders.find(o => o.supplier_id === id);
                return (
                  <button key={id} aria-pressed={form.supplier === id}
                    className={form.supplier === id ? "" : "light"}
                    onClick={() => change({ supplier: id })}>
                    Proveedor {id} {quote && (quote.issues.length || quote.total === null
                      ? "· Incompleto" : cash(quote.total))}
                    {form.supplier === id && <Check />}
                  </button>
                );
              })}
              {field("ship_" + form.supplier, "Envío de " + form.supplier, "", "MXN")}
            </div>
            <article className="items">
              {ready && comparison && <strong>
                {!comparison.cheapest_ids.length ? "Comparación pendiente hasta completar las cotizaciones."
                  : comparison.cheapest_ids.length > 1 ? "Mismo desembolso inicial."
                  : "Menor desembolso inicial · Proveedor " + comparison.cheapest_ids[0] +
                    " · Ahorro " + cash(comparison.max_savings)}
              </strong>}
              <p>Mi precio sustituye la referencia simulada del paquete. Bórralo para volver a la referencia.
                Cambiar la presentación borra su precio propio. Elige primero la unidad de consumo y después la de compra.</p>
              {ids.length === 0 && <p>Agrega el primer material para calcular tu compra.</p>}
              {ids.map((id, i) => (
                <MaterialRow key={id} id={id} index={i + 1}
                  line={order?.lines.find(l => l.material.id === id)}
                  limiting={!!order?.limiting_ids.includes(id)}
                  form={form} change={change} remove={() => remove(id)}
                  errors={errors} switching={switching} />
              ))}
              <button className="light add-material" onClick={addMaterial}>
                <Plus /> {category === "reposteria" ? "Agregar ingrediente" : "Agregar material"}
              </button>
              {order && (
                <>
                  <h3>{order.total === null ? "Cotización incompleta" : "Primer pedido de " + cash(order.total) + " con envío"}</h3>
                  <p>
                    Consumo {cash(order.consumed)} · Inventario {cash(order.inventory_value)} ·{" "}
                    {order.shortfall !== null && Number(order.shortfall) > 0
                      ? "Faltan " + cash(order.shortfall) : "Disponible " + cash(order.cash_remaining)}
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
                {field("wage", "Pago por hora", "", "MXN")}
              </div>
              <details className="expenses">
                <summary>Gastos operativos por lote y fijos mensuales</summary>
                <p>Separa la refrigeración solo si la excluiste de electricidad. El transporte del lote excluye el envío de los proveedores.</p>
                <h3>Por lote · MXN</h3>
                <div className="fields">
                  {field("energy", "Electricidad")}
                  {field("gas", "Gas")}
                  {field("water", "Agua")}
                  {field("refrigeration", "Refrigeración")}
                  {field("transport", "Transporte")}
                  {field("other", "Otros variables")}
                </div>
                {field("fixed", "Gastos fijos al mes", "", "MXN")}
              </details>
              <div className="fields">
                <label>Modalidad de precio
                  <select className="input" id="field-priceMode" value={form.priceMode}
                    onChange={e => change({ priceMode: e.target.value })}>
                    <option value="suggested">Sugerido por margen</option>
                    <option value="commercial">Precio comercial</option>
                  </select>
                </label>
                {field("margin", "Margen deseado", "", "%")}
                {form.priceMode === "commercial" && field("commercial", "Precio comercial por pieza", "", "MXN")}
              </div>
              <p>El precio comercial se mantiene al cambiar de proveedor. Los gastos fijos se reparten entre las ventas previstas.</p>
            </article>
            {ready && production && order && (
              <aside>
                <Package />
                <h2>{cash(production.variable_per_batch)} por lote</h2>
                {value("Insumos", cash(order.consumed))}
                {value("Trabajo", cash(production.labor))}
                {value("Otros variables", cash(production.other_variable_costs))}
                {value("Variable por pieza", cash(production.variable_per_piece))}
                <Warnings data={result.original} />
              </aside>
            )}
          </div>
        )}
        {page === 5 && ready && production && monthly && (
          <div className="grid">
            <article>
              <h2>Tu mes en números</h2>
              {form.priceMode === "commercial" && (
                <div className="actions" aria-label="Comparar al mismo precio comercial" role="group">
                  {orders.map(o => (
                    <button key={o.supplier_id} disabled={!!o.issues.length}
                      aria-pressed={o.supplier_id === form.supplier}
                      className={o.supplier_id === form.supplier ? "" : "light"}
                      onClick={() => change({ supplier: o.supplier_id })}>
                      Proveedor {o.supplier_id}{o.issues.length ? " · Incompleto" : ""}
                    </button>
                  ))}
                </div>
              )}
              {value("Costo por pieza", noSales ? "Sin definir" : cash(production.full_cost_per_piece))}
              {value("Ganancia por pieza", monthly.profit_per_piece === null ? "Sin definir" : cash(monthly.profit_per_piece))}
              {value("Capacidad del mes", pieces(production.planned_monthly_units))}
              {value("Piezas vendidas", String(monthly.units_sold))}
              {value("Ingresos", cash(monthly.revenue))}
              {value("Costos", cash(monthly.monthly_cost))}
              {value("Ganancia antes de impuestos", cash(monthly.profit))}
            </article>
            <aside>
              <ChartNoAxesCombined />
              <p>Precio aplicado por pieza · Proveedor {form.supplier}</p>
              <h2>{monthly.sale_price === null ? "Sin definir" : cash(monthly.sale_price)}</h2>
              {value("Precio sugerido", monthly.suggested_price === null ? "Sin definir" : cash(monthly.suggested_price))}
              {value("Diferencia frente al objetivo (" + form.margin + " %)", monthly.margin_gap == null ? "Sin definir" : monthly.margin_gap + " pp")}
              <Warnings data={result.original} />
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
              <div className="fields">
                {field("scenarioPrice", "Precio simulado por pieza", "Precio aplicado", "MXN")}
                {field("scenarioSales", "Ventas simuladas al mes", "Ventas previstas")}
              </div>
              <p>Deja los campos vacíos para conservar el plan original. El descuento se aplica al precio elegido.</p>
              <h2>Descuento del {form.discount} %</h2>
              <input
                id="field-discount"
                aria-label="Descuento"
                disabled={noSales || incomplete || empty}
                type="range"
                min="0"
                max="50"
                value={form.discount}
                onChange={(e) => change({ discount: e.target.value })}
              />
              <button
                className="light"
                onClick={() => change({ discount: "0", scenarioPrice: "", scenarioSales: "" })}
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
                      i ? "Ganancia simulada" : "Ganancia original",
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
            {ready && sim && monthly && production && (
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
                {value("Ventas simuladas", sales(sim.units_sold))}
                {value("Ingresos", cash(sim.revenue))}
                {value("Costo mensual", cash(sim.monthly_cost))}
                {value("Capacidad del mes", pieces(production.planned_monthly_units))}
                <Warnings data={result.scenario} />
                <p>Se supone producción ajustada a las ventas. La proyección no garantiza demanda.</p>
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
                {sim?.units_sold === 0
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
                production && result.required_units_full_batches > production.planned_monthly_units && (
                  <p>
                    Tu capacidad prevista es de {pieces(production.planned_monthly_units)}. Confirma
                    que puedes producir más y que hay pedidos antes de ofrecer
                    el descuento.
                  </p>
                )}
              <Warnings data={result.scenario} />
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
                page === 1 ? Object.keys(errors).some(key => fieldPage(key) === 1)
                  : page === 2 ? !confirmed || Object.keys(errors).some(key => fieldPage(key) <= 2)
                  : (!ready || incomplete) && page !== 7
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
          Rendei · Precios simulados o propios · MXN · Importes antes de
          impuestos. Los totales conservan la precisión del cálculo antes de
          redondearse.
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Accounts><App /></Accounts>);
