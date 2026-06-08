// ignition/modules/BaseToken.ts
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// 定义初始发行量（单位：枚，比如发行100万枚）
// 注意：用BigInt（n后缀）避免大数溢出，合约内会自动乘以10^18
const INITIAL_SUPPLY = 1000000n; 

export default buildModule("StableToken", (m) => {
  // 核心：构造函数参数必须放在数组中，传递初始发行量
  const stableToken = m.contract("StableToken", [INITIAL_SUPPLY]);
  
  return { stableToken };
});