import type { FieldErrors, Form } from "./types";

import { materialIds, suppliers } from "./templates";

const families = [["g", "kg"], ["ml", "l"], ["cm", "m"], ["pieza"], ["juego"]];
export const units = families.flat();
export const compatible = (a: string, b: string) => families.some(f => f.includes(a) && f.includes(b));
export const integerField = (key: string) => ["pieces", "batches", "sales", "scenarioSales"].includes(key);
export const integerUnit = (unit: string) => ["juego", "pieza", "juegos", "piezas"].includes(unit);

export function fieldError(key: string, raw: string, unit = ""): string | undefined {
  if (key === "supplier") return;
  if (!raw) return /^(price_|value_)/.test(key) || ["sales", "scenarioPrice", "scenarioSales"].includes(key)
    ? undefined : "Completa este campo.";
  if (/^[-+.,]$/.test(raw) || /^\d+[.,]$/.test(raw)) return "Completa el número.";
  if (raw.startsWith("-")) return "El valor no puede ser negativo.";
  if (raw.length > 14) return "Usa como máximo 14 caracteres.";
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw))
    return "Usa un número sin separadores de miles.";
  const value = Number(raw.replace(",", "."));
  if (value > 10_000_000) return "El máximo es 10 000 000.";
  if ((key === "pieces" || key === "size" || key === "weight" || key.startsWith("pack_")) && value === 0)
    return "El valor debe ser mayor que cero.";
  if ((integerField(key) || integerUnit(unit)) && !Number.isInteger(value))
    return "Introduce una cantidad entera.";
  if ((key === "margin" || key === "discount") && value >= 100)
    return "El porcentaje debe ser menor que 100 %.";
}

export function zeroSales(form: Form) {
  const value = form.sales || form.batches;
  return !fieldError(form.sales ? "sales" : "batches", value)
    && Number(value.replace(",", ".")) === 0;
}

export function validate(form: Form): FieldErrors {
  const errors: FieldErrors = {};
  const ids = materialIds(form);
  function numeric(key: string, unit = "") {
    const message = fieldError(key, form[key], unit);
    if (message) errors[key] = message;
  }
  if (!form.product.trim()) errors.product = "Escribe el nombre de tu producto.";
  for (const key of ["budget", "size", "weight", "pieces", "batches", "sales", "hours",
    "wage", "energy", "gas", "water", "refrigeration", "transport", "other", "fixed",
    "margin", "discount", "scenarioPrice", "scenarioSales"]) {
    if (key in form) numeric(key);
  }
  if (form.priceMode === "commercial") numeric("commercial");
  if (zeroSales(form) && form.priceMode === "suggested" && !form.scenarioPrice
      && Number(form.scenarioSales.replace(",", ".")) > 0)
    errors.scenarioPrice = "Indica un precio para proyectar ventas sin un precio base.";
  for (const s of suppliers) numeric("ship_" + s);
  for (const id of ids) {
    const unit = form["unit_" + id];
    if (!form["name_" + id].trim()) errors["name_" + id] = "Escribe el nombre del material.";
    numeric("use_" + id, unit);
    numeric("stock_" + id, unit);
    numeric("value_" + id);
    if (Number(form["stock_" + id].replace(",", ".")) === 0 &&
        Number(form["value_" + id].replace(",", ".")) > 0)
      errors["value_" + id] = "Indica las existencias antes de valorarlas.";
    for (const s of suppliers) {
      const suffix = s + "_" + id;
      const packUnit = form["packUnit_" + suffix];
      if (!compatible(unit, packUnit)) errors["packUnit_" + suffix] = "Elige una unidad compatible.";
      numeric("pack_" + suffix, packUnit);
      numeric("price_" + suffix);
    }
  }
  if (ids.length && ids.every(id => !errors["use_" + id] &&
      Number(form["use_" + id].replace(",", ".")) === 0))
    errors["use_" + ids[0]] = "Indica el uso de al menos un insumo.";
  return errors;
}

export function fieldPage(key: string) {
  if (["category", "product", "budget"].includes(key)) return 1;
  if (["size", "weight", "variant", "pieces", "batches", "sales"].includes(key)) return 2;
  if (/^(use|pack|packUnit|ship|price|name|unit|stock|value|basis)_/.test(key)) return 3;
  return ["discount", "scenarioPrice", "scenarioSales"].includes(key) ? 6 : 4;
}
