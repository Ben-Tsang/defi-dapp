// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title BaseToken
 * @dev 基于OpenZeppelin的ERC20代币合约，作为DeFi项目的基础代币（对标WETH）
 * 核心特性：仅管理员可增发/销毁，支持标准ERC20所有功能
 */
contract BaseToken is ERC20, Ownable {
    uint8 public constant DECIMALS = 18;

    constructor(uint256 initialSupply) 
        ERC20("BaseToken", "BTS") 
        Ownable(msg.sender) 
    {
        _mint(msg.sender, initialSupply * 10 ** uint256(DECIMALS));
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount * 10 ** uint256(DECIMALS));
    }

    function burn(uint256 amount) external onlyOwner {
        _burn(msg.sender, amount * 10 ** uint256(DECIMALS));
    }

    function burnSelf(uint256 amount) external {
        _burn(msg.sender, amount * 10 ** uint256(DECIMALS));
    }
}