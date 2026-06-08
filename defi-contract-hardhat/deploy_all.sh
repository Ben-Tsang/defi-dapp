#!/bin/bash

# 网络配置（本地 anvil 直接用 localhost，不改）
NETWORK="localhost"

# 你要批量部署的合约列表（和你原来顺序一样）
CONTRACTS=(
  "AMMFactory"
  "AMMRouter"
  "WETH"
  "BaseToken"
  "StableToken"
  "RewardToken"
  "MasterChef"
)

# 开始批量部署
echo "=== 开始批量部署所有合约 ==="

for contract in "${CONTRACTS[@]}"; do
  echo "正在部署: $contract"

  # Foundry 部署命令（自动保存地址）
  forge create \
    --rpc-url $NETWORK \
    --interactive \
    $contract

  echo "✅ $contract 部署完成"
  echo "----------------------------------------"
done

echo "🎉 所有合约部署完成！"