const markets = [
  {
    asset: "WETH",
    supplied: "1,240.50",
    supplyApy: "2.42%",
    borrowApy: "4.86%",
    liquidity: "$4.8M",
    ltv: "75%",
    risk: "Low",
  },
  {
    asset: "BTS",
    supplied: "820,000",
    supplyApy: "6.18%",
    borrowApy: "10.40%",
    liquidity: "$1.2M",
    ltv: "60%",
    risk: "Medium",
  },
  {
    asset: "SBC",
    supplied: "2,500,000",
    supplyApy: "3.05%",
    borrowApy: "5.62%",
    liquidity: "$2.5M",
    ltv: "80%",
    risk: "Low",
  },
];

function LendingMarket() {
  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Credit Markets
          </div>
          <h1 className="mt-2 text-3xl font-black text-white">借贷市场</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            该模块目前为静态展示版，模拟主流借贷协议的供应、借款、抵押率与风险监控界面。
          </p>
        </div>
        <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          合约功能待接入
        </div>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-4">
        {[
          ["总供应", "$8.54M"],
          ["总借款", "$2.19M"],
          ["平均供应 APY", "3.88%"],
          ["平均借款 APY", "6.96%"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
            <div className="text-sm text-slate-400">{label}</div>
            <div className="mt-2 text-2xl font-black text-white">{value}</div>
            <div className="mt-2 text-xs text-emerald-300">模拟市场数据</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-lg border border-slate-800 bg-slate-900/80">
          <div className="border-b border-slate-800 px-5 py-4">
            <h2 className="font-bold text-white">市场资产</h2>
            <p className="mt-1 text-sm text-slate-400">供应资产赚取利息，抵押后可借出其他资产。</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">资产</th>
                  <th className="px-5 py-3">供应规模</th>
                  <th className="px-5 py-3">供应 APY</th>
                  <th className="px-5 py-3">借款 APY</th>
                  <th className="px-5 py-3">可借流动性</th>
                  <th className="px-5 py-3">抵押率</th>
                  <th className="px-5 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {markets.map((market) => (
                  <tr key={market.asset} className="hover:bg-slate-800/40">
                    <td className="px-5 py-4">
                      <div className="font-bold text-white">{market.asset}</div>
                      <div className="text-xs text-slate-500">ERC20 测试资产</div>
                    </td>
                    <td className="px-5 py-4 text-slate-300">{market.supplied}</td>
                    <td className="px-5 py-4 font-semibold text-emerald-300">
                      {market.supplyApy}
                    </td>
                    <td className="px-5 py-4 font-semibold text-rose-300">
                      {market.borrowApy}
                    </td>
                    <td className="px-5 py-4 text-slate-300">{market.liquidity}</td>
                    <td className="px-5 py-4 text-slate-300">{market.ltv}</td>
                    <td className="px-5 py-4 text-right">
                      <button className="rounded-md bg-slate-700 px-3 py-2 text-xs font-bold text-white">
                        查看市场
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
            <h2 className="font-bold text-white">账户风险</h2>
            <div className="mt-5 rounded-lg bg-slate-950/70 p-4">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">健康因子</span>
                <span className="font-black text-emerald-300">--</span>
              </div>
              <div className="mt-4 h-2 rounded-full bg-slate-800">
                <div className="h-2 w-0 rounded-full bg-emerald-400" />
              </div>
              <p className="mt-3 text-xs text-slate-500">连接借贷合约后展示真实风险曲线。</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-950/70 p-3">
                <div className="text-slate-500">已供应</div>
                <div className="mt-1 font-bold text-white">$0.00</div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <div className="text-slate-500">已借款</div>
                <div className="mt-1 font-bold text-white">$0.00</div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
            <h2 className="font-bold text-white">快速操作</h2>
            <div className="mt-4 space-y-3">
              <button className="h-11 w-full rounded-lg bg-emerald-600 text-sm font-black text-white">
                存入资产
              </button>
              <button className="h-11 w-full rounded-lg bg-blue-600 text-sm font-black text-white">
                申请借款
              </button>
              <button className="h-11 w-full rounded-lg bg-slate-800 text-sm font-black text-slate-200">
                偿还借款
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default LendingMarket;
