import { useDexActions } from "../_hooks/useDexActions";
import { DexPool } from "../_hooks/useDexPool";
import { AmountInput } from "./AmountInput";
import { QuoteRow } from "./QuoteRow";
import { formatAmount, getAmountOut, getPriceImpact, minWithSlippage, parseAmount } from "~~/utils/dex";

const HIGH_PRICE_IMPACT_PERCENT = 5;

export type SwapDirection = "ethToToken" | "tokenToEth";

type SwapCardProps = {
  pool: DexPool;
  slippageBps?: bigint;
  deadlineMinutes?: number;
  direction: SwapDirection;
  onDirectionChange: (direction: SwapDirection) => void;
  amount: string;
  onAmountChange: (amount: string) => void;
};

export const SwapCard = ({
  pool,
  slippageBps,
  deadlineMinutes,
  direction,
  onDirectionChange,
  amount,
  onAmountChange,
}: SwapCardProps) => {
  const { writeDex, getDeadline, run, approve, isPending } = useDexActions(pool);

  const isBuying = direction === "ethToToken";
  const [inputUnit, outputUnit] = isBuying ? ["ETH", "BAL"] : ["BAL", "ETH"];
  const [inputReserve, outputReserve] = isBuying
    ? [pool.ethReserve, pool.tokenReserve]
    : [pool.tokenReserve, pool.ethReserve];
  const balance = isBuying ? pool.userEth : pool.userTokens;

  const input = parseAmount(amount);
  const quote =
    input && inputReserve && outputReserve
      ? {
          output: getAmountOut(input, inputReserve, outputReserve),
          impact: getPriceImpact(input, getAmountOut(input, inputReserve, outputReserve), inputReserve, outputReserve),
        }
      : undefined;
  const minOut = quote && slippageBps ? minWithSlippage(quote.output, slippageBps) : undefined;

  const isTooMuch = input !== undefined && balance !== undefined && input > balance;
  const needsApproval = !isBuying && input !== undefined && pool.allowance !== undefined && pool.allowance < input;

  const swap = () =>
    run(async () => {
      if (!input || !minOut || !deadlineMinutes) return;
      const deadline = await getDeadline(deadlineMinutes);
      if (isBuying) {
        await writeDex({ functionName: "swapEthForTokens", args: [minOut, deadline], value: input });
      } else {
        await writeDex({ functionName: "swapTokensForEth", args: [input, minOut, deadline] });
      }
      onAmountChange("");
    });

  return (
    <section className="bg-base-100 shadow-lg shadow-secondary border-8 border-secondary p-6 space-y-4">
      <h2 className="text-2xl font-semibold">🔄 Swap</h2>
      <div className="join w-full">
        <button
          className={`btn join-item w-1/2 ${isBuying ? "btn-accent" : "btn-primary"}`}
          aria-pressed={isBuying}
          onClick={() => onDirectionChange("ethToToken")}
        >
          ETH → BAL
        </button>
        <button
          className={`btn join-item w-1/2 ${isBuying ? "btn-primary" : "btn-accent"}`}
          aria-pressed={!isBuying}
          onClick={() => onDirectionChange("tokenToEth")}
        >
          BAL → ETH
        </button>
      </div>
      <AmountInput
        label="You pay"
        unit={inputUnit}
        value={amount}
        onChange={onAmountChange}
        hint={`Balance: ${formatAmount(balance)}`}
      />
      <div className="space-y-1">
        <QuoteRow label="Quote" value={`${formatAmount(quote?.output)} ${outputUnit}`} />
        <QuoteRow label="Minimum received" value={`${formatAmount(minOut)} ${outputUnit}`} />
        <QuoteRow
          label="Price impact (0.3% fee included)"
          value={quote ? `${quote.impact.toFixed(2)}%` : "–"}
          isWarning={quote && quote.impact > HIGH_PRICE_IMPACT_PERCENT}
        />
      </div>
      {needsApproval && !isTooMuch ? (
        <button className="btn btn-accent w-full" disabled={isPending} onClick={() => approve(input)}>
          {isPending ? "Approving..." : `Approve ${amount} BAL`}
        </button>
      ) : (
        <button
          className="btn btn-accent w-full"
          disabled={!pool.user || !minOut || !deadlineMinutes || isTooMuch || isPending}
          onClick={swap}
        >
          {!pool.user
            ? "Connect your wallet"
            : isTooMuch
              ? `Not enough ${inputUnit}`
              : isPending
                ? "Swapping..."
                : "Swap"}
        </button>
      )}
    </section>
  );
};
