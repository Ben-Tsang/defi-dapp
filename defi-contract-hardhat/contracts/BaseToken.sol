// SPDX-License-Identifier: MIT
// 声明Solidity版本，与OpenZeppelin兼容
pragma solidity ^0.8.20;

// 导入OpenZeppelin的核心合约
// 1. ERC20标准实现（含转账、授权、余额等基础功能）
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
// 2. 权限控制（Ownable：仅管理员可执行特定操作）
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title BaseToken
 * @dev 基于OpenZeppelin的ERC20代币合约，作为DeFi项目的基础代币（对标WETH）
 * 核心特性：仅管理员可增发/销毁，支持标准ERC20所有功能
 */
contract BaseToken is ERC20, Ownable {
    // 小数位（可选：默认18，与ETH一致，如需修改可自定义）
    uint8 public constant DECIMALS = 18;

    /**
     * @dev 构造函数：初始化代币信息+发行初始代币
     * @param initialSupply 初始发行量（单位：枚，合约内自动换算为最小单位）
     */
    constructor(uint256 initialSupply) 
        // 初始化ERC20：代币名称、符号
        ERC20("BaseToken", "BTS") 
        // 初始化Ownable：管理员为部署者
        Ownable(msg.sender) 
    {
        // 发行初始代币给部署者（换算为最小单位：initialSupply * 10^DECIMALS）
        _mint(msg.sender, initialSupply * 10 ** uint256(DECIMALS));
    }

    /**
     * @dev 增发代币（仅管理员可调用）
     * @param to 接收地址
     * @param amount 增发数量（单位：枚，自动换算为最小单位）
     */
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount * 10 ** uint256(DECIMALS));
    }

    /**
     * @dev 销毁代币（仅管理员可调用，销毁部署者自己的代币）
     * @param amount 销毁数量（单位：枚，自动换算为最小单位）
     */
    function burn(uint256 amount) external onlyOwner {
        _burn(msg.sender, amount * 10 ** uint256(DECIMALS));
    }

    /**
     * @dev 自定义销毁（可选：允许用户销毁自己的代币）
     * @param amount 销毁数量（单位：枚，自动换算为最小单位）
     */
    function burnSelf(uint256 amount) external {
        _burn(msg.sender, amount * 10 ** uint256(DECIMALS));
    }
}