// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title Wrapped ETH (WETH)
 * @dev 最简版 WETH，继承 ERC20
 *  - deposit() 将 ETH 包装成 ERC20 WETH
 *  - withdraw() 将 WETH 兑换回 ETH
 *  - receive() 支持直接转 ETH
 */
contract WETH is ERC20 {
    constructor() ERC20("Wrapped ETH", "WETH") {}

    /**
     * @dev 内部逻辑：mint WETH 给用户
     */
    function _deposit(address user, uint256 amount) internal {
        _mint(user, amount);
    }

    /**
     * @dev 存入 ETH → mint WETH
     */
    function deposit() external payable {
        _deposit(msg.sender, msg.value);
    }

    /**
     * @dev 销毁 WETH → 返还等量 ETH
     * @param amount 销毁 WETH 数量
     */
    function withdraw(uint256 amount) external {
        require(balanceOf(msg.sender) >= amount, "Insufficient WETH");
        _burn(msg.sender, amount);
        
        // 安全替换 transfer，无警告
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "ETH transfer failed");
    }

    /**
     * @dev 接收直接转账 ETH → 自动 deposit
     */
    receive() external payable {
        _deposit(msg.sender, msg.value);
    }
}