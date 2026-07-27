import { NavLink, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { CATEGORY_LABELS, ShopItemCategory } from '../types';

const PRODUCT_CATEGORIES: ShopItemCategory[] = [
  'ui_set',
  'sfx_set',
  'bgm_set',
  'character_bgm_set',
  'voice_concept',
];

const HISTORY_LINKS = [
  { path: '/history/cash-payments', label: '현금결제 내역' },
  { path: '/history/product-purchases', label: '상품구매 내역' },
  { path: '/history/creator-settlements', label: '크리에이터 정산 내역' },
  { path: '/history/ad-watch', label: '광고 시청 내역' },
];

const MEMBER_LINKS = [
  { path: '/members', label: '회원 조회 / 일괄 지급' },
];

const CREATOR_LINKS = [
  { path: '/creators/pro', label: '프로 크리에이터 현황' },
];

const SUPPORT_LINKS = [
  { path: '/support', label: '문의/신고 조회' },
  { path: '/support/copyright-holds', label: '저작권 보류 관리' },
  { path: '/support/notices', label: '공지사항 관리' },
  { path: '/support/mail-templates', label: '메일 양식 관리' },
  { path: '/support/mail-send', label: '메일 발송' },
];

const TRAFFIC_LINKS = [
  { path: '/traffic', label: '트래픽 모니터링' },
];

export default function Sidebar() {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `block px-3 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-800'
    }`;

  return (
    <aside className="w-56 bg-white border-r border-gray-200 flex flex-col h-screen sticky top-0 shrink-0">
      <div className="px-5 py-5 border-b border-gray-100">
        <h1 className="text-base font-bold text-indigo-700 tracking-tight">Liv-ay 관리자</h1>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <p className="px-3 mb-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            상품 관리
          </p>
          <ul className="space-y-0.5">
            {PRODUCT_CATEGORIES.map((cat) => (
              <li key={cat}>
                <NavLink to={`/products/${cat}`} className={linkClass}>
                  {CATEGORY_LABELS[cat]}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            이력 확인
          </p>
          <ul className="space-y-0.5">
            {HISTORY_LINKS.map(({ path, label }) => (
              <li key={path}>
                <NavLink to={path} className={linkClass}>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            회원 관리
          </p>
          <ul className="space-y-0.5">
            {MEMBER_LINKS.map(({ path, label }) => (
              <li key={path}>
                <NavLink to={path} className={linkClass}>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            크리에이터 관리
          </p>
          <ul className="space-y-0.5">
            {CREATOR_LINKS.map(({ path, label }) => (
              <li key={path}>
                <NavLink to={path} className={linkClass}>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            고객센터
          </p>
          <ul className="space-y-0.5">
            {SUPPORT_LINKS.map(({ path, label }) => (
              <li key={path}>
                <NavLink to={path} className={linkClass}>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            백엔드 트래픽
          </p>
          <ul className="space-y-0.5">
            {TRAFFIC_LINKS.map(({ path, label }) => (
              <li key={path}>
                <NavLink to={path} className={linkClass}>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="px-5 py-4 border-t border-gray-100">
        <button
          onClick={handleSignOut}
          className="text-xs text-gray-400 hover:text-red-500 transition-colors"
        >
          로그아웃
        </button>
      </div>
    </aside>
  );
}
