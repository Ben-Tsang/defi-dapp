const transactions = [
  {
    type: "Swap",
    pair: "WETH/BTS",
    amount: "1.00 WETH → 906.61 BTS",
    status: "Success",
    time: "刚刚",
    hash: "0x8f3a...12d9",
  },
  {
    type: "Add Liquidity",
    pair: "WETH/BTS",
    amount: "500 WETH / 800 BTS",
    status: "Success",
    time: "今天",
    hash: "0x34bb...93a1",
  },
  {
    type: "Stake LP",
    pair: "BTS/SBC",
    amount: "0.0000 LP",
    status: "Pending",
    time: "待操作",
    hash: "--",
  },
];

function TransactionHistory() {
  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Activity
          </div>
          <h1 className="mt-2 text-3xl font-black text-white">交易记录</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            该页面目前为静态活动中心，可用于后续接入 Swap、Mint、Burn、Deposit、Withdraw 等链上事件。
          </p>
        </div>
        <button className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-slate-200">
          导出 CSV
        </button>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-4">
        {[
          ["全部交易", "3"],
          ["成功", "2"],
          ["待确认", "1"],
          ["失败", "0"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
            <div className="text-sm text-slate-400">{label}</div>
            <div className="mt-2 text-2xl font-black text-white">{value}</div>
          </div>
        ))}
      </div>

      <section className="rounded-lg border border-slate-800 bg-slate-900/80">
        <div className="flex flex-col gap-3 border-b border-slate-800 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="font-bold text-white">最近活动</h2>
          <div className="flex flex-wrap gap-2">
            {["全部", "兑换", "流动性", "挖矿", "借贷"].map((item) => (
              <button
                key={item}
                className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-300"
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">类型</th>
                <th className="px-5 py-3">交易对</th>
                <th className="px-5 py-3">数量</th>
                <th className="px-5 py-3">状态</th>
                <th className="px-5 py-3">时间</th>
                <th className="px-5 py-3">哈希</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {transactions.map((tx) => (
                <tr key={`${tx.type}-${tx.hash}`} className="hover:bg-slate-800/40">
                  <td className="px-5 py-4 font-bold text-white">{tx.type}</td>
                  <td className="px-5 py-4 text-slate-300">{tx.pair}</td>
                  <td className="px-5 py-4 text-slate-300">{tx.amount}</td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        tx.status === "Success"
                          ? "bg-emerald-500/10 text-emerald-300"
                          : "bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {tx.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-400">{tx.time}</td>
                  <td className="px-5 py-4 font-mono text-slate-500">{tx.hash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default TransactionHistory;
