const { execSync } = require("child_process");

const network = "localhost";
const contracts = [
  "AMMFactory",
  "AMMRouter",
  "WETH",
  "BaseToken",
  "StableToken",
  "RewardToken",
  "MasterChef",
];

for (const c of contracts) {
  console.log(`Deploying ${c}...`);
  execSync(`npx hardhat ignition deploy --network ${network} ignition/modules/${c}.ts`, {
    stdio: "inherit",
  });
}

console.log("All contracts deployed!");