import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import {
  FaCoins,
  FaDatabase,
  FaGift,
  FaLayerGroup,
  FaRotate,
  FaWallet,
} from "react-icons/fa6";
import { useWallet } from "@/context/WalletContext";
import ERC20Abi from "@/abi/ERC20.json";
import { CONTRACT_CONFIGS, normalizeChainId, RPC_URLS } from "@/js/utils/contract";
import { TOKENS } from "@/js/utils/token";

const DEFAULT_CHAIN_ID = "0x7a69";
const LOCAL_DEMO_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

const getAbi = (artifact) => artifact?.abi || artifact;

const PAIR_READ_ABI = [
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function getReserves() view returns (uint112,uint112,uint32)",
];

const LP_READ_ABI = [
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
];

function getStorageValue(key) {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(key);
}

function formatToken(value, decimals = 18, digits = 4) {
  if (value === null || value === undefined) return "--";

  try {
    const num =
      typeof value === "bigint" ? Number(ethers.formatUnits(value, decimals)) : Number(value);

    if (!Number.isFinite(num)) return "--";
    if (num === 0) return "0.0000";
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(2)}K`;

    return num.toLocaleString(undefined, {
      minimumFractionDigits: Math.min(digits, 4),
      maximumFractionDigits: digits,
    });
  } catch {
    return "--";
  }
}

function shortAddress(address) {
  if (!address) return "--";
  if (address === "Native") return "Native";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

async function hasContractCode(provider, address) {
  if (!address) return false;
  try {
    const code = await provider.getCode(address);
    return code && code !== "0x";
  } catch {
    return false;
  }
}

function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Icon className="text-cyan-300" />
        <span>{label}</span>
      </div>
      <div className="mt-2 text-2xl font-black text-white">{value}</div>
      <div className="mt-1 text-xs text-slate-400">{hint}</div>
    </div>
  );
}

function AssetOverview() {
  const { walletData, refreshBalance } = useWallet();
  const [loading, setLoading] = useState(false);
  const [assets, setAssets] = useState([]);
  const [pools, setPools] = useState([]);
  const [summary, setSummary] = useState({
    tokenCount: 0,
    pairCount: 0,
    lpBalance: "0.0000",
    stakedLp: "0.0000",
    pendingReward: "0.0000",
  });

  const chainId = useMemo(() => {
    const storedChainId = getStorageValue("last_chain_id");
    return normalizeChainId(walletData?.chainId || storedChainId || DEFAULT_CHAIN_ID);
  }, [walletData?.chainId]);

  const accountAddress = useMemo(() => {
    if (walletData?.address) return walletData.address;
    const storedAddress = getStorageValue("connectedAddress");
    if (storedAddress && ethers.isAddress(storedAddress)) return storedAddress;
    if (chainId === DEFAULT_CHAIN_ID) return LOCAL_DEMO_ADDRESS;
    return null;
  }, [chainId, walletData?.address]);

  const isDemoAccount = accountAddress === LOCAL_DEMO_ADDRESS && !walletData?.address;

  const provider = useMemo(() => {
    const rpcUrl = RPC_URLS?.[chainId];
    if (rpcUrl) return new ethers.JsonRpcProvider(rpcUrl, Number(chainId), { staticNetwork: true });
    return walletData?.provider || null;
  }, [chainId, walletData?.provider]);

  const readAssets = useCallback(async () => {
    if (!provider) return;

    setLoading(true);
    try {
      const rows = [];
      let totalLpBalance = 0;
      let totalStaked = 0;
      let totalPending = 0;
      let pairCount = 0;

      if (accountAddress) {
        const ethBalance = await provider.getBalance(accountAddress).catch(() => 0n);
        rows.push({
          symbol: "ETH",
          name: "Native Token",
          balance: formatToken(ethBalance, 18, 4),
          address: "Native",
          type: "Native",
          rawBalance: ethBalance,
        });
      }

      const supportedTokens = TOKENS.filter((token) => token.addresses?.[chainId]);
      const tokenRows = await Promise.all(
        supportedTokens.map(async (token) => {
          const tokenAddress = token.addresses[chainId];
          const contract = new ethers.Contract(tokenAddress, getAbi(ERC20Abi), provider);
          const balance = accountAddress
            ? await contract.balanceOf(accountAddress).catch(() => 0n)
            : 0n;

          return {
            symbol: token.symbol,
            name: token.name,
            balance: accountAddress ? formatToken(balance, token.decimals, 4) : "--",
            address: tokenAddress,
            type: token.isReward ? "Reward" : token.isWETH ? "Wrapped" : "ERC20",
            rawBalance: balance,
          };
        }),
      );
      rows.push(...tokenRows);
      setAssets(rows);

      const poolRows = [];
      const factoryAddress = CONTRACT_CONFIGS.AMMFactory.addresses[chainId];
      const chefAddress = CONTRACT_CONFIGS.MasterChef.addresses[chainId];
      const [hasFactory, hasChef] = await Promise.all([
        hasContractCode(provider, factoryAddress),
        hasContractCode(provider, chefAddress),
      ]);
      const factory = hasFactory
        ? new ethers.Contract(factoryAddress, getAbi(CONTRACT_CONFIGS.AMMFactory.abi), provider)
        : null;
      const chef = hasChef
        ? new ethers.Contract(chefAddress, getAbi(CONTRACT_CONFIGS.MasterChef.abi), provider)
        : null;

      if (factory) {
        pairCount = Number(await factory.allPairsLength().catch(() => 0n));

        for (let i = 0; i < pairCount; i += 1) {
          const pairAddress = await factory.allPairs(i).catch(() => null);
          if (!pairAddress || !(await hasContractCode(provider, pairAddress))) continue;

          const pair = new ethers.Contract(pairAddress, PAIR_READ_ABI, provider);
          const lpToken = new ethers.Contract(pairAddress, LP_READ_ABI, provider);
          const [token0, token1, reserves, totalSupply, lpWalletBalance] = await Promise.all([
            pair.token0().catch(() => null),
            pair.token1().catch(() => null),
            pair.getReserves().catch(() => null),
            lpToken.totalSupply().catch(() => 0n),
            accountAddress ? lpToken.balanceOf(accountAddress).catch(() => 0n) : 0n,
          ]);

          if (!token0 || !token1 || !reserves) continue;

          const tokenMeta = await Promise.all(
            [token0, token1].map(async (tokenAddress) => {
              const token = new ethers.Contract(tokenAddress, getAbi(ERC20Abi), provider);
              const [symbol, decimals] = await Promise.all([
                token.symbol().catch(() => "UNKNOWN"),
                token.decimals().catch(() => 18),
              ]);
              return { symbol, decimals: Number(decimals) };
            }),
          );

          let staked = 0n;
          let pending = 0n;
          let pid = null;

          if (chef) {
            try {
              const resolvedPid = Number(await chef.lpTokenToPid(pairAddress));
              const poolInfo = await chef.getPoolInfo(resolvedPid);
              const poolLpToken = poolInfo?.lpToken ?? poolInfo?.[0];

              if (poolLpToken?.toLowerCase() === pairAddress.toLowerCase()) {
                pid = resolvedPid;

                if (accountAddress) {
                  const [userInfo, pendingReward] = await Promise.all([
                    chef.userInfo(pid, accountAddress),
                    chef.pendingReward(pid, accountAddress),
                  ]);
                  staked = userInfo.amount;
                  pending = pendingReward;
                }
              }
            } catch {
              pid = null;
            }
          }

          totalLpBalance += Number(ethers.formatUnits(lpWalletBalance, 18));
          totalStaked += Number(ethers.formatUnits(staked, 18));
          totalPending += Number(ethers.formatUnits(pending, 18));

          poolRows.push({
            name: `${tokenMeta[0].symbol}/${tokenMeta[1].symbol}`,
            address: pairAddress,
            token0: tokenMeta[0].symbol,
            token1: tokenMeta[1].symbol,
            reserve0: formatToken(reserves[0], tokenMeta[0].decimals, 4),
            reserve1: formatToken(reserves[1], tokenMeta[1].decimals, 4),
            totalSupply: formatToken(totalSupply, 18, 4),
            lpBalance: accountAddress ? formatToken(lpWalletBalance, 18, 4) : "--",
            staked: accountAddress ? formatToken(staked, 18, 4) : "--",
            pending: accountAddress ? formatToken(pending, 18, 4) : "--",
            pid,
          });
        }
      }

      setAssets(rows);
      setPools(poolRows);
      setSummary({
        tokenCount: rows.length,
        pairCount,
        lpBalance: totalLpBalance.toFixed(4),
        stakedLp: totalStaked.toFixed(4),
        pendingReward: totalPending.toFixed(4),
      });

      await refreshBalance?.();
    } finally {
      setLoading(false);
    }
  }, [accountAddress, chainId, provider, refreshBalance]);

  useEffect(() => {
    readAssets();
  }, [readAssets]);

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-5 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Portfolio
          </div>
          <h1 className="mt-1 text-3xl font-black text-white">资产概览</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">
            {isDemoAccount ? "本地演示账户" : walletData?.address ? "已连接钱包" : "只读模式"}
          </span>
          <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">
            {shortAddress(accountAddress)}
          </span>
          <button
            type="button"
            className="flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-slate-200 transition hover:border-slate-500 disabled:opacity-60"
            onClick={readAssets}
            disabled={loading}
          >
            <FaRotate className={loading ? "animate-spin" : ""} />
            刷新资产
          </button>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-4">
        <StatCard icon={FaCoins} label="钱包资产" value={summary.tokenCount} hint="ETH / ERC20" />
        <StatCard icon={FaLayerGroup} label="交易对" value={summary.pairCount} hint="AMMFactory" />
        <StatCard icon={FaDatabase} label="钱包 LP" value={summary.lpBalance} hint="可质押 LP" />
        <StatCard icon={FaGift} label="待领 RWD" value={summary.pendingReward} hint="MasterChef" />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[420px_minmax(0,1fr)]">
        <section className="rounded-lg border border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-2 border-b border-slate-800 px-5 py-4">
            <FaWallet className="text-cyan-300" />
            <h2 className="font-bold text-white">账户资产</h2>
          </div>
          <div className="divide-y divide-slate-800">
            {assets.map((asset) => (
              <div key={asset.symbol} className="flex items-center justify-between px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 bg-slate-950 text-xs font-black text-cyan-200">
                    {asset.symbol.slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-white">{asset.symbol}</div>
                    <div className="truncate text-xs text-slate-500">{asset.type} · {asset.name}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-black text-white">{asset.balance}</div>
                  <div className="text-xs text-slate-500">{shortAddress(asset.address)}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-800 bg-slate-900/80">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h2 className="font-bold text-white">LP 与挖矿状态</h2>
              <p className="mt-1 text-sm text-slate-400">区分池子储备、钱包 LP、已质押 LP 和待领取奖励。</p>
            </div>
            <span className="rounded-full bg-slate-950 px-3 py-1 text-xs font-semibold text-slate-400">
              {pools.length} Pools
            </span>
          </div>

          <div className="space-y-4 p-5">
            {pools.map((pool) => (
              <article key={pool.address} className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="text-lg font-black text-white">{pool.name}</div>
                    <div className="mt-1 font-mono text-xs text-slate-500">{shortAddress(pool.address)}</div>
                  </div>
                  <span className="w-fit rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                    PID {pool.pid ?? "--"}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <PoolMetric
                    title="池子状态"
                    rows={[
                      [`${pool.token0} 储备`, pool.reserve0],
                      [`${pool.token1} 储备`, pool.reserve1],
                      ["LP 总量", pool.totalSupply],
                    ]}
                  />
                  <PoolMetric
                    title="我的投入"
                    rows={[
                      ["钱包 LP", pool.lpBalance],
                      ["已质押 LP", pool.staked],
                      ["可领取", `${pool.pending} RWD`],
                    ]}
                  />
                  <PoolMetric
                    title="风险视图"
                    rows={[
                      ["Pair", pool.name],
                      ["挖矿状态", pool.pid === null ? "未配置" : "已配置"],
                      ["数据来源", "链上实时读取"],
                    ]}
                  />
                </div>
              </article>
            ))}

            {pools.length === 0 && (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-8 text-center">
                <div className="font-bold text-white">暂无交易对数据</div>
                <p className="mt-2 text-sm text-slate-400">创建 AMM Pair 后会在这里展示储备、LP 与挖矿状态。</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function PoolMetric({ title, rows }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
      <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</div>
      <div className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-500">{label}</span>
            <span className="truncate text-right font-bold text-white" title={String(value)}>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AssetOverview;
