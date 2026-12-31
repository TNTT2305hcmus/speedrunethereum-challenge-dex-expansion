"use client";

import Link from "next/link";
import { Address } from "@scaffold-ui/components";
import type { NextPage } from "next";
import { useDeployedContractInfo, useTargetNetwork } from "~~/hooks/scaffold-eth";

const IMPROVEMENTS = [
  {
    risk: "Sandwich attack",
    before: "A swap ran at any price",
    after: "swapEthForTokens and swapTokensForEth revert below your minimum",
  },
  {
    risk: "Re-entrancy",
    before: "ETH was sent before tokens, so a receiver could swap at a broken price",
    after: "Every function that moves funds is locked, and ETH is sent last",
  },
  {
    risk: "Liquidity provider traps",
    before: "A deposit accepted any pool ratio, even for 0 liquidity",
    after: "addLiquidity checks a maximum and a minimum, and 0 liquidity is refused",
  },
  {
    risk: "Stale transactions",
    before: "A transaction could run hours later",
    after: "The four protected functions refuse to run after their deadline",
  },
];

const Home: NextPage = () => {
  const { targetNetwork } = useTargetNetwork();
  const { data: dexInfo } = useDeployedContractInfo({ contractName: "DEX" });
  const { data: balloonsInfo } = useDeployedContractInfo({ contractName: "Balloons" });

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-12 space-y-12">
      <section className="text-center">
        <h1 className="text-4xl font-bold">⚖️ Balloons DEX</h1>
        <p className="text-lg max-w-2xl mx-auto">
          An x · y = k exchange between ETH and Balloons (BAL). It extends the Speedrun Ethereum “Build a DEX” challenge
          with protections against the attacks its sample solution is open to.
        </p>
        <Link href="/dex" className="btn btn-accent">
          Open the DEX
        </Link>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-center">What changed</h2>
        <div className="overflow-x-auto shadow-lg bg-base-100">
          <table className="table">
            <thead>
              <tr className="bg-primary text-primary-content">
                <th>Risk</th>
                <th>Sample solution</th>
                <th>This DEX</th>
              </tr>
            </thead>
            <tbody>
              {IMPROVEMENTS.map(({ risk, before, after }) => (
                <tr key={risk}>
                  <td className="font-semibold">{risk}</td>
                  <td>{before}</td>
                  <td>{after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-center">
          The challenge&apos;s basic functions are still in the contract and accept any price. This site never uses
          them.
        </p>
      </section>

      <section className="flex flex-col items-center gap-3">
        <h2 className="text-2xl font-bold">Contracts on {targetNetwork.name}</h2>
        <div className="flex flex-wrap justify-center gap-x-10 gap-y-3">
          <div className="flex items-center gap-2">
            DEX <Address address={dexInfo?.address} chain={targetNetwork} />
          </div>
          <div className="flex items-center gap-2">
            Balloons <Address address={balloonsInfo?.address} chain={targetNetwork} />
          </div>
        </div>
        <p className="text-sm my-0">Coursework on a test network. Not audited, do not use with real funds.</p>
      </section>
    </div>
  );
};

export default Home;
