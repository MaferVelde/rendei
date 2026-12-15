import type { Form, Line, Order, Result, Simulation } from "../types";
import { materialIds, suppliers } from "../templates";

const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
const configuredTimeout = Number(import.meta.env.VITE_API_TIMEOUT_MS);
const timeoutMs = Number.isInteger(configuredTimeout) && configuredTimeout > 0
  && configuredTimeout <= 120_000 ? configuredTimeout : 10_000;

export class CalculationError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const money = (v: unknown) => text(v) && /^-?\d+\.\d{2}$/.test(v) && Number.isFinite(Number(v));
const amount = (v: unknown) => v === null || money(v);
const quantity = (v: unknown) => text(v) && /^\d+(\.\d+)?$/.test(v) && Number.isFinite(Number(v));
const strings = (v: unknown) => Array.isArray(v) && v.every(text);

function isLine(v: unknown): v is Line {
  if (!record(v) || !record(v.material)) return false;
  const { material: m, offer: o } = v;
  return text(m.id) && text(m.name) && quantity(m.usage) && text(m.unit)
    && typeof m.packaging === "boolean" && amount(v.consumed)
    && text(v.unit) && quantity(v.usage_per_piece) && amount(v.cost_per_piece)
    && (v.remaining_quantity === null || quantity(v.remaining_quantity)) && amount(v.remaining_value)
    && (v.capacity === null || count(v.capacity)) && (v.packages === null || count(v.packages))
    && amount(v.applied_price) && text(v.price_source)
    && ["personalizado", "estimado", "pendiente"].includes(v.price_source)
    && (o === null || (record(o) && text(o.unit) && quantity(o.quantity)
      && amount(o.reference_price)));
}

function isOrder(v: unknown): v is Order {
  return record(v) && text(v.supplier_id) && (v.capacity === null || count(v.capacity))
    && amount(v.total) && amount(v.shipping) && amount(v.consumed)
    && amount(v.inventory_value) && amount(v.shortfall) && amount(v.cash_remaining)
    && strings(v.limiting_ids) && strings(v.issues)
    && Array.isArray(v.lines) && v.lines.length > 0 && v.lines.every(isLine)
    && new Set(v.lines.map(line => line.material.id)).size === v.lines.length;
}

function isResult(v: unknown, supplier: string): v is Result {
  if (!record(v) || v.supplier_id !== supplier || !record(v.comparison)) return false;
  const { orders } = v.comparison;
  if (!strings(v.comparison.cheapest_ids) || !amount(v.comparison.max_savings)
      || !Array.isArray(orders) || !orders.every(isOrder)
      || !orders.some(o => o.supplier_id === supplier)
      || new Set(orders.map(o => o.supplier_id)).size !== orders.length) return false;

  const { production: p, monthly: m } = v;
  if (p === null || m === null) return p === null && m === null;
  return record(p) && count(p.planned_monthly_units) && money(p.variable_per_batch)
    && (p.additional_batches === undefined || count(p.additional_batches))
    && money(p.variable_per_piece) && amount(p.full_cost_per_piece)
    && money(p.labor) && money(p.other_variable_costs)
    && record(m) && amount(m.sale_price) && money(m.profit)
    && amount(m.suggested_price) && amount(m.profit_per_piece)
    && (m.margin_gap === undefined || amount(m.margin_gap))
    && (m.warnings === undefined || strings(m.warnings))
    && (m.break_even_units === null || count(m.break_even_units))
    && money(m.revenue) && money(m.monthly_cost)
    && amount(m.actual_margin) && count(m.units_sold);
}

function isSimulation(v: unknown, supplier: string): v is Simulation {
  if (!record(v) || !isResult(v.original, supplier) || !isResult(v.scenario, supplier))
    return false;
  const targets = [v.required_units, v.required_batches, v.required_units_full_batches];
  return amount(v.profit_change) && (targets.every(count) || targets.every(t => t === null));
}

async function readResponse(response: Response, form: Form): Promise<Simulation> {
  if (!response.ok) {
    if (response.status === 422) {
      // El servidor puede devolver texto de un intermediario. Solo usamos claves conocidas.
      const body: unknown = await response.json().catch(() => null);
      const field = record(body) && text(body.field) && Object.hasOwn(form, body.field)
        ? body.field : undefined;
      throw new CalculationError("Revisa los datos del formulario antes de calcular.", field);
    }
    if (response.status === 400)
      throw new CalculationError("La solicitud no es válida. Revisa los datos e inténtalo de nuevo.");
    if (response.status === 429)
      throw new CalculationError("Hay demasiadas solicitudes. Espera un momento y vuelve a intentar.");
    throw new CalculationError("El servicio de cálculo no está disponible. Vuelve a intentar.");
  }

  const raw = await response.text();
  if (!raw.trim()) throw new CalculationError("El servicio devolvió una respuesta vacía.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new CalculationError("La respuesta del servicio no es un JSON válido.");
  }
  if (!record(body) || body.version !== 1 || body.kind !== "simulation")
    throw new CalculationError("El formato o la versión de la respuesta es incompatible.");
  if (!isSimulation(body.data, form.supplier))
    throw new CalculationError("La respuesta contiene datos incompletos o inválidos.");
  const ids = materialIds(form);
  for (const result of [body.data.original, body.data.scenario]) {
    const orders = result.comparison.orders;
    if (orders.length !== suppliers.length || orders.some(order =>
      !suppliers.includes(order.supplier_id) || order.lines.length !== ids.length ||
      order.lines.some(line => !ids.includes(line.material.id))))
      throw new CalculationError("La cotización no corresponde a los materiales del proyecto.");
  }
  return body.data;
}

export function financialInputs(form: Form) {
  // Estos textos son locales y no intervienen en los cálculos.
  const { business, city, description, ...inputs } = form;
  return inputs;
}

export async function requestSimulation(form: Form, signal: AbortSignal): Promise<Simulation> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const inputs = financialInputs(form);
  try {
    const response = await fetch(baseUrl + "/api/simular", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...inputs, materials: materialIds(form) }),
      signal: AbortSignal.any([signal, timeout]),
    });
    return await readResponse(response, form);
  } catch (error) {
    if (timeout.aborted)
      throw new CalculationError("Se agotó el tiempo de espera. Vuelve a intentar.");
    if (error instanceof CalculationError) throw error;
    throw new CalculationError("No se pudo conectar al servicio de cálculo. Comprueba la conexión.");
  }
}
