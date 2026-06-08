import React, { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FaChevronDown, FaCopy, FaPowerOff, FaWallet } from "react-icons/fa6";
import { formatAddress } from "@/js/utils/format";
import { getAllContractConfigsForChain } from "@/js/utils/contract";
import authApi from "@/js/api/auth";
import { useWallet } from "@/context/WalletContext";
import {
  DEFAULT_CHAIN_ID,
  getNetworkByChainId,
  getNetworkList,
} from "@/js/utils/network.js";

const NAV_ITEMS = [
  { name: "流动性挖矿", path: "/liquidity-mining" },
  { name: "代币交易", path: "/token-trading" },
  { name: "流动性池", path: "/pair-management" },
  { name: "资产概览", path: "/asset-overview" },
  // { name: "借贷市场", path: "/lending-market" },
  // { name: "交易记录", path: "/transaction-history" },
  // { name: "设置", path: "/settings" },
];

function Header() {
  const { walletData, loading, connect, disconnect } = useWallet();
  const [selectedChainId, setSelectedChainId] = useState(
    localStorage.getItem("last_chain_id") || DEFAULT_CHAIN_ID,
  );
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const address = walletData?.address;
  const balance = walletData?.balance;
  const networkName = walletData?.networkName;

  const handleWalletConnect = useCallback(async () => {
    if (connecting || loading) return;
    setConnecting(true);

    try {
      const contractConfigs = getAllContractConfigsForChain(selectedChainId);
      const connectResult = await connect(selectedChainId, contractConfigs, false);

      if (!connectResult) throw new Error("连接已取消");

      localStorage.setItem("last_chain_id", selectedChainId);
      localStorage.setItem("is_wallet_connected", "true");

      const nonceRes = await authApi.nonce();
      const nonce = nonceRes?.nonce || nonceRes;
      const signature = await connectResult.signer.signMessage(nonce);
      const loginRes = await authApi.login({
        address: connectResult.address,
        signature,
        nonce,
      });

      localStorage.setItem("token", loginRes.token);
      localStorage.setItem("connectedAddress", connectResult.address);
      document.getElementById("connectWalletModal")?.close();
    } catch (err) {
      console.error("Wallet connect failed", err);
      alert(`连接失败：${err.message}`);
    } finally {
      setConnecting(false);
    }
  }, [connect, connecting, loading, selectedChainId]);

  const copyAddress = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDisconnect = () => {
    disconnect();
    localStorage.removeItem("token");
    localStorage.removeItem("last_chain_id");
    localStorage.removeItem("connectedAddress");
  };

  return (
    <header className="fixed left-0 top-0 z-50 w-full border-b border-slate-800/80 bg-[#08111f]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-20 max-w-[1760px] items-center gap-5 px-5">
        <button
          type="button"
          onClick={() => navigate("/liquidity-mining")}
          className="flex min-w-[210px] items-center gap-3 text-left"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#2563eb,#14b8a6)] text-sm font-black text-white shadow-lg shadow-blue-950/30">
            DP
          </div>
          <div>
            <div className="text-lg font-bold leading-tight text-white">DeFiPro</div>
            <div className="text-xs leading-tight text-slate-400">
              本地 AMM 与流动性挖矿控制台
            </div>
          </div>
        </button>

        <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`h-10 rounded-md px-4 text-sm font-semibold transition ${
                  active
                    ? "bg-slate-800 text-white shadow-inner shadow-slate-950/50"
                    : "text-slate-400 hover:bg-slate-900/70 hover:text-slate-100"
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {address ? (
            <>
              <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 md:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {networkName || "未知网络"}
              </div>
              <button
                type="button"
                onClick={copyAddress}
                className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
                title={copied ? "已复制" : "复制地址"}
              >
                <span>{formatAddress(address)}</span>
                <FaCopy className="text-xs text-slate-400" />
              </button>
              <div className="hidden min-w-[86px] text-right text-xs text-slate-400 md:block">
                <div className="font-semibold text-slate-200">
                  {balance || "0.0000"} ETH
                </div>
                <div>钱包余额</div>
              </div>
              <button
                type="button"
                onClick={handleDisconnect}
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300 transition hover:bg-rose-500/25"
                title="断开连接"
              >
                <FaPowerOff />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={() => document.getElementById("connectWalletModal")?.showModal()}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FaWallet />
              {loading ? "连接中" : "连接钱包"}
            </button>
          )}
        </div>
      </div>

      <dialog id="connectWalletModal" className="modal">
        <div className="modal-box max-w-md border border-slate-700 bg-slate-900 p-0 text-white shadow-2xl">
          <div className="border-b border-slate-800 px-6 py-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">连接钱包</h3>
                <p className="mt-1 text-sm text-slate-400">
                  选择本地测试网络并授权当前账户
                </p>
              </div>
              <form method="dialog">
                <button className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white">
                  x
                </button>
              </form>
            </div>
          </div>

          <div className="space-y-4 px-6 py-5">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                钱包
              </span>
              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-950 px-3 py-3">
                <span className="font-semibold">MetaMask</span>
                <FaChevronDown className="text-xs text-slate-500" />
              </div>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                网络
              </span>
              <select
                className="h-12 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white outline-none transition focus:border-blue-500"
                value={selectedChainId}
                onChange={(e) => setSelectedChainId(e.target.value)}
              >
                {getNetworkList().map((net) => (
                  <option key={net.chainId} value={net.chainId}>
                    {net.chainName}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400">
              当前配置：{getNetworkByChainId(selectedChainId)?.chainName || selectedChainId}
            </div>

            <button
              type="button"
              disabled={loading || connecting}
              onClick={handleWalletConnect}
              className="h-12 w-full rounded-lg bg-blue-600 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading || connecting ? "正在连接..." : "确认连接"}
            </button>
          </div>
        </div>
      </dialog>
    </header>
  );
}

export default Header;
