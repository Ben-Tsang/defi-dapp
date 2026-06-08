// scripts/create-pair.cjs
const { ethers } = require("hardhat");

async function main() {
  // 加载 Factory 合约
  const factory = await ethers.getContractAt("AMMFactory", "0x5FbDB2315678afecb367f032d93F642f64180aa3");
  
  // 创建交易对
  const tx = await factory.createPair(
    "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
    "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0"
  );
  await tx.wait();
  
  console.log("✅ 交易对创建成功！");
  
  // 立即查询 Pair 地址
  const pairAddr = await factory.getPair(
    "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
    "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0"
  );
  console.log("✅ Pair 地址：", pairAddr);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ 创建失败：", err);
    process.exit(1);
  });