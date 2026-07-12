import { useState, useEffect } from 'react';
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db } from '../../firebase';
import type { CashoutRecord, SettlementStatus, FirestoreTimestamp } from '../../types';

const PAGE_SIZE = 50;

const STATUS_LABELS: Record<SettlementStatus, string> = {
  pending: '대기',
  confirmed: '확정',
  paid: '지급 완료',
  rejected: '거절',
};

const STATUS_COLORS: Record<SettlementStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

function toDate(ts: FirestoreTimestamp | Date): Date {
  return ts instanceof Date ? ts : ts.toDate();
}

function formatDate(ts: FirestoreTimestamp | Date | undefined): string {
  if (!ts) return '-';
  return toDate(ts).toLocaleString('ko-KR');
}

export default function CreatorSettlements() {
  const [rows, setRows] = useState<CashoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const fetchData = async (
    after?: QueryDocumentSnapshot<DocumentData>
  ) => {
    setError('');
    try {
      const q = after
        ? query(
            collection(db, 'cashouts'),
            orderBy('created_at', 'desc'),
            startAfter(after),
            limit(PAGE_SIZE)
          )
        : query(
            collection(db, 'cashouts'),
            orderBy('created_at', 'desc'),
            limit(PAGE_SIZE)
          );
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => d.data() as CashoutRecord);
      setRows((prev) => (after ? [...prev, ...data] : data));
      const last = snap.docs[snap.docs.length - 1] ?? null;
      setLastDoc(last);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (err) {
      console.error(err);
      setError(
        '데이터를 불러오는 데 실패했습니다. Firestore 권한(admin custom claim)을 확인하세요.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <h2 className="text-xl font-bold text-gray-800 mb-6">크리에이터 정산 내역</h2>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm">정산 내역이 없습니다.</div>
      )}

      {rows.length > 0 && (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                    <th className="px-4 py-3 text-left font-medium">정산 ID</th>
                    <th className="px-4 py-3 text-left font-medium">UID</th>
                    <th className="px-4 py-3 text-right font-medium">캐시</th>
                    <th className="px-4 py-3 text-right font-medium">원화 (세전)</th>
                    <th className="px-4 py-3 text-right font-medium">원천징수</th>
                    <th className="px-4 py-3 text-right font-medium">실수령액</th>
                    <th className="px-4 py-3 text-center font-medium">상태</th>
                    <th className="px-4 py-3 text-left font-medium">신청일</th>
                    <th className="px-4 py-3 text-left font-medium">지급일</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((row, idx) => (
                    <tr key={row.cashout_id ?? idx} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[110px]">
                        {row.cashout_id}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[110px]">
                        {row.uid}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-700">
                        {(row.cash_amount ?? row.coin_amount ?? 0).toLocaleString()} 💰
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-700">
                        ₩{row.krw_amount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-red-500">
                        -₩{row.withholding_tax.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-green-600">
                        ₩{row.net_amount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            STATUS_COLORS[row.status] ?? 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {STATUS_LABELS[row.status] ?? row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                        {formatDate(row.created_at)}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                        {formatDate(row.paid_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {hasMore && (
            <button
              onClick={() => lastDoc && fetchData(lastDoc)}
              className="mt-4 px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              더 보기
            </button>
          )}
        </>
      )}
    </div>
  );
}
