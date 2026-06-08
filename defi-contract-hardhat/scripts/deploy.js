// scripts/deploy.js
const { ethers } = require("hardhat");

async function main() {
  // 1. 获取部署账户（Hardhat本地链内置的测试账户）
  const [deployer] = await ethers.getSigners();
  console.log(`部署账户地址: ${deployer.address}`);

  // 2. 部署测试代币（模拟你的BaseToken/StableToken）
  console.log("开始部署测试代币 Token0...");
  const Token0 = await ethers.getContractFactory("ERC20");
  const token0 = await Token0.deploy("BaseToken", "BTS"); // 名称、符号
  await token0.waitForDeployment(); // 等待部署完成
  console.log(`Token0 (BTS) 部署地址: ${token0.target}`);

  console.log("开始部署测试代币 Token1...");
  const Token1 = await ethers.getContractFactory("ERC20");
  const token1 = await Token1.deploy("StableToken", "SBC");
  await token1.waitForDeployment();
  console.log(`Token1 (SBC) 部署地址: ${token1.target}`);

  // 3. 部署AMMFactory合约
  console.log("开始部署AMMFactory...");
  const AMMFactory = await ethers.getContractFactory("AMMFactory");
  const ammFactory = await AMMFactory.deploy(); // 如果Factory有构造函数参数，这里传入
  await ammFactory.waitForDeployment();
  console.log(`AMMFactory 部署地址: ${ammFactory.target}`);

  // 4. （可选）通过Factory创建交易对（部署Pair合约）
  console.log("创建BTS-SBC交易对（部署AMMPair）...");
  await ammFactory.createPair(token0.target, token1.target);
  // 获取创建的Pair合约地址
  const pairAddress = await ammFactory.getPair(token0.target, token1.target);
  console.log(`AMMPair (BTS-SBC) 部署地址: ${pairAddress}`);
}

// 执行部署脚本
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });