import { ethers } from "ethers";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const rpcUrl = process.env.LOCALHOST_URL || "http://127.0.0.1:8545";

const DEFAULTS = {
  factory: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
  router: "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
  stableToken: "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
  rewardToken: "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
};

const provider = new ethers.JsonRpcProvider(rpcUrl);
const baseWallet = process.env.LOCALHOST_PRIVATE_KEY
  ? new ethers.Wallet(process.env.LOCALHOST_PRIVATE_KEY, provider)
  : ethers.Wallet.fromPhrase("test test test test test test test test test test test junk").connect(provider);
const wallet = new ethers.NonceManager(baseWallet);

function artifact(name) {
  const artifactPath = path.join(root, "artifacts", "contracts", `${name}.sol`, `${name}.json`);
  return JSON.parse(fs.readFileSync(artifactPath, "utf8"));
}

function contract(name, address) {
  return new ethers.Contract(address, artifact(name).abi, wallet);
}

function envAddress(name, fallback) {
  return process.env[name] || fallback;
}

async function main() {
  const deployer = await wallet.getAddress();
  const factory = contract("AMMFactory", envAddress("AMM_FACTORY", DEFAULTS.factory));
  const router = contract("AMMRouter", envAddress("AMM_ROUTER", DEFAULTS.router));
  const stableToken = contract("StableToken", envAddress("STABLE_TOKEN", DEFAULTS.stableToken));
  const rewardToken = contract("RewardToken", envAddress("REWARD_TOKEN", DEFAULTS.rewardToken));

  const factoryAddress = await factory.getAddress();
  const routerAddress = await router.getAddress();
  const stableAddress = await stableToken.getAddress();
  const rewardAddress = await rewardToken.getAddress();

  console.log(`Deployer - ${deployer}`);
  console.log(`AMMFactory - ${factoryAddress}`);
  console.log(`AMMRouter - ${routerAddress}`);
  console.log(`StableToken(SBC) - ${stableAddress}`);
  console.log(`RewardToken(RWD) - ${rewardAddress}`);

  let pair = await factory.getPair(rewardAddress, stableAddress);
  if (pair === ethers.ZeroAddress) {
    await (await factory.createPair(rewardAddress, stableAddress)).wait();
    pair = await factory.getPair(rewardAddress, stableAddress);
    console.log(`RWD/SBC Pair created - ${pair}`);
  } else {
    console.log(`RWD/SBC Pair exists - ${pair}`);
  }

  const pairContract = contract("AMMPair", pair);
  const [reserve0, reserve1] = await pairContract.getReserves();
  if (reserve0 > 0n && reserve1 > 0n) {
    console.log("RWD/SBC liquidity already initialized, skip addLiquidity.");
    return;
  }

  const deployerIsMinter = await rewardToken.minters(deployer);
  if (!deployerIsMinter) {
    await (await rewardToken.setMinter(deployer, true)).wait();
    console.log("RewardToken.setMinter(deployer, true) done");
  }

  const rewardDecimals = await rewardToken.decimals();
  const stableDecimals = await stableToken.decimals();
  const rewardAmount = ethers.parseUnits(process.env.RWD_AMOUNT || "1000", rewardDecimals);
  const stableAmount = ethers.parseUnits(process.env.SBC_AMOUNT || "1000", stableDecimals);

  await (await rewardToken.mint(deployer, rewardAmount)).wait();
  console.log(`Minted ${ethers.formatUnits(rewardAmount, rewardDecimals)} RWD to deployer`);

  await (await rewardToken.approve(routerAddress, rewardAmount)).wait();
  await (await stableToken.approve(routerAddress, stableAmount)).wait();
  console.log("Approved router to spend RWD and SBC");

  const deadline = Math.floor(Date.now() / 1000) + 20 * 60;
  await (
    await router.addLiquidity(
      rewardAddress,
      stableAddress,
      rewardAmount,
      stableAmount,
      deployer,
      deadline,
    )
  ).wait();

  console.log(`RWD/SBC liquidity added: ${ethers.formatUnits(rewardAmount, rewardDecimals)} RWD / ${ethers.formatUnits(stableAmount, stableDecimals)} SBC`);
  console.log("RWD price is now available from the RWD/SBC pool.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
