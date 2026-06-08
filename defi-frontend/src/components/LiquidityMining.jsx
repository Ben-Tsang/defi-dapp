import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { formatAddress } from "@/js/utils/format";
import {
  getAllContractConfigsForChain,
  getContractConfig,
} from "@/js/utils/contract";
import {
  FaBahtSign,
  FaWallet,
  FaCheck,
  FaCopy,
  FaArrowRight,
  FaRegCircleQuestion,
  FaCirclePlus,
  FaCoins,
  FaSackDollar,
  FaRightFromBracket,
  FaUnlockKeyhole,
} from "react-icons/fa6";
import authApi from "@/js/api/auth";
import { useWallet } from "@/context/WalletContext";
import { ethers, parseUnits } from "ethers";
import { CONTRACT_CONFIGS, RPC_URLS, normalizeChainId } from "@/js/utils/contract.js";

const DEFAULT_CHAIN_ID = "0x7a69";
const DAY_SECONDS = 24 * 60 * 60;
const YEAR_SECONDS = 365 * DAY_SECONDS;
const STABLE_SYMBOLS = new Set(["SBC", "USDC", "USDT", "DAI"]);

function getAbi(config) {
  return config?.abi?.abi || config?.abi || config;
}

function getPairAbi() {
  return [
    ...getAbi(CONTRACT_CONFIGS.AMMPair),
    ...getAbi(CONTRACT_CONFIGS.ERC20),
  ];
}

function MetricLabel({ children, tooltip }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span>{children}</span>
      <span className="group relative inline-flex">
        <FaRegCircleQuestion className="h-3 w-3 text-slate-500 transition-colors group-hover:text-slate-300" />
        <span className="pointer-events-none absolute left-1/2 top-full z-[9999] mt-2 hidden w-72 -translate-x-1/2 whitespace-normal rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-left text-xs leading-relaxed text-slate-200 shadow-2xl group-hover:block">
          {tooltip}
        </span>
      </span>
    </span>
  );
}

function formatDisplayNumber(value, digits = 4) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0.00";
  if (numeric === 0) return "0.00";
  if (numeric >= 1_000_000) return `${(numeric / 1_000_000).toFixed(2)}M`;
  if (numeric >= 1_000) return `${(numeric / 1_000).toFixed(2)}K`;
  if (numeric < 0.0001) return numeric.toExponential(2);
  return numeric.toFixed(digits).replace(/\.?0+$/, "");
}

