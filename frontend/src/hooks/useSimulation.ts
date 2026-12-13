import { useEffect, useRef, useState } from "react";
import { CalculationError, requestSimulation } from "../api/calculations";
import type { FieldErrors, Form, Simulation } from "../types";
import { fieldError, validate } from "../validation";

const initial: Form = {
  supplier: "A", price_A_base: "240", size: "10", pieces: "4", batches: "5",
  budget: "800", margin: "20", discount: "0", hours: "2", wage: "80",
  fixed: "200", energy: "40",
};

type Request = { version: number; form: Form; errors: FieldErrors };
type Response = { version: number; error?: CalculationError; result?: Simulation };

export function useSimulation() {
  const version = useRef(0);
  const [request, setRequest] = useState<Request>({ version: 0, form: initial, errors: {} });
  const [response, setResponse] = useState<Response>();
  // Conserva la estructura de los campos al editar. Los importes se muestran solo
  // si la respuesta corresponde a la versión vigente.
  const [catalog, setCatalog] = useState<Simulation["original"]>();
  const orders = catalog?.comparison.orders ?? [];
  const { form, errors } = request;
  const current = response?.version === request.version ? response : undefined;
  const busy = !current && !Object.keys(errors).length;

  function update(patch: Form, reset = false) {
    // Invalidar antes del siguiente render, incluso si fetch ya terminó.
    const id = ++version.current;
    if (reset) setCatalog(undefined);
    setRequest(previous => {
      const next = reset ? initial : { ...previous.form, ...patch };
      if (patch.batches && !fieldError("batches", patch.batches)
          && Number(patch.batches.replace(",", ".")) === 0)
        next.discount = "0";
      return { version: id, form: next, errors: reset ? {} : validate(next, orders) };
    });
  }

  useEffect(() => {
    if (Object.keys(request.errors).length) return;
    const controller = new AbortController();
    const active = () => version.current === request.version && !controller.signal.aborted;
    const timer = window.setTimeout(async () => {
      try {
        const result = await requestSimulation(request.form, controller.signal);
        if (!active()) return;
        setCatalog(result.original);
        setResponse({ version: request.version, result });
      } catch (error) {
        if (!active()) return;
        setResponse({
          version: request.version,
          error: error instanceof CalculationError
            ? error : new CalculationError("No se pudo actualizar el cálculo."),
        });
      }
    }, 160);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [request]);

  const error = current?.error;
  return {
    form, orders, busy, result: current?.result, error: error?.message,
    errors: error?.field ? { ...errors, [error.field]: "Revisa este valor." } : errors,
    switching: busy && catalog?.supplier_id !== form.supplier,
    change: (patch: Form) => update(patch),
    retry: () => update({}),
    reset: () => update({}, true),
  };
}
