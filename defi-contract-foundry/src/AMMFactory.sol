// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AMMPairBytecode} from "./AMMPairBytecode.sol";

contract AMMFactory {
    mapping(address => mapping(address => address)) public getPair;
    address[] public allPairs;

    // ============ 日志事件（链上可见，不会爆栈） ============
    event Log(string message);
    event LogAddress(string label, address addr);
    event PairCreated(address indexed token0, address indexed token1, address pair, uint256 index);

    function createPair(address tokenA, address tokenB) external returns (address pair) {
        emit Log(unicode"=== 创建 AMM 交易对 ===");
        emit LogAddress(unicode"传入 tokenA", tokenA);
        emit LogAddress(unicode"传入 tokenB", tokenB);

        require(tokenA != tokenB, unicode"AMMFactory: 代币地址相同");
        require(tokenA != address(0) && tokenB != address(0), unicode"AMMFactory: 零地址非法");

        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        emit LogAddress(unicode"排序后 token0", token0);
        emit LogAddress(unicode"排序后 token1", token1);

        require(getPair[token0][token1] == address(0), unicode"AMMFactory: 交易对已存在");

        bytes memory bytecode = AMMPairBytecode.PAIR_BYTECODE;
        bytes32 salt = keccak256(abi.encodePacked(token0, token1));

        assembly {
            pair := create2(0, add(bytecode, 32), mload(bytecode), salt)
        }

        require(pair != address(0), unicode"部署 Pair 失败");
        emit LogAddress(unicode"create2 部署成功 Pair", pair);

        // 初始化
        (bool success,) = pair.call(abi.encodeWithSignature("initialize(address,address)", token0, token1));
        require(success, unicode"Pair 初始化失败");
        emit Log(unicode"Pair 初始化成功 ✅");

        // 保存
        getPair[token0][token1] = pair;
        getPair[token1][token0] = pair;
        allPairs.push(pair);

        emit Log(unicode"🎉 交易对创建完成");
        emit PairCreated(token0, token1, pair, allPairs.length - 1);
    }

    function allPairsLength() external view returns (uint256) {
        return allPairs.length;
    }
}
