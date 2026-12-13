type Props = {
  name: string;
  label: string;
  value: string;
  error?: string;
  accessibleName?: string;
  onChange: (value: string) => void;
};

export function TextField({ name, label, value, error, accessibleName, onChange }: Props) {
  const id = "field-" + name;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input className="input" type="text" id={id} name={name} value={value} maxLength={100}
        aria-label={accessibleName} aria-invalid={!!error}
        aria-describedby={error ? id + "-error" : undefined}
        onChange={event => onChange(event.target.value)} />
      {error && <span className="field-error" role="alert" id={id + "-error"}>{error}</span>}
    </div>
  );
}
