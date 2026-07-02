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
import type { SupportInquiry, SupportType, FirestoreTimestamp } from '../../types';

const PAGE_SIZE = 50;

const TABS: { key: SupportType; label: string }[] = [
  { key: 'inquiry', label: '문의' },
  { key: 'report', label: '신고' },
];

const CATEGORY_LABELS: Record<string, string> = {
  payment: '결제',
  bug: '버그',
  account: '계정',
  content: '콘텐츠',
  adult: '성인물',
  hate: '혐오/차별',
  spam: '스팸',
  copyright: '저작권',
  privacy: '개인정보',
  other: '기타',
};

const STATUS_LABELS: Record<string, string> = {
  open: '접수',
};

function toDate(ts: FirestoreTimestamp | Date): Date {
  return ts instanceof Date ? ts : ts.toDate();
}

function formatDate(ts: FirestoreTimestamp | Date): string {
  return toDate(ts).toLocaleString('ko-KR');
}

export default function SupportInquiries() {
  const [tab, setTab] = useState<SupportType>('inquiry');
  const [rows, setRows] = useState<SupportInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const fetchData = async (
    type: SupportType,
    after?: QueryDocumentSnapshot<DocumentData>
  ) => {
    setError('');
    try {
      const q = after
        ? query(
            collection(db, 'support_inquiries'),
            where('type', '==', type),
            orderBy('created_at', 'desc'),
            startAfter(after),
            limit(PAGE_SIZE)
          )
        : query(
            collection(db, 'support_inquiries'),
            where('type', '==', type),
            orderBy('created_at', 'desc'),
            limit(PAGE_SIZE)
          );
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => d.data() as SupportInquiry);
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
    setRows([]);
    setLastDoc(null);
    fetchData(tab);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <div>
      <h2 className="text-xl font-bold text-gray-800 mb-6">문의 / 신고 조회</h2>

      <div className="mb-6 flex gap-2 border-b border-gray-200">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === key
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-gray-400 hover:text-gray-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm">내역이 없습니다.</div>
      )}

      {rows.length > 0 && (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                    <th className="px-4 py-3 text-left font-medium">UID</th>
                    <th className="px-4 py-3 text-left font-medium">이메일</th>
                    <th className="px-4 py-3 text-left font-medium">유형</th>
                    <th className="px-4 py-3 text-left font-medium">내용</th>
                    <th className="px-4 py-3 text-center font-medium">상태</th>
                    <th className="px-4 py-3 text-left font-medium">접수일</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((row, idx) => (
                    <tr key={row.inquiry_id ?? idx} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[110px]">
                        {row.uid}
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs truncate max-w-[160px]">
                        {row.email ?? '-'}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {CATEGORY_LABELS[row.category] ?? row.category}
                      </td>
                      <td className="px-4 py-3 text-gray-600 max-w-[360px]">
                        <p className="line-clamp-2 whitespace-pre-wrap">{row.content}</p>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700">
                          {STATUS_LABELS[row.status] ?? row.status}
                        </span>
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
          {hasMore && (
            <button
              onClick={() => lastDoc && fetchData(tab, lastDoc)}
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
