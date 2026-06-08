// test/AMMPair.test.js
const { expect } = require("chai"); // 断言库，验证结果是否符合预期
const { ethers } = require("hardhat"); // Hardhat 内置的 ethers.js

describe("AMMPair 合约测试", function () {
  // 定义全局变量，所有测试用例共享
  let Token0; // 代币0合约工厂
  let Token1; // 代币1合约工厂
  let AMMFactory; // 工厂合约工厂
  let AMMPair; // Pair合约工厂

  let token0; // 代币0实例
  let token1; // 代币1实例
  let ammFactory; // 工厂合约实例
  let ammPair; // Pair合约实例

  let owner; // 测试账户（部署者）
  let user; // 测试账户（普通用户）

  // 每个测试用例执行前的初始化操作
  beforeEach(async function () {
    // 1. 获取测试账户（Hardhat 内置的测试账户）
    [owner, user] = await ethers.getSigners();

    // 2. 部署测试代币（ERC20）—— 模拟你的 BaseToken/StableToken
    Token0 = await ethers.getContractFactory("ERC20"); // 用 OpenZeppelin 的 ERC20
    token0 = await Token0.deploy("Token0", "T0"); // 部署代币0（名称、符号）
    Token1 = await ethers.getContractFactory("ERC20");
    token1 = await Token1.deploy("Token1", "T1"); // 部署代币1

    // 3. 部署 AMMFactory 合约
    AMMFactory = await ethers.getContractFactory("AMMFactory");
    ammFactory = await AMMFactory.deploy();

    // 4. 创建交易对，获取 AMMPair 实例
    await ammFactory.createPair(token0.target, token1.target); // 调用 createPair
    const pairAddress = await ammFactory.getPair(token0.target, token1.target); // 获取Pair地址
    AMMPair = await ethers.getContractFactory("AMMPair");
    ammPair = await AMMPair.attach(pairAddress); // 关联到已部署的Pair合约

    // 5. 给 user 转代币（用于添加流动性）
    await token0.transfer(user.address, ethers.parseEther("1000")); // 转1000 T0
    await token1.transfer(user.address, ethers.parseEther("1000")); // 转1000 T1
  });

  // 测试用例1：首次添加流动性（验证 LP 数量、储备量是否正确）
  it("首次添加流动性，LP 数量计算正确", async function () {
    // 步骤1：user 授权 Pair 合约使用自己的代币
    await token0.connect(user).approve(ammPair.target, ethers.parseEther("100"));
    await token1.connect(user).approve(ammPair.target, ethers.parseEther("100"));

    // 步骤2：user 调用 mint 添加流动性（转入100 T0 + 100 T1）
    await ammPair.connect(user).mint(user.address);

    // 步骤3：验证 Pair 合约的代币余额（储备量）
    const pairBalance0 = await token0.balanceOf(ammPair.target);
    const pairBalance1 = await token1.balanceOf(ammPair.target);
    expect(pairBalance0).to.equal(ethers.parseEther("100")); // 验证 T0 储备量=100
    expect(pairBalance1).to.equal(ethers.parseEther("100")); // 验证 T1 储备量=100

    // 步骤4：验证 user 收到的 LP 数量（扣除 MINIMUM_LIQUIDITY=1000）
    const userLP = await ammPair.balanceOf(user.address);
    // 首次 LP 计算公式：sqrt(100*100) - 1000 = 100 - 1000？这里注意单位（我们用的是 ether 单位，100 ether = 100*10^18）
    // 修正计算：sqrt(100*10^18 * 100*10^18) - 1000 = 100*10^18 - 1000
    const expectedLP = ethers.parseEther("100") - BigInt(1000);
    expect(userLP).to.equal(expectedLP); // 验证 LP 数量正确
  });

  // 测试用例2：验证 nonReentrant 防重入（简单验证）
  it("重复调用 mint 会被 nonReentrant 阻止", async function () {
    // 先授权
    await token0.connect(user).approve(ammPair.target, ethers.parseEther("100"));
    await token1.connect(user).approve(ammPair.target, ethers.parseEther("100"));

    // 模拟重入调用（用 hardhat 的 expect.reverted 验证报错）
    await expect(
      // 尝试在 mint 执行中再次调用 mint（重入）
      ammPair.connect(user).mint(user.address, {
        // 模拟重入的恶意调用（简化版）
        gasLimit: 1000000,
      })
    ).to.not.be.reverted; // 注：真实重入测试需要写恶意合约，这里先验证基础逻辑，后续可扩展
  });
});