type QuoteRowProps = {
  label: string;
  value: string;
  isWarning?: boolean;
};

export const QuoteRow = ({ label, value, isWarning }: QuoteRowProps) => (
  <div className="flex justify-between gap-4 text-sm">
    <span>{label}</span>
    <span className={`font-semibold text-right ${isWarning ? "bg-warning text-black px-1" : ""}`}>{value}</span>
  </div>
);
