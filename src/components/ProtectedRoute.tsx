import { Navigate, Outlet } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../hooks/useAuth';

export default function ProtectedRoute() {
  const { user, isAdmin, loading } = useAuth();

  // 로컬 개발 우회는 명시적으로 켠 경우에만 (VITE_DEV_AUTH_BYPASS=true).
  // Firestore는 어차피 isAdmin() rules로 막혀 있어 데이터는 보이지 않는다.
  if ((import.meta as any).env.DEV && (import.meta as any).env.VITE_DEV_AUTH_BYPASS === 'true') {
    return <Outlet />;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-gray-400 text-sm">로딩 중...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // 로그인은 됐지만 admin 클레임이 없는 계정 — 로그인으로 되돌리면
  // 무한 리다이렉트가 되므로 안내 화면 + 로그아웃 버튼을 보여준다.
  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-gray-50 gap-4">
        <p className="text-gray-700 text-sm font-medium">관리자 권한이 없는 계정입니다.</p>
        <p className="text-gray-400 text-xs">{user.email}</p>
        <button
          onClick={() => signOut(auth)}
          className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-indigo-700 transition-colors"
        >
          로그아웃
        </button>
      </div>
    );
  }

  return <Outlet />;
}
