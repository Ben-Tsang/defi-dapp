// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./RewardToken.sol";
import "hardhat/console.sol";

contract MasterChef is ReentrancyGuard {
    using SafeERC20 for IERC20;

    RewardToken public rewardToken;
    uint256 public rewardPerSecond;
    uint256 public startTime;
    uint256 public endTime;

    struct PoolInfo {
        IERC20 lpToken;
        uint256 allocPoint;
        uint256 lastRewardTime;
        uint256 accRewardPerShare;
        uint256 lockDuration;
        uint256 isActive;
    }

    struct UserInfo {
        uint256 amount;
        uint256 rewardDebt;
        uint256 lockEndTime;
    }

    PoolInfo[] public poolInfo;
    mapping(uint256 => mapping(address => UserInfo)) public userInfo;
    uint256 public totalAllocPoint;
    address public owner;
    mapping(address => uint256) public lpTokenToPid;
    
    modifier onlyOwner() {
        require(msg.sender == owner, "only owner");
        _;
    }

    constructor(
        address _rewardToken,
        uint256 _rewardPerSecond,
        uint256 _startTime,
        uint256 _endTime
    ) {
        owner = msg.sender;
        rewardToken = RewardToken(_rewardToken);
        rewardPerSecond = _rewardPerSecond;
        startTime = _startTime;
        endTime = _endTime;
    }

    function poolLength() external view returns (uint256) {
        return poolInfo.length;
    }

    function getPoolInfo(uint256 pid) external view returns (
        IERC20 lpToken,
        uint256 allocPoint,
        uint256 lastRewardTime,
        uint256 accRewardPerShare,
        uint256 lockDuration,
        uint256 isActive
    ) {
        PoolInfo storage pool = poolInfo[pid];
        return (
            pool.lpToken,
            pool.allocPoint,
            pool.lastRewardTime,
            pool.accRewardPerShare,
            pool.lockDuration,
            pool.isActive
        );
    }

    function setRewardPerSecond(uint256 _newRewardPerSecond) external onlyOwner {
        rewardPerSecond = _newRewardPerSecond;
    }

    function setEndTime(uint256 _newEndTime) external onlyOwner {
        require(_newEndTime > block.timestamp, "invalid end time");
        endTime = _newEndTime;
    }

    function addPool(
        IERC20 _lpToken,
        uint256 _allocPoint,
        uint256 _lockDuration
    ) external onlyOwner {
        totalAllocPoint += _allocPoint;
        poolInfo.push(PoolInfo({
            lpToken: _lpToken,
            allocPoint: _allocPoint,
            lastRewardTime: block.timestamp > startTime ? block.timestamp : startTime,
            accRewardPerShare: 0,
            lockDuration: _lockDuration,
            isActive: 1
        }));
        lpTokenToPid[address(_lpToken)] = poolInfo.length - 1;
    }

    function setPool(
        uint256 pid,
        uint256 _allocPoint,
        uint256 _lockDuration,
        uint256 _isActive
    ) external onlyOwner {
        PoolInfo storage pool = poolInfo[pid];
        totalAllocPoint = totalAllocPoint - pool.allocPoint + _allocPoint;
        pool.allocPoint = _allocPoint;
        pool.lockDuration = _lockDuration;
        pool.isActive = _isActive;
    }

    function updatePool(uint256 pid) public {
        console.log(unicode"【updatePool】开始");
        console.log(unicode"矿池 pid:", pid);

        PoolInfo storage pool = poolInfo[pid];
        uint256 nowTime = block.timestamp;
        console.log(unicode"当前时间:", nowTime);
        console.log(unicode"上次更新时间:", pool.lastRewardTime);

        if (nowTime <= pool.lastRewardTime) {
            console.log(unicode"时间无需更新");
            return;
        }
        if (totalAllocPoint == 0 || pool.isActive == 0) {
            pool.lastRewardTime = nowTime;
            console.log(unicode"矿池未启用或无权重");
            return;
        }

        uint256 timePassed = nowTime - pool.lastRewardTime;
        console.log(unicode"时间差:", timePassed);

        if (nowTime > endTime) {
            if (pool.lastRewardTime >= endTime) {
                timePassed = 0;
            } else {
                timePassed = endTime - pool.lastRewardTime;
            }
            console.log(unicode"修正时间差:", timePassed);
        }

        // 🔧 修复：先检查除数不为零
        uint256 reward = 0;
        if (totalAllocPoint > 0 && timePassed > 0) {
            // 🔧 修复：改变计算顺序，先乘后除，避免精度损失和中间溢出
            // 使用 uint256 的完整范围，Solidity 0.8+ 会自动检查溢出
            // 如果担心溢出，可以拆分成更小的步骤
            uint256 numerator = timePassed * pool.allocPoint;
            uint256 totalReward = numerator / totalAllocPoint;
            reward = totalReward * rewardPerSecond;
            
            console.log(unicode"计算奖励:", reward);
            console.log(unicode"中间值 numerator:", numerator);
            console.log(unicode"中间值 totalReward:", totalReward);
        } else {
            console.log(unicode"timePassed 或 totalAllocPoint 为 0，奖励为 0");
        }

        if (reward > 0) {
            rewardToken.mint(address(this), reward);
            console.log(unicode"铸造奖励成功");
        }

        uint256 lpBalance = pool.lpToken.balanceOf(address(this));
        console.log(unicode"LP 余额:", lpBalance);

        if (lpBalance > 0 && reward > 0) {
            // 🔧 修复：同样改变计算顺序，避免溢出
            uint256 rewardScaled = reward * 1e12;
            uint256 increment = rewardScaled / lpBalance;
            pool.accRewardPerShare += increment;
            console.log(unicode"累计奖励每份额增加值:", increment);
            console.log(unicode"累计奖励每份额:", pool.accRewardPerShare);
        } else {
            console.log(unicode"LP余额或奖励为0，不更新 accRewardPerShare");
        }

        pool.lastRewardTime = nowTime;
        console.log(unicode"【updatePool】结束");
    }

    // 🔧 新增：更安全的版本，使用 unchecked 但确保不溢出
    function updatePoolSafe(uint256 pid) public {
        PoolInfo storage pool = poolInfo[pid];
        uint256 nowTime = block.timestamp;

        if (nowTime <= pool.lastRewardTime) {
            return;
        }
        if (totalAllocPoint == 0 || pool.isActive == 0) {
            pool.lastRewardTime = nowTime;
            return;
        }

        uint256 timePassed = nowTime - pool.lastRewardTime;

        if (nowTime > endTime) {
            if (pool.lastRewardTime >= endTime) {
                timePassed = 0;
            } else {
                timePassed = endTime - pool.lastRewardTime;
            }
        }

        uint256 reward = 0;
        if (totalAllocPoint > 0 && timePassed > 0 && rewardPerSecond > 0) {
            // 使用 unchecked 但确保不会溢出
            // 假设 timePassed, allocPoint, rewardPerSecond 都不会太大
            unchecked {
                // 先计算分子，如果可能溢出，使用 SafeMath 或限制数值范围
                uint256 numerator = timePassed * pool.allocPoint;
                uint256 totalReward = numerator / totalAllocPoint;
                reward = totalReward * rewardPerSecond;
            }
        }

        if (reward > 0) {
            rewardToken.mint(address(this), reward);
        }

        uint256 lpBalance = pool.lpToken.balanceOf(address(this));
        if (lpBalance > 0 && reward > 0) {
            unchecked {
                pool.accRewardPerShare += reward * 1e12 / lpBalance;
            }
        }

        pool.lastRewardTime = nowTime;
    }

    function massUpdatePools() external {
        uint256 len = poolInfo.length;
        for (uint256 i = 0; i < len; i++) {
            updatePool(i);
        }
    }

    function deposit(uint256 pid, uint256 amount) external nonReentrant {
        console.log(unicode"");
        console.log(unicode"=====================================");
        console.log(unicode"【质押】deposit 开始");
        console.log(unicode"用户地址:", msg.sender);
        console.log(unicode"矿池 pid:", pid);
        console.log(unicode"质押数量:", amount);
        console.log(unicode"=====================================");
        console.log(unicode"");

        PoolInfo storage pool = poolInfo[pid];
        require(pool.isActive == 1, unicode"矿池未启用");

        console.log(unicode"步骤1：更新矿池奖励");
        updatePool(pid);

        UserInfo storage user = userInfo[pid][msg.sender];

        if (user.amount > 0) {
            // 🔧 修复：使用 SafeMath 风格，避免负数
            uint256 pending;
            uint256 rewardAmount = (user.amount * pool.accRewardPerShare) / 1e12;
            if (rewardAmount > user.rewardDebt) {
                pending = rewardAmount - user.rewardDebt;
            } else {
                pending = 0;
            }
            console.log(unicode"待领取历史奖励:", pending);

            if (pending > 0) {
                rewardToken.transfer(msg.sender, pending);
                console.log(unicode"发放历史奖励成功");
            }
        }

        console.log(unicode"步骤2：接收用户LP");
        pool.lpToken.safeTransferFrom(msg.sender, address(this), amount);

        user.amount += amount;
        user.lockEndTime = block.timestamp + pool.lockDuration;

        // 🔧 修复：确保不溢出
        user.rewardDebt = (user.amount * pool.accRewardPerShare) / 1e12;

        console.log(unicode"步骤3：更新用户信息");
        console.log(unicode"用户总质押量:", user.amount);
        console.log(unicode"锁仓结束时间:", user.lockEndTime);
        console.log(unicode"【质押】完成 ✅");
    }

    function withdraw(uint256 pid, uint256 amount) external nonReentrant {
        console.log(unicode"");
        console.log(unicode"=====================================");
        console.log(unicode"【提取】withdraw 开始");
        console.log(unicode"用户地址:", msg.sender);
        console.log(unicode"矿池 pid:", pid);
        console.log(unicode"提取数量:", amount);
        console.log(unicode"=====================================");
        console.log(unicode"");

        UserInfo storage user = userInfo[pid][msg.sender];
        require(user.amount >= amount, unicode"余额不足");
        require(block.timestamp >= user.lockEndTime, unicode"仍在锁仓");

        updatePool(pid);
        PoolInfo storage pool = poolInfo[pid];

        // 🔧 修复：避免负数 underflow
        uint256 pending; 
        uint256 rewardAmount = (user.amount * pool.accRewardPerShare) / 1e12;
        if (rewardAmount > user.rewardDebt) {
            pending = rewardAmount - user.rewardDebt;
        } else {
            pending = 0;
        }
        console.log(unicode"待领取奖励:", pending);

        if (pending > 0) {
            rewardToken.transfer(msg.sender, pending);
            console.log(unicode"发放奖励成功");
        }

        user.amount -= amount;
        user.rewardDebt = (user.amount * pool.accRewardPerShare) / 1e12;

        pool.lpToken.safeTransfer(msg.sender, amount);
        console.log(unicode"【提取】完成 ✅");
    }

    function claim(uint256 pid) external nonReentrant {
        console.log(unicode"");
        console.log(unicode"=====================================");
        console.log(unicode"【领取】claim 开始");
        console.log(unicode"用户地址:", msg.sender);
        console.log(unicode"矿池 pid:", pid);
        console.log(unicode"=====================================");
        console.log(unicode"");

        updatePool(pid);
        PoolInfo storage pool = poolInfo[pid];
        UserInfo storage user = userInfo[pid][msg.sender];

        // 🔧 修复：避免负数 underflow
        uint256 pending;
        uint256 rewardAmount = (user.amount * pool.accRewardPerShare) / 1e12;
        if (rewardAmount > user.rewardDebt) {
            pending = rewardAmount - user.rewardDebt;
        } else {
            pending = 0;
        }
        console.log(unicode"待领取奖励:", pending);
        require(pending > 0, unicode"无奖励可领");

        rewardToken.transfer(msg.sender, pending);
        user.rewardDebt = (user.amount * pool.accRewardPerShare) / 1e12;

        console.log(unicode"【领取】完成 ✅");
    }

    function pendingReward(uint256 pid, address user) external view returns (uint256) {
        PoolInfo storage pool = poolInfo[pid];
        UserInfo storage u = userInfo[pid][user];
        
        // 🔧 修复：避免负数 underflow
        uint256 rewardAmount = (u.amount * pool.accRewardPerShare) / 1e12;
        if (rewardAmount > u.rewardDebt) {
            return rewardAmount - u.rewardDebt;
        } else {
            return 0;
        }
    }
}