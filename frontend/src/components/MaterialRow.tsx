import { cash, pieces } from "../format";
import { suppliers } from "../templates";
import type { FieldErrors, Form, Line } from "../types";
import { compatible, fieldError, units } from "../validation";
import { NumberField } from "./NumberField";
import { TextField } from "./TextField";

type Props = {
  id: string;
  index: number;
  line?: Line;
  limiting: boolean;
  form: Form;
  change: (patch: Form) => void;
  remove: () => void;
  errors: FieldErrors;
  switching: boolean;
};

const displayUnit = (unit: string) => unit === "l" ? "L" : unit;
const quantityUnit = (amount: string, unit: string) =>
  (unit === "pieza" || unit === "juego") && Number(amount) !== 1 ? unit + "s" : displayUnit(unit);
const quantity = (value: string) => new Intl.NumberFormat("es-MX", {
  maximumSignificantDigits: 8, useGrouping: false,
}).format(Number(value));

export function MaterialRow({ id, index, line, limiting, form, change, remove, errors, switching }: Props) {
  const suffix = form.supplier + "_" + id;
  const pack = "pack_" + suffix;
  const packUnit = "packUnit_" + suffix;
  const price = "price_" + suffix;
  const usage = "use_" + id;
  const name = "name_" + id;
  const stock = "stock_" + id;
  const value = "value_" + id;
  const basis = "basis_" + id;
  const unit = form["unit_" + id];
  const item = form[name].trim().toLocaleLowerCase("es-MX") || "material " + index;
  const description = item + " del proveedor " + form.supplier;

  function resize(next: string) {
    const patch: Form = { [pack]: next };
    if (!fieldError(pack, next, form[packUnit])
        && Number(next.replace(",", ".")) !== Number(form[pack].replace(",", ".")))
      patch[price] = "";
    change(patch);
  }

  function setUnit(next: string) {
    const patch: Form = { ["unit_" + id]: next };
    if (!compatible(unit, next)) {
      const priced = suppliers.some(s => form["price_" + s + "_" + id] !== "");
      if (priced && !window.confirm("La nueva unidad cambia las presentaciones y borra los precios propios de este material en A y B. ¿Continuar?")) return;
      for (const s of suppliers) {
        const key = s + "_" + id;
        patch["packUnit_" + key] = next;
        patch["price_" + key] = "";
      }
    }
    change(patch);
  }

  function unitSelect(key: string, label: string, onChange: (value: string) => void) {
    return (
      <select className="input" id={"field-" + key} aria-label={label}
        value={form[key]} disabled={switching} onChange={e => onChange(e.target.value)}>
        {units.filter(u => key !== packUnit || compatible(u, unit)).map(u =>
          <option key={u} value={u}>{displayUnit(u)}</option>)}
      </select>
    );
  }

  return (
    <section aria-label={item}>
      <div className="material-title">
        <TextField name={name} label={"Nombre " + index} accessibleName={"Nombre del material " + index}
          value={form[name]} error={errors[name]} onChange={v => change({ [name]: v })} />
        <label>Consumo
          <select className="input" aria-label={"Frecuencia de consumo de " + item}
            value={form[basis]} onChange={e => change({ [basis]: e.target.value })}>
            <option value="batch">Por lote</option>
            <option value="piece">Por pieza</option>
          </select>
        </label>
      </div>
      <div>
        <NumberField name={usage} label="Cantidad utilizada"
          accessibleName={"Cantidad utilizada de " + item} value={form[usage]} unit={unit}
          error={errors[usage]} onChange={v => change({ [usage]: v })} />
        {unitSelect("unit_" + id, "Unidad de consumo de " + item, setUnit)}
      </div>
      <div>
        <NumberField name={pack} label="Paquete" accessibleName={"Presentación comercial de " + description}
          value={form[pack]} unit={form[packUnit]} error={errors[pack]} disabled={switching} onChange={resize} />
        {unitSelect(packUnit, "Unidad de compra de " + description,
          v => change({ [packUnit]: v, [price]: "" }))}
      </div>
      <div>
        <NumberField name={price} label="Mi precio" accessibleName={"Precio propio de " + description}
          value={form[price]} error={errors[price]} disabled={switching}
          onChange={v => change({ [price]: v })} />
        <span className="reference">Referencia simulada</span>
        <b>{!line ? "—" : line.offer?.reference_price == null ? "Sin referencia" : cash(line.offer.reference_price)}</b>
      </div>
      <div className="material-cost">
        {line?.price_source === "personalizado" ? "Personalizado" :
          line?.price_source === "estimado" ? "Simulado" : line ? "Sin precio" : "Precio aplicado"}
        <b>{line ? cash(line.applied_price) : "—"}</b>
        Consumo por lote<b>{line ? cash(line.consumed) : "—"}</b>
        {limiting && <strong>Limitante</strong>}
      </div>
      <div className="metrics">
        <span>Por pieza<b>{line ? quantity(line.usage_per_piece) + " " +
          quantityUnit(line.usage_per_piece, line.unit) + " · " + cash(line.cost_per_piece) : "—"}</b></span>
        <span>Paquetes a comprar<b>{line ? line.packages ?? "Pendiente" : "—"}</b></span>
        <span>Sobrante<b>{!line ? "—" : line.remaining_quantity === null ? "Pendiente" :
          quantity(line.remaining_quantity) + " " + quantityUnit(line.remaining_quantity, line.unit)
          + " · " + cash(line.remaining_value)}</b></span>
        <span>Rendimiento<b>{!line ? "—" : line.capacity === null ? "Sin consumo" : pieces(line.capacity)}</b></span>
      </div>
      <details className="inventory">
        <summary>Existencias iniciales de {item} · {form[stock] || "—"} {quantityUnit(form[stock], unit)}</summary>
        <div className="fields">
          <NumberField name={stock} label="Cantidad inicial" unit={unit} value={form[stock]}
            accessibleName={"Existencias iniciales de " + item} error={errors[stock]}
            onChange={v => change({ [stock]: v })} />
          <NumberField name={value} label="Valor histórico total" unit="MXN" value={form[value]}
            accessibleName={"Valor histórico de " + item} error={errors[value]}
            onChange={v => change({ [value]: v })} />
        </div>
      </details>
      <button className="reset-example remove" aria-label={"Eliminar " + item} onClick={remove}>Eliminar</button>
      {Number(form[stock].replace(",", ".")) > 0 && form[value] === "" &&
        <span className="field-error wide">Falta la valoración histórica de {item}. Indica el valor total, incluso si es cero.</span>}
    </section>
  );
}
