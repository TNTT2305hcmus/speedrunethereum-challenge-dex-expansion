import { useState } from "react";
import { useDexActions } from "../_hooks/useDexActions";
import { DexPool } from "../_hooks/useDexPool";
import { AmountInput } from "./AmountInput";
import { QuoteRow } from "./QuoteRow";
import { formatAmount, getDepositQuote, maxWithSlippage, minWithSlippage, parseAmount } from "~~/utils/dex";

type LiquidityCardProps = {
  pool: DexPool;
  slippageBps?: bigint;
  deadlineMinutes?: number;
};

export const LiquidityCard = ({ pool, slippageBps, deadlineMinutes }: LiquidityCardProps) => {
  const { writeDex, getDeadline, run, approve, isPending } = useDexActions(pool);
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");

  const { ethReserve, tokenReserve, totalLiquidity } = pool;
  const reserves =
    ethReserve !== undefined && tokenReserve !== undefined && totalLiquidity
      ? { ethReserve, tokenReserve, totalLiquidity }
      : undefined;

  const ethIn = parseAmount(depositAmount);
  const deposit = ethIn && reserves ? getDepositQuote(ethIn, reserves) : undefined;
  const maxTokens = deposit && slippageBps ? maxWithSlippage(deposit.tokens, slippageBps) : undefined;
  const minLiquidity = deposit && slippageBps ? minWithSlippage(deposit.liquidity, slippageBps) : undefined;
  const lacksEth = ethIn !== undefined && pool.userEth !== undefined && ethIn > pool.userEth;
  const lacksTokens = deposit !== undefined && pool.userTokens !== undefined && deposit.tokens > pool.userTokens;
  // Approve the maximum, not the quote: the pool can move a little between approving and depositing
  const needsApproval = maxTokens !== undefined && pool.allowance !== undefined && pool.allowance < maxTokens;

  const liquidityOut = parseAmount(withdrawAmount);
  const withdrawal =
    liquidityOut && reserves
      ? {
          eth: (liquidityOut * reserves.ethReserve) / reserves.totalLiquidity,
          tokens: (liquidityOut * reserves.tokenReserve) / reserves.totalLiquidity,
        }
      : undefined;
  const minEth = withdrawal && slippageBps ? minWithSlippage(withdrawal.eth, slippageBps) : undefined;
  const minTokens = withdrawal && slippageBps ? minWithSlippage(withdrawal.tokens, slippageBps) : undefined;
  const isTooMuchLiquidity =
    liquidityOut !== undefined && pool.userLiquidity !== undefined && liquidityOut > pool.userLiquidity;

  const addLiquidity = () =>
    run(async () => {
      if (!ethIn || !maxTokens || !minLiquidity || !deadlineMinutes) return;
      const deadline = await getDeadline(deadlineMinutes);
      await writeDex({ functionName: "addLiquidity", args: [maxTokens, minLiquidity, deadline], value: ethIn });
      setDepositAmount("");
    });

  const removeLiquidity = () =>
    run(async () => {
      if (!liquidityOut || minEth === undefined || minTokens === undefined || !deadlineMinutes) return;
      const deadline = await getDeadline(deadlineMinutes);
      await writeDex({ functionName: "removeLiquidity", args: [liquidityOut, minEth, minTokens, deadline] });
      setWithdrawAmount("");
    });

  return (
    <section className="bg-base-100 shadow-lg shadow-secondary border-8 border-secondary p-6 space-y-4">
      <h2 className="text-2xl font-semibold">💧 Liquidity</h2>
      <AmountInput
        label="Add"
        unit="ETH"
        value={depositAmount}
        onChange={setDepositAmount}
        hint={`Balance: ${formatAmount(pool.userEth)}`}
      />
      <div className="space-y-1">
        <QuoteRow
          label="BAL needed / maximum"
          value={`${formatAmount(deposit?.tokens)} / ${formatAmount(maxTokens)} BAL`}
        />
        <QuoteRow
          label="Liquidity received / minimum"
          value={`${formatAmount(deposit?.liquidity)} / ${formatAmount(minLiquidity)}`}
        />
      </div>
      {needsApproval && !lacksEth && !lacksTokens ? (
        <button className="btn btn-accent w-full" disabled={isPending} onClick={() => approve(maxTokens)}>
          {isPending ? "Approving..." : `Approve up to ${formatAmount(maxTokens)} BAL`}
        </button>
      ) : (
        <button
          className="btn btn-accent w-full"
          disabled={!pool.user || !minLiquidity || !deadlineMinutes || lacksEth || lacksTokens || isPending}
          onClick={addLiquidity}
        >
          {!pool.user
            ? "Connect your wallet"
            : lacksEth
              ? "Not enough ETH"
              : lacksTokens
                ? "Not enough BAL"
                : "Add liquidity"}
        </button>
      )}

      <div className="divider my-2" />

      <AmountInput
        label="Remove"
        unit="LP"
        value={withdrawAmount}
        onChange={setWithdrawAmount}
        hint={`Yours: ${formatAmount(pool.userLiquidity)}`}
      />
      <div className="space-y-1">
        <QuoteRow label="ETH received / minimum" value={`${formatAmount(withdrawal?.eth)} / ${formatAmount(minEth)}`} />
        <QuoteRow
          label="BAL received / minimum"
          value={`${formatAmount(withdrawal?.tokens)} / ${formatAmount(minTokens)}`}
        />
      </div>
      <button
        className="btn btn-accent w-full"
        disabled={!pool.user || minEth === undefined || !deadlineMinutes || isTooMuchLiquidity || isPending}
        onClick={removeLiquidity}
      >
        {isTooMuchLiquidity ? "Not enough liquidity" : "Remove liquidity"}
      </button>
    </section>
  );
};
