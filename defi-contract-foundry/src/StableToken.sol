// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title StableToken
 * @dev 基于OpenZeppelin的ERC20稳定币合约（对标USDT/USDC）
 * 核心特性：仅管理员可增发/销毁，6位小数，支持标准ERC20所有功能
 */
contract StableToken is ERC20, Ownable {
    uint8 public constant DECIMALS = 6;

    constructor(uint256 initialSupply) 
        ERC20("StableToken", "SBC") 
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

    function decimals() public pure override returns (uint8) {
        return DECIMALS;
    }
}