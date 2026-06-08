import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("AAMPair", (m) => {

  // 传入NFT合约实例（Ignition会自动解析为地址）
  const contract = m.contract("AAMPair");
  return { contract };
});