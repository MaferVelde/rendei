import { useLayoutEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { ask, type Answer, type Material, type Operation, type Price, type Sensitivity } from "../api/ai";
import { useSession } from "../auth";
import { cash } from "../format";
import { materialIds, newMaterial } from "../templates";
import { fieldError, units } from "../validation";
import type { Form } from "../types";

type Props = { form: Form; page: number; ready: boolean; change: (patch: Form) => void };
const normalize = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
const labels = { principal: "Principal", consumible: "Consumible", empaque: "Empaque",
  herramienta: "Equipo reutilizable" };

function Suggestion({ item, form, add }: { item: Material; form: Form; add: Props["change"] }) {
  const [name, rename] = useState(item.name);
  const [unit, setUnit] = useState(item.unit);
  const [added, setAdded] = useState(false);
  const duplicate = materialIds(form).some(id => normalize(form["name_" + id]) === normalize(name));
  function include() {
    if (duplicate || !normalize(name) || item.type === "herramienta") return;
    const id = crypto.randomUUID();
    add({ ...newMaterial(id, name.trim(), unit, 0, item.type === "empaque"), ["use_" + id]: "" });
    setAdded(true);
  }
  return <li>
    <strong>{labels[item.type]} · {item.name}</strong>
    <p>{item.reason}</p>
    {item.type !== "herramienta" && (added ? <strong>Agregado. Completa su consumo y precio en la lista.</strong> :
      <div className="ai-edit">
        <label>Nombre<input className="input" value={name} maxLength={100} onChange={e => rename(e.target.value)} /></label>
        <label>Unidad<select className="input" value={unit} onChange={e => setUnit(e.target.value)}>
          {units.map(u => <option key={u}>{u}</option>)}</select></label>
        <button className="light" disabled={duplicate || !normalize(name)} onClick={include}>
          {duplicate ? "Ya existe" : "Agregar " + name}</button>
      </div>)}
  </li>;
}

function Estimate({ row, id, form, apply }: { row: Price; id: string; form: Form; apply: Props["change"] }) {
  const suffix = form.supplier + "_" + id;
  const key = "price_" + suffix;
  const [value, edit] = useState(row.price ?? "");
  const [done, finish] = useState("");
  const own = !!form[key] || row.origin === "confirmed";
  const name = form["name_" + id];
  return <li>
    <strong>{name} · {form["pack_" + suffix]} {form["packUnit_" + suffix]}</strong>
    {done ? <p>{done}</p> : own ? <p>Precio confirmado por ti. Se conserva.</p>
      : row.origin !== "simulated" || !row.range || row.price === null
        ? <p>Estimación pendiente. Introduce el precio manualmente.</p>
        : <>
          <p>Referencia simulada · {row.referenceName} · {row.source}<br />
            {cash(row.range.minimum)} a {cash(row.range.maximum)} MXN · Base {cash(row.price)}</p>
          <div className="ai-edit">
            <label>Precio para {name} (MXN)<input className="input" inputMode="decimal" maxLength={14}
              value={value} onChange={e => edit(e.target.value)} /></label>
            <button disabled={!value || !!fieldError(key, value)} onClick={() => {
              if (form[key]) return;
              apply({ [key]: value });
              finish("Aplicado como precio propio tras tu confirmación.");
            }}>Aceptar precio</button>
            <button className="light" onClick={() => finish("Referencia descartada.")}>Descartar</button>
          </div>
        </>}
  </li>;
}

const metricLabels: Record<string, string> = { profit: "Ganancia mensual", order: "Desembolso",
  scenarioProfit: "Ganancia simulada", capacity: "Capacidad", breakEven: "Piezas de equilibrio",
  limitingCount: "Insumos limitantes", variable: "Costo variable unitario" };

function CostChart({ data }: { data: Sensitivity }) {
  const scenarios = [
    ["Favorable · −" + data.percent + "%", data.favorable],
    ["Base · sin cambio", data.base],
    ["Adverso · +" + data.percent + "%", data.adverse],
  ] as const;
  const profits = scenarios.map(([, row]) => Number(row.profit));
  const low = Math.min(0, ...profits);
  const span = Math.max(0, ...profits) - low || 1;
  const zero = -low / span * 100;
  return <section className="cost-chart">
    <h3>Utilidad mensual si cambia el costo de compra</h3>
    <p>Supuesto en MXN sobre compras nuevas de insumos y empaques, incluidos tus precios propios.
      Se mantienen el valor del inventario, el envío, la mano de obra, la energía, los gastos fijos,
      el precio de venta y las ventas del plan original.</p>
    {scenarios.map(([label, row]) => {
      const profit = Number(row.profit);
      const width = Math.abs(profit) / span * 100;
      const sign = Number(row.difference) > 0 ? "+" : "";
      return <div className="cost-row" key={label}>
        <div className="row">
          <strong>{label}</strong>
          <strong className={profit < 0 ? "loss" : ""}>{profit < 0 && "Pérdida · "}{cash(row.profit)}</strong>
        </div>
        <div className="cost-track" aria-hidden>
          <span style={{ left: (profit < 0 ? zero - width : zero) + "%", width: width + "%",
            background: profit < 0 ? "var(--error)" : "var(--green)" }} />
          <i style={{ left: zero + "%" }} />
        </div>
        <small>Frente a la base · {sign}{cash(row.difference)} · {row.percentChange === null
          ? "Sin porcentaje con base cero" : sign + row.percentChange + "%"}</small>
      </div>;
    })}
    {Number(data.base.profit) < 0 && <p>El porcentaje se calcula sobre el valor absoluto de la pérdida base.</p>}
  </section>;
}

function Advice({ data }: { data: Extract<Answer, { operation: "consejo" }>["data"] }) {
  return <>
    <ul>{data.recommendations.map(({ metric, text }) => {
      const amount = data.metrics[metric];
      return <li key={metric + text}>
        <strong>{metricLabels[metric]} · {typeof amount === "string" ? cash(amount) : amount}</strong>
        <p>{text}</p>
      </li>;
    })}</ul>
    {data.sensitivity && <CostChart data={data.sensitivity} />}
    {data.ranges && <div>
      <h3>Utilidad mensual según referencias de proveedores</h3>
      <p>Optimista {cash(data.ranges.minimum)} · Base {cash(data.ranges.base)} ·
        Conservador {cash(data.ranges.maximum)}</p>
      <p>Supuestos simulados a precio de venta y volumen constantes. Se conservan los precios propios.</p>
    </div>}
    <p>La proyección no garantiza ventas ni ganancias.</p>
  </>;
}

function provenance(answer: Answer) {
  if (answer.source === "bedrock") {
    if (answer.operation === "precios") return "Precios del catálogo · Equivalencias revisadas por IA";
    return answer.operation === "consejo" ? "Consejo priorizado por IA" : "Selección de IA";
  }
  if (answer.operation === "precios") {
    if (answer.reason === "catalog") return "Referencias del catálogo · Sin consumo de cuota de IA";
    if (answer.reason === "no_candidates") return "Sin referencias aplicables · Sin consumo de cuota de IA";
  }
  const reason = answer.reason === "disabled" ? "IA desactivada" :
    answer.reason === "invalid_output" ? "Respuesta de IA descartada" : "IA temporalmente no disponible";
  return reason + " · Respaldo por reglas";
}

export function Assistants({ form, page, ready, change }: Props) {
  const { token, expire } = useSession();
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [compare, setCompare] = useState(false);
  const [variation, setVariation] = useState(10);
  const request = useRef<AbortController | null>(null);
  const applied = useRef(false);
  const ids = materialIds(form);
  const advice = page === 7;

  useLayoutEffect(() => {
    if (!applied.current) {
      request.current?.abort();
      request.current = null;
      setBusy(false);
      setAnswer(undefined);
      setError("");
    }
    applied.current = false;
  }, [form]);
  useLayoutEffect(() => () => {
    const pending = request.current;
    request.current = null;
    pending?.abort();
  }, []);

  async function consult(operation: Operation) {
    if (!token || !expire || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setAnswer(undefined);
    setError("");
    try {
      const result = await ask(operation, form, compare, variation, token, controller.signal, expire);
      if (request.current === controller && !controller.signal.aborted) setAnswer(result);
    } catch (e) {
      if (request.current === controller && !controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Servicio no disponible.");
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }

  if (import.meta.env.VITE_AI_ENABLED !== "true" || (page !== 3 && !advice)) return null;
  const apply = (patch: Form) => { applied.current = true; change(patch); };
  const visible = answer && (answer.operation === "consejo") === advice ? answer : undefined;
  return <div className="ai-panel" role="region" aria-label="Asistentes de Rendei">
    <strong className="eyebrow"><Sparkles aria-hidden />{advice ? "Asesor de rentabilidad" : "Ayuda con tus insumos"}</strong>
    {!token ? <p>Inicia sesión en Mis emprendimientos para consultar la IA. Puedes seguir calculando como invitado.</p> :
      <>
        <p>{advice ? "Revisa tu plan con métricas del motor financiero." :
          "Revisa cada sugerencia antes de aplicarla. Evita datos personales en el producto y su descripción."}
          {" "}Cada consulta de IA usa cuota.{!advice && " Las coincidencias exactas del catálogo se resuelven sin IA."}
          {" "}Las respuestas no se guardan en tu cuenta.</p>
        {advice ? <>
          <label className="ai-variation">Variación hipotética de costos
            <select className="input" value={variation} disabled={busy}
              onChange={e => { setVariation(Number(e.target.value)); setAnswer(undefined); }}>
              {[5, 10, 15, 20, 25, 30, 50].map(n => <option key={n} value={n}>±{n}%</option>)}
            </select>
          </label>
          <label className="ai-compare"><input type="checkbox" checked={compare} disabled={busy}
            onChange={e => { setCompare(e.target.checked); setAnswer(undefined); }} />
            Comparar también las referencias simuladas de proveedores</label>
          <button disabled={busy || !ready} onClick={() => consult("consejo")}>Consultar al asesor</button>
        </> : <div className="actions">
          <button disabled={busy || !form.product.trim()} onClick={() => consult("materiales")}>Sugerir materiales</button>
          <button className="light" disabled={busy || !ids.length} onClick={() => consult("precios")}>
            Estimar precios de {form.supplier}</button>
        </div>}
        {busy && <p role="status">Preparando sugerencias…</p>}
        {error && <p role="alert">{error}</p>}
        {visible && <div className="ai-response">
          <strong role="status">{provenance(visible)}</strong>
          {visible.operation === "materiales" && <>
            <p>{visible.data.summary}</p>
            {!visible.data.items.length && <p>Sin sugerencias adicionales. Agrega los insumos manualmente.</p>}
            {[false, true].map(equipment => {
              const items = visible.data.items.filter(item => (item.type === "herramienta") === equipment);
              return items.length > 0 && <section key={String(equipment)}>
                <h3>{equipment ? "Equipo reutilizable · fuera del costo por lote" : "Insumos por revisar"}</h3>
                <ul>{items.map(item => <Suggestion key={item.name} item={item} form={form} add={apply} />)}</ul>
              </section>;
            })}
            {visible.data.observations.map(note => <p key={note}>{note}</p>)}
          </>}
          {visible.operation === "precios" && <>
            <p>{visible.data.method} {visible.data.uncertainty}</p>
            <ul>{visible.data.items.map(row => ids[row.index] &&
              <Estimate key={row.index} row={row} id={ids[row.index]} form={form} apply={apply} />)}</ul>
          </>}
          {visible.operation === "consejo" && <>
            <Advice data={visible.data} />
            {compare && !visible.data.ranges && <p>Sin rangos comparables para todos los precios pendientes.</p>}
          </>}
        </div>}
      </>}
  </div>;
}
