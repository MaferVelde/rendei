import { useEffect, useRef, useState } from "react";
import { CalculationError, financialInputs, requestSimulation } from "../api/calculations";
import type { FieldErrors, Form, Simulation } from "../types";
import { categories, materialIds, newMaterial, template, type Category } from "../templates";
import { validate, zeroSales } from "../validation";

const initial = template("reposteria");

type Request = { version: number; form: Form; errors: FieldErrors; dirty: boolean };
type Response = { version: number; error?: CalculationError; result?: Simulation };

export function useSimulation() {
  const version = useRef(0);
  const [request, setRequest] = useState<Request>({ version: 0, form: initial, errors: {}, dirty: false });
  const [response, setResponse] = useState<Response>();
  const [synced, setSynced] = useState<string>();
  const { form, errors, dirty } = request;
  const ids = materialIds(form);
  const current = response?.version === request.version ? response : undefined;
  const busy = !!ids.length && !current && !Object.keys(errors).length;

  function update(patch: Form, options: { category?: Category; remove?: string } = {}) {
    const id = ++version.current;
    if (options.category) setSynced(undefined);
    setRequest(previous => {
      const next = options.category ? template(options.category) : { ...previous.form, ...patch };
      if (options.remove) {
        for (const key of Object.keys(newMaterial(options.remove))) delete next[key];
      }
      if (zeroSales(next)) next.discount = "0";
      const modified = !!options.remove || Object.keys(patch).length > 0;
      const same = JSON.stringify(financialInputs(previous.form)) === JSON.stringify(financialInputs(next));
      const retry = !modified && !options.category;
      return { version: same && !retry ? previous.version : id, form: next, errors: validate(next),
        dirty: !options.category && (modified || previous.dirty) };
    });
  }

  useEffect(() => {
    if (Object.keys(request.errors).length || !materialIds(request.form).length) return;
    const controller = new AbortController();
    const active = () => !controller.signal.aborted;
    const timer = window.setTimeout(async () => {
      try {
        const result = await requestSimulation(request.form, controller.signal);
        if (!active()) return;
        setSynced(result.original.supplier_id);
        setResponse({ version: request.version, result });
      } catch (error) {
        if (!active()) return;
        setResponse({
          version: request.version,
          error: error instanceof CalculationError
            ? error : new CalculationError("No se pudo actualizar el cálculo."),
        });
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [request.version]);

  const error = current?.error;
  function load(saved: Form) {
    if (!Object.hasOwn(categories, saved.category)) return;
    const next = template(saved.category as Category);
    for (const id of materialIds(next)) {
      for (const key of Object.keys(newMaterial(id))) delete next[key];
    }
    for (const id of materialIds(saved)) Object.assign(next, newMaterial(id));
    const form = { ...next, ...saved };
    setSynced(undefined);
    setRequest({ version: ++version.current, form, errors: validate(form), dirty: false });
  }

  return {
    form, ids, dirty, busy, load, result: current?.result, error: error?.message,
    errors: error?.field ? { ...errors, [error.field]: "Revisa este valor." } : errors,
    switching: busy && !!synced && synced !== form.supplier,
    change: (patch: Form) => update(patch),
    retry: () => update({}),
    remove: (key: string) => update({}, { remove: key }),
    reset: (category: Category = "reposteria") => update({}, { category }),
  };
}
