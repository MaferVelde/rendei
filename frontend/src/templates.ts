import catalog from "../../data/catalog_v1.json";
import example from "../../data/examples/cheesecake_brownie.json";
import templates from "../../data/templates_v1.json";
import type { Form } from "./types";

export const categories = templates.templates;
export type Category = keyof typeof categories;
export const suppliers = catalog.suppliers.map(s => s.id);
export const materialIds = (form: Form) =>
  Object.keys(form).filter(k => k.startsWith("name_")).map(k => k.slice(5));

export function newMaterial(id: string, name = "", unit = "pieza", usage = 1, perPiece = false) {
  const row: Form = {
    ["name_" + id]: name, ["unit_" + id]: unit, ["use_" + id]: String(usage),
    ["basis_" + id]: perPiece ? "piece" : "batch", ["stock_" + id]: "0", ["value_" + id]: "",
  };
  for (const supplier of suppliers) {
    const suffix = supplier + "_" + id;
    row["pack_" + suffix] = "1";
    row["packUnit_" + suffix] = unit;
    row["price_" + suffix] = "";
  }
  return row;
}

export function template(category: Category): Form {
  const data = categories[category];
  const form: Form = {
    category, supplier: example.supplier_id, business: "", description: data.description,
    city: "", priceMode: "suggested", commercial: "", margin: String(example.target_margin),
    sales: "", scenarioSales: "", scenarioPrice: "", discount: "0",
    gas: "0", water: "0", refrigeration: "0", transport: "0", other: "0",
  };
  if ("example" in data) {
    const { product, costs } = example;
    Object.assign(form, {
      product: product.name, city: catalog.locality, size: String(product.diameter_cm),
      pieces: String(product.pieces_per_batch), batches: String(product.batches_per_month),
      hours: String(costs.hours), wage: String(costs.hourly_rate), energy: String(costs.electricity),
      fixed: String(costs.monthly_fixed), budget: String(example.budget),
    });
    for (const m of example.materials) {
      const name = catalog.materials.find(row => row.id === m.id)!.name;
      Object.assign(form, newMaterial(m.id, name, m.unit, m.usage, m.packaging));
    }
    for (const s of catalog.suppliers) {
      form["ship_" + s.id] = String(s.shipping);
      for (const o of s.offers) {
        const suffix = s.id + "_" + o.material_id;
        form["pack_" + suffix] = String(o.quantity);
        form["packUnit_" + suffix] = o.unit;
      }
    }
    for (const p of example.custom_prices)
      form["price_" + p.supplier_id + "_" + p.material_id] = String(p.price);
  } else {
    for (const key of ["product", "budget", "pieces", "batches", "hours", "wage", "energy", "fixed"] as const)
      form[key] = String(data[key]);
    if ("weight" in data) form.weight = String(data.weight);
    else form.variant = data.variant;
    form.ship_A = "0";
    form.ship_B = String(data.shipping);
    for (const m of data.materials) {
      Object.assign(form, newMaterial(m.id, m.name, m.unit, m.usage, m.perPiece));
      for (const s of suppliers) {
        form["pack_" + s + "_" + m.id] = String(m.pack);
        form["packUnit_" + s + "_" + m.id] = m.packUnit;
      }
    }
  }
  return form;
}
