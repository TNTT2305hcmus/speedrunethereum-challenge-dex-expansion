import { useState } from "react";
import { DexPool } from "./useDexPool";
import { usePublicClient } from "wagmi";
import { useScaffoldWriteContract, useTargetNetwork } from "~~/hooks/scaffold-eth";

/** Shared by the swap and liquidity cards: approving BAL, deadlines and the pending state */
export const useDexActions = (pool: DexPool) => {
  const { targetNetwork } = useTargetNetwork();
  const publicClient = usePublicClient({ chainId: targetNetwork.id });
  const { writeContractAsync: writeDex } = useScaffoldWriteContract({ contractName: "DEX" });
  const { writeContractAsync: writeBalloons } = useScaffoldWriteContract({ contractName: "Balloons" });
  const [isPending, setIsPending] = useState(false);

  /** Uses the chain's clock, because that is the one the contract compares with */
  const getDeadline = async (minutes: number) => {
    if (!publicClient) throw new Error("No RPC connection");
    const { timestamp } = await publicClient.getBlock();
    return timestamp + BigInt(minutes) * 60n;
  };

  /** Runs one transaction at a time. The scaffold hooks already show errors to the user. */
  const run = async (action: () => Promise<unknown>) => {
    setIsPending(true);
    try {
      await action();
    } catch (error) {
      console.error("DEX transaction failed", error);
    } finally {
      setIsPending(false);
    }
  };

  const approve = (amount: bigint) =>
    run(async () => {
      if (!pool.dexAddress) return;
      await writeBalloons({ functionName: "approve", args: [pool.dexAddress, amount] });
      await pool.refetchAllowance();
    });

  return { writeDex, getDeadline, run, approve, isPending };
};
