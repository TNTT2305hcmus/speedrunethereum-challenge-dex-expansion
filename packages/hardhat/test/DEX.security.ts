//
// Attacks on the DEX: each one must fail when the protections in DEX.sol are used.
//
//   yarn test --grep "Security"
//
// The numbers printed by each test are before gas. Values are compared at 1 BAL = 1 ETH.
//

import { network } from "hardhat";
import { expect } from "chai";

describe("Security: attacks on the DEX", function () {
  let ethers: Awaited<ReturnType<typeof network.create>>["ethers"];

  before(async function () {
    ({ ethers } = await network.create());
  });

  const eth = (amount: string) => ethers.parseEther(amount);
  const show = (amount: bigint) => Number(ethers.formatEther(amount)).toFixed(4);
  const log = (text: string) => console.log(`        ${text}`);
  const FAR = 2n ** 64n; // a deadline that never expires in these tests

  // An opens the pool. Chi is an honest user, Ti is the attacker.
  async function setup({ ethPool = 5n * 10n ** 18n, tokenPool = "5" } = {}) {
    const [an, chi, ti] = await ethers.getSigners();
    const token: any = await (await ethers.getContractFactory("Balloons")).deploy();
    const dex: any = await (await ethers.getContractFactory("DEX")).deploy(await token.getAddress());
    const dexAddress = await dex.getAddress();
    for (const user of [chi, ti]) await token.transfer(user.address, eth("100"));
    for (const user of [an, chi, ti]) await token.connect(user).approve(dexAddress, ethers.MaxUint256);
    await dex.connect(an).init(eth(tokenPool), { value: ethPool });

    const ethReserve = () => ethers.provider.getBalance(dexAddress);
    const tokenReserve = (): Promise<bigint> => token.balanceOf(dexAddress);

    // Runs a transaction and returns how much ETH and tokens the user gained or paid, without gas
    const act = async (user: typeof an, send: () => Promise<any>) => {
      const ethBefore = await ethers.provider.getBalance(user.address);
      const tokenBefore: bigint = await token.balanceOf(user.address);
      const receipt = await (await send()).wait();
      const gasCost = BigInt(receipt.gasUsed) * BigInt(receipt.gasPrice);
      const ethAfter = await ethers.provider.getBalance(user.address);
      return {
        eth: ethAfter - ethBefore + gasCost,
        token: (await token.balanceOf(user.address)) - tokenBefore,
      };
    };
    const shareValue = async (user: typeof an) => {
      const total = await dex.totalLiquidity();
      return ((await dex.liquidity(user.address)) * ((await ethReserve()) + (await tokenReserve()))) / total;
    };
    // Amount of tokens Ti must sell to bring the pool back to 1:1
    const tokensToBalance = async () => {
      const [x, y] = [await tokenReserve(), await ethReserve()];
      let [low, high] = [0n, eth("50")];
      for (let i = 0; i < 90; i++) {
        const middle = (low + high) / 2n;
        if (x + middle < y - (await dex.price(middle, x, y))) low = middle;
        else high = middle;
      }
      return low;
    };
    return { an, chi, ti, token, dex, dexAddress, ethReserve, tokenReserve, act, shareValue, tokensToBalance };
  }

  describe("Security 1: sandwich attack on a swap", function () {
    for (const size of ["0.5", "1", "2"]) {
      it(`ETH to token, attacker buys ${size} ETH first`, async function () {
        // Basic function: the victim gets a bad price and the attacker profits
        const a = await setup();
        const quote: bigint = await a.dex.price(eth("1"), await a.ethReserve(), await a.tokenReserve());
        const front = await a.act(a.ti, () => a.dex.connect(a.ti).ethToToken({ value: eth(size) }));
        const victim = await a.act(a.chi, () => a.dex.connect(a.chi).ethToToken({ value: eth("1") }));
        const back = await a.act(a.ti, () => a.dex.connect(a.ti).tokenToEth(front.token));
        const profit = front.eth + back.eth;
        expect(victim.token).to.be.lessThan(quote);
        expect(profit).to.be.greaterThan(0n);
        log(`no limit: victim ${show(victim.token)} BAL instead of ${show(quote)}, attacker ${show(profit)} ETH`);

        // With a limit: the victim accepts at most 1% less than the quote, so the transaction is cancelled
        const b = await setup();
        const minOut = (quote * 99n) / 100n;
        const frontB = await b.act(b.ti, () => b.dex.connect(b.ti).ethToToken({ value: eth(size) }));
        await expect(
          b.dex.connect(b.chi).swapEthForTokens(minOut, FAR, { value: eth("1") }),
        ).to.be.revertedWithCustomError(b.dex, "SlippageExceeded");
        const backB = await b.act(b.ti, () => b.dex.connect(b.ti).tokenToEth(frontB.token));
        const loss = frontB.eth + backB.eth;
        expect(loss).to.be.lessThan(0n);
        log(`1% limit: victim's swap cancelled, attacker ${show(loss)} ETH`);
      });
    }

    it("token to ETH is protected as well", async function () {
      const s = await setup();
      const quote: bigint = await s.dex.price(eth("1"), await s.tokenReserve(), await s.ethReserve());
      const minOut = (quote * 99n) / 100n;
      await s.dex.connect(s.ti).tokenToEth(eth("1"));
      await expect(s.dex.connect(s.chi).swapTokensForEth(eth("1"), minOut, FAR)).to.be.revertedWithCustomError(
        s.dex,
        "SlippageExceeded",
      );
    });

    it("normal swaps still work at the quoted price", async function () {
      const s = await setup();
      const quoteBuy: bigint = await s.dex.price(eth("1"), await s.ethReserve(), await s.tokenReserve());
      const buy = await s.act(s.chi, () => s.dex.connect(s.chi).swapEthForTokens(quoteBuy, FAR, { value: eth("1") }));
      expect(buy.token).to.equal(quoteBuy);
      const quoteSell: bigint = await s.dex.price(buy.token, await s.tokenReserve(), await s.ethReserve());
      const sell = await s.act(s.chi, () => s.dex.connect(s.chi).swapTokensForEth(buy.token, quoteSell, FAR));
      expect(sell.eth).to.equal(quoteSell);
    });

    it("known limit: a minimum of 0 gives no protection", async function () {
      const s = await setup();
      await s.dex.connect(s.ti).ethToToken({ value: eth("1") });
      const victim = await s.act(s.chi, () => s.dex.connect(s.chi).swapEthForTokens(0, FAR, { value: eth("1") }));
      expect(victim.token).to.be.closeTo(eth("0.594"), eth("0.0001"));
    });
  });

  describe("Security 2: adding liquidity", function () {
    it("pool ratio moved by an ETH swap: minLiquidity stops it", async function () {
      // Basic function: Chi deposits at the manipulated ratio
      const a = await setup();
      const front = await a.act(a.ti, () => a.dex.connect(a.ti).ethToToken({ value: eth("5") }));
      const paid = await a.act(a.chi, () => a.dex.connect(a.chi).deposit({ value: eth("5") }));
      const amount = await a.tokensToBalance();
      const back = await a.act(a.ti, () => a.dex.connect(a.ti).tokenToEth(amount));
      const chiPaid = -(paid.eth + paid.token);
      const chiHas = await a.shareValue(a.chi);
      const profit = front.eth + front.token + back.eth + back.token;
      expect(chiHas).to.be.lessThan(chiPaid);
      expect(profit).to.be.greaterThan(0n);
      log(`no limit: Chi pays ${show(chiPaid)}, share worth ${show(chiHas)}, attacker ${show(profit)}`);

      const b = await setup();
      await b.dex.connect(b.ti).ethToToken({ value: eth("5") });
      await expect(
        b.dex.connect(b.chi).addLiquidity(eth("5.05"), eth("4.95"), FAR, { value: eth("5") }),
      ).to.be.revertedWithCustomError(b.dex, "SlippageExceeded");
      expect(await b.token.balanceOf(b.chi.address)).to.equal(eth("100"));
      log("with limits: deposit cancelled, Chi keeps everything");
    });

    it("pool ratio moved by a token swap: maxTokens stops it", async function () {
      const s = await setup();
      await s.dex.connect(s.ti).tokenToEth(eth("5"));
      await expect(
        s.dex.connect(s.chi).addLiquidity(eth("5.05"), eth("4.95"), FAR, { value: eth("5") }),
      ).to.be.revertedWithCustomError(s.dex, "TooManyTokensRequired");
    });

    it("nearly empty pool: a deposit worth 0 liquidity is refused", async function () {
      // An (here the attacker) opens the pool with 1 wei, then a swap adds 2 ETH
      const s = await setup({ ethPool: 1n, tokenPool: "1" });
      await s.dex.connect(s.an).ethToToken({ value: eth("2") });
      await expect(s.dex.connect(s.chi).deposit({ value: eth("1") })).to.be.revertedWithCustomError(
        s.dex,
        "ZeroLiquidityMinted",
      );
    });

    it("normal add and remove still work", async function () {
      const s = await setup();
      const added = await s.act(s.chi, () =>
        s.dex.connect(s.chi).addLiquidity(eth("5.05"), eth("4.95"), FAR, { value: eth("5") }),
      );
      expect(added.eth).to.equal(-eth("5"));
      expect(await s.dex.getLiquidity(s.chi.address)).to.equal(eth("5"));
      const removed = await s.act(s.chi, () =>
        s.dex.connect(s.chi).removeLiquidity(eth("5"), eth("4.95"), eth("4.95"), FAR),
      );
      expect(removed.eth).to.be.closeTo(eth("5"), 10n);
      expect(removed.token).to.be.closeTo(eth("5"), 10n);
    });

    it("removeLiquidity refuses an unexpected mix of ETH and tokens", async function () {
      const s = await setup();
      await s.dex.connect(s.ti).ethToToken({ value: eth("5") });
      await expect(
        s.dex.connect(s.an).removeLiquidity(eth("5"), eth("4.95"), eth("4.95"), FAR),
      ).to.be.revertedWithCustomError(s.dex, "SlippageExceeded");
    });
  });

  describe("Security 3: deadline", function () {
    it("all four protected functions refuse an expired transaction", async function () {
      const s = await setup();
      const dex = s.dex.connect(s.chi);
      const expired = (await ethers.provider.getBlock("latest"))!.timestamp - 1;
      const calls = [
        () => dex.swapEthForTokens(0, expired, { value: eth("1") }),
        () => dex.swapTokensForEth(eth("1"), 0, expired),
        () => dex.addLiquidity(eth("10"), 0, expired, { value: eth("1") }),
        () => dex.removeLiquidity(0, 0, 0, expired),
      ];
      for (const call of calls) await expect(call()).to.be.revertedWithCustomError(s.dex, "DeadlineExpired");
    });
  });

  describe("Security 4: gas cost of the limits", function () {
    // Every call starts from the same state: Chi already provides liquidity and holds tokens
    const gasOf = async (send: (dex: any) => Promise<any>): Promise<bigint> => {
      const s = await setup();
      const dex = s.dex.connect(s.chi);
      await dex.deposit({ value: eth("2") });
      return (await (await send(dex)).wait()).gasUsed;
    };
    const cases: [string, (dex: any) => Promise<any>, string, (dex: any) => Promise<any>][] = [
      [
        "ethToToken",
        dex => dex.ethToToken({ value: eth("1") }),
        "swapEthForTokens",
        dex => dex.swapEthForTokens(1, FAR, { value: eth("1") }),
      ],
      [
        "tokenToEth",
        dex => dex.tokenToEth(eth("1")),
        "swapTokensForEth",
        dex => dex.swapTokensForEth(eth("1"), 1, FAR),
      ],
      [
        "deposit",
        dex => dex.deposit({ value: eth("1") }),
        "addLiquidity",
        dex => dex.addLiquidity(eth("10"), 1, FAR, { value: eth("1") }),
      ],
      ["withdraw", dex => dex.withdraw(eth("1")), "removeLiquidity", dex => dex.removeLiquidity(eth("1"), 1, 1, FAR)],
    ];
    for (const [basicName, basic, safeName, safe] of cases) {
      it(`${basicName} and ${safeName}`, async function () {
        const withoutLimits = await gasOf(basic);
        const withLimits = await gasOf(safe);
        log(`${basicName}: ${withoutLimits} gas; ${safeName}: ${withLimits} gas`);
        expect(withLimits - withoutLimits).to.be.lessThan(1000n);
      });
    }
  });
});
