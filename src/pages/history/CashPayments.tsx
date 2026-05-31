import { useState, useEffect } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db } from '../../firebase';
import type { Transaction, FirestoreTimestamp } from '../../types';

const PAGE_SIZE = 50;
const CASH_TYPES = ['cash_purchase_gem', 'cash_purchase_coin'];

const TYPE_LABELS: Record<string, string> = {
  cash_purchase_gem: '보석 구매',
  cash_purchase_coin: '코인 구매',
};

function toDate(ts: FirestoreTimestamp | Date): Date {
  return ts instanceof Date ? ts : ts.toDate();
}

function formatDate(ts: FirestoreTimestamp | Date): string {
  return toDate(ts).toLocaleString('ko-KR');
}

export default function CashPayments() {
  const [rows, setRows] = useState<Transaction[]>([]);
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
            collection(db, 'transactions'),
            where('type', 'in', CASH_TYPES),
            orderBy('created_at', 'desc'),
            startAfter(after),
            limit(PAGE_SIZE)
          )
        : query(
            collection(db, 'transactions'),
            where('type', 'in', CASH_TYPES),
            orderBy('created_at', 'desc'),
            limit(PAGE_SIZE)
          );
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => d.data() as Transaction);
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
      <h2 className="text-xl font-bold text-gray-800 mb-6">현금결제 내역</h2>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm">결제 내역이 없습니다.</div>
      )}

      {rows.length > 0 && (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                  <th className="px-4 py-3 text-left font-medium">거래 ID</th>
                  <th className="px-4 py-3 text-left font-medium">UID</th>
                  <th className="px-4 py-3 text-left font-medium">유형</th>
                  <th className="px-4 py-3 text-right font-medium">금액</th>
                  <th className="px-4 py-3 text-right font-medium">잔액</th>
                  <th className="px-4 py-3 text-left font-medium">일시</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((tx, idx) => (
                  <tr key={tx.tx_id ?? idx} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[130px]">
                      {tx.tx_id}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[130px]">
                      {tx.uid}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {TYPE_LABELS[tx.type] ?? tx.type}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-blue-600">
                      {tx.amount > 0 ? '+' : ''}
                      {tx.amount} {tx.currency === 'gem' ? '💎' : '🪙'}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-500">
                      {tx.balance_after}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                      {formatDate(tx.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
