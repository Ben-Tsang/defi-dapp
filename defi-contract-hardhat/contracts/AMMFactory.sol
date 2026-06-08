// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./AMMPairBytecode.sol"; // 导入字节码库（替代直接导入Pair合约）

/**
 * @title AMMFactory
 * @dev 动态创建AMM交易对的工厂合约，核心功能：
 * 1. 保证每个代币对仅创建一个Pair合约
 * 2. 记录代币对与Pair合约的映射关系
 * 3. 支持查询所有已创建的交易对
 */
contract AMMFactory {
    // 核心映射：排序后的代币对 → Pair合约地址（避免重复创建）
    mapping(address => mapping(address => address)) public getPair;
    // 存储所有已创建的Pair合约地址
    address[] public allPairs;

    // 事件：创建交易对时触发（方便前端/链上监听）
    event PairCreated(address indexed token0, address indexed token1, address pair, uint256 index);

    /**
     * @dev 创建任意ERC20代币对（核心方法）
     * @param tokenA 第一个代币地址（如BaseToken）
     * @param tokenB 第二个代币地址（如StableToken）
     * @return pair 创建的Pair合约地址
     */
    function createPair(address tokenA, address tokenB) external returns (address pair) {
        // 1. 基础校验逻辑（保留原有逻辑）
        require(tokenA != tokenB, "AMMFactory: IDENTICAL_ADDRESSES");
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        require(token0 != address(0), "AMMFactory: ZERO_ADDRESS");
        require(getPair[token0][token1] == address(0), "AMMFactory: PAIR_EXISTS");

        // 2. 核心优化：用create2部署Pair合约（复用字节码，降低gas成本）
        bytes memory bytecode = AMMPairBytecode.PAIR_BYTECODE;
        require(bytecode.length > 0, "AMMFactory: EMPTY_PAIR_BYTECODE"); // 校验字节码不为空
        bytes32 salt = keccak256(abi.encodePacked(token0, token1)); // 唯一盐值，保证地址可预测
        
        // 内联汇编执行create2部署
        assembly {
            pair := create2(0, add(bytecode, 32), mload(bytecode), salt)
        }
        require(pair != address(0), "AMMFactory: PAIR_DEPLOY_FAILED"); // 校验部署成功

        // 3. 初始化Pair合约（仅Factory可调用，Pair内已做权限控制）
        (bool initSuccess, bytes memory initData) = pair.call(
            abi.encodeWithSignature("initialize(address,address)", token0, token1)
        );
        require(initSuccess, string(abi.encodePacked("AMMFactory: INIT_FAILED - ", initData)));

        // 4. 记录映射关系和Pair列表（保留原有逻辑）
        getPair[token0][token1] = pair;
        getPair[token1][token0] = pair;
        allPairs.push(pair);
        emit PairCreated(token0, token1, pair, allPairs.length - 1);
    }

    /**
     * @dev 获取所有已创建的交易对数量
     */
    function allPairsLength() external view returns (uint256) {
        return allPairs.length;
    }
}