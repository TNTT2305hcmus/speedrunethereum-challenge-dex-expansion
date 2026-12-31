import { parseEther } from "viem";
import { hardhat } from "viem/chains";
import { artifacts, deployScript } from "../rocketh/deploy.js";

/**
 * Deploys "Balloons" and "DEX".
 *
 * On localhost, the deployer is a test account that is already funded.
 *
 * To deploy to a live network (e.g. `yarn deploy --network sepolia`), create a deployer account
 * with `yarn generate`, fund it, and check its balance with `yarn account`.
 */
export default deployScript(
  async ({ deploy, execute, read, namedAccounts, network }) => {
    const { deployer } = namedAccounts;

    const balloons = await deploy("Balloons", {
      account: deployer,
      artifact: artifacts.Balloons,
      args: [],
    });

    const dex = await deploy("DEX", {
      account: deployer,
      artifact: artifacts.DEX,
      args: [balloons.address],
    });

    // Wallet used in the frontend: gets 10 BAL to swap and provide liquidity with
    const frontendAddress = "0x938caDeCc7221d33119c9268eD1d48553991Eaf7";
    const frontendBalance = await read(balloons, { functionName: "balanceOf", args: [frontendAddress] });
    if (frontendBalance === 0n) {
      await execute(balloons, {
        functionName: "transfer",
        args: [frontendAddress, parseEther("10")],
        account: deployer,
      });
    }

    // init() only works once, so skip it when redeploying unchanged contracts
    const totalLiquidity = await read(dex, { functionName: "totalLiquidity" });
    if (totalLiquidity > 0n) {
      console.log("DEX is already initialized, skipping init");
      return;
    }

    // Testnet ETH is scarce, so live networks get a smaller pool (0.05 ETH + 5 BAL)
    const ethSeed = parseEther(network.chain.id === hardhat.id ? "5" : "0.05");
    const tokenSeed = parseEther("5");

    console.log("Approving DEX (" + dex.address + ") to take Balloons from main account...");
    await execute(balloons, { functionName: "approve", args: [dex.address, tokenSeed], account: deployer });
    console.log("INIT exchange...");
    await execute(dex, { functionName: "init", args: [tokenSeed], value: ethSeed, account: deployer });
  },
  // Tags are useful if you have multiple deploy files and only want to run one of them.
  // e.g. yarn deploy --tags DEX
  { tags: ["Balloons", "DEX"] },
);
