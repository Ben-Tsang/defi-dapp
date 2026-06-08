import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import {
  FaArrowDown,
  FaChartLine,
  FaChevronDown,
  FaCircleInfo,
  FaRotate,
  FaShieldHalved,
  FaWallet,
} from "react-icons/fa6";
import {
  CONTRACT_CONFIGS,
  RPC_URLS,
  normalizeChainId,
} from "@/js/utils/contract";
import { useWallet } from "@/context/WalletContext";
import {
  getTokenAddress,
  getTokenBySymbol,
  getTokensByChain,
} from "@/js/utils/token";

const DEFAULT_CHAIN_ID = "0x7a69";

function getAbi(config) {
  return config?.abi?.abi || config?.abi || config;
}

function formatAmount(value, decimals = 6) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0.00";
  if (numeric >= 1_000_000) return `${(numeric / 1_000_000).toFixed(2)}M`;
  if (numeric >= 1_000) return `${(numeric / 1_000).toFixed(2)}K`;
  return numeric.toFixed(decimals).replace(/\.?0+$/, "") || "0";
}

function TokenSelect({ value, options, onChange }) {
  return (
    <div className="relative shrink-0">
      <select
        value={value}
        onChange={onChange}
        className="h-11 min-w-[126px] appearance-none rounded-lg border border-slate-700 bg-slate-900 py-0 pl-3 pr-9 text-sm font-black text-white outline-none transition hover:border-slate-500 focus:border-cyan-400"
      >
        {options.map((symbol) => (
          <option key={symbol} value={symbol}>
            {symbol}
          </option>
        ))}
      </select>
      <FaChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

function Metric({ label, value, tone = "text-white" }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 text-sm font-bold ${tone}`}>{value}</div>
    </div>
  );
}

function TokenTrading() {
  const { walletData, getLatestContract, getLatestSigner, refreshBalance } =
    useWallet();

  const [payToken, setPayToken] = useState("WETH");
  const [receiveToken, setReceiveToken] = useState("BTS");
  const [payAmount, setPayAmount] = useState("1");
  const [receiveAmount, setReceiveAmount] = useState("0.00");
  const [minReceiveAmount, setMinReceiveAmount] = useState("0.00");
  const [slippage, setSlippage] = useState("0.00");
  const [slippageTolerance, setSlippageTolerance] = useState(0.5);
  const [tokenSymbols, setTokenSymbols] = useState([]);
  const [poolState, setPoolState] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const activeChainId = useMemo(
    () =>
      walletData?.chainId
        ? normalizeChainId(walletData.chainId)
        : DEFAULT_CHAIN_ID,
    [walletData?.chainId],
  );

  const readProvider = useMemo(
    () =>
      new ethers.JsonRpcProvider(
        RPC_URLS[activeChainId] || RPC_URLS[DEFAULT_CHAIN_ID],
        Number(activeChainId),
        { staticNetwork: true },
      ),
    [activeChainId],
  );

  const handleSlippageChange = (val) => {
    let num = Number(val);
    if (Number.isNaN(num)) num = 0.5;
    if (num < 0.1) num = 0.1;
    if (num > 10) num = 10;
    setSlippageTolerance(num);
  };

  useEffect(() => {
    const symbols = getTokensByChain(activeChainId).map((t) => t.symbol);
    if (!symbols.includes("ETH")) symbols.unshift("ETH");
    setTokenSymbols(symbols);
  }, [activeChainId]);

  const calculateOutput = useCallback(async () => {
    if (!payAmount || Number(payAmount) <= 0 || payToken === receiveToken) {
      setReceiveAmount("0.00");
      setMinReceiveAmount("0.00");
      setSlippage("0.00");
      return;
    }

    setQuoteLoading(true);
    try {
      if (
        (payToken === "ETH" && receiveToken === "WETH") ||
        (payToken === "WETH" && receiveToken === "ETH")
      ) {
        setReceiveAmount(payAmount);
        setMinReceiveAmount(payAmount);
        setSlippage("0.00");
        setPoolState(null);
        return;
      }

      const routerAddress = CONTRACT_CONFIGS.AMMRouter.addresses[activeChainId];
      const factoryAddress = CONTRACT_CONFIGS.AMMFactory.addresses[activeChainId];
      const payAddr = getTokenAddress(payToken, activeChainId);
      const recvAddr = getTokenAddress(receiveToken, activeChainId);

      if (!routerAddress || !factoryAddress || !payAddr || !recvAddr) {
        setReceiveAmount("0.00");
        setMinReceiveAmount("0.00");
        setSlippage("0.00");
        setPoolState(null);
        return;
      }

      const router = new ethers.Contract(
        routerAddress,
        getAbi(CONTRACT_CONFIGS.AMMRouter),
        readProvider,
      );
      const factory = new ethers.Contract(
        factoryAddress,
        getAbi(CONTRACT_CONFIGS.AMMFactory),
        readProvider,
      );
      const pairAddr = await factory.getPair(payAddr, recvAddr);

      if (pairAddr === ethers.ZeroAddress) {
        setReceiveAmount("0.00");
        setMinReceiveAmount("0.00");
        setSlippage("0.00");
        setPoolState(null);
        return;
      }

      const payDecimals = getTokenBySymbol(payToken)?.decimals ?? 18;
      const recvDecimals = getTokenBySymbol(receiveToken)?.decimals ?? 18;
      const amountIn = ethers.parseUnits(payAmount, payDecimals);
      const amounts = await router.getAmountsOut(amountIn, [payAddr, recvAddr]);
      const amountOut = amounts[1];
      const realReceiveFormatted = ethers.formatUnits(amountOut, recvDecimals);

      const pair = new ethers.Contract(
        pairAddr,
        getAbi(CONTRACT_CONFIGS.AMMPair),
        readProvider,
      );
      const [res0, res1] = await pair.getReserves();
      const token0 = await pair.token0();
      const [reserveIn, reserveOut] =
        payAddr.toLowerCase() === token0.toLowerCase()
          ? [res0, res1]
          : [res1, res0];
      const reserveInFloat = parseFloat(
        ethers.formatUnits(reserveIn, payDecimals),
      );
      const reserveOutFloat = parseFloat(
        ethers.formatUnits(reserveOut, recvDecimals),
      );
      const price = reserveInFloat > 0 ? reserveOutFloat / reserveInFloat : 0;
      const idealReceive = Number(payAmount) * price;
      const realReceive = parseFloat(realReceiveFormatted);
      const realSlippage =
        idealReceive > 0
          ? (((idealReceive - realReceive) / idealReceive) * 100).toFixed(2)
          : "0.00";

      setReceiveAmount(formatAmount(realReceiveFormatted, 8));
      setMinReceiveAmount(
        formatAmount(realReceive * (1 - slippageTolerance / 100), 8),
      );
      setSlippage(realSlippage);
      setPoolState({
        pairAddr,
        price,
        reserveIn: reserveInFloat,
        reserveOut: reserveOutFloat,
      });
    } catch (err) {
      console.error("Calculate swap output failed", err);
      setReceiveAmount("0.00");
      setMinReceiveAmount("0.00");
      setSlippage("0.00");
      setPoolState(null);
    } finally {
      setQuoteLoading(false);
    }
  }, [
    activeChainId,
    payAmount,
    payToken,
    readProvider,
    receiveToken,
    slippageTolerance,
  ]);

  useEffect(() => {
    calculateOutput();
  }, [calculateOutput]);

  const handleSwap = useCallback(async () => {
    try {
      const latestSigner = getLatestSigner();
      if (!latestSigner) return alert("请先连接钱包");
      if (!payAmount || Number(payAmount) <= 0) return alert("请输入有效数量");
      if (payToken === receiveToken) return alert("支付币和接收币不能相同");

      const payDecimals =
        payToken === "ETH" ? 18 : getTokenBySymbol(payToken)?.decimals ?? 18;
      const recvDecimals =
        receiveToken === "ETH"
          ? 18
          : getTokenBySymbol(receiveToken)?.decimals ?? 18;
      const amountIn = ethers.parseUnits(payAmount, payDecimals);
      const minReceive = ethers.parseUnits(minReceiveAmount, recvDecimals);

      if (parseFloat(slippage) > slippageTolerance + 0.01) {
        return alert(`褰撳墠浠锋牸褰卞搷 ${slippage}% 宸茶秴杩囧蹇嶆粦鐐?${slippageTolerance}%`);
      }

      if (payToken === "ETH" && receiveToken === "WETH") {
        const weth = getLatestContract("WETH");
        const tx = await weth.deposit({ value: amountIn });
        await tx.wait();
        refreshBalance();
        return alert("兑换成功");
      }

      if (payToken === "WETH" && receiveToken === "ETH") {
        const weth = getLatestContract("WETH");
        const tx = await weth.withdraw(amountIn);
        await tx.wait();
        refreshBalance();
        return alert("鍏戞崲鎴愬姛");
      }

      if (payToken === "ETH" || receiveToken === "ETH") {
        return alert("AMM 池使用 WETH 交易，请先将 ETH 包装成 WETH");
      }

      const router = getLatestContract("AMMRouter");
      const routerAddress = CONTRACT_CONFIGS.AMMRouter.addresses[activeChainId];
      const payAddr = getTokenAddress(payToken, activeChainId);
      const recvAddr = getTokenAddress(receiveToken, activeChainId);

      if (!router || !routerAddress || !payAddr || !recvAddr) {
        return alert("当前网络缺少兑换合约或代币配置");
      }

      const payTokenContract = new ethers.Contract(
        payAddr,
        getAbi(CONTRACT_CONFIGS.ERC20),
        latestSigner,
      );
      const userAddress = await latestSigner.getAddress();
      const allowance = await payTokenContract.allowance(userAddress, routerAddress);

      if (allowance < amountIn) {
        const approveTx = await payTokenContract.approve(
          routerAddress,
          ethers.MaxUint256,
        );
        await approveTx.wait();
      }

      const deadline = Math.floor(Date.now() / 1000) + 1200;
      const tx = await router.swapExactTokensForTokens(
        amountIn,
        minReceive,
        [payAddr, recvAddr],
        userAddress,
        deadline,
      );

      await tx.wait();
      refreshBalance();
      alert("兑换成功");
    } catch (err) {
      console.error("Swap failed", err);
      alert("兑换失败：" + (err.shortMessage || err.message || "未知错误"));
    }
  }, [
    activeChainId,
    getLatestContract,
    getLatestSigner,
    minReceiveAmount,
    payAmount,
    payToken,
    receiveToken,
    refreshBalance,
    slippage,
    slippageTolerance,
  ]);

  const switchTokens = () => {
    setPayToken(receiveToken);
    setReceiveToken(payToken);
  };

  useEffect(() => {
    if (tokenSymbols.length === 0) return;
    const options = tokenSymbols.filter((t) => t !== payToken);
    if (!options.includes(receiveToken)) setReceiveToken(options[0]);
  }, [payToken, receiveToken, tokenSymbols]);

  const receiveOptions = tokenSymbols.filter((t) => t !== payToken);
  const swapDisabled = parseFloat(slippage) > slippageTolerance;
  const riskTone = swapDisabled ? "text-rose-300" : "text-emerald-300";

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Spot Swap
          </div>
          <h1 className="mt-1 text-3xl font-black text-white">代币交易</h1>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Hardhat Local
        </div>
      </div>

      <div className="mx-auto max-w-4xl">
        <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-slate-950/30">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">即时兑换</h2>
              <p className="text-sm text-slate-400">输入支付数量，系统按链上储备实时计算接收数量。</p>
            </div>
            <label className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 md:w-auto">
              <span className="text-xs font-semibold text-slate-400">容忍滑点</span>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="10"
                  value={slippageTolerance}
                  onChange={(e) => handleSlippageChange(e.target.value)}
                  className="w-16 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-right text-sm font-bold text-white outline-none focus:border-cyan-400"
                />
                <span className="text-xs text-slate-400">%</span>
              </span>
            </label>
          </div>

          <div className="rounded-lg border border-cyan-500/20 bg-slate-950/80 p-4">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-400">
              <span>支付币</span>
              <span>可输入数量</span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="0.0"
                className="min-w-0 flex-1 bg-transparent text-3xl font-black text-white outline-none"
              />
              <TokenSelect
                value={payToken}
                options={tokenSymbols}
                onChange={(e) => setPayToken(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-center py-3">
            <button
              type="button"
              onClick={switchTokens}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-cyan-400 hover:text-white"
              title="切换方向"
            >
              <FaArrowDown />
            </button>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 opacity-95">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>接收币</span>
              <span>只读报价，随支付数量自动更新</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1 truncate text-3xl font-black text-slate-200">
                {quoteLoading ? (
                  <span className="inline-flex items-center gap-2 text-lg text-slate-400">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
                    报价中
                  </span>
                ) : (
                  receiveAmount
                )}
              </div>
              <TokenSelect
                value={receiveToken}
                options={receiveOptions}
                onChange={(e) => setReceiveToken(e.target.value)}
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 text-sm text-slate-300 md:grid-cols-3">
            <Metric label="最少接收" value={`${minReceiveAmount} ${receiveToken}`} />
            <Metric label="价格影响" value={`${slippage}%`} tone={riskTone} />
            <Metric
              label="池内价格"
              value={`${poolState?.price ? formatAmount(poolState.price, 6) : "--"} ${receiveToken}/${payToken}`}
            />
          </div>

          <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-100">
            <div className="flex items-start gap-2">
              <FaCircleInfo className="mt-0.5 shrink-0 text-amber-300" />
              <span>
                当前容忍滑点为 {slippageTolerance}%，最少接收为 {minReceiveAmount} {receiveToken}。
                兑换前请确认池子储备和价格影响。
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            disabled={swapDisabled}
            className={`mt-4 h-12 w-full rounded-lg text-sm font-black text-white transition ${
              swapDisabled
                ? "cursor-not-allowed bg-slate-700 text-slate-400"
                : "bg-blue-600 hover:bg-blue-500"
            }`}
          >
            {swapDisabled ? "价格影响超过容忍滑点" : "立即兑换"}
          </button>
        </section>

      </div>
    </div>
  );
}

export default TokenTrading;
