import { formatEther, parseEther } from "viem";

const BPS = 10_000n;

/** Same formula as price() in DEX.sol: constant product with a 0.3% fee */
export const getAmountOut = (input: bigint, inputReserve: bigint, outputReserve: bigint) => {
  const inputWithFee = input * 997n;
  const denominator = inputReserve * 1000n + inputWithFee;
  return denominator === 0n ? 0n : (inputWithFee * outputReserve) / denominator;
};

/** What deposit() will ask for and mint for `ethIn` at the current reserves */
export const getDepositQuote = (
  ethIn: bigint,
  { ethReserve, tokenReserve, totalLiquidity }: { ethReserve: bigint; tokenReserve: bigint; totalLiquidity: bigint },
) =>
  ethReserve === 0n
    ? { tokens: 0n, liquidity: 0n }
    : { tokens: (ethIn * tokenReserve) / ethReserve + 1n, liquidity: (ethIn * totalLiquidity) / ethReserve };

/** Lowest amount to accept: the quote minus the tolerance */
export const minWithSlippage = (quote: bigint, slippageBps: bigint) => (quote * (BPS - slippageBps)) / BPS;

/** Highest amount to pay: the quote plus the tolerance */
export const maxWithSlippage = (quote: bigint, slippageBps: bigint) => (quote * (BPS + slippageBps)) / BPS;

/** How much worse than the pool's listed price this swap is, in percent, fee included */
export const getPriceImpact = (input: bigint, output: bigint, inputReserve: bigint, outputReserve: bigint) => {
  const atListedPrice = input * outputReserve;
  return atListedPrice === 0n ? 0 : 100 - Number((output * inputReserve * 1_000_000n) / atListedPrice) / 10_000;
};

/** Parses user input. Returns undefined when it is empty, malformed or not above zero. */
export const parseAmount = (value: string) => {
  if (!/^(\d+\.?\d*|\.\d+)$/.test(value)) return undefined;
  const amount = parseEther(value);
  return amount > 0n ? amount : undefined;
};

export const formatAmount = (value: bigint | undefined, digits = 4) =>
  value === undefined ? "–" : Number(formatEther(value)).toFixed(digits);
