import { ethers } from "ethers";
import { SUPPORTED_NETWORKS } from "./network";
import { normalizeChainId } from "./contract"; // 👈 导入你写的标准化工具

// ====================================================================================
// 连接钱包：增加 isSilent 参数支持静默检查
export async function connectWallet(targetChainId, isSilent = false) {
  if (!window.ethereum) throw new Error("请先安装钱包");

  // 统一标准化：不管传入十进制/十六进制，都转成 0x 小写十六进制
  const normalizedTargetChainId = normalizeChainId(targetChainId);

  if (isSilent) {
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    if (!accounts.length) return null;

    const currentChainId = await window.ethereum.request({
      method: "eth_chainId",
    });
    const normalizedCurrentChainId = normalizeChainId(currentChainId);

    // 现在是标准格式对比，永远正确
    if (normalizedCurrentChainId !== normalizedTargetChainId) return null;
  } else {
    await switchChain(normalizedTargetChainId); // 传入标准化的
    await window.ethereum.request({ method: "eth_requestAccounts" });
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  const network = await provider.getNetwork();

  // 👑 关键：把 ethers 返回的十进制，重新转回标准十六进制
  const realChainId = normalizeChainId(network.chainId);

  const chainConfig = SUPPORTED_NETWORKS[realChainId];
  return {
    provider,
    signer,
    address,
    chainId: realChainId, // 👈 现在返回的是标准格式：0xaa36a7
    networkName: chainConfig?.chainName ?? realChainId,
  };
}

// 其余函数不变 ==========================================================
export function initProvider() {
  if (!window.ethereum) throw new Error("请先安装钱包");
  return new ethers.BrowserProvider(window.ethereum);
}

export function getProvider() {
  const provider = initProvider();
  if (!provider) throw new Error("请先安装钱包");
  return provider;
}

export async function getBalance(provider, signer) {
  if (!signer) throw new Error("请先连接钱包");
  const addr = await signer.getAddress();
  const bal = await provider.getBalance(addr);
  return ethers.formatEther(bal);
}

export async function sendTransaction(signer, tx) {
  if (!signer) throw new Error("请先连接钱包");
  return await signer.sendTransaction(tx);
}

export async function switchChain(targetChainId) {
  const normalizedChainId = normalizeChainId(targetChainId);
  const chainConfig = SUPPORTED_NETWORKS[normalizedChainId];
  if (!chainConfig) throw new Error(`不支持的链 ${normalizedChainId}`);

  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: normalizedChainId }], // 必须是 0x 十六进制
    });
  } catch (error) {
    if (error.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: normalizedChainId,
            chainName: chainConfig.chainName,
            rpcUrls: [chainConfig.rpcUrls],
            nativeCurrency: chainConfig.nativeCurrency,
            blockExplorerUrls: chainConfig.explorer
              ? [chainConfig.explorer]
              : [],
          },
        ],
      });
    } else {
      throw new Error("切换链失败: " + error.message);
    }
  }
}

export async function checkChain(targetChainId) {
  const currentChainId = await window.ethereum.request({
    method: "eth_chainId",
  });
  return normalizeChainId(currentChainId) === normalizeChainId(targetChainId);
}
