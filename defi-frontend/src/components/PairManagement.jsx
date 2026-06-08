import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { FaDroplet, FaPen, FaPlus, FaRotate } from "react-icons/fa6";
import { useWallet } from "@/context/WalletContext";
import { CONTRACT_CONFIGS, RPC_URLS, normalizeChainId } from "@/js/utils/contract.js";

const DEFAULT_CHAIN_ID = "0x7a69";

function getAbi(config) {
  return config?.abi?.abi || config?.abi || config;
}

function getPairReadAbi() {
  return [
    "function token0() view returns (address)",
    "function token1() view returns (address)",
    "function getReserves() view returns (uint112,uint112,uint32)",
    "function totalSupply() view returns (uint256)",
  ];
}

const TOKEN_READ_ABI = [
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function approve(address spender,uint256 amount) returns (bool)",
];

const FACTORY_READ_ABI = [
  "function allPairsLength() view returns (uint256)",
  "function allPairs(uint256) view returns (address)",
];

const MASTER_CHEF_READ_ABI = [
  "function lpTokenToPid(address) view returns (uint256)",
  "function getPoolInfo(uint256) view returns (address,uint256,uint256,uint256,uint256,uint256)",
];

function compactNumber(value, digits = 4) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0.0000";
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(2)}K`;
  return num.toFixed(digits).replace(/\.?0+$/, "") || "0";
}

async function getTokenInfo(address, runner) {
  try {
    const contract = new ethers.Contract(address, TOKEN_READ_ABI, runner);
    const [symbol, decimals] = await Promise.all([
      contract.symbol().catch(() => "UNKNOWN"),
      contract.decimals().catch(() => 18),
    ]);
    return { address, name: symbol, symbol, decimals: Number(decimals) };
  } catch {
    return { address, name: "Unknown Token", symbol: "UNKNOWN", decimals: 18 };
  }
}

function withTimeout(promise, fallback, timeout = 1200) {
  return Promise.race([
    promise,
    new Promise((resolve) => {
      window.setTimeout(() => resolve(fallback), timeout);
    }),
  ]);
}

function PairManagement() {
  const { walletData, getLatestContract, getLatestSigner } = useWallet();
  const [tokenA, setTokenA] = useState("");
  const [tokenB, setTokenB] = useState("");
  const [pairs, setPairs] = useState([]);
  const [lockDays, setLockDays] = useState(7);
  const [allocPoint, setAllocPoint] = useState(100);
  const [editPool, setEditPool] = useState(null);
  const [editLock, setEditLock] = useState(0);
  const [editAlloc, setEditAlloc] = useState(0);
  const [newPoolModal, setNewPoolModal] = useState(null);
  const [newLockDays, setNewLockDays] = useState(7);
  const [newAlloc, setNewAlloc] = useState(100);
  const [liquidityPair, setLiquidityPair] = useState(null);
  const [liquidityAmount0, setLiquidityAmount0] = useState("");
  const [liquidityAmount1, setLiquidityAmount1] = useState("");
  const [loadingPairs, setLoadingPairs] = useState(false);
  const [loadStatus, setLoadStatus] = useState("idle");

  const activeChainId = useMemo(
    () => (walletData?.chainId ? normalizeChainId(walletData.chainId) : DEFAULT_CHAIN_ID),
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

  const isValidAddress = (addr) => /^0x[a-fA-F0-9]{40}$/.test(addr);

  const getReadContracts = useCallback(() => {
    const factoryAddress = CONTRACT_CONFIGS.AMMFactory.addresses[activeChainId];
    const masterChefAddress = CONTRACT_CONFIGS.MasterChef.addresses[activeChainId];
    return {
      factory: factoryAddress
        ? new ethers.Contract(factoryAddress, FACTORY_READ_ABI, readProvider)
        : null,
      masterChef: masterChefAddress
        ? new ethers.Contract(masterChefAddress, MASTER_CHEF_READ_ABI, readProvider)
        : null,
    };
  }, [activeChainId, readProvider]);

  const loadPairs = useCallback(async () => {
    const { factory, masterChef } = getReadContracts();
    if (!factory) return;
    setLoadingPairs(true);
    setLoadStatus("璇诲彇 Factory");

    try {
      const pairCount = await factory.allPairsLength().catch(() => 0n);
      setLoadStatus(`鍙戠幇 ${Number(pairCount)} 涓?Pair`);
      const nextPairs = [];
      for (let i = 0; i < Number(pairCount); i += 1) {
        setLoadStatus(`璇诲彇 Pair ${i + 1}/${Number(pairCount)}`);
        const pairAddr = await factory.allPairs(i).catch(() => null);
        if (!pairAddr) continue;

        const pairContract = new ethers.Contract(pairAddr, getPairReadAbi(), readProvider);
        const [token0Addr, token1Addr, reserves, totalSupply] = await Promise.all([
          pairContract.token0().catch(() => ethers.ZeroAddress),
          pairContract.token1().catch(() => ethers.ZeroAddress),
          pairContract.getReserves().catch(() => [0n, 0n, 0]),
          pairContract.totalSupply().catch(() => 0n),
        ]);

        const [token0, token1] = await Promise.all([
          getTokenInfo(token0Addr, readProvider),
          getTokenInfo(token1Addr, readProvider),
        ]);
        let poolInfo = null;
        if (masterChef) {
          try {
            const pid = Number(await withTimeout(masterChef.lpTokenToPid(pairAddr), -1n));
            if (pid < 0) throw new Error("pid timeout");
            const data = await withTimeout(masterChef.getPoolInfo(pid), null);
            if (!data) {
              poolInfo = {
                pid,
                lpToken: pairAddr,
                allocPoint: 0,
                lockDuration: 0,
                isActive: 1,
                partial: true,
              };
              throw new Error("pool timeout");
            }
            const [lpToken, alloc, , , lockDuration, isActive] = data;
            if (lpToken.toLowerCase() === pairAddr.toLowerCase()) {
              poolInfo = {
                pid,
                lpToken,
                allocPoint: Number(alloc),
                lockDuration: Number(lockDuration),
                isActive: Number(isActive),
              };
            }
          } catch {
            poolInfo = poolInfo || null;
          }
        }

        nextPairs.push({
          addr: pairAddr,
          symbol: `${token0.symbol}/${token1.symbol}`,
          token0,
          token1,
          reserve0: ethers.formatUnits(reserves[0] || 0n, token0.decimals),
          reserve1: ethers.formatUnits(reserves[1] || 0n, token1.decimals),
          totalSupply: ethers.formatUnits(totalSupply, 18),
          poolInfo,
        });
      }

      setPairs(nextPairs);
      setLoadStatus("璇诲彇瀹屾垚");
    } catch (err) {
      console.error("Load pairs failed", err);
      setLoadStatus("璇诲彇澶辫触");
    } finally {
      setLoadingPairs(false);
    }
  }, [getReadContracts, readProvider]);

  useEffect(() => {
    loadPairs();
  }, [loadPairs]);

  const requireWriteContracts = () => {
    const signer = getLatestSigner();
    const factory = getLatestContract("AMMFactory");
    const masterChef = getLatestContract("MasterChef");
    const router = getLatestContract("AMMRouter");
    if (!signer || !factory || !masterChef || !router) {
      alert("璇峰厛杩炴帴閽卞寘");
      return {};
    }
    return { signer, factory, masterChef, router };
  };

  const handleCreatePair = async () => {
    if (!isValidAddress(tokenA) || !isValidAddress(tokenB)) {
      return alert("请输入有效的 ERC20 地址");
    }
    const { factory, masterChef } = requireWriteContracts();
    if (!factory || !masterChef) return;

    try {
      const tx = await factory.createPair(tokenA, tokenB);
      await tx.wait();
      const pairAddr = await factory.getPair(tokenA, tokenB);
      const addPoolTx = await masterChef.addPool(pairAddr, allocPoint, lockDays * 86400);
      await addPoolTx.wait();
      setTokenA("");
      setTokenB("");
      await loadPairs();
      alert("交易对和矿池创建成功");
    } catch (err) {
      console.error("Create pair failed", err);
      alert("创建失败：" + (err.shortMessage || err.message));
    }
  };

  const openEditPool = (item) => {
    if (!item.poolInfo) return alert("该交易对还没有配置矿池");
    setEditPool(item);
    setEditLock(Number(item.poolInfo.lockDuration) / 86400);
    setEditAlloc(Number(item.poolInfo.allocPoint));
  };

  const savePoolEdit = async () => {
    const { masterChef } = requireWriteContracts();
    if (!masterChef || !editPool) return;

    try {
      const tx = await masterChef.setPool(
        editPool.poolInfo.pid,
        editAlloc,
        editLock * 86400,
        editPool.poolInfo.isActive,
      );
      await tx.wait();
      setEditPool(null);
      await loadPairs();
      alert("矿池配置已更新");
    } catch (err) {
      console.error("Update pool failed", err);
      alert("保存失败：" + (err.shortMessage || err.message));
    }
  };

  const createNewPoolForPair = async () => {
    const { masterChef } = requireWriteContracts();
    if (!masterChef || !newPoolModal) return;

    try {
      const tx = await masterChef.addPool(newPoolModal.addr, newAlloc, newLockDays * 86400);
      await tx.wait();
      setNewPoolModal(null);
      await loadPairs();
      alert("矿池创建成功");
    } catch (err) {
      console.error("Create pool failed", err);
      alert("创建失败：" + (err.shortMessage || err.message));
    }
  };

  const openLiquidityModal = (item) => {
    setLiquidityPair(item);
    setLiquidityAmount0("");
    setLiquidityAmount1("");
  };

  const addLiquidityToPair = async () => {
    const { signer, router } = requireWriteContracts();
    if (!signer || !router || !liquidityPair) return;

    try {
      const amount0 = ethers.parseUnits(
        String(liquidityAmount0 || "0"),
        liquidityPair.token0.decimals,
      );
      const amount1 = ethers.parseUnits(
        String(liquidityAmount1 || "0"),
        liquidityPair.token1.decimals,
      );

      if (amount0 <= 0n || amount1 <= 0n) {
        return alert("请输入两种代币的流动性数量");
      }

      const routerAddress = await router.getAddress();
      const token0Contract = new ethers.Contract(
        liquidityPair.token0.address,
        TOKEN_READ_ABI,
        signer,
      );
      const token1Contract = new ethers.Contract(
        liquidityPair.token1.address,
        TOKEN_READ_ABI,
        signer,
      );

      await (await token0Contract.approve(routerAddress, amount0)).wait();
      await (await token1Contract.approve(routerAddress, amount1)).wait();

      const deadline = Math.floor(Date.now() / 1000) + 20 * 60;
      await (
        await router.addLiquidity(
          liquidityPair.token0.address,
          liquidityPair.token1.address,
          amount0,
          amount1,
          walletData.address,
          deadline,
        )
      ).wait();

      setLiquidityPair(null);
      await loadPairs();
      alert("添加流动性成功");
    } catch (err) {
      console.error("Add liquidity failed", err);
      alert("添加流动性失败：" + (err.shortMessage || err.message));
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-5 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Pool Admin
          </div>
          <h1 className="mt-1 text-3xl font-black text-white">流动性池管理</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Hardhat Local
          </span>
          <button
            type="button"
            onClick={loadPairs}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-slate-200 hover:border-slate-500 disabled:opacity-60"
            disabled={loadingPairs}
          >
            <FaRotate className={loadingPairs ? "animate-spin" : ""} />
            {loadingPairs ? "刷新中" : "刷新链上数据"}
          </button>
        </div>
      </div>


      <section className="mb-5 rounded-lg border border-slate-800 bg-slate-900/80 p-5">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-white">创建交易对</h2>
            <p className="mt-1 text-sm text-slate-400">输入两个 ERC20 地址，创建 Pair 后可同步添加为挖矿池。</p>
          </div>
          <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
            Owner
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <InputField label="Token A 地址" value={tokenA} onChange={(e) => setTokenA(e.target.value.trim())} placeholder="0x..." mono span />
          <InputField label="Token B 地址" value={tokenB} onChange={(e) => setTokenB(e.target.value.trim())} placeholder="0x..." mono span />
          <InputField label="奖励权重" type="number" value={allocPoint} onChange={(e) => setAllocPoint(Number(e.target.value))} />
          <InputField label="锁仓天数" type="number" value={lockDays} onChange={(e) => setLockDays(Number(e.target.value))} />
          <div className="flex items-end lg:col-span-2">
            <button
              type="button"
              onClick={handleCreatePair}
              className="h-11 w-full rounded-lg bg-blue-600 text-sm font-black text-white hover:bg-blue-500"
            >
              创建交易对并添加矿池
            </button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/80">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="font-bold text-white">链上交易对</h2>
          <span className="text-sm text-slate-400">
            {loadingPairs ? loadStatus : `${pairs.length} 个 Pair`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-center text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">交易对</th>
                <th className="px-5 py-3">储备</th>
                <th className="px-5 py-3">LP 总量</th>
                <th className="px-5 py-3">矿池状态</th>
                <th className="px-5 py-3">权重 / 锁仓</th>
                <th className="px-5 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {pairs.map((item) => (
                <tr key={item.addr} className="hover:bg-slate-800/40">
                  <td className="px-5 py-4 text-center">
                    <div className="font-bold text-white">{item.symbol}</div>
                    <div className="mt-1 whitespace-nowrap font-mono text-xs text-slate-500">
                      {item.addr}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-slate-300">
                    {compactNumber(item.reserve0)} {item.token0.symbol} /{" "}
                    {compactNumber(item.reserve1)} {item.token1.symbol}
                  </td>
                  <td className="px-5 py-4 text-slate-300">
                    {compactNumber(item.totalSupply)}
                  </td>
                  <td className="px-5 py-4">
                    {item.poolInfo ? (
                      <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                        PID {item.poolInfo.pid} · {item.poolInfo.partial ? "配置读取中" : "已启用"}
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
                        未配置
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-slate-300">
                    {item.poolInfo
                      ? `${item.poolInfo.allocPoint} / ${(item.poolInfo.lockDuration / 86400).toFixed(1)} 天`
                      : "--"}
                  </td>
                  <td className="px-5 py-4 text-center">
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => openLiquidityModal(item)}
                        className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500"
                      >
                        <FaDroplet /> 添加流动性
                      </button>
                    {item.poolInfo ? (
                      <button
                        type="button"
                        onClick={() => openEditPool(item)}
                        className="inline-flex items-center gap-2 rounded-md bg-slate-700 px-3 py-2 text-xs font-bold text-white hover:bg-slate-600"
                      >
                        <FaPen /> 编辑矿池
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setNewPoolModal(item)}
                        className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        <FaPlus /> 配置矿池
                      </button>
                    )}
                    </div>
                  </td>
                </tr>
              ))}
              {pairs.length === 0 && !loadingPairs && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                    暂无链上交易对，创建 Pair 或重新部署初始化脚本后会显示在这里。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editPool && (
        <PoolModal
          title="编辑矿池"
          pair={editPool}
          alloc={editAlloc}
          lockDays={editLock}
          setAlloc={setEditAlloc}
          setLockDays={setEditLock}
          onCancel={() => setEditPool(null)}
          onConfirm={savePoolEdit}
          confirmText="保存配置"
        />
      )}

      {newPoolModal && (
        <PoolModal
          title="配置矿池"
          pair={newPoolModal}
          alloc={newAlloc}
          lockDays={newLockDays}
          setAlloc={setNewAlloc}
          setLockDays={setNewLockDays}
          onCancel={() => setNewPoolModal(null)}
          onConfirm={createNewPoolForPair}
          confirmText="创建矿池"
        />
      )}

      {liquidityPair && (
        <LiquidityModal
          pair={liquidityPair}
          amount0={liquidityAmount0}
          amount1={liquidityAmount1}
          setAmount0={setLiquidityAmount0}
          setAmount1={setLiquidityAmount1}
          onCancel={() => setLiquidityPair(null)}
          onConfirm={addLiquidityToPair}
        />
      )}
    </div>
  );
}

function InputField({ label, span, mono, ...props }) {
  return (
    <label className={span ? "lg:col-span-2" : ""}>
      <span className="mb-2 block text-sm text-slate-400">{label}</span>
      <input
        {...props}
        className={`h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-blue-500 ${
          mono ? "font-mono" : ""
        }`}
      />
    </label>
  );
}

function PoolModal({
  title,
  pair,
  alloc,
  lockDays,
  setAlloc,
  setLockDays,
  onCancel,
  onConfirm,
  confirmText,
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <h3 className="text-lg font-bold text-white">{title}</h3>
        <p className="mt-1 text-sm text-slate-400">{pair.symbol}</p>
        <div className="mt-5 space-y-4">
          <InputField
            label="奖励权重"
            type="number"
            value={alloc}
            onChange={(e) => setAlloc(Number(e.target.value))}
          />
          <InputField
            label="锁仓天数"
            type="number"
            value={lockDays}
            onChange={(e) => setLockDays(Number(e.target.value))}
          />
        </div>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 flex-1 rounded-lg bg-slate-800 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-10 flex-1 rounded-lg bg-blue-600 text-sm font-bold text-white hover:bg-blue-500"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

function LiquidityModal({
  pair,
  amount0,
  amount1,
  setAmount0,
  setAmount1,
  onCancel,
  onConfirm,
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <h3 className="text-lg font-bold text-white">添加流动性</h3>
        <p className="mt-1 text-sm text-slate-400">{pair.symbol}</p>
        <div className="mt-5 space-y-4">
          <InputField
            label={`${pair.token0.symbol} 数量`}
            type="number"
            min="0"
            step="any"
            value={amount0}
            onChange={(e) => setAmount0(e.target.value)}
            placeholder="0.0"
          />
          <InputField
            label={`${pair.token1.symbol} 数量`}
            type="number"
            min="0"
            step="any"
            value={amount1}
            onChange={(e) => setAmount1(e.target.value)}
            placeholder="0.0"
          />
        </div>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 flex-1 rounded-lg bg-slate-800 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-10 flex-1 rounded-lg bg-blue-600 text-sm font-bold text-white hover:bg-blue-500"
          >
            确认添加
          </button>
        </div>
      </div>
    </div>
  );
}

export default PairManagement;
