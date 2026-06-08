import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const MasterChefModule = buildModule("MasterChef", (m) => {
  const masterChef = m.contract(
    "MasterChef",
    [
      "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
      1000000000000000000n,
      0n,
      4102444800n,
    ],
    { ignoreFutures: true },
  );

  return { masterChef };
});

export default MasterChefModule;
