import { useState, useEffect, useCallback } from 'react';
import {
  doc,
  getDoc,
  getDocs,
  getCountFromServer,
  collection,
  query,
  orderBy,
  limit,
  where,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db } from '../../firebase';

const SERVER_DAILY_BUDGET_KRW = 50_000;
const PAGE_SIZE = 50;

const REQUEST_LABELS: Record<string, string> = {
  game_next: '게임 진행',
  image_gen: '이미지 생성',
  content_eval: '콘텐츠 평가',
  content_extract: '구조 추출',
  episode_generate: '에피소드 생성',
  chat: '1:1 채팅',
  tts: 'TTS 합성',
};

const REQUEST_COST_KRW: Record<string, number> = {
  game_next: 7.0,
  image_gen: 3.3,
  content_eval: 5.0,
  content_extract: 5.0,
  chat: 4.0,
};

type Tab = 'budget' | 'costs' | 'logs' | 'users';

interface ServerBudgetData {
  date: string;
  total_cost_krw: number;
  is_blocked: boolean;
  // 백엔드 MonitorService._add_server_cost가 누적하는 유형별 롤업
  // (예: { game_next_krw: 120.5, game_next_count: 17, ... })
  by_type?: Record<string, number>;
}

interface AiLog {
  log_id: string;
  uid: string;
  request_type: string;
  cost_krw: number;
  content_id?: string;
  success: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  created_at: any;
}

interface DailyUsage {
  uid: string;
  date: string;
  game_next_count: number;
  image_gen_count: number;
  content_eval_count: number;
  content_extract_count: number;
  chat_count: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fmtDate(ts: any): string {
  try {
    if (!ts) return '-';
    const d = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : new Date(String(ts));
    return d.toLocaleString('ko-KR');
  } catch {
    return '-';
  }
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

// ── 서버 예산 탭 ─────────────────────────────────────────────────────────────

function BudgetTab({ date }: { date: string }) {
  const [data, setData] = useState<ServerBudgetData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    getDoc(doc(db, 'server_budget', date))
      .then((snap) => {
        setData(
          snap.exists()
            ? (snap.data() as ServerBudgetData)
            : { date, total_cost_krw: 0, is_blocked: false }
        );
      })
      .catch((e) => setError(String(e.message ?? e)))
      .finally(() => setLoading(false));
  }, [date]);

