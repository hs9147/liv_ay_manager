import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import ProductList from './pages/products/ProductList';
import CashPayments from './pages/history/CashPayments';
import ProductPurchases from './pages/history/ProductPurchases';
import CreatorSettlements from './pages/history/CreatorSettlements';
import ProCreators from './pages/creators/ProCreators';
import TrafficDashboard from './pages/traffic/TrafficDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/products/ui_set" replace />} />
            <Route path="/products/:category" element={<ProductList />} />
            <Route path="/history/cash-payments" element={<CashPayments />} />
            <Route path="/history/product-purchases" element={<ProductPurchases />} />
            <Route path="/history/creator-settlements" element={<CreatorSettlements />} />
            <Route path="/creators/pro" element={<ProCreators />} />
            <Route path="/traffic" element={<TrafficDashboard />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
