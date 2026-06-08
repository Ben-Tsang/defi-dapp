// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title StableToken
 * @dev 基于OpenZeppelin的ERC20稳定币合约（对标USDT/USDC）
 * 核心特性：仅管理员可增发/销毁，6位小数，支持标准ERC20所有功能
 */
contract StableToken is ERC20, Ownable {
    // 核心修改：稳定币用6位小数（行业标准）
    uint8 public constant DECIMALS = 6;

    /**
     * @dev 构造函数：初始化稳定币信息+发行初始代币
     * @param initialSupply 初始发行量（单位：枚）
     */
    constructor(uint256 initialSupply) 
        // 核心修改：稳定币名称/符号
        ERC20("StableToken", "SBC") 
        Ownable(msg.sender) 
    {
        // 核心修改：换算为6位小数的最小单位
        _mint(msg.sender, initialSupply * 10 ** uint256(DECIMALS));
    }

    // 完全照抄：增发逻辑（仅改注释）
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount * 10 ** uint256(DECIMALS));
    }

    // 完全照抄：销毁管理员代币（仅改注释）
    function burn(uint256 amount) external onlyOwner {
        _burn(msg.sender, amount * 10 ** uint256(DECIMALS));
    }

    // 完全照抄：用户销毁自己的代币
    function burnSelf(uint256 amount) external {
        _burn(msg.sender, amount * 10 ** uint256(DECIMALS));
    }

    // 可选补充：显式重写decimals方法，增强可读性（行业规范）
    function decimals() public pure override returns (uint8) {
        return DECIMALS;
    }
}