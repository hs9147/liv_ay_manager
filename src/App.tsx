import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import ProductList from './pages/products/ProductList';
import CashPayments from './pages/history/CashPayments';
import ProductPurchases from './pages/history/ProductPurchases';
import CreatorSettlements from './pages/history/CreatorSettlements';
import AdWatchHistory from './pages/history/AdWatchHistory';
import ProCreators from './pages/creators/ProCreators';
import MemberList from './pages/members/MemberList';
import SupportInquiries from './pages/support/SupportInquiries';
import Notices from './pages/support/Notices';
import NoticeEditor from './pages/support/NoticeEditor';
import MailTemplates from './pages/support/MailTemplates';
import MailSend from './pages/support/MailSend';
import CopyrightHolds from './pages/support/CopyrightHolds';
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
            <Route path="/history/ad-watch" element={<AdWatchHistory />} />
            <Route path="/members" element={<MemberList />} />
            <Route path="/creators/pro" element={<ProCreators />} />
            <Route path="/support" element={<SupportInquiries />} />
            <Route path="/support/notices" element={<Notices />} />
            <Route path="/support/notices/new" element={<NoticeEditor />} />
            <Route path="/support/notices/edit/:id" element={<NoticeEditor />} />
            <Route path="/support/mail-templates" element={<MailTemplates />} />
            <Route path="/support/mail-send" element={<MailSend />} />
            <Route path="/support/copyright-holds" element={<CopyrightHolds />} />
            <Route path="/traffic" element={<TrafficDashboard />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
