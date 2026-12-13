import { useLayoutEffect, useRef } from "react";
import { integerField, integerUnit } from "../validation";

type Props = {
  name: string;
  label: string;
  accessibleName?: string;
  unit?: string;
  value: string;
  error?: string;
  disabled?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
};

export function NumberField({
  name, label, accessibleName, unit = "", value, error, disabled, placeholder, onChange,
}: Props) {
  const id = "field-" + name;
  const integer = integerField(name) || integerUnit(unit);
  const field = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Al aparecer los avisos, mantener a la vista tanto la edición como su error.
    if (error && field.current?.contains(document.activeElement)) {
      field.current.scrollIntoView({ block: "nearest" });
    }
  }, [error]);
  return (
    <div className="field" ref={field}>
      <label htmlFor={id}>{label}</label>
      <div className="input">
        <input
          id={id}
          name={name}
          type="text"
          inputMode={integer ? "numeric" : "decimal"}
          aria-label={accessibleName}
          aria-invalid={!!error}
          aria-describedby={error ? id + "-error" : undefined}
          disabled={disabled}
          placeholder={placeholder ?? "—"}
          value={value}
          onChange={event => onChange(event.target.value)}
        />
        {unit}
      </div>
      {error && <span className="field-error" id={id + "-error"} role="alert">{error}</span>}
    </div>
  );
}
