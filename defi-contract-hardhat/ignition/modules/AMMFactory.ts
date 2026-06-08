import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("AMMFactory", (m) => {
  const contract = m.contract("AMMFactory");


  return { contract };
});
