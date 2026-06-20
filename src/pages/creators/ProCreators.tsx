import { useState, useEffect } from 'react';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import type { ProCreator, SubscriptionPlan, FirestoreTimestamp } from '../../types';

// 프로 크리에이터는 한정된 소규모 집합이므로 페이지네이션 없이 일괄 조회한다.
const FETCH_LIMIT = 500;

const PLAN_LABELS: Record<SubscriptionPlan, string> = {
  free: '무료',
  pro: 'PRO',
};

const PLAN_COLORS: Record<SubscriptionPlan, string> = {
  free: 'bg-gray-100 text-gray-500',
  pro: 'bg-indigo-100 text-indigo-700',
};

function toDate(ts: FirestoreTimestamp | Date): Date {
  return ts instanceof Date ? ts : ts.toDate();
}

function formatDate(ts: FirestoreTimestamp | Date | undefined): string {
  if (!ts) return '-';
  return toDate(ts).toLocaleString('ko-KR');
}

export default function ProCreators() {
  const [rows, setRows] = useState<ProCreator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      setError('');
      try {
        const q = query(
          collection(db, 'users'),
          where('creator_grade.grade', '==', 'pro_creator'),
          limit(FETCH_LIMIT)
        );
        const snap = await getDocs(q);
        const data = snap.docs.map((d) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const u = d.data() as any;
          return {
            uid: d.id,
            nickname: u.nickname,
            email: u.email,
            subscription_plan: (u.subscription?.plan ?? 'free') as SubscriptionPlan,
            coin: u.credits?.coin ?? 0,
            gem: u.credits?.gem ?? 0,
            promoted_at: u.creator_grade?.updated_at,
            created_at: u.created_at,
          } as ProCreator;
        });
        // 프로 승급일 최신순 정렬 (복합 인덱스 불필요하도록 클라이언트에서 처리)
        data.sort((a, b) => {
          const ta = a.promoted_at ? toDate(a.promoted_at).getTime() : 0;
          const tb = b.promoted_at ? toDate(b.promoted_at).getTime() : 0;
          return tb - ta;
        });
        setRows(data);
      } catch (err) {
        console.error(err);
        setError(
          '데이터를 불러오는 데 실패했습니다. Firestore 권한(admin custom claim)을 확인하세요.'
        );
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  return (
    <div>
      <h2 className="text-xl font-bold text-gray-800 mb-6">프로 크리에이터 현황</h2>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="mb-6 inline-flex items-center gap-2 bg-white rounded-xl border border-gray-200 px-5 py-4">
            <span className="text-sm text-gray-400">총 프로 크리에이터</span>
            <span className="text-2xl font-bold text-indigo-700">
              {rows.length.toLocaleString()}
            </span>
            <span className="text-sm text-gray-400">명</span>
          </div>

          {rows.length === 0 ? (
            <div className="text-center py-16 text-gray-400 text-sm">
              프로 크리에이터가 없습니다.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                      <th className="px-4 py-3 text-left font-medium">닉네임</th>
                      <th className="px-4 py-3 text-left font-medium">UID</th>
                      <th className="px-4 py-3 text-left font-medium">이메일</th>
                      <th className="px-4 py-3 text-center font-medium">구독</th>
                      <th className="px-4 py-3 text-right font-medium">코인</th>
                      <th className="px-4 py-3 text-right font-medium">보석</th>
                      <th className="px-4 py-3 text-left font-medium">프로 승급일</th>
                      <th className="px-4 py-3 text-left font-medium">가입일</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((row) => (
                      <tr key={row.uid} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-700">
                          {row.nickname ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[110px]">
                          {row.uid}
                        </td>
                        <td className="px-4 py-3 text-gray-500 text-xs truncate max-w-[180px]">
                          {row.email ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              PLAN_COLORS[row.subscription_plan] ?? 'bg-gray-100 text-gray-500'
                            }`}
                          >
                            {PLAN_LABELS[row.subscription_plan] ?? row.subscription_plan}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-gray-700">
                          {row.coin.toLocaleString()} 🪙
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-gray-700">
                          {row.gem.toLocaleString()} 💎
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                          {formatDate(row.promoted_at)}
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                          {formatDate(row.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
