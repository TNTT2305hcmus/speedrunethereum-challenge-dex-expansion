import { BaseError as BaseViemError, ContractFunctionRevertedError } from "viem";

/** Plain explanations for the DEX errors a user can run into */
const DEX_ERROR_MESSAGES: Record<string, string> = {
  SlippageExceeded:
    "Cancelled to protect you: the price moved past your slippage tolerance. Check the new quote and try again.",
  TooManyTokensRequired:
    "Cancelled to protect you: this deposit now needs more BAL than your slippage tolerance allows. Try again.",
  DeadlineExpired: "Cancelled: the transaction waited past its deadline. Send it again with a fresh quote.",
  ZeroLiquidityMinted: "This deposit is too small to receive any share of the pool.",
  InsufficientTokenBalance: "You do not have enough BAL.",
  InsufficientTokenAllowance: "Approve the DEX to use your BAL first.",
  InsufficientLiquidity: "You do not own that much liquidity.",
};

/**
 * Parses an viem/wagmi error to get a displayable string
 * @param e - error object
 * @returns parsed error string
 */
export const getParsedError = (error: any): string => {
  // Look for the contract's own error first: walk() alone can stop at the raw message of the RPC node
  const revert = error?.walk?.((cause: unknown) => cause instanceof ContractFunctionRevertedError);
  const dexMessage = DEX_ERROR_MESSAGES[revert?.data?.errorName];
  if (dexMessage) return dexMessage;

  const parsedError = error?.walk ? error.walk() : error;

  if (parsedError instanceof BaseViemError) {
    if (parsedError.details) {
      return parsedError.details;
    }

    if (parsedError.shortMessage) {
      if (
        parsedError instanceof ContractFunctionRevertedError &&
        parsedError.data &&
        parsedError.data.errorName !== "Error"
      ) {
        const customErrorArgs = parsedError.data.args?.toString() ?? "";
        return `${parsedError.shortMessage.replace(/reverted\.$/, "reverted with the following reason:")}\n${
          parsedError.data.errorName
        }(${customErrorArgs})`;
      }

      return parsedError.shortMessage;
    }

    return parsedError.message ?? parsedError.name ?? "An unknown error occurred";
  }

  return parsedError?.message ?? "An unknown error occurred";
};
