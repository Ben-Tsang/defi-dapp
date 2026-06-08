// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";

import {AMMFactory} from "../src/AMMFactory.sol";
import {AMMRouter} from "../src/AMMRouter.sol";
import {WETH} from "../src/WETH.sol";
import {BaseToken} from "../src/BaseToken.sol";
import {StableToken} from "../src/StableToken.sol";
import {RewardToken} from "../src/RewardToken.sol";
import {MasterChef} from "../src/MasterChef.sol";

contract DeployAll is Script {
    function run() external {
        vm.startBroadcast();

        // 1. 部署代币
        WETH weth = new WETH();
        BaseToken baseToken = new BaseToken(1_000_000 ether);
        StableToken stableToken = new StableToken(1_000_000e6);
        RewardToken rewardToken = new RewardToken();

        // 2. 部署 AMM 工厂
        AMMFactory factory = new AMMFactory();

        // 3. 部署路由
        AMMRouter router = new AMMRouter(address(factory), address(weth));

        // 4. 部署挖矿
        uint256 rewardPerSecond = 1 ether;
        uint256 startTime = block.timestamp + 60;
        uint256 endTime = startTime + 365 days;

        MasterChef masterChef = new MasterChef(
            address(rewardToken),
            rewardPerSecond,
            startTime,
            endTime
        );

        // 5. 授权挖矿合约 mint 奖励
        rewardToken.setMinter(address(masterChef), true);

        vm.stopBroadcast();

        console.log(unicode"=====================================");
        console.log(unicode"✅ 部署完成");
        console.log(unicode"WETH          :", address(weth));
        console.log(unicode"BaseToken     :", address(baseToken));
        console.log(unicode"StableToken   :", address(stableToken));
        console.log(unicode"RewardToken   :", address(rewardToken));
        console.log(unicode"AMMFactory    :", address(factory));
        console.log(unicode"AMMRouter     :", address(router));
        console.log(unicode"MasterChef    :", address(masterChef));
        console.log(unicode"=====================================");
    }
}