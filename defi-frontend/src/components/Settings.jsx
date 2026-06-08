const settingsGroups = [
  {
    title: "交易偏好",
    items: [
      ["默认滑点", "0.50%"],
      ["交易截止时间", "20 分钟"],
      ["价格影响警告", "开启"],
    ],
  },
  {
    title: "网络配置",
    items: [
      ["当前网络", "Hardhat Network"],
      ["RPC", "http://127.0.0.1:8545"],
      ["链 ID", "0x7a69"],
    ],
  },
  {
    title: "安全",
    items: [
      ["授权提醒", "开启"],
      ["大额交易确认", "开启"],
      ["合约地址校验", "开启"],
    ],
  },
];

function Settings() {
  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6">
        <div className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
          Preferences
        </div>
        <h1 className="mt-2 text-3xl font-black text-white">设置</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          当前为静态配置中心，后续可接入本地存储、账户级偏好和风险控制策略。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {settingsGroups.map((group) => (
            <div key={group.title} className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
              <h2 className="font-bold text-white">{group.title}</h2>
              <div className="mt-5 space-y-4">
                {group.items.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-400">{label}</span>
                    <span className="text-sm font-semibold text-slate-100">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <aside className="space-y-5">
          <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
            <h2 className="font-bold text-white">界面模式</h2>
            <div className="mt-4 rounded-lg border border-blue-500/20 bg-blue-500/10 p-4">
              <div className="text-sm font-bold text-blue-200">专业暗色模式</div>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                当前界面面向 DeFi 操作台设计，适合长时间查看资产、交易和矿池状态。
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-slate-800 bg-slate-900/80 p-5">
            <h2 className="font-bold text-white">开发者信息</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">前端端口</span>
                <span className="font-mono text-slate-200">5175</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Hardhat RPC</span>
                <span className="font-mono text-slate-200">8545</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">环境</span>
                <span className="text-emerald-300">Local</span>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <section className="mt-5 rounded-lg border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-bold text-white">实验功能</h2>
            <p className="mt-1 text-sm text-slate-400">
              这些配置目前只展示 UI，接入真实偏好存储后可变为可编辑项。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["自动刷新池子", "显示调试数据", "高级滑点控制"].map((item) => (
              <span
                key={item}
                className="rounded-full border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default Settings;
