# DeFiPro Frontend

这是 DeFiPro 的 React + Vite 前端工程，用于连接本地 Hardhat 链并操作 AMM、流动性池、流动性挖矿和资产概览页面。

## 可用页面

- `/liquidity-mining`：流动性挖矿，展示可挖矿池、矿池状态、我的 LP/质押/奖励数据，并提供图标化操作按钮。
- `/token-trading`：代币交易，提供紧凑的兑换面板、支付币输入、接收币预估和容忍滑点设置。
- `/pair-management`：流动性池管理，用于创建交易对、配置矿池、查看完整 Pair 合约地址和添加流动性。
- `/asset-overview`：资产概览，展示钱包资产、交易对、LP 持仓和挖矿状态。

借贷市场、交易记录、设置页面当前未开放导航和路由。

## 开发命令

```powershell
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

开发地址：

```text
http://127.0.0.1:5173/
```

构建：

```powershell
npm run build
```

Vite 预览：

```powershell
npm run preview
```

## 本地链要求

前端默认连接 Hardhat Network：

```text
RPC URL: http://127.0.0.1:8545
Chain ID: 31337 / 0x7a69
```

合约地址配置文件：

```text
C:\web3\defi-dapp\defi-frontend\src\js\utils\contract.js
```

如果重新部署合约后地址发生变化，需要同步更新 `CONTRACT_CONFIGS` 中 `0x7a69` 下的地址。

## 页面数据来源

- AMMFactory：读取所有 Pair 和 Pair 数量。
- AMMPair：读取 token0/token1、储备、LP 总量和用户 LP 余额。
- AMMRouter：执行兑换、添加流动性、移除流动性。
- MasterChef：读取矿池配置、用户质押、待领取奖励，并执行质押、解除质押、领取奖励。
- ERC20/WETH/RewardToken：读取余额、授权、符号和精度。

## 设计说明

当前 UI 按本地 DeFi 控制台方向整理：页面更紧凑，信息优先展示真实链上状态；无真实业务支撑的模块先隐藏，避免干扰主要操作流程。
