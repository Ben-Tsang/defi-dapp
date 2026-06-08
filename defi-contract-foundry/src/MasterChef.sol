// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {RewardToken} from "./RewardToken.sol";

contract MasterChef is ReentrancyGuard {
    using SafeERC20 for IERC20;
    using SafeERC20 for RewardToken;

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
        _onlyOwner();
        _;
    }

    function _onlyOwner() internal view {
        require(msg.sender == owner, "only owner");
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
        if (totalAllocPoint > 0 && timePassed > 0) {
            uint256 numerator = timePassed * pool.allocPoint;
            uint256 totalReward = numerator / totalAllocPoint;
            reward = totalReward * rewardPerSecond;
        }

        if (reward > 0) {
            rewardToken.mint(address(this), reward);
        }

        uint256 lpBalance = pool.lpToken.balanceOf(address(this));

        if (lpBalance > 0 && reward > 0) {
            uint256 rewardScaled = reward * 1e12;
            uint256 increment = rewardScaled / lpBalance;
            pool.accRewardPerShare += increment;
        }

        pool.lastRewardTime = nowTime;
    }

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
            unchecked {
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
        PoolInfo storage pool = poolInfo[pid];
        require(pool.isActive == 1, unicode"矿池未启用");

        updatePool(pid);
        UserInfo storage user = userInfo[pid][msg.sender];

        if (user.amount > 0) {
            uint256 pending;
            uint256 rewardAmount = (user.amount * pool.accRewardPerShare) / 1e12;
            if (rewardAmount > user.rewardDebt) {
                pending = rewardAmount - user.rewardDebt;
            } else {
                pending = 0;
            }

            if (pending > 0) {
                rewardToken.safeTransfer(msg.sender, pending);
            }
        }

        pool.lpToken.safeTransferFrom(msg.sender, address(this), amount);
        user.amount += amount;
        user.lockEndTime = block.timestamp + pool.lockDuration;
        user.rewardDebt = (user.amount * pool.accRewardPerShare) / 1e12;
    }

    function withdraw(uint256 pid, uint256 amount) external nonReentrant {
        UserInfo storage user = userInfo[pid][msg.sender];
        require(user.amount >= amount, unicode"余额不足");
        require(block.timestamp >= user.lockEndTime, unicode"仍在锁仓");

        updatePool(pid);
        PoolInfo storage pool = poolInfo[pid];

        uint256 pending;
        uint256 rewardAmount = (user.amount * pool.accRewardPerShare) / 1e12;
        if (rewardAmount > user.rewardDebt) {
            pending = rewardAmount - user.rewardDebt;
        } else {
            pending = 0;
        }

        if (pending > 0) {
            rewardToken.safeTransfer(msg.sender, pending);
        }

        user.amount -= amount;
        user.rewardDebt = (user.amount * pool.accRewardPerShare) / 1e12;
        pool.lpToken.safeTransfer(msg.sender, amount);
    }

    function claim(uint256 pid) external nonReentrant {
        updatePool(pid);
        PoolInfo storage pool = poolInfo[pid];
        UserInfo storage user = userInfo[pid][msg.sender];

        uint256 pending;
        uint256 rewardAmount = (user.amount * pool.accRewardPerShare) / 1e12;
        if (rewardAmount > user.rewardDebt) {
            pending = rewardAmount - user.rewardDebt;
        } else {
            pending = 0;
        }
        require(pending > 0, unicode"无奖励可领");

        rewardToken.safeTransfer(msg.sender, pending);
        user.rewardDebt = (user.amount * pool.accRewardPerShare) / 1e12;
    }

    function pendingReward(uint256 pid, address user) external view returns (uint256) {
        PoolInfo storage pool = poolInfo[pid];
        UserInfo storage u = userInfo[pid][user];

        uint256 rewardAmount = (u.amount * pool.accRewardPerShare) / 1e12;
        if (rewardAmount > u.rewardDebt) {
            return rewardAmount - u.rewardDebt;
        } else {
            return 0;
        }
    }
}