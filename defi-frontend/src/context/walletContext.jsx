// /contexts/WalletContext.jsx
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import { connectWallet, getBalance, getProvider } from "@/js/utils/wallet";
import { getAllContractConfigsForChain } from "@/js/utils/contract"; // 必须引入
import { ethers } from "ethers";

const WalletContext = createContext();
const LOCAL_DEMO_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

export function WalletProvider({ children }) {
  const [walletData, setWalletData] = useState(null);
  const [contracts, setContracts] = useState({});
  const [contractsRO, setContractsRO] = useState({});
  const [loading, setLoading] = useState(false);
  const [lastConfig, setLastConfig] = useState(null);

  const walletDataRef = useRef(null);
  const contractsRef = useRef({});
  const contractsRORef = useRef({});

  useEffect(() => {
    walletDataRef.current = walletData;
    contractsRef.current = contracts;
    contractsRORef.current = contractsRO;
  }, [walletData, contracts, contractsRO]);

  // mountContracts 逻辑保持不变
  const mountContracts = async (provider, signer, contractsConfig) => {
    if (!contractsConfig || typeof contractsConfig !== "object")
      return [{}, {}];
    const toContract = (runner, { address, abi }) => {
      if (!address || !abi) return undefined;
      const actualABI = Array.isArray(abi) ? abi : abi.abi || abi;
      return new ethers.Contract(address, actualABI, runner);
    };
    const signerMap = {};
    const roMap = {};
    Object.keys(contractsConfig).forEach((name) => {
      signerMap[name] = toContract(signer, contractsConfig[name]);
      roMap[name] = toContract(provider, contractsConfig[name]);
    });
    return [signerMap, roMap];
  };

  // 修改 connect：支持 isSilent 并持久化 ID
  const connect = async (targetChainId, contractsConfig, isSilent = false) => {
    setLoading(true);
    try {
      const data = await connectWallet(targetChainId, isSilent);
      if (isSilent && !data) return null; // 静默连接若没拿到数据，直接退出

      const balance = await getBalance(data.provider, data.signer);
      const [signerMap, roMap] = await mountContracts(
        data.provider,
        data.signer,
        contractsConfig,
      );

      setWalletData({ ...data, balance: Number(balance).toFixed(4) });
      setContracts(signerMap);
      setContractsRO(roMap);
      setLastConfig(contractsConfig);

      // ✅ 关键：记录连接成功的链ID和状态
      localStorage.setItem("last_chain_id", String(targetChainId));
      localStorage.setItem("is_wallet_connected", "true");

      return {
        signer: data.signer,
        contracts: signerMap,
        address: data.address,
      };
    } catch (e) {
      if (!isSilent) console.error("连接失败:", e);
      throw e;
    } finally {
      setLoading(false);
    }
  };

  // --- 【新增：自动重连核心补丁】 ---
  useEffect(() => {
    const tryReconnect = async () => {
      const wasConnected =
        localStorage.getItem("is_wallet_connected") === "true";
      const savedChainId = localStorage.getItem("last_chain_id");
      const shouldUseLocalDemo =
        !window.ethereum &&
        window.location.hostname === "127.0.0.1" &&
        window.location.port === "5175";

      if (shouldUseLocalDemo) {
        const demoChainId = "0x7a69";
        const config = getAllContractConfigsForChain(demoChainId);
        const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
        const balanceRaw = await provider.getBalance(LOCAL_DEMO_ADDRESS);
        const [, roMap] = await mountContracts(provider, provider, config);
        setWalletData({
          address: LOCAL_DEMO_ADDRESS,
          chainId: demoChainId,
          networkName: "Hardhat Network",
          provider,
          signer: null,
          balance: Number(ethers.formatEther(balanceRaw)).toFixed(4),
        });
        setContracts({});
        setContractsRO(roMap);
        setLastConfig(config);
        return;
      }

      if (wasConnected && savedChainId) {
        // 根据存储的 ID 重新抓取合约配置
        const config = getAllContractConfigsForChain(savedChainId);
        if (!window.ethereum && savedChainId === "0x7a69") {
          const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
          const balanceRaw = await provider.getBalance(LOCAL_DEMO_ADDRESS);
          const [, roMap] = await mountContracts(provider, provider, config);
          setWalletData({
            address: LOCAL_DEMO_ADDRESS,
            chainId: savedChainId,
            networkName: "Hardhat Network",
            provider,
            signer: null,
            balance: Number(ethers.formatEther(balanceRaw)).toFixed(4),
          });
          setContracts({});
          setContractsRO(roMap);
          setLastConfig(config);
          return;
        }
        console.log("尝试自动重连...", savedChainId);
        // 调用 connect，传入 isSilent = true
        await connect(savedChainId, config, true);
      }
    };

    // 延迟 300ms 确保 window.ethereum 注入完成
    const timer = setTimeout(tryReconnect, 300);
    return () => clearTimeout(timer);
  }, []);

  // 修改 disconnect：清除存储
  const disconnect = () => {
    localStorage.removeItem("is_wallet_connected");
    localStorage.removeItem("last_chain_id");
    setWalletData(null);
    setContracts({});
    setContractsRO({});
    setLastConfig(null);
    walletDataRef.current = null;
    contractsRef.current = {};
    contractsRORef.current = {};
  };

  // 其余 getLatest... 和事件监听逻辑完全保持不变
  const getLatestSigner = () => walletDataRef.current?.signer;
  const getLatestContract = (name) => contractsRef.current?.[name];
  const getLatestContractRO = (name) => contractsRORef.current?.[name];
  const getContract = (name) => contracts?.[name];
  const getContractRO = (name) => contractsRO?.[name];
  // /contexts/WalletContext.jsx

  // WalletContext.jsx 内
  const refreshBalance = async () => {
    const provider = walletDataRef.current?.provider;
    const address = walletDataRef.current?.address;
    if (!provider || !address) return;

    try {
      const balanceRaw = await provider.getBalance(address);
      const newBalance = Number(ethers.formatEther(balanceRaw)).toFixed(4);

      setWalletData((prev) => (prev ? { ...prev, balance: newBalance } : null));
    } catch (err) {
      console.error("刷新余额失败", err);
    }
  };
  useEffect(() => {
    if (!window.ethereum) return;
    const handleChainChanged = () => window.location.reload();
    const handleAccountsChanged = (accounts) => {
      if (!accounts || accounts.length === 0) {
        disconnect();
      } else {
        window.location.reload();
      }
    };
    window.ethereum.on("chainChanged", handleChainChanged);
    window.ethereum.on("accountsChanged", handleAccountsChanged);
    return () => {
      window.ethereum.removeListener("chainChanged", handleChainChanged);
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
    };
  }, []);

  const value = useMemo(
    () => ({
      walletData,
      loading,
      connect,
      disconnect,
      refreshBalance,
      getContract,
      getContractRO,
      getLatestSigner,
      getLatestContract,
      getLatestContractRO,
    }),
    [walletData, loading, contracts, contractsRO],
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export const useWallet = () => useContext(WalletContext);
