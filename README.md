# DeFiPro

DeFiPro 是一个基于 Hardhat + React 的本地 DeFi DApp，当前主流程聚焦在 AMM 交易、流动性池管理、LP 流动性挖矿和资产概览。前端通过 Ethers.js 直接读取本地 Hardhat 链上合约数据。

## 当前页面

- 流动性挖矿：展示已配置且有流动性的矿池，区分矿池状态和我的数据，支持添加/移除流动性、质押 LP、解除质押、领取 RWD 奖励。
- 代币交易：单面板兑换页面，支持 WETH/BTS 等交易对兑换，包含支付币输入、接收币预估、容忍滑点和兑换风险提示。
- 流动性池管理：创建交易对、创建并配置矿池、查看链上交易对、完整展示 Pair 合约地址，并支持添加流动性。
- 资产概览：展示钱包 ETH/ERC20 资产、链上交易对、LP 持仓和挖矿配置状态。

借贷市场、交易记录、设置页面目前已从导航和路由中注释，组件代码仍保留在前端目录，后续接入真实业务后再恢复。

## 技术栈

- 合约：Solidity、Hardhat、OpenZeppelin
- 合约模块：AMMFactory、AMMPair、AMMRouter、MasterChef、WETH、ERC20 Token、RewardToken
- 前端：React、Vite、Tailwind CSS、Ethers.js、React Icons
- 本地网络：Hardhat Network，`chainId: 31337 / 0x7a69`

## 目录结构

```text
defi-dapp/
├─ defi-contract-hardhat/   # Hardhat 合约工程
│  ├─ contracts/            # AMM、Token、MasterChef 合约
│  └─ scripts/              # 部署和初始化脚本
├─ defi-frontend/           # React + Vite 前端
├─ defi-contract-foundry/   # Foundry 合约工程备份/实验目录
└─ docs/images/             # README 截图
```

## 本地启动

### 1. 启动 Hardhat 本地链

```powershell
cd C:\web3\defi-dapp\defi-contract-hardhat
npx hardhat node
```

默认 RPC：

```text
RPC URL: http://127.0.0.1:8545
Chain ID: 31337
Currency Symbol: ETH
```

### 2. 部署合约并初始化基础矿池

```powershell
cd C:\web3\defi-dapp\defi-contract-hardhat
node scripts\deploy-liquidity-mining.mjs
```

该脚本会部署：

- AMMFactory、AMMRouter、WETH
- BaseToken(BTS)、StableToken(SBC)、RewardToken(RWD)
- MasterChef
- BTS/SBC Pair
- MasterChef 初始矿池

默认本地部署地址：

```text
AMMFactory  0x5FbDB2315678afecb367f032d93F642f64180aa3
AMMRouter   0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
WETH        0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
BTS         0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9
SBC         0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9
RWD         0x5FC8d32690cc91D4c39d9d3abcBD16989F875707
MasterChef 0x0165878A594ca255338adfa4d48449f69242Eb8F
```

### 3. 可选：初始化 RWD 价格池

如果资产概览或 APY 计算需要 RWD 价格，可以创建并注入 RWD/SBC 流动性：

```powershell
cd C:\web3\defi-dapp\defi-contract-hardhat
node scripts\init-rwd-price-pair.mjs
```

说明：流动性挖矿页默认展示可挖矿池，RWD 相关 Pair 可作为价格池或普通交易对存在，不一定会出现在挖矿池列表中。

### 4. 启动前端

```powershell
cd C:\web3\defi-dapp\defi-frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

访问：

```text
http://127.0.0.1:5173/
```

## 钱包配置

在 MetaMask 中添加本地网络：

```text
Network Name: Hardhat Network
RPC URL: http://127.0.0.1:8545
Chain ID: 31337
Currency Symbol: ETH
```

如果重启了 Hardhat node 并重新部署，浏览器钱包可能需要重置账户活动记录，避免 nonce 或旧合约地址缓存导致交易异常。

## 前端合约配置

前端本地合约地址维护在：

```text
C:\web3\defi-dapp\defi-frontend\src\js\utils\contract.js
```

重新部署后，如果地址和默认地址不同，需要同步更新 `CONTRACT_CONFIGS` 中 `0x7a69` 对应的合约地址。

## 截图

### 流动性挖矿

![流动性挖矿](docs/images/liquidity-mining.png)

### 代币交易

![代币交易](docs/images/token-swap.png)

### 流动性池管理

![流动性池管理](docs/images/pool-management.png)

### 资产概览

![资产概览](docs/images/asset-center.png)
