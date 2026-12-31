//
// Re-entrancy during withdraw(): the same attack on the challenge's sample solution (DEXOriginal) and on DEX.
//
//   yarn test --grep "Re-entrancy"
//

import { network } from "hardhat";
import { expect } from "chai";

describe("Re-entrancy: swapping in the middle of a withdrawal", function () {
  let ethers: Awaited<ReturnType<typeof network.create>>["ethers"];

  before(async function () {
    ({ ethers } = await network.create());
  });

  const eth = (amount: string) => ethers.parseEther(amount);
  const show = (amount: bigint) => Number(ethers.formatEther(amount)).toFixed(4);
  const log = (text: string) => console.log(`        ${text}`);

  // An and the attacker each own half of a 5 ETH / 5 BAL pool
  async function setup(contractName: "DEXOriginal" | "DEX") {
    const [an, ti] = await ethers.getSigners();
    const token: any = await (await ethers.getContractFactory("Balloons")).deploy();
    const dex: any = await (await ethers.getContractFactory(contractName)).deploy(await token.getAddress());
    const dexAddress = await dex.getAddress();
    await token.approve(dexAddress, ethers.MaxUint256);
    await dex.connect(an).init(eth("2.5"), { value: eth("2.5") });

    const attacker: any = await (await ethers.getContractFactory("ReentrancyAttacker")).connect(ti).deploy(dexAddress);
    const attackerAddress = await attacker.getAddress();
    await token.transfer(attackerAddress, eth("3"));
    await attacker.provideLiquidity({ value: eth("2.5") });

    const ethOf = (address: string) => ethers.provider.getBalance(address);
    return { token, dex, dexAddress, attacker, attackerAddress, ethOf };
  }

  const cases = [
    { swap: "0.5", profit: "0.4955", left: "2.0045" },
    { swap: "1", profit: "0.9931", left: "1.5069" },
    { swap: "2", profit: "1.9920", left: "0.5080" },
    { swap: "2.5", profit: "2.4925", left: "0.0075" },
  ];

  for (const { swap, profit, left } of cases) {
    it(`re-entering with ${swap} ETH steals from DEXOriginal but is cancelled by DEX`, async function () {
      const a = await setup("DEXOriginal");
      await a.attacker.attack({ value: eth(swap) });
      // The attacker is entitled to 2.5 ETH and gets its swap money back. Anything above that belongs to An.
      const stolen = (await a.ethOf(a.attackerAddress)) - eth("2.5") - eth(swap);
      expect(stolen).to.be.closeTo(eth(profit), eth("0.0001"));
      expect(await a.ethOf(a.dexAddress)).to.be.closeTo(eth(left), eth("0.0001"));
      expect(await a.token.balanceOf(a.dexAddress)).to.be.closeTo(eth("2.5"), 10n);
      log(`DEXOriginal: attacker +${show(stolen)} ETH, ${show(await a.ethOf(a.dexAddress))} ETH left for An`);

      const b = await setup("DEX");
      await expect(b.attacker.attack({ value: eth(swap) })).to.be.revertedWithCustomError(b.dex, "EthTransferFailed");
      expect(await b.ethOf(b.dexAddress)).to.equal(eth("5"));
      expect(await b.dex.getLiquidity(b.attackerAddress)).to.equal(eth("2.5"));
      log("DEX: attack cancelled, the pool is unchanged");
    });
  }
});
