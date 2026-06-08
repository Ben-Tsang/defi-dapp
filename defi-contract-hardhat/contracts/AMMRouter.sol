// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "hardhat/console.sol";

interface IAMMFactory {
    function getPair(address tokenA, address tokenB) external view returns (address pair);
}

interface IAMMPair {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast);
    function swap(uint amount0Out, uint amount1Out, address to) external;
    function mint(address to) external returns (uint liquidity);
    function burn(address to) external returns (uint amount0, uint amount1);
    function totalSupply() external view returns (uint);
}

interface IWETH {
    function deposit() external payable;
    function transfer(address to, uint value) external returns (bool);
    function withdraw(uint) external;
}

contract AMMRouter is ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public immutable factory;
    IWETH public immutable weth;

    event SwapTokens(address indexed user, address[] path, uint256 amountIn, uint256 amountOut);
    event AddLiquidity(address indexed user, address tokenA, address tokenB, uint256 amountA, uint256 amountB, uint256 liquidity);
    event RemoveLiquidity(address indexed user, address tokenA, address tokenB, uint256 amountA, uint256 amountB, uint256 liquidity);

    modifier ensure(uint deadline) {
        console.log(unicode"\n--- [Router] 检查交易截止时间 ---");
        console.log(unicode"当前区块时间:", block.timestamp);
        console.log(unicode"交易截止时间:", deadline);
        require(deadline >= block.timestamp, unicode"Router: EXPIRED");
        console.log(unicode"截止时间检查通过 ✅");
        _;
    }

    constructor(address _factory, address _weth) {
        console.log(unicode"\n--- [Router] 部署路由合约 ---");
        console.log(unicode"Factory 地址:", _factory);
        console.log(unicode"WETH 地址:", _weth);
        
        factory = _factory;
        weth = IWETH(_weth);
        
        console.log(unicode"路由合约部署完成 ✅");
    }

    function addLiquidity(
        address tokenA,
        address tokenB,
        uint256 amountADesired,
        uint256 amountBDesired,
        address to,
        uint256 deadline
    ) external nonReentrant ensure(deadline) returns (uint256 liquidity) {
        console.log(unicode"\n--- [Router] 开始添加流动性 ---");
        console.log(unicode"调用者:", msg.sender);
        console.log(unicode"TokenA:", tokenA);
        console.log(unicode"TokenB:", tokenB);
        console.log(unicode"期望存入A:", amountADesired);
        console.log(unicode"期望存入B:", amountBDesired);
        console.log(unicode"接收LP地址:", to);

        console.log(unicode"\n步骤1：从Factory获取交易对");
        address pairAddr = IAMMFactory(factory).getPair(tokenA, tokenB);
        console.log(unicode"获取到的Pair地址:", pairAddr);

        require(pairAddr != address(0), unicode"Router: PAIR_NOT_EXISTS");
        console.log(unicode"Pair 存在，检查通过 ✅");

        console.log(unicode"\n步骤2：从用户转账 TokenA 到 Pair");
        console.log(unicode"转账金额A:", amountADesired);
        IERC20(tokenA).safeTransferFrom(msg.sender, pairAddr, amountADesired);
        console.log(unicode"TokenA 转账成功 ✅");

        console.log(unicode"\n步骤3：从用户转账 TokenB 到 Pair");
        console.log(unicode"转账金额B:", amountBDesired);
        IERC20(tokenB).safeTransferFrom(msg.sender, pairAddr, amountBDesired);
        console.log(unicode"TokenB 转账成功 ✅");

        console.log(unicode"\n步骤4：调用 Pair.mint() 铸造流动性");
        liquidity = IAMMPair(pairAddr).mint(to);
        console.log(unicode"铸造完成，获得LP数量:", liquidity);

        emit AddLiquidity(msg.sender, tokenA, tokenB, amountADesired, amountBDesired, liquidity);
        
        console.log(unicode"\n=== 添加流动性全部成功 ✅ ===");
    }

    function removeLiquidity(
        address tokenA,
        address tokenB,
        uint256 liquidity,
        address to,
        uint256 deadline
    ) external nonReentrant ensure(deadline) returns (uint256 amountA, uint256 amountB) {
        console.log(unicode"\n--- [Router] 开始移除流动性 ---");
        console.log(unicode"调用者:", msg.sender);
        console.log(unicode"传入要销毁的LP数量:", liquidity);
        console.log(unicode"接收代币地址:", to);

        address pairAddr = IAMMFactory(factory).getPair(tokenA, tokenB);
        console.log(unicode"Pair地址:", pairAddr);
        require(pairAddr != address(0), unicode"Router: PAIR_NOT_EXISTS");

        // 关键检查：用户真实LP余额
        uint256 userLP = IERC20(pairAddr).balanceOf(msg.sender);
        uint256 totalLP = IAMMPair(pairAddr).totalSupply();
        console.log(unicode"\n===== 【关键检查】LP 余额 =====");
        console.log(unicode"用户真实持有LP:", userLP);
        console.log(unicode"尝试销毁LP:", liquidity);
        console.log(unicode"LP总供应量:", totalLP);

        // 强制校验
        require(liquidity > 0, unicode"Router: LIQUIDITY_ZERO");
        require(userLP >= liquidity, unicode"Router: 余额不足 → 无法销毁LP");
        console.log(unicode"✅ LP余额检查通过");

        // 转账LP
        console.log(unicode"\n步骤1：转账LP到Pair合约");
        console.log(unicode"转账前用户LP:", IERC20(pairAddr).balanceOf(msg.sender));
        IERC20(pairAddr).safeTransferFrom(msg.sender, pairAddr, liquidity);
        console.log(unicode"转账后用户LP:", IERC20(pairAddr).balanceOf(msg.sender));
        console.log(unicode"LP转账成功 ✅");

        // 销毁流动性
        console.log(unicode"\n步骤2：调用Pair.burn()销毁");
        (amountA, amountB) = IAMMPair(pairAddr).burn(to);
        console.log(unicode"销毁完成，获得A:", amountA);
        console.log(unicode"销毁完成，获得B:", amountB);

        // 最终日志
        console.log(unicode"\n===== 销毁后 =====");
        console.log(unicode"用户剩余LP:", IERC20(pairAddr).balanceOf(msg.sender));
        console.log(unicode"剩余总LP:", IAMMPair(pairAddr).totalSupply());

        emit RemoveLiquidity(msg.sender, tokenA, tokenB, amountA, amountB, liquidity);
        console.log(unicode"\n=== 移除流动性全部成功 ✅ ===");
    }

    // ===============================================================================
    // ✅【质押 LP】全量打印调试版（完全不改动逻辑）
    // ===============================================================================
    function depositLP(address lpToken, address stakingContract, uint256 amount) external nonReentrant {
        console.log(unicode"\n============================");
        console.log(unicode"        开始质押 LP         ");
        console.log(unicode"============================");
        console.log(unicode"调用者:", msg.sender);
        console.log(unicode"LP 代币地址:", lpToken);
        console.log(unicode"质押合约地址:", stakingContract);
        console.log(unicode"质押数量:", amount);

        // 余额检查
        uint256 userBalance = IERC20(lpToken).balanceOf(msg.sender);
        uint256 allowance = IERC20(lpToken).allowance(msg.sender, address(this));
        console.log(unicode"用户LP余额:", userBalance);
        console.log(unicode"用户授权给Router的额度:", allowance);

        require(amount > 0, unicode"deposit: 质押数量不能为0");
        require(userBalance >= amount, unicode"deposit: 用户LP余额不足");
        require(allowance >= amount, unicode"deposit: 授权不足，请先授权给Router");
        console.log(unicode"✅ 余额 & 授权检查通过");

        // 转账前
        console.log(unicode"\n转账前：用户LP余额", IERC20(lpToken).balanceOf(msg.sender));
        console.log(unicode"转账前：质押合约余额", IERC20(lpToken).balanceOf(stakingContract));

        // 执行质押（转账）
        IERC20(lpToken).safeTransferFrom(msg.sender, stakingContract, amount);
        console.log(unicode"✅ LP 转账到质押合约成功");

        // 转账后
        console.log(unicode"\n转账后：用户LP余额", IERC20(lpToken).balanceOf(msg.sender));
        console.log(unicode"转账后：质押合约余额", IERC20(lpToken).balanceOf(stakingContract));

        console.log(unicode"\n=== 质押 LP 全部成功 ✅ ===");
    }

    // ===============================================================================
    // ✅【解除质押 LP】全量打印调试版（完全不改动逻辑）
    // ===============================================================================
    function withdrawLP(address lpToken, address stakingContract, uint256 amount) external nonReentrant {
        console.log(unicode"\n============================");
        console.log(unicode"       开始解除质押 LP      ");
        console.log(unicode"============================");
        console.log(unicode"调用者:", msg.sender);
        console.log(unicode"LP 代币地址:", lpToken);
        console.log(unicode"质押合约地址:", stakingContract);
        console.log(unicode"解除质押数量:", amount);

        // 余额检查
        uint256 stakingBalance = IERC20(lpToken).balanceOf(stakingContract);
        uint256 routerAllowance = IERC20(lpToken).allowance(stakingContract, address(this));
        console.log(unicode"质押合约中的LP余额:", stakingBalance);
        console.log(unicode"质押合约授权给Router的额度:", routerAllowance);

        require(amount > 0, unicode"withdraw: 解除质押数量不能为0");
        require(stakingBalance >= amount, unicode"withdraw: 质押合约余额不足");
        require(routerAllowance >= amount, unicode"withdraw: 质押合约未授权给Router");
        console.log(unicode"✅ 余额 & 授权检查通过");

        // 转账前
        console.log(unicode"\n转账前：质押合约余额", IERC20(lpToken).balanceOf(stakingContract));
        console.log(unicode"转账前：用户余额", IERC20(lpToken).balanceOf(msg.sender));

        // 执行取回
        IERC20(lpToken).safeTransferFrom(stakingContract, msg.sender, amount);
        console.log(unicode"✅ LP 从质押合约转回用户成功");

        // 转账后
        console.log(unicode"\n转账后：质押合约余额", IERC20(lpToken).balanceOf(stakingContract));
        console.log(unicode"转账后：用户余额", IERC20(lpToken).balanceOf(msg.sender));

        console.log(unicode"\n=== 解除质押 LP 全部成功 ✅ ===");
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external nonReentrant ensure(deadline) {
        console.log(unicode"\n--- [Router] 代币兑换代币 ---");
        console.log(unicode"输入金额:", amountIn);
        console.log(unicode"最小输出:", amountOutMin);
        require(path.length >= 2, unicode"Router: INVALID_PATH");
        
        uint256[] memory amounts = getAmountsOut(amountIn, path);
        uint256 amountOut = amounts[amounts.length - 1];
        console.log(unicode"计算输出金额:", amountOut);
        require(amountOut >= amountOutMin, unicode"Router: SLIPPAGE");

        IERC20(path[0]).safeTransferFrom(
            msg.sender, 
            IAMMFactory(factory).getPair(path[0], path[1]), 
            amounts[0]
        );
        _executeSwap(amounts, path, to);

        emit SwapTokens(msg.sender, path, amountIn, amountOut);
        console.log(unicode"\n=== 兑换成功 ✅ ===");
    }

    function swapExactETHForTokens(
        uint256 amountOutMin,
        address tokenOut,
        address to,
        uint256 deadline
    ) external payable nonReentrant ensure(deadline) {
        console.log(unicode"\n--- [Router] ETH兑换代币 ---");
        console.log(unicode"输入ETH:", msg.value);
        require(msg.value > 0, unicode"Router: ZERO_ETH");
        
        uint256 amountOut = getAmountOutSingle(msg.value, address(weth), tokenOut);
        console.log(unicode"计算可输出:", amountOut);
        require(amountOut >= amountOutMin, unicode"Router: SLIPPAGE");

        weth.deposit{value: msg.value}();
        address pairAddr = IAMMFactory(factory).getPair(address(weth), tokenOut);
        require(pairAddr != address(0), unicode"Router: PAIR_NOT_EXISTS");

        IWETH(address(weth)).transfer(pairAddr, msg.value);
        _swap(address(weth), tokenOut, pairAddr, amountOut, to);

        emit SwapTokens(msg.sender, getPath(address(weth), tokenOut), msg.value, amountOut);
        console.log(unicode"=== ETH兑换代币成功 ✅ ===");
    }

    function swapExactTokensForETH(
        uint256 amountIn,
        uint256 amountOutMin,
        address tokenIn,
        address to,
        uint256 deadline
    ) external nonReentrant ensure(deadline) {
        console.log(unicode"\n--- [Router] 代币兑换ETH ---");
        console.log(unicode"输入代币金额:", amountIn);

        uint256 amountOut = getAmountOutSingle(amountIn, tokenIn, address(weth));
        console.log(unicode"计算输出WETH:", amountOut);
        require(amountOut >= amountOutMin, unicode"Router: SLIPPAGE");

        address pairAddr = IAMMFactory(factory).getPair(tokenIn, address(weth));
        require(pairAddr != address(0), unicode"Router: PAIR_NOT_EXISTS");

        IERC20(tokenIn).safeTransferFrom(msg.sender, pairAddr, amountIn);
        _swap(tokenIn, address(weth), pairAddr, amountOut, address(this));

        weth.withdraw(amountOut);
        (bool success, ) = payable(to).call{value: amountOut}("");
        require(success, unicode"Router: ETH_TRANSFER_FAILED");

        emit SwapTokens(msg.sender, getPath(tokenIn, address(weth)), amountIn, amountOut);
        console.log(unicode"=== 代币兑换ETH成功 ✅ ===");
    }

    function _executeSwap(uint256[] memory amounts, address[] memory path, address _to) internal {
        console.log(unicode"\n--- 执行多跳兑换 ---");
        for (uint i; i < path.length - 1; i++) {
            console.log(unicode"---- 第", i+1, unicode"跳 ----");
            address input = path[i];
            address output = path[i + 1];
            address pair = IAMMFactory(factory).getPair(input, output);
            uint amountOut = amounts[i + 1];
            
            address recipient = i < path.length - 2 
                ? IAMMFactory(factory).getPair(output, path[i + 2]) 
                : _to;
            
            console.log(unicode"输入:", input);
            console.log(unicode"输出金额:", amountOut);
            _swap(input, output, pair, amountOut, recipient);
            console.log(unicode"当前跳完成 ✅");
        }
    }

    function _swap(address input, address /* output */, address pairAddr, uint amountOut, address to) internal {
        console.log(unicode"\n--- 内部单跳兑换 ---");
        IAMMPair pair = IAMMPair(pairAddr);
        (uint amount0Out, uint amount1Out) = input == pair.token0() 
            ? (uint(0), amountOut) 
            : (amountOut, uint(0));
        
        pair.swap(amount0Out, amount1Out, to);
        console.log(unicode"单跳兑换完成 ✅");
    }

    function getAmountOut(uint amountIn, uint reserveIn, uint reserveOut) public pure returns (uint amountOut) {
        require(amountIn > 0, unicode"Router: INSUFFICIENT_INPUT_AMOUNT");
        require(reserveIn > 0 && reserveOut > 0, unicode"Router: INSUFFICIENT_LIQUIDITY");
        
        uint amountInWithFee = amountIn * 997;
        uint numerator = amountInWithFee * reserveOut;
        uint denominator = (reserveIn * 1000) + amountInWithFee;
        amountOut = numerator / denominator;
        return amountOut;
    }

    function getAmountOutSingle(uint amountIn, address tokenIn, address tokenOut) public view returns (uint) {
        address pairAddr = IAMMFactory(factory).getPair(tokenIn, tokenOut);
        require(pairAddr != address(0), unicode"Router: PAIR_NOT_EXISTS");
        IAMMPair pair = IAMMPair(pairAddr);
        (uint112 r0, uint112 r1, ) = pair.getReserves();
        (uint reserveIn, uint reserveOut) = tokenIn == pair.token0() ? (uint(r0), uint(r1)) : (uint(r1), uint(r0));
        return getAmountOut(amountIn, reserveIn, reserveOut);
    }

    function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts) {
        amounts = new uint[](path.length);
        amounts[0] = amountIn;
        for (uint i; i < path.length - 1; i++) {
            amounts[i + 1] = getAmountOutSingle(amounts[i], path[i], path[i + 1]);
        }
        return amounts;
    }

    function getPath(address tokenIn, address tokenOut) internal pure returns (address[] memory path) {
        path = new address[](2);
        path[0] = tokenIn;
        path[1] = tokenOut;
    }

    receive() external payable {
        console.log(unicode"\n[Router] 收到ETH:", msg.value);
    }
}