function LiquidityMining() {
  // 浠庨挶鍖呬笂涓嬫枃鑾峰彇杩炴帴鐘舵€併€佺鍚嶅櫒銆佸悎绾﹀伐鍏风瓑
  const {
    walletData,
    loading,
    connect,
    disconnect,
    getLatestSigner,
    getLatestContract,
  } = useWallet();

  const [pairs, setPairs] = useState([]);
  const [fallbackPairs, setFallbackPairs] = useState([]);
  const [platformStats, setPlatformStats] = useState({
    volume24h: "0.00",
    tvl: "0.00",
    activeUsers24h: "0",
    averageApy: "--%",
  });
  // AMM 宸ュ巶鍚堢害瀹炰緥
  const [factoryContract, setFactoryContract] = useState(null);
  // 鍔犺浇鐘舵€?
  const [isLoading, setIsLoading] = useState(false);
  // 鐭挎睜 PID
  const [pid, setPid] = useState(0);

  // 鎻愬彇濂栧姳寮圭獥鏁版嵁
  const [rewardModal, setRewardModal] = useState({
    pairAddress: "",
    pairSymbol: "",
    rewardToken: "REWARD",
    pendingReward: "0.00",
  });

  // 璐ㄦ娂 LP 寮圭獥鏁版嵁
  const [stakeModal, setStakeModal] = useState({
    pairAddress: "",
    pairSymbol: "",
    maxStake: "0",
  });
  const [stakeAmount, setStakeAmount] = useState("");

  // 鍙栨秷璐ㄦ娂锛堟彁鍙栬川鎶硷級寮圭獥鐘舵€?
  const [unstakeModal, setUnstakeModal] = useState({
    pairAddress: "",
    pairSymbol: "",
    maxUnstake: "0",
  });
  const [unstakeAmount, setUnstakeAmount] = useState("");

  // 娣诲姞娴佸姩鎬ф椂鐨勪袱绉嶄唬甯佹暟閲?
  const [token0Amount, setToken0Amount] = useState(0);
  const [token1Amount, setToken1Amount] = useState(0);

  // 绉婚櫎娴佸姩鎬ф椂鐨?LP 鏁伴噺
  const [lpRemoveAmount, setLpRemoveAmount] = useState("");

  // 閫氱敤寮圭獥鏁版嵁锛堟坊鍔?鍙栧嚭娴佸姩鎬у叡鐢級
  const [modalData, setModalData] = useState({
    pairAddress: "",
    pairSymbol: "",
    token0: null,
    token1: null,
    liquidity: 0,
  });

  const getActiveChainId = useCallback(() => {
    const chainId = walletData?.chainId ? normalizeChainId(walletData.chainId) : DEFAULT_CHAIN_ID;
    return CONTRACT_CONFIGS.AMMFactory.addresses[chainId] ? chainId : DEFAULT_CHAIN_ID;
  }, [walletData?.chainId]);

  const getReadProvider = useCallback(() => {
    const chainId = getActiveChainId();
    return new ethers.JsonRpcProvider(
      RPC_URLS[chainId] || RPC_URLS[DEFAULT_CHAIN_ID],
      Number(chainId),
      { staticNetwork: true },
    );
  }, [getActiveChainId]);

  const emptyMiningInfo = {
    stakedLP: "0",
    stakedLPWei: "0",
    lockEndTime: 0,
    pendingReward: "0",
    isPoolConfigured: false,
  };

  const sameAddress = (a, b) => {
    if (!a || !b) return false;
    return a.toLowerCase() === b.toLowerCase();
  };

  const getMasterChefContract = (runner = getReadProvider()) => {
    const chainId = getActiveChainId();
    const masterChefConfig = getContractConfig(chainId, "MasterChef");
    if (!masterChefConfig?.address) return null;
    return new ethers.Contract(
      masterChefConfig.address,
      getAbi(masterChefConfig.abi),
      runner,
    );
  };

  const resolveMiningPool = async (pairAddress, miningContract) => {
    if (!pairAddress || !miningContract) return null;

    const pid = await miningContract.lpTokenToPid(pairAddress);
    const pool = await miningContract.getPoolInfo(pid);
    const lpToken = pool[0];

    if (!sameAddress(lpToken, pairAddress)) return null;
    return { pid, pool };
  };

  const compactNumber = (value, fractionDigits = 2) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return "--";
    if (Math.abs(num) >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(fractionDigits)}B`;
    if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(fractionDigits)}M`;
    if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(fractionDigits)}K`;
    return num.toFixed(fractionDigits);
  };

  const formatUsd = (value) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return "--";
    return `$${compactNumber(value)}`;
  };

  const formatPercent = (value) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return "--%";
    return `${value.toFixed(2)}%`;
  };

  const addTokenTotal = (totals, token, amount) => {
    if (!token?.address || !Number.isFinite(amount) || amount <= 0) return;
    const key = token.address.toLowerCase();
    totals[key] = {
      symbol: token.symbol,
      amount: (totals[key]?.amount || 0) + amount,
    };
  };

  const formatTokenTotals = (tokenTotals) => {
    const values = Object.values(tokenTotals)
      .filter((item) => item.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 2);

    if (!values.length) return "0.00";
    return values
      .map((item) => `${compactNumber(item.amount)} ${item.symbol}`)
      .join(" / ");
  };

  const findBlockByTimestamp = async (provider, targetTimestamp) => {
    const latestNumber = await provider.getBlockNumber();
    const latestBlock = await provider.getBlock(latestNumber);
    if (!latestBlock || latestBlock.timestamp <= targetTimestamp) return 0;

    let low = 0;
    let high = latestNumber;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const block = await provider.getBlock(mid);
      if (!block || block.timestamp < targetTimestamp) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    return low;
  };

  const getPairActivity24h = async (pairContract, fromBlock) => {
    try {
      const swapLogs = await pairContract.queryFilter(
        pairContract.filters.Swap(),
        fromBlock,
        "latest",
      );
      const activeUsers = new Set();
      let volume0Raw = 0n;
      let volume1Raw = 0n;

      swapLogs.forEach((log) => {
        activeUsers.add(log.args.sender.toLowerCase());
        volume0Raw += log.args.amount0In + log.args.amount0Out;
        volume1Raw += log.args.amount1In + log.args.amount1Out;
      });

      return {
        activeUsers,
        volume0Raw,
        volume1Raw,
        fee0Raw: (volume0Raw * 3n) / 1000n,
        fee1Raw: (volume1Raw * 3n) / 1000n,
      };
    } catch (err) {
      console.error("鑾峰彇 24h 浜ゆ槗浜嬩欢澶辫触", err);
      return {
        activeUsers: new Set(),
        volume0Raw: 0n,
        volume1Raw: 0n,
        fee0Raw: 0n,
        fee1Raw: 0n,
      };
    }
  };

  const getPoolMetrics = async (pairAddress, miningContract, readProvider) => {
    const empty = {
      poolConfigured: false,
      pid: null,
      allocPoint: 0n,
      totalAllocPoint: 0n,
      rewardPerSecond: 0n,
      stakedLPRaw: 0n,
    };

    try {
      if (!miningContract) return empty;
      const miningPool = await resolveMiningPool(pairAddress, miningContract);
      if (!miningPool) return empty;

      const [chefAddress, totalAllocPoint, rewardPerSecond] = await Promise.all([
        miningContract.getAddress(),
        miningContract.totalAllocPoint(),
        miningContract.rewardPerSecond(),
      ]);
      const pairContract = new ethers.Contract(pairAddress, getPairAbi(), readProvider);
      const stakedLPRaw = await pairContract.balanceOf(chefAddress);

      return {
        poolConfigured: true,
        pid: miningPool.pid,
        allocPoint: miningPool.pool[1],
        totalAllocPoint,
        rewardPerSecond,
        stakedLPRaw,
      };
    } catch (err) {
      console.error("鑾峰彇鐭挎睜缁熻澶辫触", err);
      return empty;
    }
  };

  const inferTokenPrices = (pairsData) => {
    const prices = {};

    pairsData.forEach((pair) => {
      if (STABLE_SYMBOLS.has(pair.token0.symbol)) prices[pair.token0.address.toLowerCase()] = 1;
      if (STABLE_SYMBOLS.has(pair.token1.symbol)) prices[pair.token1.address.toLowerCase()] = 1;
    });

    for (let i = 0; i < pairsData.length * 2; i++) {
      let changed = false;
      pairsData.forEach((pair) => {
        const r0 = Number(pair.reserves.reserve0) || 0;
        const r1 = Number(pair.reserves.reserve1) || 0;
        if (r0 <= 0 || r1 <= 0) return;

        const key0 = pair.token0.address.toLowerCase();
        const key1 = pair.token1.address.toLowerCase();

        if (prices[key0] && !prices[key1]) {
          prices[key1] = (r0 * prices[key0]) / r1;
          changed = true;
        }
        if (prices[key1] && !prices[key0]) {
          prices[key0] = (r1 * prices[key1]) / r0;
          changed = true;
        }
      });
      if (!changed) break;
    }

    return prices;
  };

  const applyDerivedStats = (pairsData) => {
    const prices = inferTokenPrices(pairsData);
    const rewardAddress = CONTRACT_CONFIGS.RewardToken.addresses[getActiveChainId()];
    const rewardPrice = rewardAddress
      ? prices[rewardAddress.toLowerCase()]
      : undefined;
    const tokenTvlTotals = {};
    const tokenVolumeTotals = {};
    const activeUsers = new Set();
    let totalTvlUsd = 0;
    let hasTvlUsd = false;
    let totalVolumeUsd = 0;
    let hasVolumeUsd = false;
    const apyValues = [];

    const enrichedPairs = pairsData.map((pair) => {
      const key0 = pair.token0.address.toLowerCase();
      const key1 = pair.token1.address.toLowerCase();
      const price0 = prices[key0];
      const price1 = prices[key1];
      const reserve0 = Number(pair.reserves.reserve0) || 0;
      const reserve1 = Number(pair.reserves.reserve1) || 0;
      const volume0 = Number(ethers.formatUnits(pair.activity24h.volume0Raw, pair.token0.decimals));
      const volume1 = Number(ethers.formatUnits(pair.activity24h.volume1Raw, pair.token1.decimals));
      const fee0 = Number(ethers.formatUnits(pair.activity24h.fee0Raw, pair.token0.decimals));
      const fee1 = Number(ethers.formatUnits(pair.activity24h.fee1Raw, pair.token1.decimals));
      const isRewardPair =
        rewardAddress &&
        (key0 === rewardAddress.toLowerCase() || key1 === rewardAddress.toLowerCase());
      const isMiningPair = pair.poolMetrics.poolConfigured && !isRewardPair && (reserve0 > 0 || reserve1 > 0);

      if (isMiningPair) {
        addTokenTotal(tokenTvlTotals, pair.token0, reserve0);
        addTokenTotal(tokenTvlTotals, pair.token1, reserve1);
        addTokenTotal(tokenVolumeTotals, pair.token0, volume0);
        addTokenTotal(tokenVolumeTotals, pair.token1, volume1);
        pair.activity24h.activeUsers.forEach((address) => activeUsers.add(address));
      }

      const pairTvlUsd =
        Number.isFinite(price0) && Number.isFinite(price1)
          ? reserve0 * price0 + reserve1 * price1
          : null;
      if (isMiningPair && pairTvlUsd !== null) {
        hasTvlUsd = true;
        totalTvlUsd += pairTvlUsd;
      }

      const pairVolumeUsd =
        Number.isFinite(price0) && Number.isFinite(price1)
          ? volume0 * price0 + volume1 * price1
          : null;
      if (isMiningPair && pairVolumeUsd !== null) {
        hasVolumeUsd = true;
        totalVolumeUsd += pairVolumeUsd;
      }

      const pairFeeUsd =
        Number.isFinite(price0) && Number.isFinite(price1)
          ? fee0 * price0 + fee1 * price1
          : null;

      let apy = null;
      if (
        pair.poolMetrics.poolConfigured &&
        Number.isFinite(rewardPrice) &&
        pairTvlUsd &&
        pair.totalSupplyRaw > 0n &&
        pair.poolMetrics.totalAllocPoint > 0n
      ) {
        const lpForApy =
          pair.poolMetrics.stakedLPRaw > 0n
            ? pair.poolMetrics.stakedLPRaw
            : pair.totalSupplyRaw;
        const lpShare = Number(lpForApy) / Number(pair.totalSupplyRaw);
        const stakedValue = pairTvlUsd * lpShare;
        const rewardPerYear =
          Number(ethers.formatEther(pair.poolMetrics.rewardPerSecond)) *
          YEAR_SECONDS *
          rewardPrice *
          (Number(pair.poolMetrics.allocPoint) /
            Number(pair.poolMetrics.totalAllocPoint));

        if (stakedValue > 0) {
          apy = (rewardPerYear / stakedValue) * 100;
          apyValues.push(apy);
        }
      }

      return {
        ...pair,
        fee24hDisplay:
          pairFeeUsd !== null
            ? formatUsd(pairFeeUsd)
            : `${compactNumber(fee0)} ${pair.token0.symbol} / ${compactNumber(fee1)} ${pair.token1.symbol}`,
        apy,
        apyDisplay:
          apy === null && isMiningPair
            ? "未定价"
            : formatPercent(apy),
        apyHint:
          !Number.isFinite(rewardPrice)
            ? "缺少 RWD 定价"
            : !pairTvlUsd
              ? "缺少池子估值"
              : pair.poolMetrics.stakedLPRaw > 0n
                ? "按已质押 LP 估算"
                : "按全池 TVL 估算",
      };
    });

    setPlatformStats({
      volume24h: hasVolumeUsd ? formatUsd(totalVolumeUsd) : formatTokenTotals(tokenVolumeTotals),
      tvl: hasTvlUsd ? formatUsd(totalTvlUsd) : formatTokenTotals(tokenTvlTotals),
      activeUsers24h: String(activeUsers.size),
      averageApy: apyValues.length
        ? formatPercent(apyValues.reduce((sum, value) => sum + value, 0) / apyValues.length)
        : "未定价",
    });

    return enrichedPairs;
  };

  // ==============================================
  // 璁＄畻鐢ㄦ埛鐪熷疄寰呴濂栧姳
  // 渚濇嵁锛歶serInfo.amount * accRewardPerShare - rewardDebt
  // ==============================================
  const calculateRealPendingReward = async (
    pid,
    userAddress,
    miningContract,
  ) => {
    try {
      // 鑾峰彇鐢ㄦ埛鍦ㄨ鐭挎睜鐨勪俊鎭細璐ㄦ娂閲忋€佸鍔卞€哄姟
      const user = await miningContract.userInfo(pid, userAddress);
      const amount = user[0];
      const rewardDebt = user[1];

      // 鑾峰彇鐭挎睜绱濂栧姳绯绘暟
      const pool = await miningContract.getPoolInfo(pid);
      const accRewardPerShare = pool[3];

      // 璁＄畻寰呴濂栧姳
      const pending = (amount * accRewardPerShare) / 10n ** 12n - rewardDebt;

      return pending > 0n ? pending : 0n;
    } catch (err) {
      console.error("璁＄畻濂栧姳澶辫触", err);
      return 0n;
    }
  };

  // ==============================================
  // 鑾峰彇鐢ㄦ埛鍦ㄥ崟涓?LP 鐭挎睜涓殑鎸栫熆淇℃伅
  // 鍖呮嫭锛氬凡璐ㄦ娂 LP銆侀攣浠撶粨鏉熸椂闂淬€佸緟棰嗗鍔?
  // ==============================================
  const getUserMiningInfo = async (pairAddress, userAddress, signer) => {
    try {
      const miningContract =
        getLatestContract("MasterChef") || getMasterChefContract(signer);
      if (!miningContract || !userAddress)
        return emptyMiningInfo;

      // 閫氳繃 LP 鍦板潃鑾峰彇鐭挎睜 PID
      const miningPool = await resolveMiningPool(pairAddress, miningContract);
      if (!miningPool) return emptyMiningInfo;

      const { pid } = miningPool;
      // 鑾峰彇鐢ㄦ埛淇℃伅
      const user = await miningContract.userInfo(pid, userAddress);
      const stakedLP = user[0];
      const lockEndTime = parseInt(user[2].toString());
      // 璁＄畻寰呴濂栧姳
      const pendingReward = await calculateRealPendingReward(
        pid,
        userAddress,
        miningContract,
      );

      return {
        stakedLP: ethers.formatUnits(stakedLP, 18),
        stakedLPWei: stakedLP.toString(),
        lockEndTime: lockEndTime,
        pendingReward: ethers.formatUnits(pendingReward, 18),
        isPoolConfigured: true,
      };
    } catch (err) {
      console.error("鑾峰彇鎸栫熆淇℃伅澶辫触", err);
      return emptyMiningInfo;
    }
  };

  // ==============================================
  // 鐩戝惉閽卞寘鍦板潃鍙樺寲锛岃嚜鍔ㄥ埛鏂伴〉闈㈡暟鎹?
  // ==============================================
  // ==============================================
  // 鍒濆鍖?AMMFactory 鍚堢害锛屽苟鍔犺浇鎵€鏈変氦鏄撳
  // 鑷姩鍒ゆ柇鏄惁宸茶繛鎺ラ挶鍖咃紝浣跨敤 signer 鎴?provider
  // ==============================================
  const initContractAndLoadPairs = useCallback(async () => {
    const chainId = getActiveChainId();
    try {
      const provider = getReadProvider();
      const factoryConfig = getContractConfig(chainId, "AMMFactory");
      const factory = new ethers.Contract(
        factoryConfig.address,
        getAbi(factoryConfig.abi),
        provider,
      );

      setFactoryContract(factory);
    } catch (err) {
      console.error("鍒濆鍖栧悎绾﹀け璐ワ細", err);
      await getAllPairsFromBackend();
    }
  }, [getActiveChainId, getReadProvider]);

  // ==============================================
  // 鍗曠嫭鍒濆鍖?AMMFactory 鍚堢害锛堜緵鍏朵粬鏂规硶璋冪敤锛?
  // ==============================================
  const initContract = useCallback(
    async (chainId = getActiveChainId()) => {
      if (isLoading) return;
      setIsLoading(true);

      try {
        let factory;
        if (walletData?.signer) {
          factory = getLatestContract("AMMFactory");
          if (!factory) {
            const factoryConfig = getContractConfig(chainId, "AMMFactory");
            factory = new ethers.Contract(
              factoryConfig.address,
              getAbi(factoryConfig.abi),
              getReadProvider(),
            );
          }
        } else {
          const provider = getReadProvider();
          const factoryConfig = getContractConfig(chainId, "AMMFactory");
          factory = new ethers.Contract(
            factoryConfig.address,
            getAbi(factoryConfig.abi),
            provider,
          );
        }

        setFactoryContract(factory);
        return factory;
      } catch (err) {
        console.error("初始化 AMMFactory 合约失败:", err);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [getActiveChainId, getLatestContract, getReadProvider, walletData?.signer],
  );

  useEffect(() => {
    initContractAndLoadPairs();
  }, [initContractAndLoadPairs]);

  // ==============================================
  // 璁＄畻鏃犲父鎹熷け锛圛mpermanent Loss锛?
  // 杈撳叆锛氫环鏍兼瘮鐜囷紝杈撳嚭锛氱櫨鍒嗘瘮鎹熷け
  // ==============================================
  const calculateImpermanentLoss = (priceRatio) => {
    if (!priceRatio || priceRatio <= 0) return "0.00";
    const sqrtR = Math.sqrt(priceRatio);
    const il = 1 - (2 * sqrtR) / (1 + priceRatio);
    return (-il * 100).toFixed(4);
  };

  // ==============================================
  // 浠庨摼涓婅幏鍙栨墍鏈?LP 浜ゆ槗瀵瑰畬鏁翠俊鎭?
  // 鍖呮嫭锛氫唬甯佷俊鎭€佸偍澶囥€佺敤鎴锋寔浠撱€佺敤鎴锋寲鐭挎暟鎹€佹棤甯告崯澶?
  // ==============================================
  const getAllPairsFromChain = useCallback(
    async (factory) => {
      console.log("閾句笂鑾峰彇鎵€鏈変氦鏄撳");
      setIsLoading(true);
      try {
        if (!factory) {
          factory = await initContract();
          if (!factory) throw new Error("AMMFactory 合约初始化失败");
        }

        const pairCount = await factory.allPairsLength();
        const readProvider = getReadProvider();
        const miningContract = getMasterChefContract(readProvider);

        const pairsData = [];
        for (let i = 0; i < Number(pairCount); i++) {
          const pairAddress = await factory.allPairs(i);
          const pairInfo = await getPairDetail(pairAddress, readProvider);
          if (pairInfo) {
            let userPosition = {
              token0Amount: "0.00",
              token1Amount: "0.00",
              lpTokens: "0.00",
              totalLpTokens: "0.00",
            };
            let miningInfo = {
              stakedLP: "0.00",
              stakedLPWei: "0",
              lockEndTime: 0,
              pendingReward: "0.00",
              isPoolConfigured: false,
            };
            let poolMetrics = { poolConfigured: false };

            try {
              poolMetrics = await getPoolMetrics(pairAddress, miningContract, readProvider);
              miningInfo.isPoolConfigured = poolMetrics.poolConfigured;
            } catch {
              poolMetrics = { poolConfigured: false };
            }

            if (walletData?.address) {
              miningInfo = await getUserMiningInfo(
                pairAddress,
                walletData.address,
                readProvider,
              );
              userPosition = await getUserPositionInPair(
                pairAddress,
                readProvider,
                walletData.address,
                pairInfo.token0.decimals,
                pairInfo.token1.decimals,
                miningInfo.stakedLPWei,
              );
            }

            const r0 = parseFloat(pairInfo.reserves.reserve0) || 0;
            const r1 = parseFloat(pairInfo.reserves.reserve1) || 0;
            const rawPriceRatio = r0 && r1 ? r1 / r0 : 1;
            const priceRatio = Math.max(0.05, Math.min(rawPriceRatio, 1.1));
            const il = calculateImpermanentLoss(priceRatio);

            pairsData.push({
              pairAddress,
              index: i,
              ...pairInfo,
              userPosition,
              ...miningInfo,
              activity24h: {
                activeUsers: new Set(),
                volume0Raw: 0n,
                volume1Raw: 0n,
                fee0Raw: 0n,
                fee1Raw: 0n,
              },
              poolMetrics,
              priceRatio: priceRatio.toFixed(2),
              impermanentLoss: il,
            });
          }
        }

        const rewardAddress = CONTRACT_CONFIGS.RewardToken.addresses[getActiveChainId()]?.toLowerCase();
        setPairs(
          applyDerivedStats(pairsData).filter((pair) => {
            const token0 = pair.token0.address.toLowerCase();
            const token1 = pair.token1.address.toLowerCase();
            const reserve0 = Number(pair.reserves.reserve0) || 0;
            const reserve1 = Number(pair.reserves.reserve1) || 0;
            return (
              pair.poolMetrics?.poolConfigured &&
              reserve0 + reserve1 > 0 &&
              token0 !== rewardAddress &&
              token1 !== rewardAddress
            );
          }),
        );
      } catch (err) {
        console.error("鑾峰彇浜ゆ槗瀵瑰け璐ワ細", err);
      } finally {
        setIsLoading(false);
      }
    },
    [getReadProvider, initContract, walletData?.address],
  );

  useEffect(() => {
    if (!factoryContract) return;
    getAllPairsFromChain(factoryContract);
  }, [factoryContract, getAllPairsFromChain]);

  // ==============================================
  // 鑾峰彇鐢ㄦ埛鍦ㄥ崟涓氦鏄撳涓殑鎸佷粨淇℃伅
  // 鍖呮嫭锛氬搴?token0 / token1 鏁伴噺銆丩P 浠ｅ竵鏁伴噺
  // ==============================================
  const getUserPositionInPair = async (
    pairAddress,
    signerOrProvider,
    userAddress,
    token0Decimals = 18,
    token1Decimals = 18,
    stakedLPWei = "0",
  ) => {
    try {
      const pairContract = new ethers.Contract(
        pairAddress,
        getPairAbi(),
        signerOrProvider,
      );

      // 鎵归噺鑾峰彇锛歀P 浣欓銆佹€讳緵搴旈噺銆佸偍澶囬噾
      const [lpBalance, totalSupply, reserves] = await Promise.all([
        pairContract.balanceOf(userAddress),
        pairContract.totalSupply(),
        pairContract.getReserves(),
      ]);

      console.log("鑾峰彇鍒扮殑鏁版嵁: ", lpBalance);

      const totalUserLP = lpBalance + BigInt(stakedLPWei || "0");

      // 鉁?鏍稿績淇锛氱函 BigInt 杩愮畻锛? 绮惧害涓㈠け
      const token0Amount =
        totalSupply > 0n ? (totalUserLP * reserves[0]) / totalSupply : 0n;
      const token1Amount =
        totalSupply > 0n ? (totalUserLP * reserves[1]) / totalSupply : 0n;

      // 杩斿洖缁撴瀯 **瀹屽叏鍜屼綘鍘熸潵涓€妯′竴鏍?*锛屽睘鎬у悕涓嶅姩
      return {
        token0Amount: ethers.formatUnits(token0Amount, Number(token0Decimals)),
        token1Amount: ethers.formatUnits(token1Amount, Number(token1Decimals)),
        lpTokens: ethers.formatUnits(lpBalance, 18), // 馃敟 鍏抽敭锛氱洿鎺ヨ繑鍥為摼涓婂師濮嬪€硷紝涓嶈浆 parseFloat
        totalLpTokens: ethers.formatUnits(totalUserLP, 18),
      };
    } catch (err) {
      console.error("获取用户持仓失败", err);
      return {
        token0Amount: 0,
        token1Amount: 0,
        lpTokens: 0,
        totalLpTokens: 0,
      };
    }
  };

  // ==============================================
  // 鑾峰彇鍗曚釜浜ゆ槗瀵硅鎯?
  // 鍖呮嫭锛歵oken0 / token1 淇℃伅銆佷氦鏄撳绗﹀彿銆佸偍澶囬噺
  // ==============================================
  const getPairDetail = async (pairAddress, signerOrProvider) => {
    const fallbackData = {
      token0: {
        address: "",
        symbol: "鏈煡浠ｅ竵",
        name: "Unknown Token",
        decimals: 18,
      },
      token1: {
        address: "",
        symbol: "鏈煡浠ｅ竵",
        name: "Unknown Token",
        decimals: 18,
      },
      pairSymbol: "Unknown Pair",
      reserves: {
        reserve0: "0.00",
        reserve1: "0.00",
        rawReserve0: 0,
        rawReserve1: 0,
      },
      totalSupply: "0",
      totalSupplyRaw: 0n,
    };
    try {
      const pairContract = new ethers.Contract(
        pairAddress,
        getPairAbi(),
        signerOrProvider,
      );

      // 鑾峰彇 token0 / token1 鍦板潃
      let token0Addr;
      try {
        token0Addr = await pairContract.token0();
      } catch (err) {
        token0Addr = ethers.ZeroAddress;
      }
      let token1Addr;
      try {
        token1Addr = await pairContract.token1();
      } catch (err) {
        token1Addr = ethers.ZeroAddress;
      }

      // 鑾峰彇鍌ㄥ閲?
      let reserves;
      try {
        reserves = await pairContract.getReserves();
      } catch (err) {
        reserves = [0, 0, 0];
      }
      const totalSupplyRaw = await pairContract.totalSupply().catch(() => 0n);

      // 鑾峰彇浠ｅ竵 symbol / name / decimals
      const getTokenInfo = async (tokenAddr) => {
        if (tokenAddr === ethers.ZeroAddress) return fallbackData.token0;
        try {
          const erc20Contract = new ethers.Contract(
            tokenAddr,
            CONTRACT_CONFIGS.ERC20.abi.abi,
            signerOrProvider,
          );
          const symbol = await erc20Contract
            .symbol()
            .catch(() => "TOKEN-" + tokenAddr.slice(0, 6));
          const name = await erc20Contract.name().catch(() => "Non-Standard ERC20");
          const decimals = await erc20Contract.decimals().catch(() => 18);
          return { address: tokenAddr, symbol, name, decimals };
        } catch {
          return {
            address: tokenAddr,
            symbol: "TOKEN-" + tokenAddr.slice(0, 6),
            name: "Non-Standard ERC20",
            decimals: 18,
          };
        }
      };

      const [token0, token1] = await Promise.all([
        getTokenInfo(token0Addr),
        getTokenInfo(token1Addr),
      ]);
      const [reserve0Raw = 0, reserve1Raw = 0] = reserves || [];

      return {
        token0,
        token1,
        pairSymbol: token0.symbol + "/" + token1.symbol,
        reserves: {
          reserve0: ethers.formatUnits(reserve0Raw, token0.decimals),
          reserve1: ethers.formatUnits(reserve1Raw, token1.decimals),
          rawReserve0: reserve0Raw,
          rawReserve1: reserve1Raw,
        },
        totalSupply: ethers.formatUnits(totalSupplyRaw, 18),
        totalSupplyRaw,
      };
    } catch (err) {
      console.error("获取 Pair 信息失败", err);
      return fallbackData;
    }
  };

  // ==============================================
  // 缁熶竴鑾峰彇鎵€鏈変氦鏄撳锛堜紭鍏堥摼涓婏紝澶辫触璧板悗绔級
  // ==============================================
  const getAllPairs = useCallback(async () => {
    try {
      await getAllPairsFromChain(factoryContract);
    } catch (err) {
      console.error("閾句笂鑾峰彇澶辫触锛屽皾璇曞悗鍙帮細", err);
      await getAllPairsFromBackend();
    }
  }, [factoryContract, getAllPairsFromChain]);

  // ==============================================
  // 鍚庣鎺ュ彛鑾峰彇浜ゆ槗瀵癸紙澶囩敤鏂规锛屽綋鍓嶄负绌哄疄鐜帮級
  // ==============================================
  const getAllPairsFromBackend = async () => {
    try {
      setPairs([]);
    } catch (err) {
      console.error("后台获取失败:", err);
      alert("获取交易对失败，请稍后重试");
    }
  };

  // ==============================================
  // 娣诲姞娴佸姩鎬э紙瀛樺叆涓ょ浠ｅ竵锛岃幏寰?LP锛?
  // ==============================================
  const addLiquidity = async () => {
    if (!walletData?.signer || !walletData?.address) {
      alert("请先连接钱包");
      document.getElementById("connectWalletModal").showModal();
      return;
    }

    const { pairAddress, token0, token1 } = modalData;
    if (!pairAddress || !token0 || !token1 || !token0Amount || !token1Amount) {
      alert("请输入正确数量");
      return;
    }
    try {
      const signer = getLatestSigner();
      const chainId = getActiveChainId();
      const routerAddress = CONTRACT_CONFIGS.AMMRouter.addresses[chainId];

      // 杞负鍚堢害鍗曚綅
      const token0AmountWei = parseUnits(
        token0Amount.trim(),
        Number(token0.decimals),
      );
      const token1AmountWei = parseUnits(
        token1Amount.trim(),
        Number(token1.decimals),
      );

      // 鎺堟潈 Router 浣跨敤浠ｅ竵
      const token0Contract = new ethers.Contract(
        token0.address,
        CONTRACT_CONFIGS.ERC20.abi.abi,
        signer,
      );
      const token1Contract = new ethers.Contract(
        token1.address,
        CONTRACT_CONFIGS.ERC20.abi.abi,
        signer,
      );

      let txApprove1 = await token0Contract.approve(
        routerAddress,
        ethers.MaxUint256,
      );
      await txApprove1.wait();
      let txApprove2 = await token1Contract.approve(
        routerAddress,
        ethers.MaxUint256,
      );
      await txApprove2.wait();

      // 璋冪敤 Router 娣诲姞娴佸姩鎬?
      const routerContract = new ethers.Contract(
        routerAddress,
        CONTRACT_CONFIGS.AMMRouter.abi.abi,
        signer,
      );

      const deadline = Math.floor(Date.now() / 1000) + 1200;
      const tx = await routerContract.addLiquidity(
        token0.address,
        token1.address,
        token0AmountWei,
        token1AmountWei,
        walletData.address,
        deadline,
      );

      await tx.wait();
      alert("添加流动性成功");
      document.getElementById("addLiquidityModal").close();
      getAllPairs();
    } catch (err) {
      console.error("娣诲姞娴佸姩鎬уけ璐ワ細", err);
      alert("添加失败: " + err.message);
    }
  };

  // ==============================================
  // 绉婚櫎娴佸姩鎬э紙閿€姣?LP锛屽彇鍥炰袱绉嶄唬甯侊級
  // ==============================================
  const removeLiquidity = async () => {
    if (!walletData?.signer || !walletData?.address) {
      alert("请先连接钱包");
      document.getElementById("connectWalletModal").showModal();
      return;
    }

    const { pairAddress, token0, token1 } = modalData;
    if (!pairAddress || !token0 || !token1 || !lpRemoveAmount) {
      alert("请输入正确数量");
      return;
    }

    try {
      const signer = getLatestSigner();
      const chainId = getActiveChainId();
      const routerAddress = CONTRACT_CONFIGS.AMMRouter.addresses[chainId];

      // LP 鏁伴噺杞负鍚堢害鍗曚綅
      const lpAmountWei = parseUnits(String(lpRemoveAmount).trim(), 18);

      // 鎺堟潈 Router 浣跨敤 LP
      const pairContract = new ethers.Contract(
        pairAddress,
        getPairAbi(),
        signer,
      );

      let txApprove = await pairContract.approve(
        routerAddress,
        ethers.MaxUint256,
      );
      await txApprove.wait();

      // 璋冪敤 Router 绉婚櫎娴佸姩鎬?
      const routerContract = new ethers.Contract(
        routerAddress,
        CONTRACT_CONFIGS.AMMRouter.abi.abi,
        signer,
      );
      const deadline = Math.floor(Date.now() / 1000) + 1200;

      const tx = await routerContract.removeLiquidity(
        token0.address,
        token1.address,
        lpAmountWei,
        walletData.address,
        deadline,
      );

      await tx.wait();

      alert("取出流动性成功");
      document.getElementById("removeLiquidityModal").close();
      getAllPairs();
    } catch (err) {
      console.error("鍙栧嚭娴佸姩鎬уけ璐ワ細", err);
      alert("取出失败: " + err.message);
    }
  };

  // ==============================================
  // 璐ㄦ娂 LP 鍒扮熆姹犳寲鐭?
  // ==============================================
  const stakeLP = async () => {
    if (!walletData) return alert("请先连接钱包");

    if (!stakeAmount || stakeAmount <= 0) {
      alert("璇疯緭鍏ユ湁鏁堢殑璐ㄦ娂鏁伴噺");
      return;
    }

    try {
      const miningContract = getLatestContract("MasterChef");
      const signer = getLatestSigner();
      const userAddress = walletData.address;

      // 鑾峰彇鐭挎睜 PID
      const miningPool = await resolveMiningPool(
        stakeModal.pairAddress,
        miningContract,
      );
      if (!miningPool) {
        alert("该 LP 尚未配置挖矿池");
        return;
      }
      const { pid } = miningPool;
      const lpToken = new ethers.Contract(
        stakeModal.pairAddress,
        CONTRACT_CONFIGS.ERC20.abi.abi,
        signer,
      );

      // 鎺堟潈鎸栫熆鍚堢害浣跨敤 LP
      const approveTx = await lpToken.approve(
        CONTRACT_CONFIGS.MasterChef.addresses[getActiveChainId()],
        ethers.MaxUint256,
      );
      await approveTx.wait();

      // 鏁伴噺杞崲
      const decimals = await lpToken.decimals();
      const amount = parseUnits(String(stakeAmount), decimals);

      // 璐ㄦ娂
      const depositTx = await miningContract.deposit(pid, amount);
      await depositTx.wait();

      alert("质押成功");
      document.getElementById("stakeModal").close();
      getAllPairs();
    } catch (err) {
      console.error("璐ㄦ娂澶辫触", err);
      alert("质押失败: " + (err?.reason || err?.message || "未知错误"));
    }
  };

  // ==============================================
  // 鎻愬彇璐ㄦ娂锛堝彇娑堣川鎶?LP锛?
  // ==============================================
  const unstakeLP = async () => {
    if (!walletData) return alert("请先连接钱包");

    if (!unstakeAmount || unstakeAmount <= 0) {
      alert("璇疯緭鍏ユ湁鏁堢殑鎻愬彇璐ㄦ娂鏁伴噺");
      return;
    }

    try {
      const miningContract = getLatestContract("MasterChef");
      const signer = getLatestSigner();

      // 鑾峰彇鐭挎睜 PID
      const miningPool = await resolveMiningPool(
        unstakeModal.pairAddress,
        miningContract,
      );
      if (!miningPool) {
        alert("该 LP 尚未配置挖矿池");
        return;
      }
      const { pid } = miningPool;
      const lpToken = new ethers.Contract(
        unstakeModal.pairAddress,
        CONTRACT_CONFIGS.ERC20.abi.abi,
        signer,
      );
      const decimals = await lpToken.decimals();
      const amount = parseUnits(String(unstakeAmount), decimals);

      console.log("鎻愬彇璐ㄦ娂涓紝pid:", pid, "鏁伴噺:", unstakeAmount);
      // 鎻愬彇璐ㄦ娂
      const withdrawTx = await miningContract.withdraw(pid, amount);
      await withdrawTx.wait();

      alert("提取质押成功");
      document.getElementById("unstakeModal").close();
      getAllPairs();
    } catch (err) {
      console.error("鎻愬彇璐ㄦ娂澶辫触", err);
      alert("提取质押失败: " + (err?.reason || err?.message || "未知错误"));
    }
  };

  // ==============================================
  // 鎻愬彇鎸栫熆濂栧姳
  // ==============================================
  const claimReward = async () => {
    if (!walletData) return alert("请先连接钱包");
    try {
      const miningContract = getLatestContract("MasterChef");
      // 鑾峰彇鐭挎睜 PID
      const miningPool = await resolveMiningPool(
        rewardModal.pairAddress,
        miningContract,
      );
      if (!miningPool) {
        alert("该 LP 尚未配置挖矿池");
        return;
      }
      const { pid } = miningPool;
      // 鎻愬彇濂栧姳
      await miningContract.claim(pid);
      alert("奖励提取成功");
      document.getElementById("rewardModal").close();
      getAllPairs();
    } catch (err) {
      console.error(err);
      alert("提取失败: " + err.message);
    }
  };

  useEffect(() => {
    if (pairs.length > 0 || fallbackPairs.length > 0) return;

    let cancelled = false;
    const loadFallbackPairs = async () => {
      setIsLoading(true);
      try {
        const chainId = getActiveChainId();
        const provider = getReadProvider();
        const factoryAddress = CONTRACT_CONFIGS.AMMFactory.addresses[chainId];
        const chefAddress = CONTRACT_CONFIGS.MasterChef.addresses[chainId];
        const factory = new ethers.Contract(
          factoryAddress,
          [
            "function allPairsLength() view returns (uint256)",
            "function allPairs(uint256) view returns (address)",
          ],
          provider,
        );
        const chef = new ethers.Contract(
          chefAddress,
          [
            "function lpTokenToPid(address) view returns (uint256)",
            "function getPoolInfo(uint256) view returns (address,uint256,uint256,uint256,uint256,uint256)",
            "function userInfo(uint256,address) view returns (uint256,uint256,uint256)",
            "function pendingReward(uint256,address) view returns (uint256)",
          ],
          provider,
        );
        const pairAbi = [
          "function token0() view returns (address)",
          "function token1() view returns (address)",
          "function getReserves() view returns (uint112,uint112,uint32)",
          "function totalSupply() view returns (uint256)",
          "function balanceOf(address) view returns (uint256)",
        ];
        const tokenAbi = [
          "function symbol() view returns (string)",
          "function decimals() view returns (uint8)",
        ];

        const pairCount = Number(await factory.allPairsLength().catch(() => 0n));
        const nextPairs = [];
        for (let i = 0; i < pairCount; i += 1) {
          const pairAddress = await factory.allPairs(i);
          const pair = new ethers.Contract(pairAddress, pairAbi, provider);
          const [token0Address, token1Address, reserves, totalSupplyRaw] = await Promise.all([
            pair.token0(),
            pair.token1(),
            pair.getReserves().catch(() => [0n, 0n, 0]),
            pair.totalSupply().catch(() => 0n),
          ]);
          const token0Contract = new ethers.Contract(token0Address, tokenAbi, provider);
          const token1Contract = new ethers.Contract(token1Address, tokenAbi, provider);
          const [token0Symbol, token0Decimals, token1Symbol, token1Decimals] = await Promise.all([
            token0Contract.symbol().catch(() => "TOKEN0"),
            token0Contract.decimals().catch(() => 18),
            token1Contract.symbol().catch(() => "TOKEN1"),
            token1Contract.decimals().catch(() => 18),
          ]);
          const token0 = {
            address: token0Address,
            symbol: token0Symbol,
            decimals: Number(token0Decimals),
          };
          const token1 = {
            address: token1Address,
            symbol: token1Symbol,
            decimals: Number(token1Decimals),
          };

          let pid = null;
          let stakedRaw = 0n;
          let pendingRaw = 0n;
          let lockEndTime = 0;
          try {
            pid = Number(await chef.lpTokenToPid(pairAddress));
            const pool = await chef.getPoolInfo(pid);
            if (pool[0].toLowerCase() === pairAddress.toLowerCase() && walletData?.address) {
              const [userInfo, pendingReward] = await Promise.all([
                chef.userInfo(pid, walletData.address),
                chef.pendingReward(pid, walletData.address),
              ]);
              stakedRaw = userInfo[0];
              lockEndTime = Number(userInfo[2]);
              pendingRaw = pendingReward;
            }
          } catch {
            pid = null;
          }

          const lpBalanceRaw = walletData?.address
            ? await pair.balanceOf(walletData.address).catch(() => 0n)
            : 0n;
          const totalUserLP = lpBalanceRaw + stakedRaw;
          const token0Amount =
            totalSupplyRaw > 0n ? (totalUserLP * reserves[0]) / totalSupplyRaw : 0n;
          const token1Amount =
            totalSupplyRaw > 0n ? (totalUserLP * reserves[1]) / totalSupplyRaw : 0n;
          const r0 = Number(ethers.formatUnits(reserves[0], token0.decimals));
          const r1 = Number(ethers.formatUnits(reserves[1], token1.decimals));
          const priceRatio = r0 && r1 ? Math.max(0.05, Math.min(r1 / r0, 1.1)) : 1;

          nextPairs.push({
            pairAddress,
            index: i,
            token0,
            token1,
            pairSymbol: token0.symbol + "/" + token1.symbol,
            reserves: {
              reserve0: ethers.formatUnits(reserves[0], token0.decimals),
              reserve1: ethers.formatUnits(reserves[1], token1.decimals),
              rawReserve0: reserves[0],
              rawReserve1: reserves[1],
            },
            totalSupply: ethers.formatUnits(totalSupplyRaw, 18),
            totalSupplyRaw,
            userPosition: {
              token0Amount: ethers.formatUnits(token0Amount, token0.decimals),
              token1Amount: ethers.formatUnits(token1Amount, token1.decimals),
              lpTokens: ethers.formatUnits(lpBalanceRaw, 18),
              totalLpTokens: ethers.formatUnits(totalUserLP, 18),
            },
            stakedLP: ethers.formatUnits(stakedRaw, 18),
            stakedLPWei: stakedRaw.toString(),
            lockEndTime,
            pendingReward: ethers.formatUnits(pendingRaw, 18),
            isPoolConfigured: pid !== null,
            poolMetrics: { poolConfigured: pid !== null },
            activity24h: { activeUsers: new Set(), volume0Raw: 0n, volume1Raw: 0n, fee0Raw: 0n, fee1Raw: 0n },
            apyDisplay: "--%",
            apyHint: "本地测试池",
            priceRatio: priceRatio.toFixed(2),
            impermanentLoss: calculateImpermanentLoss(priceRatio),
          });
        }

        if (!cancelled) {
          const rewardAddress = CONTRACT_CONFIGS.RewardToken.addresses[getActiveChainId()]?.toLowerCase();
          setFallbackPairs(
            nextPairs.filter((pair) => {
              const token0 = pair.token0.address.toLowerCase();
              const token1 = pair.token1.address.toLowerCase();
              const reserve0 = Number(pair.reserves.reserve0) || 0;
              const reserve1 = Number(pair.reserves.reserve1) || 0;
              return (
                pair.poolMetrics?.poolConfigured &&
                reserve0 + reserve1 > 0 &&
                token0 !== rewardAddress &&
                token1 !== rewardAddress
              );
            }),
          );
          setPlatformStats((prev) => ({
            ...prev,
            tvl: nextPairs.length ? nextPairs.length + " 个矿池" : prev.tvl,
          }));
        }
      } catch (err) {
        console.error("Fallback farm loading failed", err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadFallbackPairs();
    return () => {
      cancelled = true;
    };
  }, [calculateImpermanentLoss, fallbackPairs.length, getActiveChainId, getReadProvider, pairs.length, walletData?.address]);

  const displayPairs = pairs.length > 0 ? pairs : fallbackPairs;

  // ==============================================
  // 瀛楃涓叉暟瀛楀ぇ灏忔瘮杈冿紙鏀寔灏忔暟銆佽礋鏁帮級
  // 鐢ㄤ簬闄愬埗杈撳叆涓嶈秴杩囨渶澶у彲鎻愬彇/鍙川鎶兼暟閲?
  // ==============================================
  function stringCompare(a, b) {
    const aNeg = a.startsWith("-");
    const bNeg = b.startsWith("-");
    if (aNeg !== bNeg) return aNeg ? -1 : 1;

    const [aInt = "", aDec = ""] = a.split(".");
    const [bInt = "", bDec = ""] = b.split(".");

    if (aInt.length !== bInt.length) {
      return aNeg ? bInt.length - aInt.length : aInt.length - bInt.length;
    }

    const cmpInt = aInt.localeCompare(bInt);
    if (cmpInt !== 0) return aNeg ? -cmpInt : cmpInt;

    const maxDec = Math.max(aDec.length, bDec.length);
    const aFull = (aDec + "0".repeat(maxDec)).slice(0, maxDec);
    const bFull = (bDec + "0".repeat(maxDec)).slice(0, maxDec);

    const cmpDec = aFull.localeCompare(bFull);
    return aNeg ? -cmpDec : cmpDec;
  }

  const portfolioSummary = displayPairs.reduce(
    (summary, pair) => {
      if (!pair?.userPosition) return summary;
      summary.walletLp += Number(pair.userPosition.lpTokens || 0);
      summary.stakedLp += Number(pair.stakedLP || 0);
      summary.pendingReward += Number(pair.pendingReward || 0);
      return summary;
    },
    { walletLp: 0, stakedLp: 0, pendingReward: 0 },
  );

  // 鈥斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€?
  // 椤甸潰 UI 娓叉煋锛堟棤涓氬姟閫昏緫锛屼笉娉ㄩ噴锛?
  // 鈥斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€斺€?
  return (
    <div className="mx-auto max-w-7xl px-1 pb-3">
      <div className="mb-5 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Yield Farming
          </div>
          <h1 className="mt-1 text-3xl font-black text-white">流动性挖矿</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Hardhat Local
          </span>
          <button type="button" onClick={getAllPairs} className="inline-flex h-10 items-center rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-slate-200 hover:border-slate-500">
            刷新数据
          </button>
        </div>
      </div>

      <section className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400"><MetricLabel tooltip="所有池子的当前储备价值。无法定价时显示代币数量汇总。">总锁仓价值</MetricLabel></div>
          <div className="mt-2 truncate text-xl font-black text-white" title={platformStats.tvl}>{platformStats.tvl}</div>
          <div className="mt-1 text-xs text-emerald-300">链上实时计算</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400"><MetricLabel tooltip="最近 24 小时所有矿池 Swap 事件的成交量汇总。">24h 交易额</MetricLabel></div>
          <div className="mt-2 text-xl font-black text-white">{platformStats.volume24h}</div>
          <div className="mt-1 text-xs text-slate-500">Swap 事件</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400">钱包 / 质押 LP</div>
          <div className="mt-2 text-xl font-black text-white">{formatDisplayNumber(portfolioSummary.walletLp, 4)} / {formatDisplayNumber(portfolioSummary.stakedLp, 4)}</div>
          <div className="mt-1 text-xs text-slate-500">账户仓位</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
          <div className="text-xs text-slate-400">待领奖励</div>
          <div className="mt-2 text-xl font-black text-emerald-300">{formatDisplayNumber(portfolioSummary.pendingReward, 4)} RWD</div>
          <div className="mt-1 text-xs text-slate-500">MasterChef</div>
        </div>
      </section>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xl font-black text-white">矿池</h2>
        <span className="whitespace-nowrap text-xs font-semibold text-slate-400">
          {displayPairs.length > 0 ? displayPairs.length + " 个链上交易对" : "等待链上矿池数据"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {displayPairs.length > 0 ? (
          displayPairs.map((pair) => {
            if (!pair || !pair.reserves || !pair.token0 || !pair.token1) return null;
            const walletLp = Number(pair.userPosition.lpTokens || 0);
            const stakedLp = Number(pair.stakedLP || 0);
            const pendingReward = Number(pair.pendingReward || 0);
            const reserve0 = formatDisplayNumber(pair.reserves.reserve0, 2);
            const reserve1 = formatDisplayNumber(pair.reserves.reserve1, 2);
            const reserve0Amount = Number(pair.reserves.reserve0 || 0);
            const reserve1Amount = Number(pair.reserves.reserve1 || 0);
            const reserveTotal = reserve0Amount + reserve1Amount;
            const reserve0Percent = reserveTotal > 0 ? Math.max(12, Math.min(88, (reserve0Amount / reserveTotal) * 100)) : 50;
            const reserve1Percent = 100 - reserve0Percent;
            const token0Share = formatDisplayNumber(pair.userPosition.token0Amount, 4);
            const token1Share = formatDisplayNumber(pair.userPosition.token1Amount, 4);
            const lockText = pair.lockEndTime && Number(pair.lockEndTime) * 1000 > Date.now() ? new Date(Number(pair.lockEndTime) * 1000).toLocaleString() : "无锁仓";
            const openConnect = () => { alert("请先连接钱包"); document.getElementById("connectWalletModal")?.showModal(); };
            return (
              <article key={pair.pairAddress} className="rounded-lg border border-[#243246] bg-[#101827] p-4 shadow-xl shadow-slate-950/20">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex -space-x-2">
                      <div className="grid h-10 w-10 place-items-center rounded-full border border-[#334155] bg-[#2563eb] text-[11px] font-black text-white">{pair.token0.symbol.slice(0, 4)}</div>
                      <div className="grid h-10 w-10 place-items-center rounded-full border border-[#334155] bg-[#059669] text-[11px] font-black text-white">{pair.token1.symbol.slice(0, 4)}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-xl font-black text-white">{pair.pairSymbol}</h3>
                      </div>
                      <div className="mt-1 font-mono text-xs text-[#64748b]">{formatAddress(pair.pairAddress)}</div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2">
                    <button type="button" title="存入流动性" aria-label="存入流动性" disabled={!walletData} onClick={() => { if (!walletData) return openConnect(); setModalData({ pairAddress: pair.pairAddress, pairSymbol: pair.pairSymbol, token0: pair.token0, token1: pair.token1 }); document.getElementById("addLiquidityModal").showModal(); }} className="grid h-9 w-9 place-items-center rounded-md border border-emerald-500/40 bg-[#0b1220] text-emerald-300 transition hover:border-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500"><FaCirclePlus className="h-4 w-4" /></button>
                    <button type="button" title="质押 LP" aria-label="质押 LP" disabled={!walletData} onClick={() => { if (!walletData) return openConnect(); setStakeModal({ pairAddress: pair.pairAddress, pairSymbol: pair.pairSymbol, maxStake: pair.userPosition.lpTokens }); setStakeAmount(""); document.getElementById("stakeModal").showModal(); }} className="grid h-9 w-9 place-items-center rounded-md border border-[#334155] bg-[#0b1220] text-slate-300 transition hover:border-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500"><FaCoins className="h-4 w-4" /></button>
                    <button type="button" title="领取奖励" aria-label="领取奖励" disabled={!walletData} onClick={() => { if (!walletData) return openConnect(); setRewardModal({ pairAddress: pair.pairAddress, pairSymbol: pair.pairSymbol, pendingReward: pair.pendingReward }); document.getElementById("rewardModal").showModal(); }} className="grid h-9 w-9 place-items-center rounded-md border border-[#334155] bg-[#0b1220] text-slate-300 transition hover:border-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500"><FaSackDollar className="h-4 w-4" /></button>
                    <button type="button" title="取出流动性" aria-label="取出流动性" disabled={!walletData} onClick={() => { if (!walletData) return openConnect(); setModalData({ pairAddress: pair.pairAddress, pairSymbol: pair.pairSymbol, token0: pair.token0, token1: pair.token1, liquidity: pair.userPosition.lpTokens }); document.getElementById("removeLiquidityModal").showModal(); }} className="grid h-9 w-9 place-items-center rounded-md border border-[#334155] bg-[#0b1220] text-slate-300 transition hover:border-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500"><FaRightFromBracket className="h-4 w-4" /></button>
                    <button type="button" title="提取质押 LP" aria-label="提取质押 LP" disabled={!walletData} onClick={() => { if (!walletData) return openConnect(); setUnstakeModal({ pairAddress: pair.pairAddress, pairSymbol: pair.pairSymbol, maxUnstake: pair.stakedLP }); setUnstakeAmount(""); document.getElementById("unstakeModal").showModal(); }} className="grid h-9 w-9 place-items-center rounded-md border border-[#334155] bg-[#0b1220] text-slate-300 transition hover:border-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500"><FaUnlockKeyhole className="h-4 w-4" /></button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="relative min-h-16 overflow-hidden rounded-md bg-[#0b1220]/60 px-3 py-2">
                    <div className="absolute inset-0 flex opacity-25">
                      <div className="bg-blue-500" style={{ width: `${reserve0Percent}%` }} />
                      <div className="bg-emerald-500" style={{ width: `${reserve1Percent}%` }} />
                    </div>
                    <div className="absolute left-3 top-2 z-10 text-xs font-medium text-slate-200">池子规模</div>
                    <div className="relative z-10 flex h-full items-center justify-center pt-4 text-center text-sm font-black leading-snug text-white">{reserve0} {pair.token0.symbol} / {reserve1} {pair.token1.symbol}</div>
                    <div className="absolute bottom-2 left-3 right-3 z-10 flex justify-between text-[10px] font-bold text-slate-200/80">
                      <span>{reserve0Percent.toFixed(0)}%</span>
                      <span>{reserve1Percent.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="relative min-h-16 rounded-md bg-[#0b1220]/60 px-3 py-2">
                    <div className="absolute left-3 top-2 text-xs text-[#94a3b8]"><MetricLabel tooltip="APY = 年化奖励价值 / 池子质押价值 * 100%。缺少奖励或价格时显示未定价。">APY</MetricLabel></div>
                    <div className="flex h-full items-center justify-center pt-4 text-center text-sm font-black text-emerald-300">{pair.apyDisplay || "--%"}</div>
                  </div>
                  <div className="relative min-h-16 rounded-md bg-[#0b1220]/60 px-3 py-2">
                    <div className="absolute left-3 top-2 text-xs text-[#94a3b8]">钱包余额</div>
                    <div className="flex h-full flex-col items-center justify-center pt-4 text-center">
                      <div className="text-sm font-black text-white">{formatDisplayNumber(walletLp, 4)} LP</div>
                      <div className="mt-0.5 text-xs text-[#64748b]">已质押 {formatDisplayNumber(stakedLp, 4)} LP</div>
                    </div>
                  </div>
                  <div className="relative min-h-16 rounded-md bg-[#0b1220]/60 px-3 py-2">
                    <div className="absolute left-3 top-2 text-xs text-[#94a3b8]"><MetricLabel tooltip="当前钱包在该池子中可领取的 RWD 奖励，来源：pendingReward(pid, user)。">待领</MetricLabel></div>
                    <div className="flex h-full flex-col items-center justify-center pt-4 text-center">
                      <div className="text-sm font-black text-emerald-300">{formatDisplayNumber(pendingReward, 4)} RWD</div>
                      <div className="mt-0.5 text-xs text-[#64748b]">PID {pair.index ?? "--"}</div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        ) : isLoading ? (
          <div className="col-span-full grid grid-cols-1 gap-3 xl:grid-cols-2">
            {[0, 1].map((item) => (
              <div key={item} className="rounded-lg border border-[#243246] bg-[#101827] p-4 shadow-xl shadow-slate-950/20">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-slate-800" />
                    <div>
                      <div className="h-5 w-28 rounded bg-slate-800" />
                      <div className="mt-2 h-3 w-24 rounded bg-slate-800/80" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {[0, 1, 2, 3, 4].map((button) => (
                      <div key={button} className="h-9 w-9 rounded-md border border-slate-800 bg-slate-900" />
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1, 2, 3].map((metric) => (
                    <div key={metric} className="min-h-16 rounded-md bg-[#0b1220]/60 px-3 py-2">
                      <div className="h-3 w-16 rounded bg-slate-800" />
                      <div className="mx-auto mt-5 h-4 w-24 rounded bg-slate-800" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="col-span-full rounded-lg border border-[#26364d] bg-[#111c2d] p-10 text-center"><div className="text-lg font-bold text-white">暂无可展示矿池</div><p className="mt-2 text-sm text-[#94a3b8]">连接本地 Hardhat 节点并创建交易对后，矿池会显示在这里。</p></div>
        )}
      </div>

      <dialog id="addLiquidityModal" className="modal w-full max-w-md m-auto">
        <div className="modal-box bg-slate-800 border border-slate-700 text-white rounded-xl">
          <div className="flex justify-between border-b border-slate-700 pb-4">
            <div className="font-bold">添加流动性 {modalData.pairSymbol}</div>
            <form method="dialog">
              <button type="submit" className="text-slate-400 hover:text-white">x</button>
            </form>
          </div>
          <div className="mt-4">
            <fieldset className="fieldset mb-4">
              <legend className="text-slate-400 text-sm mb-1">
                {modalData.token0?.symbol || "Token0"}
              </legend>
              <input
                type="text"
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                placeholder={"存入 " + (modalData.token0?.symbol || "Token")}
                onChange={(e) => setToken0Amount(e.target.value)}
              />
            </fieldset>
            <fieldset className="fieldset">
              <legend className="text-slate-400 text-sm mb-1">
                {modalData.token1?.symbol || "Token1"}
              </legend>
              <input
                type="text"
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                placeholder={"存入 " + (modalData.token1?.symbol || "Token")}
                onChange={(e) => setToken1Amount(e.target.value)}
              />
            </fieldset>
          </div>
          <div
            className="mt-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-center font-medium cursor-pointer transition-all"
            onClick={addLiquidity}
          >
            确认添加
          </div>
        </div>
      </dialog>

      <dialog
        id="removeLiquidityModal"
        className="modal w-full max-w-md m-auto"
      >
        <div className="modal-box bg-slate-800 border border-slate-700 text-white rounded-xl">
          <div className="flex justify-between border-b border-slate-700 pb-4">
            <div className="font-bold">移除流动性 {modalData.pairSymbol}</div>
            <form method="dialog">
              <button type="submit" className="text-slate-400 hover:text-white">x</button>
            </form>
          </div>
          <div className="mt-4">
            <fieldset className="fieldset">
              <legend className="flex justify-between text-slate-400 text-sm mb-1">
                <span>移除 LP 数量</span>
                <span>可移除 {modalData.liquidity || "0.00"}</span>
              </legend>
              <div className="relative">
                <input
                  type="text"
                  value={lpRemoveAmount}
                  className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white pr-16"
                  placeholder="输入要移除的 LP 数量"
                  onChange={(e) => {
                    let val = e.target.value;
                    val = val.replace(/[^\d.]/g, "");
                    if (val.split(".").length > 2) return;
                    const maxStr = modalData.liquidity || "0";
                    if (val === "") {
                      setLpRemoveAmount("");
                      return;
                    }
                    const isOver = stringCompare(val, maxStr) > 0;
                    isOver ? setLpRemoveAmount(maxStr) : setLpRemoveAmount(val);
                  }}
                />
                <button
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-slate-700 text-white text-xs px-2 py-1 rounded hover:bg-slate-600"
                  onClick={() => setLpRemoveAmount(modalData.liquidity || "0")}
                >
                  最大
                </button>
              </div>
            </fieldset>
          </div>
          <div
            className="mt-6 py-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-center font-medium cursor-pointer transition-all"
            onClick={removeLiquidity}
          >
            确认移除
          </div>
        </div>
      </dialog>

      <dialog id="stakeModal" className="modal w-full max-w-md m-auto">
        <div className="modal-box bg-slate-800 border border-slate-700 text-white rounded-xl">
          <div className="flex justify-between border-b border-slate-700 pb-3">
            <h3 className="font-bold">质押 LP 挖矿 {stakeModal.pairSymbol}</h3>
            <form method="dialog">
              <button type="submit" className="text-slate-400 hover:text-white">x</button>
            </form>
          </div>
          <div className="py-4">
            <div className="flex justify-between text-sm text-slate-400 mb-1">
              <span>质押数量</span>
              <span>最大可质押: {stakeModal.maxStake}</span>
            </div>
            <div className="relative">
              <input
                type="text"
                value={stakeAmount}
                onChange={(e) => setStakeAmount(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                placeholder="输入质押数量"
              />
              <button
                className="absolute right-2 top-2 text-xs bg-slate-700 px-2 py-1 rounded"
                onClick={() => setStakeAmount(stakeModal.maxStake)}
              >
                最大
              </button>
            </div>
          </div>
          <div
            className="bg-blue-600 hover:bg-blue-500 text-white py-2.5 rounded-lg text-center font-medium cursor-pointer transition-all"
            onClick={stakeLP}
          >
            确认质押
          </div>
        </div>
      </dialog>

      <dialog id="unstakeModal" className="modal w-full max-w-md m-auto">
        <div className="modal-box bg-slate-800 border border-slate-700 text-white rounded-xl">
          <div className="flex justify-between border-b border-slate-700 pb-3">
            <h3 className="font-bold">提取质押 LP {unstakeModal.pairSymbol}</h3>
            <form method="dialog">
              <button type="submit" className="text-slate-400 hover:text-white">x</button>
            </form>
          </div>
          <div className="py-4">
            <div className="flex justify-between text-sm text-slate-400 mb-1">
              <span>提取数量</span>
              <span>最大可提取: {unstakeModal.maxUnstake}</span>
            </div>
            <div className="relative">
              <input
                type="text"
                value={unstakeAmount}
                onChange={(e) => setUnstakeAmount(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                placeholder="输入提取数量"
              />
              <button
                className="absolute right-2 top-2 text-xs bg-slate-700 px-2 py-1 rounded"
                onClick={() => setUnstakeAmount(unstakeModal.maxUnstake)}
              >
                最大
              </button>
            </div>
          </div>
          <div
            className="bg-orange-600 hover:bg-orange-500 text-white py-2.5 rounded-lg text-center font-medium cursor-pointer transition-all"
            onClick={unstakeLP}
          >
            确认提取
          </div>
        </div>
      </dialog>

      <dialog id="rewardModal" className="modal w-full max-w-md m-auto">
        <div className="modal-box bg-slate-800 border border-slate-700 text-white rounded-xl">
          <div className="flex justify-between border-b border-slate-700 pb-3">
            <h3 className="font-bold">领取挖矿奖励</h3>
            <form method="dialog">
              <button type="submit" className="text-slate-400 hover:text-white">x</button>
            </form>
          </div>
          <div className="py-6 text-center">
            <p className="text-sm text-slate-300 mb-1">可领取奖励</p>
            <p className="text-2xl text-emerald-400 font-bold">
              {parseFloat(rewardModal.pendingReward).toFixed(4)} REWARD
            </p>
          </div>
          <div
            className="bg-purple-600 hover:bg-purple-500 text-white py-2.5 rounded-lg text-center font-medium cursor-pointer transition-all"
            onClick={claimReward}
          >
            确认领取
          </div>
        </div>
      </dialog>

      <dialog id="connectWalletModal" className="modal w-full max-w-md m-auto">
        <div className="modal-box bg-slate-800 border border-slate-700 text-white rounded-xl">
          <div className="flex justify-between border-b border-slate-700 pb-4">
            <h3 className="font-bold text-lg">未连接钱包</h3>
            <form method="dialog">
              <button type="submit" className="text-slate-400 hover:text-white">x</button>
            </form>
          </div>
          <div className="py-5 text-center">
            <p className="mb-4">需要连接钱包后才能操作流动性挖矿。</p>
            <button
              className="bg-blue-600 hover:bg-blue-500 py-2.5 px-6 rounded-lg text-white font-medium transition-all"
              onClick={() =>
                document.getElementById("connectWalletModal").close()
              }
            >
              去连接钱包
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export default LiquidityMining;
