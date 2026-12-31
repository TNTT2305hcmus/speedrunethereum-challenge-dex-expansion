"use client";

import { useEffect, useRef, useState } from "react";
import {
  Curve,
  LiquidityCard,
  ProtectionSettings,
  SwapCard,
  SwapDirection,
  parseDeadlineMinutes,
  parseSlippageBps,
} from "./_components";
import { useDexPool } from "./_hooks/useDexPool";
import { Address } from "@scaffold-ui/components";
import type { NextPage } from "next";
import { formatEther } from "viem";
import { formatAmount, parseAmount } from "~~/utils/dex";

const toNumber = (value: bigint | undefined) => Number(formatEther(value ?? 0n));

const Dex: NextPage = () => {
  const pool = useDexPool();
  const [slippage, setSlippage] = useState("1");
  const [deadline, setDeadline] = useState("10");
  const [direction, setDirection] = useState<SwapDirection>("ethToToken");
  const [swapAmount, setSwapAmount] = useState("");

  const curveWrapRef = useRef<HTMLDivElement>(null);
  const [curveSize, setCurveSize] = useState(500);

  useEffect(() => {
    const el = curveWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect?.width ?? 0;
      if (!Number.isFinite(width) || width <= 0) return;
      // Keep the chart (and its 34px of padding and border) from causing horizontal overflow.
      setCurveSize(Math.max(220, Math.min(500, Math.floor(width) - 34)));
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const slippageBps = parseSlippageBps(slippage);
  const deadlineMinutes = parseDeadlineMinutes(deadline);
  const previewAmount = toNumber(parseAmount(swapAmount));

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-center text-4xl font-bold">⚖️ Balloons DEX</h1>
      <p className="text-center mt-2 mb-8">
        Every transaction here carries your limits. If the price moves too far, it is cancelled instead of filled.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-6 min-w-0">
          <ProtectionSettings
            slippage={slippage}
            onSlippageChange={setSlippage}
            deadline={deadline}
            onDeadlineChange={setDeadline}
          />
          <SwapCard
            pool={pool}
            slippageBps={slippageBps}
            deadlineMinutes={deadlineMinutes}
            direction={direction}
            onDirectionChange={next => {
              setDirection(next);
              setSwapAmount("");
            }}
            amount={swapAmount}
            onAmountChange={setSwapAmount}
          />
          <LiquidityCard pool={pool} slippageBps={slippageBps} deadlineMinutes={deadlineMinutes} />
        </div>

        <div className="space-y-6 min-w-0">
          <section className="bg-base-100 shadow-lg shadow-secondary border-8 border-secondary p-6 space-y-2">
            <h2 className="text-2xl font-semibold">🏦 Pool</h2>
            <Address address={pool.dexAddress} />
            <p className="my-2 text-lg font-semibold">
              {formatAmount(pool.ethReserve)} ETH + {formatAmount(pool.tokenReserve)} BAL
            </p>
            <p className="my-2 text-sm">Total liquidity: {formatAmount(pool.totalLiquidity)}</p>
          </section>
          <div ref={curveWrapRef} className="flex justify-center w-full min-w-0">
            <Curve
              addingEth={direction === "ethToToken" ? previewAmount : 0}
              addingToken={direction === "tokenToEth" ? previewAmount : 0}
              ethReserve={toNumber(pool.ethReserve)}
              tokenReserve={toNumber(pool.tokenReserve)}
              width={curveSize}
              height={curveSize}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dex;
