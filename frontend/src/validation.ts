import type { FieldErrors, Form, Order } from "./types";

export const integerUnit = (unit: string) => ["juego", "pieza", "juegos", "piezas"].includes(unit);

export function fieldError(key: string, raw: string, unit = ""): string | undefined {
  if (key === "supplier") return;
  if (!raw) return key.startsWith("price_") ? undefined : "Completa este campo.";
  if (/^[-+.,]$/.test(raw) || /^\d+[.,]$/.test(raw)) return "Completa el número.";
  if (raw.startsWith("-")) return "El valor no puede ser negativo.";
  if (raw.length > 14) return "Usa como máximo 14 caracteres.";
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw))
    return "Usa un número sin separadores de miles.";
  const value = Number(raw.replace(",", "."));
  if (value > 10_000_000) return "El máximo es 10 000 000.";
  if ((key === "pieces" || key === "size" || key.startsWith("pack_")) && value === 0)
    return "El valor debe ser mayor que cero.";
  if ((key === "pieces" || key === "batches" || integerUnit(unit)) && !Number.isInteger(value))
    return "Introduce una cantidad entera.";
  if ((key === "margin" || key === "discount") && value >= 100)
    return "El porcentaje debe ser menor que 100 %.";
}

export function validate(form: Form, orders: Order[]): FieldErrors {
  const units: Record<string, string> = {};
  for (const order of orders) {
    for (const { material, offer } of order.lines) {
      units["use_" + material.id] = material.unit;
      if (offer) units["pack_" + order.supplier_id + "_" + material.id] = offer.unit;
    }
  }
  const errors: FieldErrors = {};
  for (const [key, raw] of Object.entries(form)) {
    const message = fieldError(key, raw, units[key]);
    if (message) errors[key] = message;
  }
  const lines = orders[0]?.lines;
  if (lines?.length && lines.every(({ material: m }) => {
    const key = "use_" + m.id;
    return !errors[key] && Number((form[key] ?? m.usage).replace(",", ".")) === 0;
  })) {
    errors["use_" + lines[0].material.id] = "Indica el uso de al menos un insumo.";
  }
  return errors;
}

export function fieldPage(key: string) {
  if (key === "budget") return 1;
  if (["size", "pieces", "batches"].includes(key)) return 2;
  if (/^(use|pack|ship|price)_/.test(key)) return 3;
  return key === "discount" ? 6 : 4;
}
