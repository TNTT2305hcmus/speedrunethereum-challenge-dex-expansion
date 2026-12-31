type AmountInputProps = {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
};

export const AmountInput = ({ label, unit, value, onChange, hint }: AmountInputProps) => (
  <label className="block">
    <span className="flex justify-between text-sm mb-1">
      <span className="font-semibold">{label}</span>
      {hint && <span className="opacity-80">{hint}</span>}
    </span>
    <span className="input input-bordered w-full flex items-center gap-2 bg-base-200">
      <input
        className="grow min-w-0"
        inputMode="decimal"
        placeholder="0.0"
        autoComplete="off"
        value={value}
        onChange={event => onChange(event.target.value.trim())}
      />
      <span className="font-semibold">{unit}</span>
    </span>
  </label>
);
