import { useState, useEffect } from 'react';
import { collection, query, where, limit, getDocs, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import type { FirestoreTimestamp } from '../../types';

// 공개 보류된 콘텐츠는 소규모 집합이므로 페이지네이션 없이 일괄 조회하고
// 클라이언트에서 정렬한다(복합 인덱스 불필요).
const FETCH_LIMIT = 500;

interface CopyrightHold {
  content_id: string;
  title: string;
  author_uid: string;
  copyright_note: string;
  flagged_at?: FirestoreTimestamp | Date;
  eval_score: number;
}

function toDate(ts: FirestoreTimestamp | Date): Date {
  return ts instanceof Date ? ts : ts.toDate();
}

function formatDate(ts: FirestoreTimestamp | Date | undefined): string {
  if (!ts) return '-';
  return toDate(ts).toLocaleString('ko-KR');
}

export default function CopyrightHolds() {
  const [rows, setRows] = useState<CopyrightHold[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [releasing, setReleasing] = useState<string | null>(null);

  const fetchData = async () => {
    setError('');
    try {
      const q = query(
        collection(db, 'contents_public'),
        where('copyright_hold', '==', true),
        limit(FETCH_LIMIT)
      );
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const c = d.data() as any;
        return {
          content_id: d.id,
          title: c.title ?? '-',
          author_uid: c.author_uid ?? '-',
          copyright_note: c.copyright_note ?? '',
          flagged_at: c.copyright_flagged_at,
          eval_score: c.eval_score ?? 0,
        } as CopyrightHold;
      });
      data.sort((a, b) => {
        const ta = a.flagged_at ? toDate(a.flagged_at).getTime() : 0;
        const tb = b.flagged_at ? toDate(b.flagged_at).getTime() : 0;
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

  useEffect(() => {
    fetchData();
  }, []);

  const handleRelease = async (contentId: string) => {
    if (!confirm('이 콘텐츠의 공개 보류를 해제하시겠습니까? 이후 크리에이터가 퍼블리시할 수 있습니다.')) {
      return;
    }
    setReleasing(contentId);
    try {
      await updateDoc(doc(db, 'contents_public', contentId), {
        copyright_hold: false,
        copyright_released_at: serverTimestamp(),
      });
      setRows((prev) => prev.filter((r) => r.content_id !== contentId));
    } catch (err) {
      console.error(err);
      alert('해제에 실패했습니다. 권한을 확인하세요.');
    } finally {
      setReleasing(null);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-gray-800 mb-6">저작권 보류 관리</h2>
      <p className="text-sm text-gray-400 mb-6">
        저작권 침해 우려로 <b>공개가 보류</b>된 작품입니다. 리포트를 확인한 뒤 해제하면
        크리에이터가 퍼블리시할 수 있습니다. (등록 자체는 보류 중에도 가능합니다.)
      </p>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="mb-6 inline-flex items-center gap-2 bg-white rounded-xl border border-gray-200 px-5 py-4">
            <span className="text-sm text-gray-400">공개 보류 중</span>
            <span className="text-2xl font-bold text-amber-600">
              {rows.length.toLocaleString()}
            </span>
            <span className="text-sm text-gray-400">건</span>
          </div>

          {rows.length === 0 ? (
            <div className="text-center py-16 text-gray-400 text-sm">
              공개 보류 중인 작품이 없습니다.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                      <th className="px-4 py-3 text-left font-medium">제목</th>
                      <th className="px-4 py-3 text-left font-medium">작가 UID</th>
                      <th className="px-4 py-3 text-left font-medium">의심 근거</th>
                      <th className="px-4 py-3 text-right font-medium">평가점수</th>
                      <th className="px-4 py-3 text-left font-medium">감지일</th>
                      <th className="px-4 py-3 text-center font-medium">조치</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((row) => (
                      <tr key={row.content_id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-700 max-w-[180px] truncate">
                          {row.title}
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[110px]">
                          {row.author_uid}
                        </td>
                        <td className="px-4 py-3 text-gray-600 text-xs max-w-[280px]">
                          {row.copyright_note || '-'}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-700">
                          {row.eval_score}
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                          {formatDate(row.flagged_at)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => handleRelease(row.content_id)}
                            disabled={releasing === row.content_id}
                            className="px-3 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {releasing === row.content_id ? '해제 중...' : '보류 해제'}
                          </button>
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