  if (loading) return <p className="text-gray-400 text-sm">로딩 중...</p>;
  if (error)
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
        {error}
      </div>
    );
  if (!data) return null;

  const pct = Math.min((data.total_cost_krw / SERVER_DAILY_BUDGET_KRW) * 100, 100);
  const barColor =
    pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-yellow-500' : 'bg-indigo-500';

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">서버 일일 예산 현황</h3>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              data.is_blocked
                ? 'bg-red-100 text-red-700'
                : 'bg-green-100 text-green-700'
            }`}
          >
            {data.is_blocked ? '차단됨 (예산 초과)' : '정상 운영 중'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs text-gray-400 mb-1">오늘 사용액</p>
            <p className="text-2xl font-bold text-gray-800">
              ₩{data.total_cost_krw.toLocaleString()}
            </p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs text-gray-400 mb-1">일일 예산 한도</p>
            <p className="text-2xl font-bold text-gray-800">
              ₩{SERVER_DAILY_BUDGET_KRW.toLocaleString()}
            </p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs text-gray-400 mb-1">사용률</p>
            <p
              className={`text-2xl font-bold ${
                pct >= 90
                  ? 'text-red-600'
                  : pct >= 70
                  ? 'text-yellow-600'
                  : 'text-gray-800'
              }`}
            >
              {pct.toFixed(1)}%
            </p>
          </div>
        </div>

        <div>
          <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
            <div
              className={`h-3 rounded-full transition-all ${barColor}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex justify-between mt-1 text-xs text-gray-400">
            <span>₩0</span>
            <span>₩{SERVER_DAILY_BUDGET_KRW.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-semibold text-gray-700 mb-3">요청 유형별 단가</p>
        <div className="grid grid-cols-5 gap-3">
          {Object.entries(REQUEST_LABELS).map(([type, label]) => (
            <div key={type} className="bg-gray-50 rounded-lg p-3 text-center">
              <p className="text-xs text-gray-500 mb-1">{label}</p>
              <p className="text-base font-semibold text-gray-800">
                ₩{REQUEST_COST_KRW[type]}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── AI 비용 분석 탭 ──────────────────────────────────────────────────────────
// server_budget/{date}.by_type 롤업(하루 1문서)을 읽으므로 ai_logs 스캔이 없다.
// 추정/실측 비율만 ai_logs에 대한 count 집계 쿼리 2회를 사용한다.

const TREND_DAYS = 14;

function dateOffset(base: string, days: number): string {
  const d = new Date(base + 'T00:00:00.000Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function CostsTab({ date }: { date: string }) {
  const [budget, setBudget] = useState<ServerBudgetData | null>(null);
  const [trend, setTrend] = useState<{ date: string; total: number }[]>([]);
  const [estimate, setEstimate] = useState<{ est: number; actual: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setEstimate(null);

    const trendDates = Array.from({ length: TREND_DAYS }, (_, i) =>
      dateOffset(date, i - (TREND_DAYS - 1))
    );
    const start = new Date(date + 'T00:00:00.000Z');
    const end = new Date(date + 'T23:59:59.999Z');
    const logsInRange = (isEstimated: boolean) =>
      query(
        collection(db, 'ai_logs'),
        where('created_at', '>=', start),
        where('created_at', '<=', end),
        where('is_estimated', '==', isEstimated)
      );

    Promise.all([
      Promise.all(trendDates.map((d) => getDoc(doc(db, 'server_budget', d)))),
      // is_estimated는 신규 필드 — 구 로그에는 없어 어느 쪽에도 안 잡힌다
      getCountFromServer(logsInRange(true)).catch(() => null),
      getCountFromServer(logsInRange(false)).catch(() => null),
    ])
      .then(([snaps, estSnap, actualSnap]) => {
        setTrend(
          snaps.map((s, i) => ({
            date: trendDates[i],
            total: s.exists() ? (s.data() as ServerBudgetData).total_cost_krw ?? 0 : 0,
          }))
        );
        const selected = snaps[snaps.length - 1];
        setBudget(
          selected.exists()
            ? (selected.data() as ServerBudgetData)
            : { date, total_cost_krw: 0, is_blocked: false }
        );
        if (estSnap && actualSnap) {
          setEstimate({ est: estSnap.data().count, actual: actualSnap.data().count });
        }
      })
      .catch((e) => setError(String(e instanceof Error ? e.message : e)))
      .finally(() => setLoading(false));
  }, [date]);

  if (loading) return <p className="text-gray-400 text-sm">로딩 중...</p>;
  if (error)
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
        {error}
      </div>
    );
  if (!budget) return null;

  const byType = budget.by_type ?? {};
  const typeRows = Object.keys(byType)
    .filter((k) => k.endsWith('_krw'))
    .map((k) => {
      const type = k.slice(0, -4);
      return {
        type,
        krw: byType[k] ?? 0,
        count: byType[`${type}_count`] ?? 0,
      };
    })
    .sort((a, b) => b.krw - a.krw);
  const maxTypeKrw = Math.max(...typeRows.map((r) => r.krw), 1);
  const maxTrend = Math.max(...trend.map((t) => t.total), 1);
  const estTotal = estimate ? estimate.est + estimate.actual : 0;

  return (
    <div className="space-y-6">
      {/* 최근 14일 추이 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold text-gray-700">
            최근 {TREND_DAYS}일 비용 추이
          </p>
          <p className="text-xs text-gray-400">
            일일 예산 ₩{SERVER_DAILY_BUDGET_KRW.toLocaleString()}
          </p>
        </div>
        <div className="flex items-end gap-1 h-32">
          {trend.map((t) => {
            const overBudget = t.total >= SERVER_DAILY_BUDGET_KRW;
            const hPct = Math.max((t.total / maxTrend) * 100, t.total > 0 ? 3 : 0);
            return (
              <div key={t.date} className="flex-1 flex flex-col items-center gap-1" title={`${t.date}: ₩${t.total.toLocaleString()}`}>
                <div className="w-full flex items-end h-24 bg-gray-50 rounded">
                  <div
                    className={`w-full rounded ${overBudget ? 'bg-red-400' : 'bg-indigo-400'}`}
                    style={{ height: `${hPct}%` }}
                  />
                </div>
                <span className="text-[10px] text-gray-400">{t.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 선택일 유형별 비용 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-semibold text-gray-700 mb-4">
          {date} 유형별 비용 · 건수
        </p>
        {typeRows.length === 0 ? (
          <p className="text-sm text-gray-400">
            유형별 집계 데이터가 없습니다. (by_type 롤업은 백엔드 배포 이후 쌓인
            요청부터 기록됩니다)
          </p>
        ) : (
          <div className="space-y-3">
            {typeRows.map((r) => (
              <div key={r.type} className="flex items-center gap-3">
                <span className="w-28 text-sm text-gray-600 shrink-0">
                  {REQUEST_LABELS[r.type] ?? r.type}
                </span>
                <div className="flex-1 bg-gray-100 rounded-full h-4 overflow-hidden">
                  <div
                    className="h-4 rounded-full bg-indigo-500"
                    style={{ width: `${(r.krw / maxTypeKrw) * 100}%` }}
                  />
                </div>
                <span className="w-28 text-right text-sm font-medium text-gray-700 shrink-0">
                  ₩{r.krw.toFixed(1)}
                </span>
                <span className="w-16 text-right text-xs text-gray-400 shrink-0">
                  {r.count.toLocaleString()}건
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 추정 vs 실측 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-semibold text-gray-700 mb-3">
          비용 집계 방식 (추정 단가 vs 토큰 실측)
        </p>
        {!estimate || estTotal === 0 ? (
          <p className="text-sm text-gray-400">
            해당 날짜에 is_estimated 필드가 있는 로그가 없습니다.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="w-full bg-yellow-200 rounded-full h-3 overflow-hidden">
              <div
                className="h-3 bg-green-500"
                style={{ width: `${(estimate.actual / estTotal) * 100}%` }}
              />
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-green-600 font-medium">
                실측 {estimate.actual.toLocaleString()}건 (
                {((estimate.actual / estTotal) * 100).toFixed(0)}%)
              </span>
              <span className="text-yellow-600 font-medium">
                추정 {estimate.est.toLocaleString()}건
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── AI 요청 로그 탭 ──────────────────────────────────────────────────────────

function LogsTab({ date }: { date: string }) {
  const [logs, setLogs] = useState<AiLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSnap, setLastSnap] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const fetchLogs = useCallback(
    async (after?: QueryDocumentSnapshot<DocumentData>) => {
      setError('');
      const start = new Date(date + 'T00:00:00.000Z');
      const end = new Date(date + 'T23:59:59.999Z');
      try {
        const q = after
          ? query(
              collection(db, 'ai_logs'),
              where('created_at', '>=', start),
              where('created_at', '<=', end),
              orderBy('created_at', 'desc'),
              startAfter(after),
              limit(PAGE_SIZE)
            )
          : query(
              collection(db, 'ai_logs'),
              where('created_at', '>=', start),
              where('created_at', '<=', end),
              orderBy('created_at', 'desc'),
              limit(PAGE_SIZE)
            );
        const snap = await getDocs(q);
        const items = snap.docs.map((d) => d.data() as AiLog);
        setLogs((prev) => (after ? [...prev, ...items] : items));
        setLastSnap(snap.docs[snap.docs.length - 1] ?? null);
        setHasMore(snap.docs.length === PAGE_SIZE);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [date]
  );

  useEffect(() => {
    setLoading(true);
    setLogs([]);
    setLastSnap(null);
    fetchLogs();
  }, [fetchLogs]);

  const totalCost = logs.reduce((s, l) => s + (l.cost_krw ?? 0), 0);
  const successCount = logs.filter((l) => l.success).length;

  return (
    <div className="space-y-4">
      {!loading && !error && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-400 mb-1">조회된 요청 수</p>
            <p className="text-2xl font-bold text-gray-800">
              {logs.length}{hasMore ? '+' : ''}건
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-400 mb-1">성공 / 실패</p>
            <p className="text-2xl font-bold">
              <span className="text-green-600">{successCount}</span>
              <span className="text-gray-300 mx-1">/</span>
              <span className="text-red-500">{logs.length - successCount}</span>
            </p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-400 mb-1">총 비용 (조회분)</p>
            <p className="text-2xl font-bold text-gray-800">₩{totalCost.toFixed(1)}</p>
          </div>
        </div>
      )}

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          <p>조회 실패: {error}</p>
          <p className="mt-1 text-xs text-red-400">
            복합 쿼리 인덱스가 필요한 경우 Firebase 콘솔 → Firestore → 인덱스에서 생성해 주세요.
          </p>
        </div>
      )}

      {!loading && !error && logs.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm bg-white rounded-xl border border-gray-200">
          해당 날짜의 AI 요청 로그가 없습니다.
        </div>
      )}

      {logs.length > 0 && (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                  <th className="px-4 py-3 text-left font-medium">일시</th>
                  <th className="px-4 py-3 text-left font-medium">UID</th>
                  <th className="px-4 py-3 text-left font-medium">요청 유형</th>
                  <th className="px-4 py-3 text-right font-medium">비용</th>
                  <th className="px-4 py-3 text-center font-medium">결과</th>
                  <th className="px-4 py-3 text-left font-medium">콘텐츠 ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((log, idx) => (
                  <tr key={log.log_id ?? idx} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                      {fmtDate(log.created_at)}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs font-mono truncate max-w-[120px]">
                      {log.uid}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {REQUEST_LABELS[log.request_type] ?? log.request_type}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-700">
                      ₩{log.cost_krw}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          log.success
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {log.success ? '성공' : '실패'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs font-mono truncate max-w-[120px]">
                      {log.content_id ?? '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasMore && (
            <button
              onClick={() => lastSnap && fetchLogs(lastSnap)}
              className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              더 보기
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ── 유저별 사용량 탭 ─────────────────────────────────────────────────────────

const USAGE_COLS: { field: keyof DailyUsage; type: string }[] = [
  { field: 'game_next_count', type: 'game_next' },
  { field: 'image_gen_count', type: 'image_gen' },
  { field: 'content_eval_count', type: 'content_eval' },
  { field: 'content_extract_count', type: 'content_extract' },
  { field: 'chat_count', type: 'chat' },
];

function UsersTab({ date }: { date: string }) {
  const [users, setUsers] = useState<DailyUsage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchUid, setSearchUid] = useState('');
  const [searchResult, setSearchResult] = useState<DailyUsage | 'not_found' | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    setSearchResult(null);
    getDocs(collection(db, 'daily_usage', date, 'users'))
      .then((snap) => {
        const data = snap.docs.map((d) => d.data() as DailyUsage);
        data.sort((a, b) => {
          const sum = (u: DailyUsage) =>
            u.game_next_count +
            u.image_gen_count +
            u.content_eval_count +
            u.content_extract_count +
            u.chat_count;
          return sum(b) - sum(a);
        });
        setUsers(data);
      })
      .catch((e) => setError(String(e instanceof Error ? e.message : e)))
      .finally(() => setLoading(false));
  }, [date]);

  const handleSearch = async () => {
    const uid = searchUid.trim();
    if (!uid) return;
    setSearching(true);
    setSearchResult(null);
    try {
      const snap = await getDoc(doc(db, 'daily_usage', date, 'users', uid));
      setSearchResult(snap.exists() ? (snap.data() as DailyUsage) : 'not_found');
    } catch (e) {
      console.error(e);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-semibold text-gray-700 mb-3">UID로 사용량 검색</p>
        <div className="flex gap-2">
          <input
            type="text"
            value={searchUid}
            onChange={(e) => setSearchUid(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Firebase UID 입력"
            className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
          />
          <button
            onClick={handleSearch}
            disabled={searching}
            className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {searching ? '검색 중...' : '검색'}
          </button>
        </div>

        {searchResult === 'not_found' && (
          <p className="mt-3 text-sm text-gray-400">해당 날짜에 사용 기록이 없습니다.</p>
        )}

        {searchResult && searchResult !== 'not_found' && (
          <div className="mt-4 grid grid-cols-5 gap-3">
            {USAGE_COLS.map(({ field, type }) => (
              <div key={field} className="bg-indigo-50 rounded-lg p-3 text-center">
                <p className="text-xs text-indigo-500 mb-1">{REQUEST_LABELS[type]}</p>
                <p className="text-xl font-bold text-indigo-700">
                  {(searchResult as DailyUsage)[field] as number}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {!loading && !error && users.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm bg-white rounded-xl border border-gray-200">
          해당 날짜의 사용량 기록이 없습니다.
        </div>
      )}

      {users.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-700">
              전체 활성 사용자 — {users.length}명
            </p>
          </div>
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                <th className="px-4 py-3 text-left font-medium">UID</th>
                {USAGE_COLS.map(({ type }) => (
                  <th key={type} className="px-4 py-3 text-right font-medium">
                    {REQUEST_LABELS[type]}
                  </th>
                ))}
                <th className="px-4 py-3 text-right font-medium">합계</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => {
                const total = USAGE_COLS.reduce(
                  (s, { field }) => s + (u[field] as number),
                  0
                );
                return (
                  <tr key={u.uid} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-500 text-xs font-mono">{u.uid}</td>
                    {USAGE_COLS.map(({ field }) => (
                      <td key={field} className="px-4 py-3 text-right text-gray-700">
                        {u[field] as number}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right font-semibold text-indigo-600">
                      {total}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── 메인 대시보드 ────────────────────────────────────────────────────────────

const TABS: { key: Tab; label: string }[] = [
  { key: 'budget', label: '서버 예산' },
  { key: 'costs', label: 'AI 비용 분석' },
  { key: 'logs', label: 'AI 요청 로그' },
  { key: 'users', label: '유저별 사용량' },
];

export default function TrafficDashboard() {
  const [tab, setTab] = useState<Tab>('budget');
  const [date, setDate] = useState(todayStr());

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-800">백엔드 트래픽 모니터링</h2>
        <input
          type="date"
          value={date}
          max={todayStr()}
          onChange={(e) => setDate(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              tab === key
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'budget' && <BudgetTab date={date} />}
      {tab === 'costs' && <CostsTab date={date} />}
      {tab === 'logs' && <LogsTab date={date} />}
      {tab === 'users' && <UsersTab date={date} />}
    </div>
  );
}
