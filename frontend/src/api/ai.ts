import { financialInputs } from "./calculations";
import { materialIds } from "../templates";
import type { Form } from "../types";

export type Operation = "materiales" | "precios" | "consejo";
type Scenario = { profit: string; difference: string; percentChange: string | null };
export type Sensitivity = { percent: number; favorable: Scenario; base: Scenario; adverse: Scenario };
export type Material = { name: string; type: "principal" | "consumible" | "empaque" | "herramienta";
  unit: string; reason: string; requiresReview: true };
export type Price = { index: number; origin: "confirmed" | "simulated" | "pending";
  price: string | null; referenceName?: string; source?: string;
  range?: { minimum: string; base: string; maximum: string } };
export type Answer = { version: 1; source: "rules" | "bedrock"; reason?: string } & (
  { operation: "materiales"; data: { summary: string; items: Material[]; observations: string[] } }
  | { operation: "precios"; data: { items: Price[]; method: string; uncertainty: string } }
  | { operation: "consejo"; data: { metrics: Record<string, string | number | null>;
    recommendations: { metric: string; text: string }[]; sensitivity?: Sensitivity | null;
    ranges: { minimum: string; base: string; maximum: string } | null } }
);

const base = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
const timeout = Number(import.meta.env.VITE_AI_TIMEOUT_MS);
const messages: Record<number, string> = {
  400: "Revisa el tamaño de la solicitud.",
  401: "La sesión terminó. Vuelve a iniciar sesión.",
  403: "Tu cuenta no tiene permiso para usar los asistentes.",
  409: "Esta solicitud ya se procesó o está en curso.",
  422: "Revisa el producto, los nombres, las unidades y las cantidades antes de consultar.",
};

async function limitMessage(response: Response) {
  const body = await response.json().catch(() => null);
  if (body?.code === "ai_quota_exceeded")
    return "Se agotó una cuota de IA. Puedes seguir calculando sin el asistente.";
  const codes = [response.headers.get("x-amzn-errortype"), body?.__type, body?.code];
  if (codes.some(code => typeof code === "string" &&
    /^(TooManyRequestsException|ThrottlingException)$/.test(code.split(":")[0])))
    return "La API está limitando la frecuencia de solicitudes. Espera antes de volver a consultar.";
  return "Límite temporal de solicitudes. No se pudo confirmar si se agotó tu cuota.";
}

function validSensitivity(data: Sensitivity | null | undefined, requested: number) {
  if (data == null) return true;
  const decimal = (value: unknown) => typeof value === "string" && /^-?\d+\.\d{2}$/.test(value)
    && Number.isFinite(Number(value));
  return data.percent === requested && [data.base, data.adverse, data.favorable].every(row =>
    row && decimal(row.profit) && decimal(row.difference) &&
    (row.percentChange === null || decimal(row.percentChange)));
}

function inputs(operation: Operation, form: Form, compareRanges: boolean, costVariationPct: number) {
  const ids = materialIds(form);
  if (operation === "consejo") return { formData: financialInputs(form), compareRanges, costVariationPct };
  if (operation === "materiales") return {
    category: form.category, product: form.product, description: form.description,
    materials: ids.map(id => form["name_" + id]),
  };
  return { category: form.category, items: ids.map(id => {
    const suffix = form.supplier + "_" + id;
    return { name: form["name_" + id], quantity: form["pack_" + suffix],
      unit: form["packUnit_" + suffix], confirmed: !!form["price_" + suffix] };
  }) };
}

export async function ask(operation: Operation, form: Form, compareRanges: boolean, costVariationPct: number, token: string,
  signal: AbortSignal, expire: () => void): Promise<Answer> {
  if (base && base !== "https://3qdhst1j06.execute-api.us-east-2.amazonaws.com")
    throw Error("La dirección del servicio privado no está autorizada.");
  const cutoff = AbortSignal.timeout(Number.isInteger(timeout) && timeout >= 1000 && timeout <= 60000
    ? timeout : 32000);
  const response = await fetch(base + "/api/ia/" + operation, {
    method: "POST", credentials: "omit", redirect: "error", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ requestId: crypto.randomUUID(), ...inputs(operation, form, compareRanges, costVariationPct) }),
    signal: AbortSignal.any([signal, cutoff]),
  }).catch(() => null);
  if (response?.status === 401 && !signal.aborted) expire();
  if (response?.status === 429) throw Error(await limitMessage(response));
  if (!response?.ok) throw Error(messages[response?.status ?? 0] ??
    "Servicio temporalmente no disponible. La solicitud podría haber consumido cuota.");
  const result = await response.json().catch(() => null);
  if (result?.version !== 1 || result.operation !== operation || !["rules", "bedrock"].includes(result.source)
    || !result.data || (operation === "consejo"
      ? !result.data.metrics || !Array.isArray(result.data.recommendations)
        || !validSensitivity(result.data.sensitivity, costVariationPct)
      : !Array.isArray(result.data.items)))
    throw Error("No se pudo verificar la respuesta del asistente.");
  return result;
}
