// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
 import "hardhat/console.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title AMMPair
 * @dev 单个AMM交易对的核心合约（=LP代币合约），实现：
 * 1. 添加/移除流动性（发行/销毁LP代币）
 * 2. 代币兑换（恒定乘积公式 x*y=k）
 * 3. 手续费（0.3%，对齐Uniswap V2）
 * 注意：仅允许Factory合约部署和初始化
 */
contract AMMPair is ERC20, ReentrancyGuard {
    address public factory; // 工厂合约地址（部署者）
    address public token0; // 排序后的第一个代币
    address public token1; // 排序后的第二个代币

    // 池子中代币的储备量（最后更新）
    uint112 private reserve0;
    uint112 private reserve1;
    uint32 private blockTimestampLast; // 最后更新区块时间

    // 核心常量（对齐Uniswap V2）
    uint256 public constant MINIMUM_LIQUIDITY = 10 ** 3; // 最小流动性（防止价格操纵）
    uint256 public constant FEE_RATE = 3; // 手续费率：0.3%（3/1000）
    uint256 public constant FEE_DENOMINATOR = 1000;

    // 事件（方便监听交易/流动性操作）
    event Mint(address indexed sender, uint256 amount0, uint256 amount1);
    event Burn(
        address indexed sender,
        uint256 amount0,
        uint256 amount1,
        address indexed to
    );
    event Swap(
        address indexed sender,
        uint256 amount0In,
        uint256 amount1In,
        uint256 amount0Out,
        uint256 amount1Out,
        address indexed to
    );
    event Sync(uint112 reserve0, uint112 reserve1);

    // 构造函数（仅工厂合约可部署）
    constructor() ERC20("AMM LP Token", "AMM-LP") {
        factory = msg.sender; // 工厂合约地址为部署者
    }

    function getReserves()
        external
        view
        returns (
            uint112 _reserve0,
            uint112 _reserve1,
            uint32 _blockTimestampLast
        )
    {
        return (reserve0, reserve1, blockTimestampLast);
    }

    /**
     * @dev 初始化交易对（仅工厂合约可调用）
     * @param _token0 排序后的第一个代币
     * @param _token1 排序后的第二个代币
     */
    function initialize(address _token0, address _token1) external {
        require(msg.sender == factory, "AMMPair: ONLY_FACTORY"); // 权限控制
        require(
            token0 == address(0) && token1 == address(0),
            "AMMPair: ALREADY_INITIALIZED"
        ); // 防止重复初始化
        token0 = _token0;
        token1 = _token1;
    }

    /**
     * @dev 更新储备量（核心辅助方法）
     * @param balance0 新的token0余额
     * @param balance1 新的token1余额
     * @param 旧的token0储备量（预留参数，暂未使用）
     * @param 旧的token1储备量（预留参数，暂未使用）
     */
    function _update(
        uint256 balance0,
        uint256 balance1,
        uint112 /* _reserve0 */,
        uint112 /* _reserve1 */
    ) private {
        require(
            balance0 <= type(uint112).max && balance1 <= type(uint112).max,
            "AMMPair: OVERFLOW"
        );
        uint32 blockTimestamp = uint32(block.timestamp % 2 ** 32);
        blockTimestampLast = blockTimestamp;
        reserve0 = uint112(balance0);
        reserve1 = uint112(balance1);
        emit Sync(reserve0, reserve1);
    }

    /**
     * @dev 添加流动性（发行LP代币）
     * @return liquidity 发行的LP代币数量
     */


function mint(
    address to
) external nonReentrant returns (uint256 liquidity) {
    (uint112 _reserve0, uint112 _reserve1, ) = (
        reserve0,
        reserve1,
        blockTimestampLast
    );

    uint256 balance0 = IERC20(token0).balanceOf(address(this));
    uint256 balance1 = IERC20(token1).balanceOf(address(this));
    uint256 amount0 = balance0 - _reserve0;
    uint256 amount1 = balance1 - _reserve1;

    if (totalSupply() == 0) {
    
        liquidity = sqrt(amount0 * amount1) - MINIMUM_LIQUIDITY;
    
        console.log(liquidity);
 
        // ==============================================
        // 🔥 修复：注释掉这一行！不能 mint 到 0x0 地址
        // _mint(address(0), MINIMUM_LIQUIDITY);
        // ==============================================
    } else {
        uint256 liq0 = (amount0 * totalSupply()) / _reserve0;
        uint256 liq1 = (amount1 * totalSupply()) / _reserve1;
        console.log(liq1);
        liquidity = min(liq0, liq1);
    }

    require(liquidity > 0, unicode"AMMPair: 流动性不能为0");

    _mint(to, liquidity);

    _update(balance0, balance1, _reserve0, _reserve1);

    emit Mint(msg.sender, amount0, amount1);
}

    /**
     * @dev 移除流动性（销毁LP代币，返还代币）
     * @param to 接收返还代币的地址
     * @return amount0 返还的token0数量
     * @return amount1 返还的token1数量
     */
    function burn(
        address to
    ) external nonReentrant returns (uint256 amount0, uint256 amount1) {
        (uint112 _reserve0, uint112 _reserve1, ) = (
            reserve0,
            reserve1,
            blockTimestampLast
        );
        address _token0 = token0;
        address _token1 = token1;
        uint256 liquidity = balanceOf(address(this)); // 用户转入的LP代币数量

        // 1. 计算返还的代币数量（按LP比例）
        amount0 = (liquidity * _reserve0) / totalSupply();
        amount1 = (liquidity * _reserve1) / totalSupply();
        require(
            amount0 > 0 && amount1 > 0,
            "AMMPair: INSUFFICIENT_LIQUIDITY_BURNED"
        );

        // 2. 销毁LP代币
        _burn(address(this), liquidity);
        // 3. 返还代币给用户
        _safeTransfer(_token0, to, amount0);
        _safeTransfer(_token1, to, amount1);

        // 4. 更新池子余额和储备量
        uint256 balance0 = IERC20(_token0).balanceOf(address(this));
        uint256 balance1 = IERC20(_token1).balanceOf(address(this));
        _update(balance0, balance1, _reserve0, _reserve1);

        emit Burn(msg.sender, amount0, amount1, to);
    }

    /**
     * @dev 代币兑换（核心：恒定乘积公式 x*y=k）
     * @param amount0Out 想要兑换出的token0数量
     * @param amount1Out 想要兑换出的token1数量
     * @param to 接收兑换代币的地址
     */
    function swap(
        uint256 amount0Out,
        uint256 amount1Out,
        address to
    ) external nonReentrant {
        require(
            amount0Out > 0 || amount1Out > 0,
            "AMMPair: INSUFFICIENT_OUTPUT_AMOUNT"
        );
        (uint112 _reserve0, uint112 _reserve1, ) = (
            reserve0,
            reserve1,
            blockTimestampLast
        );
        require(
            amount0Out < _reserve0 && amount1Out < _reserve1,
            "AMMPair: INSUFFICIENT_LIQUIDITY"
        );

        uint256 balance0;
        uint256 balance1;
        {
            address _token0 = token0;
            address _token1 = token1;
            require(to != _token0 && to != _token1, "AMMPair: INVALID_TO");
            // 1. 转账兑换出的代币给用户
            if (amount0Out > 0) _safeTransfer(_token0, to, amount0Out);
            if (amount1Out > 0) _safeTransfer(_token1, to, amount1Out);
            // 2. 计算用户转入的代币数量（输入）
            balance0 = IERC20(_token0).balanceOf(address(this));
            balance1 = IERC20(_token1).balanceOf(address(this));
        }

        // 3. 计算输入代币数量
        uint256 amount0In = balance0 > _reserve0 - amount0Out
            ? balance0 - (_reserve0 - amount0Out)
            : 0;
        uint256 amount1In = balance1 > _reserve1 - amount1Out
            ? balance1 - (_reserve1 - amount1Out)
            : 0;
        require(
            amount0In > 0 || amount1In > 0,
            "AMMPair: INSUFFICIENT_INPUT_AMOUNT"
        );

        // 4. 恒定乘积校验（扣除手续费后，保证 x*y ≥ k）
        uint256 balance0Adjusted = balance0 * FEE_DENOMINATOR -
            amount0In * FEE_RATE;
        uint256 balance1Adjusted = balance1 * FEE_DENOMINATOR -
            amount1In * FEE_RATE;
        require(
            balance0Adjusted * balance1Adjusted >=
                uint256(_reserve0) * uint256(_reserve1) * FEE_DENOMINATOR ** 2,
            "AMMPair: K_INVALID"
        );

        // 5. 更新储备量
        _update(balance0, balance1, _reserve0, _reserve1);

        emit Swap(msg.sender, amount0In, amount1In, amount0Out, amount1Out, to);
    }

    /**
     * @dev 同步储备量（防止价格操纵）
     */
    function sync() external {
        _update(
            IERC20(token0).balanceOf(address(this)),
            IERC20(token1).balanceOf(address(this)),
            reserve0,
            reserve1
        );
    }

    // ========== 辅助方法 ==========
    /**
     * @dev 安全转账ERC20代币（兼容所有合规ERC20）
     */
    function _safeTransfer(address token, address to, uint256 value) private {
        (bool success, bytes memory data) = token.call(
            abi.encodeWithSelector(IERC20.transfer.selector, to, value)
        );
        require(
            success && (data.length == 0 || abi.decode(data, (bool))),
            "AMMPair: TRANSFER_FAILED"
        );
    }

    /**
     * @dev 取最小值（辅助计算LP数量）
     */
    function min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }

    /**
     * @dev 平方根（辅助首次LP计算）
     */
    function sqrt(uint256 x) private pure returns (uint256 y) {
        uint256 z = (x + 1) / 2;
        y = x;
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
    }
}
