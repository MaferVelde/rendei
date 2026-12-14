import type { Form, Simulation } from "../types";
import type { Category } from "../templates";

type Summary = { profit: string; salePrice: string | null; scenarioProfit: string };
export type Card = {
  projectId: string; title: string; category: Category; updatedAt: string;
  revision: number; status: "draft" | "completed"; summary: Summary | null;
};
export type Project = Card & {
  formData: Form; simulation: { version: 1; data: Simulation } | null;
  savedQueries: { createdAt: string; formData: Form; summary: Summary }[];
};
export type Listing = { items: Card[]; nextCursor: string | null };

const base = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
const timeout = Number(import.meta.env.VITE_API_TIMEOUT_MS);
const errors: Record<number, string> = {
  400: "Revisa el formato y tamaño del proyecto.",
  401: "La sesión terminó. Inicia sesión de nuevo.",
  403: "Tu cuenta no tiene permiso para acceder a proyectos.",
  404: "El proyecto ya no está disponible.",
  409: "El proyecto cambió. Vuelve a abrirlo para trabajar con la última versión.",
  422: "Revisa los datos y el tamaño del proyecto. Puedes guardar un borrador incompleto.",
  429: "Se alcanzó un límite. Puedes guardar 20 emprendimientos y 10 consultas por proyecto.",
};

export async function projects<T>(token: string, path: string, method: string,
  signal: AbortSignal, expire: () => void, body?: object): Promise<T> {
  if (base && base !== "https://3qdhst1j06.execute-api.us-east-2.amazonaws.com")
    throw Error("La dirección del servicio privado no está autorizada.");
  const response = await fetch(base + "/api/proyectos" + path, {
    method, credentials: "omit", redirect: "error", cache: "no-store",
    headers: { Authorization: "Bearer " + token, ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.any([signal, AbortSignal.timeout(
      Number.isInteger(timeout) && timeout > 0 && timeout <= 120000 ? timeout : 10000)]),
  }).catch(() => null);
  if (response?.status === 401 && !signal.aborted) expire();
  if (!response?.ok) throw Error(errors[response?.status ?? 0] ??
    "No pudimos confirmar la operación. Actualiza la lista antes de reintentar.");
  return response.json().catch(() => { throw Error("Respuesta no válida del servicio."); });
}
