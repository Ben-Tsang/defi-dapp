// token.js
// 管理自有 ERC20 代币配置，多链可切换
// 前端或后端都可引用

// ====================
// 支持网络
// ====================
export const SUPPORTED_NETWORKS = {
  LOCALHARDHAT: "0x7a69",
  SEPOLIA: "0xaa36a7",
  // 可继续添加测试网/主网
};

// ====================
// Token 配置表
// ====================
export const TOKENS = [
  {
    symbol: "WETH",
    name: "WETH",
    decimals: 18,
    isWETH: true, // 🔥 标记为 WETH（必须）
    addresses: {
      [SUPPORTED_NETWORKS.LOCALHARDHAT]:
        "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
      [SUPPORTED_NETWORKS.SEPOLIA]: "",
    },
  },
  {
    symbol: "BTS",
    name: "BaseToken",
    decimals: 18,
    addresses: {
      [SUPPORTED_NETWORKS.LOCALHARDHAT]:
        "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
      [SUPPORTED_NETWORKS.SEPOLIA]: "",
    },
  },
  {
    symbol: "SBC",
    name: "StableToken",
    decimals: 6,
    addresses: {
      [SUPPORTED_NETWORKS.LOCALHARDHAT]:
        "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
      [SUPPORTED_NETWORKS.SEPOLIA]: "",
    },
  },
  {
    symbol: "RWD",
    name: "RewardToken",
    decimals: 18,
    isReward: true, // 🔥 标记为奖励代币
    addresses: {
      [SUPPORTED_NETWORKS.LOCALHARDHAT]:
        "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
      [SUPPORTED_NETWORKS.SEPOLIA]: "",
    },
  },
];

// ====================
// 获取某链某 token 地址
// ====================
export const getTokenAddress = (symbol, chainId) => {
  const token = TOKENS.find((t) => t.symbol === symbol);
  if (!token) return null;
  return token.addresses[chainId] || null;
};

// ====================
// 获取当前链的所有 token 配置
// ====================
export const getTokensByChain = (chainId) => {
  return TOKENS.map((t) => ({
    symbol: t.symbol,
    name: t.name,
    decimals: t.decimals,
    address: t.addresses[chainId] || null,
    isWETH: t.isWETH || false,
    isReward: t.isReward || false,
  })).filter((t) => t.address);
};

// ====================
// 获取某链 token 列表 symbol 数组
// ====================
export const getTokenSymbolsByChain = (chainId) => {
  return getTokensByChain(chainId).map((t) => t.symbol);
};

// ====================
// 🔥 获取当前链 WETH（兑换路由必备）
// ====================
export const getWethToken = (chainId) => {
  return getTokensByChain(chainId).find((t) => t.isWETH) || null;
};

// ====================
// 🔥 新增：获取当前链 奖励代币（挖矿必备）
// ====================
export const getRewardToken = (chainId) => {
  return getTokensByChain(chainId).find((t) => t.isReward) || null;
};

// ====================
// 🔥 新增：只获取奖励代币地址（快捷使用）
// ====================
export const getRewardTokenAddress = (chainId) => {
  const rewardToken = getRewardToken(chainId);
  return rewardToken?.address || null;
};

// ====================
// 🔥 根据 symbol 获取 token 完整配置
// ====================
export const getTokenBySymbol = (symbol) => {
  return TOKENS.find((t) => t.symbol === symbol) || null;
};
