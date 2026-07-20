import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, query, limit, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import type { FirestoreTimestamp } from '../../types';

interface Notice {
  notice_id: string;
  title: string;
  content: string;
  thumbnail_url?: string;
  is_pinned: boolean;
  created_at: FirestoreTimestamp | Date;
  updated_at: FirestoreTimestamp | Date;
}

const FETCH_LIMIT = 500;

function toDate(ts: FirestoreTimestamp | Date): Date {
  return ts instanceof Date ? ts : ts.toDate();
}

function formatDate(ts: FirestoreTimestamp | Date): string {
  return toDate(ts).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Notices() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = async () => {
    setError('');
    try {
      const q = query(collection(db, 'notices'), limit(FETCH_LIMIT));
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => d.data() as Notice);
      
      // pinned 우선 정렬 및 최신일시 정렬 (복합 인덱스 필요 없도록 클라이언트에서 정렬)
      data.sort((a, b) => {
        if (a.is_pinned && !b.is_pinned) return -1;
        if (!a.is_pinned && b.is_pinned) return 1;
        const ta = a.created_at ? toDate(a.created_at).getTime() : 0;
        const tb = b.created_at ? toDate(b.created_at).getTime() : 0;
        return tb - ta;
      });
      
      setRows(data);
    } catch (err) {
      console.error(err);
      setError('공지사항을 불러오는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('정말 이 공지사항을 삭제하시겠습니까?')) return;
    try {
      await deleteDoc(doc(db, 'notices', id));
      setRows((prev) => prev.filter((r) => r.notice_id !== id));
    } catch (err) {
      console.error(err);
      alert('삭제에 실패했습니다.');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-gray-800">공지사항 관리</h2>
        <Link
          to="/support/notices/new"
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition-colors"
        >
          공지사항 작성
        </Link>
      </div>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm bg-white rounded-xl border border-gray-200">
          등록된 공지사항이 없습니다.
        </div>
      )}

      {rows.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left font-semibold text-gray-500 w-20">구분</th>
                <th className="px-6 py-3 text-left font-semibold text-gray-500">제목</th>
                <th className="px-6 py-3 text-left font-semibold text-gray-500 w-44">등록일</th>
                <th className="px-6 py-3 text-center font-semibold text-gray-500 w-36">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map((row) => (
                <tr key={row.notice_id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    {row.is_pinned ? (
                      <span className="bg-red-100 text-red-700 text-xs px-2 py-1 rounded font-bold">
                        고정
                      </span>
                    ) : (
                      <span className="text-gray-400">일반</span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-800">
                    <span className="truncate block max-w-lg">{row.title}</span>
                  </td>
                  <td className="px-6 py-4 text-gray-500">
                    {formatDate(row.created_at)}
                  </td>
                  <td className="px-6 py-4 text-center space-x-2">
                    <button
                      onClick={() => navigate(`/support/notices/edit/${row.notice_id}`)}
                      className="text-indigo-600 hover:text-indigo-900 font-medium"
                    >
                      수정
                    </button>
                    <span className="text-gray-200">|</span>
                    <button
                      onClick={() => handleDelete(row.notice_id)}
                      className="text-red-600 hover:text-red-900 font-medium"
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
