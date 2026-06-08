import { ethers } from "ethers";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const rpcUrl = process.env.LOCALHOST_URL || "http://127.0.0.1:8545";

const provider = new ethers.JsonRpcProvider(rpcUrl);
const baseWallet = process.env.LOCALHOST_PRIVATE_KEY
  ? new ethers.Wallet(process.env.LOCALHOST_PRIVATE_KEY, provider)
  : ethers.Wallet.fromPhrase("test test test test test test test test test test test junk").connect(provider);
const wallet = new ethers.NonceManager(baseWallet);

function artifact(name) {
  const artifactPath = path.join(root, "artifacts", "contracts", `${name}.sol`, `${name}.json`);
  return JSON.parse(fs.readFileSync(artifactPath, "utf8"));
}

async function deploy(name, args = []) {
  const { abi, bytecode } = artifact(name);
  const factory = new ethers.ContractFactory(abi, bytecode, wallet);
  const contract = await factory.deploy(...args);
  await contract.waitForDeployment();
  console.log(`${name} - ${await contract.getAddress()}`);
  return contract;
}

async function main() {
  const deployer = await wallet.getAddress();
  const startNonce = await provider.getTransactionCount(deployer, "pending");
  if (startNonce !== 0) {
    console.warn(`Warning: deployer nonce is ${startNonce}; addresses may differ from the default local addresses.`);
  }

  const predictedWeth = ethers.getCreateAddress({
    from: deployer,
    nonce: startNonce + 2,
  });

  const factory = await deploy("AMMFactory");
  const router = await deploy("AMMRouter", [await factory.getAddress(), predictedWeth]);
  const weth = await deploy("WETH");
  const baseToken = await deploy("BaseToken", [1_000_000n]);
  const stableToken = await deploy("StableToken", [1_000_000n]);
  const rewardToken = await deploy("RewardToken");

  const now = BigInt(Math.floor(Date.now() / 1000));
  const masterChef = await deploy("MasterChef", [
    await rewardToken.getAddress(),
    ethers.parseEther("1"),
    now,
    now + 365n * 24n * 60n * 60n,
  ]);

  if ((await weth.getAddress()).toLowerCase() !== predictedWeth.toLowerCase()) {
    throw new Error(`Predicted WETH ${predictedWeth} but deployed ${await weth.getAddress()}`);
  }

  await (await rewardToken.setMinter(await masterChef.getAddress(), true)).wait();
  console.log("RewardToken.setMinter(MasterChef, true) done");

  await (await factory.createPair(await baseToken.getAddress(), await stableToken.getAddress())).wait();
  const pair = await factory.getPair(await baseToken.getAddress(), await stableToken.getAddress());
  console.log(`BTS/SBC Pair - ${pair}`);

  await (await masterChef.addPool(pair, 100, 0)).wait();
  console.log("MasterChef.addPool(BTS/SBC Pair, 100, 0) done");

  console.log("All contracts deployed and liquidity mining initialized.");
  console.log(`AMMFactory#AMMFactory - ${await factory.getAddress()}`);
  console.log(`AMMRouter#AMMRouter - ${await router.getAddress()}`);
  console.log(`WETH#WETH - ${await weth.getAddress()}`);
  console.log(`BaseToken#BaseToken - ${await baseToken.getAddress()}`);
  console.log(`StableToken#StableToken - ${await stableToken.getAddress()}`);
  console.log(`RewardToken#RewardToken - ${await rewardToken.getAddress()}`);
  console.log(`MasterChef#MasterChef - ${await masterChef.getAddress()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
