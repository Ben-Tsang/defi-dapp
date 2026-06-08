@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

set "PATH=%USERPROFILE%\.foundry\bin;%PATH%"
set NETWORK=localhost

echo === 开始批量部署 Foundry 合约 ===
echo.

set CONTRACTS=AMMFactory AMMRouter WETH BaseToken StableToken RewardToken MasterChef

for %%c in (%CONTRACTS%) do (
    echo 正在部署: %%c
    forge create --rpc-url %NETWORK% --interactive %%c
    echo.
    echo ----------------------------------------
    echo.
)

echo 所有合约部署完成！
pause