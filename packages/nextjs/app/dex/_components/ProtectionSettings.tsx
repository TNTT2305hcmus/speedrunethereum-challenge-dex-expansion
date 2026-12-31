const PRESETS = ["0.5", "1", "3"];

export const MAX_SLIPPAGE_PERCENT = 50;

/** Tolerance in basis points, or undefined when the input is not usable */
export const parseSlippageBps = (value: string) => {
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(value)) return undefined;
  const bps = Math.round(Number(value) * 100);
  return bps > 0 && bps <= MAX_SLIPPAGE_PERCENT * 100 ? BigInt(bps) : undefined;
};

export const parseDeadlineMinutes = (value: string) => {
  const minutes = /^\d+$/.test(value) ? Number(value) : 0;
  return minutes >= 1 && minutes <= 1440 ? minutes : undefined;
};

type ProtectionSettingsProps = {
  slippage: string;
  onSlippageChange: (value: string) => void;
  deadline: string;
  onDeadlineChange: (value: string) => void;
};

export const ProtectionSettings = ({
  slippage,
  onSlippageChange,
  deadline,
  onDeadlineChange,
}: ProtectionSettingsProps) => {
  const slippageBps = parseSlippageBps(slippage);

  return (
    <section className="bg-base-100 shadow-lg shadow-secondary border-8 border-secondary p-6 space-y-4">
      <h2 className="text-2xl font-semibold">🛡️ Protection</h2>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full sm:w-36 font-semibold">Max slippage</span>
        {PRESETS.map(preset => (
          <button
            key={preset}
            className={`btn btn-sm ${slippage === preset ? "btn-accent" : "btn-primary"}`}
            aria-pressed={slippage === preset}
            onClick={() => onSlippageChange(preset)}
          >
            {preset}%
          </button>
        ))}
        <label className="input input-bordered input-sm w-24 flex items-center gap-1 bg-base-200">
          <input
            className="grow min-w-0"
            inputMode="decimal"
            aria-label="Custom slippage in percent"
            value={slippage}
            onChange={event => onSlippageChange(event.target.value.trim())}
          />
          %
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full sm:w-36 font-semibold">Deadline</span>
        <label className="input input-bordered input-sm w-32 flex items-center gap-1 bg-base-200">
          <input
            className="grow min-w-0"
            inputMode="numeric"
            aria-label="Deadline in minutes"
            value={deadline}
            onChange={event => onDeadlineChange(event.target.value.trim())}
          />
          minutes
        </label>
      </div>
      {!slippageBps && (
        <div role="alert" className="alert alert-error text-black text-sm">
          Enter a slippage between 0.01% and {MAX_SLIPPAGE_PERCENT}%.
        </div>
      )}
      {!parseDeadlineMinutes(deadline) && (
        <div role="alert" className="alert alert-error text-black text-sm">
          Enter a deadline between 1 and 1440 minutes.
        </div>
      )}
      {slippageBps !== undefined && slippageBps > 300n && (
        <div role="alert" className="alert alert-warning text-black text-sm">
          A high tolerance leaves room for a sandwich attack: you can receive up to {slippage}% less than the quote.
        </div>
      )}
    </section>
  );
};
