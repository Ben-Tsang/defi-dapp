// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "forge-std/console2.sol"; // 新增，用于打印日志
import "../src/AMMFactory.sol";

contract AMMFactoryTest is Test {
    AMMFactory factory;

    // 模拟两个代币地址
    address tokenA = address(0x1234);
    address tokenB = address(0x5678);

    function setUp() public {
        // 部署 Factory
        console2.log(unicode"部署 AMMFactory...");
        factory = new AMMFactory();
        console2.log(unicode"Factory 地址:", address(factory));
    }

    function testCreatePair() public {
        console2.log(unicode"=== 创建第一个交易对 tokenA - tokenB ===");
        address pair = factory.createPair(tokenA, tokenB);
        console2.log(unicode"交易对地址:", pair);

        // 检查返回地址是否非零
        assertTrue(pair != address(0), "Pair address should not be zero");
        console2.log(unicode"检查 pair 地址非零: ✅");

        // 检查 getPair 映射
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        address mappedPair = factory.getPair(token0, token1);
        address reverseMappedPair = factory.getPair(token1, token0);
        console2.log(unicode"getPair 正序映射:", mappedPair);
        console2.log(unicode"getPair 反序映射:", reverseMappedPair);
        assertEq(mappedPair, pair, "getPair mapping incorrect");
        assertEq(reverseMappedPair, pair, "getPair reverse mapping incorrect");
        console2.log(unicode"映射检查通过: ✅");

        // 检查 allPairsLength
        uint256 len = factory.allPairsLength();
        console2.log("allPairsLength:", len);
        assertEq(len, 1, "allPairsLength should be 1");

        // 创建同一交易对再次失败
        console2.log(unicode"=== 尝试重复创建交易对 tokenA - tokenB ===");
        vm.expectRevert(bytes(unicode"AMMFactory: 交易对已存在"));
        factory.createPair(tokenA, tokenB);
        console2.log(unicode"重复创建触发 revert: ✅");

        // 创建新交易对
        console2.log(unicode"=== 创建第二个交易对 tokenA - tokenC ===");
        address tokenC = address(0x9999);
        address pair2 = factory.createPair(tokenA, tokenC);
        console2.log(unicode"第二个交易对地址:", pair2);

        len = factory.allPairsLength();
        console2.log(unicode"allPairsLength:", len);
        assertEq(len, 2, "allPairsLength should be 2");
        assertTrue(pair2 != pair, "Second pair address should be different");
        console2.log(unicode"第二个交易对创建成功且地址不同: ✅");
    }
}