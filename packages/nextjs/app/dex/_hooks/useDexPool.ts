import { useWatchBalance } from "@scaffold-ui/hooks";
import { useAccount } from "wagmi";
import { useDeployedContractInfo, useScaffoldReadContract } from "~~/hooks/scaffold-eth";

/** Pool reserves plus the connected user's balances. Values are undefined until loaded. */
export const useDexPool = () => {
  const { address: user } = useAccount();
  const { data: dexInfo } = useDeployedContractInfo({ contractName: "DEX" });

  const { data: ethReserve } = useWatchBalance({ address: dexInfo?.address });
  const { data: tokenReserve } = useScaffoldReadContract({
    contractName: "Balloons",
    functionName: "balanceOf",
    args: [dexInfo?.address],
  });
  const { data: totalLiquidity } = useScaffoldReadContract({ contractName: "DEX", functionName: "totalLiquidity" });

  const { data: userEth } = useWatchBalance({ address: user });
  const { data: userTokens } = useScaffoldReadContract({
    contractName: "Balloons",
    functionName: "balanceOf",
    args: [user],
  });
  const { data: userLiquidity } = useScaffoldReadContract({
    contractName: "DEX",
    functionName: "getLiquidity",
    args: [user],
  });
  const { data: allowance, refetch: refetchAllowance } = useScaffoldReadContract({
    contractName: "Balloons",
    functionName: "allowance",
    args: [user, dexInfo?.address],
  });

  return {
    user,
    dexAddress: dexInfo?.address,
    ethReserve: ethReserve?.value,
    tokenReserve,
    totalLiquidity,
    userEth: userEth?.value,
    userTokens,
    userLiquidity,
    allowance,
    refetchAllowance,
  };
};

export type DexPool = ReturnType<typeof useDexPool>;
