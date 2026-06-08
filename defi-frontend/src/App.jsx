import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./App.css";
import "./index.css";
import Header from "@/components/Header";
import LiquidityMining from "@/components/LiquidityMining";
import TokenTrading from "@/components/TokenTrading";
import PairManagement from "@/components/PairManagement";
import AssetOverview from "@/components/AssetOverview";
// import LendingMarket from "@/components/LendingMarket";
// import TransactionHistory from "@/components/TransactionHistory";
// import Settings from "@/components/Settings";
import { WalletProvider } from "@/context/walletContext";

function App() {
  return (
    <WalletProvider>
      <BrowserRouter>
        <div className="app-shell min-h-screen w-full text-slate-100">
          <Header />
          <main className="px-4 pb-6 pt-28 md:px-6">
            <Routes>
              <Route path="/" element={<Navigate to="/liquidity-mining" replace />} />
              <Route path="/liquidity-mining" element={<LiquidityMining />} />
              <Route path="/token-trading" element={<TokenTrading />} />
              <Route path="/pair-management" element={<PairManagement />} />
              <Route path="/asset-overview" element={<AssetOverview />} />
              {/* <Route path="/lending-market" element={<LendingMarket />} /> */}
              {/* <Route path="/transaction-history" element={<TransactionHistory />} /> */}
              {/* <Route path="/settings" element={<Settings />} /> */}
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </WalletProvider>
  );
}

export default App;
