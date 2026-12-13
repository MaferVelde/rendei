import { cash } from "../format";
import type { FieldErrors, Form, Line } from "../types";
import { fieldError } from "../validation";
import { NumberField } from "./NumberField";

type Props = {
  line: Line;
  form: Form;
  change: (patch: Form) => void;
  errors: FieldErrors;
  switching: boolean;
  ready: boolean;
};

export function MaterialRow({ line, form, change, errors, switching, ready }: Props) {
  const { material, offer } = line;
  const suffix = form.supplier + "_" + material.id;
  const pack = "pack_" + suffix;
  const price = "price_" + suffix;
  const usage = "use_" + material.id;
  const item = material.name.toLocaleLowerCase("es-MX");
  const description = item + " del proveedor " + form.supplier;

  function resize(value: string) {
    const patch: Form = { [pack]: value };
    if (offer && !fieldError(pack, value, offer.unit)
        && Number(value.replace(",", ".")) !== Number(offer.quantity)) {
      patch[price] = "";
    }
    change(patch);
  }

  return (
    <section aria-label={material.name}>
      <b>{material.name}</b>
      <NumberField
        name={pack} label="Paquete" accessibleName={"Presentación comercial de " + description}
        value={form[pack] ?? offer?.quantity ?? ""} unit={offer?.unit}
        error={errors[pack]} disabled={switching || !offer} onChange={resize}
      />
      <NumberField
        name={usage} label={material.packaging ? "Por pieza" : "Por lote"}
        accessibleName={"Cantidad utilizada de " + item + (material.packaging ? " por pieza" : " por lote")}
        value={form[usage] ?? material.usage} unit={material.unit}
        error={errors[usage]} onChange={value => change({ [usage]: value })}
      />
      <div>
        Estimado
        <b>{ready ? cash(offer?.reference_price ?? null) : "—"}</b>
      </div>
      <NumberField
        name={price} label="Mi precio" accessibleName={"Precio propio de " + description}
        value={form[price] ?? ""} error={errors[price]} disabled={switching || !offer}
        onChange={value => change({ [price]: value })}
      />
      <div>
        Consumo<b>{ready ? cash(line.consumed) : "—"}</b>
      </div>
    </section>
  );
}
