import { useState, useEffect, useMemo } from 'react';
import { collection, query, limit, getDocs, getDoc, doc, writeBatch } from 'firebase/firestore';
import { db, auth } from '../../firebase';
import type { MemberUser, GemMarketInfo } from '../../types';

const FETCH_LIMIT = 500;

export default function MemberList() {
  const [users, setUsers] = useState<MemberUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // 체크박스 다중 선택 state
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());

  // 보석 시세 정보 state
  const [gemMarketInfo, setGemMarketInfo] = useState<GemMarketInfo>({
    market_price: 100.0,
    total_gem_supply: 0,
  });

  // 모달 state
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // 일괄 지급 폼 state
  const [assetType, setAssetType] = useState<'gem' | 'coin'>('gem');
  const [amountPerUser, setAmountPerUser] = useState<number>(10);
  const [reason, setReason] = useState<string>('');
  const [inputGemPrice, setInputGemPrice] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // 1분 쿨타임 state
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  // Firestore에서 회원 목록 직접 조회
  const fetchUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const q = query(collection(db, 'users'), limit(FETCH_LIMIT));
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const u = d.data() as any;
        return {
          uid: d.id,
          nickname: u.nickname,
          email: u.email,
          coin: u.credits?.coin ?? 0,
          gem: u.credits?.gem ?? 0,
          creator_grade: (u.creator_grade?.grade ?? 'player') as string,
          subscription_plan: u.subscription?.plan ?? 'free',
          created_at: u.created_at,
        } as MemberUser;
      });
      setUsers(data);
    } catch (err) {
      console.error(err);
      setError('회원 목록을 불러오는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // Firestore에서 보석 시세 정보 직접 조회 (system/gem_market)
  const fetchGemMarket = async () => {
    try {
      const docRef = doc(db, 'system', 'gem_market');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        setGemMarketInfo({
          market_price: data.market_price ?? 100.0,
          total_gem_supply: data.total_gem_supply ?? 0,
          updated_at: data.updated_at,
        });
      }
    } catch (err) {
      console.error('Failed to fetch gem market from Firestore:', err);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchGemMarket();
  }, []);

  // 쿨타임 타이머 카운트다운 (1초마다 감소)
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // 검색 필터링된 유저 목록
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users;
    const q = searchQuery.trim().toLowerCase();
    return users.filter(
      (u) =>
        u.uid.toLowerCase().includes(q) ||
        (u.nickname && u.nickname.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q))
    );
  }, [users, searchQuery]);

  // 선택된 회원들의 객체 목록
  const selectedUsersList = useMemo(() => {
    return users.filter((u) => selectedUids.has(u.uid));
  }, [users, selectedUids]);

  // 전체 선택 / 해제 토글
  const isAllSelected =
    filteredUsers.length > 0 &&
    filteredUsers.every((u) => selectedUids.has(u.uid));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedUids(new Set());
    } else {
      setSelectedUids(new Set(filteredUsers.map((u) => u.uid)));
    }
  };

  const toggleSelectUser = (uid: string) => {
    const next = new Set(selectedUids);
    if (next.has(uid)) {
      next.delete(uid);
    } else {
      next.add(uid);
    }
    setSelectedUids(next);
  };

  // 보석 가중평균 예상 시세 계산
  const calculatedWeightedPrice = useMemo(() => {
    if (assetType !== 'gem') return null;
    const currentPrice = gemMarketInfo.market_price;
    const currentSupply = gemMarketInfo.total_gem_supply;
    const grantedTotal = selectedUids.size * amountPerUser;

    const parsedInputPrice = parseFloat(inputGemPrice);
    const inputPriceToUse =
      !isNaN(parsedInputPrice) && parsedInputPrice > 0
        ? parsedInputPrice
        : currentPrice;

    const newSupply = currentSupply + grantedTotal;
    if (newSupply <= 0) return currentPrice;

    const newAvg =
      (currentSupply * currentPrice + grantedTotal * inputPriceToUse) / newSupply;
    return Math.round(newAvg * 100) / 100;
  }, [assetType, gemMarketInfo, selectedUids.size, amountPerUser, inputGemPrice]);

  // 1단계: 설정 모달 열기
  const handleOpenSetupModal = () => {
    setFormError('');
    setShowSetupModal(true);
  };

  // 2단계: 확인 모달로 이동 ("작업 내용 확인 후 실행")
  const handleProceedToConfirm = () => {
    setFormError('');
    if (amountPerUser <= 0) {
      setFormError('1인당 지급 수량은 1 이상이어야 합니다.');
      return;
    }
    if (!reason.trim()) {
      setFormError('작업 내용 및 사유를 입력해 주세요.');
      return;
    }
    setShowSetupModal(false);
    setShowConfirmModal(true);
  };

  // 3단계: Firebase SDK로 직접 일괄 지급 및 쿨타임/시세 반영 실행
  const handleExecuteBulkGrant = async () => {
    if (cooldownSeconds > 0) {
      alert(`중복 실행 방지: ${cooldownSeconds}초 후 재시도 가능합니다.`);
      return;
    }

    setSubmitting(true);
    setError('');
    setResultMessage(null);

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        alert('로그인이 필요합니다.');
        setSubmitting(false);
        return;
      }

      // 1. 쿨타임 확인 (system/bulk_grant_cooldown 문서 직접 조회)
      const cooldownRef = doc(db, 'system', 'bulk_grant_cooldown');
      const cooldownSnap = await getDoc(cooldownRef);
      const now = new Date();

      if (cooldownSnap.exists()) {
        const cData = cooldownSnap.data();
        if (cData.last_executed_at) {
          const lastTime = cData.last_executed_at.toDate
            ? cData.last_executed_at.toDate().getTime()
            : new Date(cData.last_executed_at).getTime();
          const elapsedSec = (now.getTime() - lastTime) / 1000;
          if (elapsedSec < 60) {
            const remaining = Math.ceil(60 - elapsedSec);
            setCooldownSeconds(remaining);
            throw new Error(`중복 실행 방지: 쿨타임 중입니다. (${remaining}초 후 재시도 가능)`);
          }
        }
      }

      // 2. Firebase writeBatch로 일괄 데이터 업데이트
      const batch = writeBatch(db);

      // 보석 시세 가중평균 계산 & 시세 업데이트 (system/gem_market)
      let updatedPrice = gemMarketInfo.market_price;
      const currentPrice = gemMarketInfo.market_price;
      const currentSupply = gemMarketInfo.total_gem_supply;
      const grantedTotalGems = selectedUids.size * amountPerUser;

      if (assetType === 'gem') {
        const parsedPrice = parseFloat(inputGemPrice);
        const inputPriceToUse =
          !isNaN(parsedPrice) && parsedPrice > 0 ? parsedPrice : currentPrice;
        const newSupply = currentSupply + grantedTotalGems;
        if (newSupply > 0) {
          updatedPrice =
            Math.round(
              ((currentSupply * currentPrice + grantedTotalGems * inputPriceToUse) /
                newSupply) *
                100
            ) / 100;
        }

        const gemMarketRef = doc(db, 'system', 'gem_market');
        batch.set(
          gemMarketRef,
          {
            market_price: updatedPrice,
            total_gem_supply: currentSupply + grantedTotalGems,
            updated_at: now,
          },
          { merge: true }
        );
      }

      // 선택된 회원 잔액 업데이트 & 거래 기록(transactions) 생성
      for (const u of selectedUsersList) {
        const userRef = doc(db, 'users', u.uid);
        const oldBalance = assetType === 'gem' ? u.gem : u.coin;
        const newBalance = oldBalance + amountPerUser;

        batch.update(userRef, {
          [`credits.${assetType}`]: newBalance,
          updated_at: now,
        });

        const txRef = doc(collection(db, 'transactions'));
        batch.set(txRef, {
          tx_id: txRef.id,
          uid: u.uid,
          type: 'admin_grant',
          currency: assetType,
          amount: amountPerUser,
          balance_after: newBalance,
          note: reason.trim(),
          created_at: now,
        });
      }

      // 쿨타임 문서 업데이트 (system/bulk_grant_cooldown)
      batch.set(cooldownRef, {
        last_executed_at: now,
        executed_by: currentUser.uid,
        user_count: selectedUids.size,
        asset_type: assetType,
        amount_per_user: amountPerUser,
        reason: reason.trim(),
      });

      // 배치 커밋
      await batch.commit();

      // 60초 쿨타임 타이머 시작
      setCooldownSeconds(60);
      setShowConfirmModal(false);

      const totalGranted = amountPerUser * selectedUids.size;
      let msg = `성공적으로 ${selectedUids.size}명에게 1인당 ${amountPerUser}${
        assetType === 'gem' ? '보석' : '코인'
      } (총 ${totalGranted}개) 지급이 완료되었습니다.`;

      if (assetType === 'gem') {
        msg += ` (업데이트된 보석 시세: ${updatedPrice}원)`;
      }

      setResultMessage(msg);
      setSelectedUids(new Set());

      // 목록 및 시세 갱신
      fetchUsers();
      fetchGemMarket();
    } catch (err: unknown) {
      console.error(err);
      alert((err as Error).message || '처리 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 헤더 및 컨트롤 바 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 tracking-tight">회원 조회 / 일괄 지급</h2>
          <p className="text-sm text-gray-500 mt-1">
            Firebase Firestore 직접 연결로 회원을 다중 선택하여 보석 및 코인을 일괄 지급하고 보석 시세를 가중평균으로 업데이트합니다.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* 보석 시세 현황 배지 */}
          <div className="bg-indigo-50 border border-indigo-100 rounded-lg px-3.5 py-2 text-xs text-indigo-700">
            <span className="font-semibold">현재 보석 시세:</span>{' '}
            <span className="font-bold text-indigo-900">{gemMarketInfo.market_price.toLocaleString()} 원</span>
            <span className="text-gray-400 mx-1.5">|</span>
            <span className="font-semibold">누적 보석:</span>{' '}
            <span className="font-bold text-indigo-900">{gemMarketInfo.total_gem_supply.toLocaleString()} 개</span>
          </div>

          {/* 일괄 지급 실행 버튼 */}
          <button
            onClick={handleOpenSetupModal}
            disabled={selectedUids.size === 0 || cooldownSeconds > 0}
            className={`px-4 py-2.5 rounded-lg text-sm font-bold shadow-sm transition-all flex items-center gap-2 ${
              selectedUids.size > 0 && cooldownSeconds === 0
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            <span>일괄 지급</span>
            {selectedUids.size > 0 && (
              <span className="bg-white/20 text-white px-2 py-0.5 rounded-full text-xs font-semibold">
                {selectedUids.size}명
              </span>
            )}
            {cooldownSeconds > 0 && (
              <span className="text-xs font-normal text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                쿨타임 ({cooldownSeconds}s)
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 결과 메시지 알림 */}
      {resultMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-4 py-3 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">✅</span>
            <span>{resultMessage}</span>
          </div>
          <button
            onClick={() => setResultMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 font-bold text-xs"
          >
            닫기
          </button>
        </div>
      )}

      {/* 쿨타임 경고 안내 */}
      {cooldownSeconds > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-4 py-3 text-sm flex items-center gap-2">
          <span className="text-lg">⏱️</span>
          <span>
            중복 실행 방지 쿨타임 동작 중입니다. <strong>{cooldownSeconds}초</strong> 후 추가 일괄 지급이 가능합니다.
          </span>
        </div>
      )}

      {/* 검색어 입력 및 필터 */}
      <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="닉네임, 이메일 또는 UID 검색..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <svg
            className="w-4 h-4 text-gray-400 absolute left-3.5 top-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>

        <div className="text-xs text-gray-500">
          선택된 회원: <strong className="text-indigo-600 font-bold">{selectedUids.size}</strong>명 / 전체{' '}
          {filteredUsers.length}명
        </div>
      </div>

      {/* 테이블 */}
      {loading ? (
        <div className="py-20 text-center text-gray-400 text-sm">회원 목록을 로딩 중입니다...</div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500">
                  <th className="py-3.5 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </th>
                  <th className="py-3.5 px-4">닉네임 / UID</th>
                  <th className="py-3.5 px-4">이메일</th>
                  <th className="py-3.5 px-4 text-right">보석 💎</th>
                  <th className="py-3.5 px-4 text-right">코인 🪙</th>
                  <th className="py-3.5 px-4">등급 / 플랜</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-400 text-sm">
                      검색 조건에 일치하는 회원이 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelected = selectedUids.has(u.uid);
                    return (
                      <tr
                        key={u.uid}
                        onClick={() => toggleSelectUser(u.uid)}
                        className={`hover:bg-indigo-50/40 transition-colors cursor-pointer ${
                          isSelected ? 'bg-indigo-50/70' : ''
                        }`}
                      >
                        <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectUser(u.uid)}
                            className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-800">{u.nickname || '(닉네임 미설정)'}</div>
                          <div className="text-xs text-gray-400 font-mono">{u.uid}</div>
                        </td>
                        <td className="py-3 px-4 text-gray-600">{u.email || '-'}</td>
                        <td className="py-3 px-4 text-right font-semibold text-indigo-700">
                          {u.gem.toLocaleString()}개
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-amber-600">
                          {u.coin.toLocaleString()}개
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                              u.subscription_plan === 'pro'
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {u.subscription_plan === 'pro' ? 'PRO' : '일반'} ({u.creator_grade})
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── 1단계 설정 모달 ───────────────────────────────────────── */}
      {showSetupModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-gray-100 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-lg font-bold text-gray-800">
                일괄 지급 설정 ({selectedUids.size}명 선택됨)
              </h3>
              <button
                onClick={() => setShowSetupModal(false)}
                className="text-gray-400 hover:text-gray-600 font-bold"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-lg text-xs">
                {formError}
              </div>
            )}

            {/* 자산 선택 (보석 / 코인) */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-2">지급 자산 선택</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAssetType('gem')}
                  className={`py-3 px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    assetType === 'gem'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span className="text-lg">💎</span> 보석 (Gem)
                </button>

                <button
                  type="button"
                  onClick={() => setAssetType('coin')}
                  className={`py-3 px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    assetType === 'coin'
                      ? 'border-amber-500 bg-amber-50 text-amber-700 ring-2 ring-amber-500/20'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span className="text-lg">🪙</span> 코인 (Coin)
                </button>
              </div>
            </div>

            {/* 1인당 지급 수량 */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1.5">
                1인당 지급 수량
              </label>
              <input
                type="number"
                min="1"
                value={amountPerUser}
                onChange={(e) => setAmountPerUser(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              <p className="text-xs text-gray-400 mt-1">
                총 지급 예정 수량: {selectedUids.size}명 × {amountPerUser}개 ={' '}
                <strong className="text-indigo-600 font-bold">
                  {(selectedUids.size * amountPerUser).toLocaleString()}개
                </strong>
              </p>
            </div>

            {/* 보석 시세 입력 (보석 지급 선택 시) */}
            {assetType === 'gem' && (
              <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-indigo-900 font-semibold">
                  <span>현재 보석 시세: {gemMarketInfo.market_price.toLocaleString()} 원</span>
                  <span>누적 보석: {gemMarketInfo.total_gem_supply.toLocaleString()} 개</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-indigo-900 mb-1">
                    신규 보석 단가 시세 (원/개) — 선택사항
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="미입력 시 기존 시세 유지"
                    value={inputGemPrice}
                    onChange={(e) => setInputGemPrice(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-indigo-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                  <p className="text-[11px] text-indigo-600 mt-1">
                    입력 시 기존 총 수량/시세와 금번 추가 수량/입력시세를 <strong>가중평균</strong>하여 업데이트합니다.
                  </p>
                </div>

                {calculatedWeightedPrice !== null && (
                  <div className="pt-2 border-t border-indigo-200/60 flex items-center justify-between text-xs">
                    <span className="text-indigo-700">예상 가중평균 시세:</span>
                    <span className="font-bold text-indigo-950 text-sm">{calculatedWeightedPrice} 원 / 개</span>
                  </div>
                )}
              </div>
            )}

            {/* 작업 사유 / 메모 (필수) */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1.5">
                작업 내용 / 사유 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="예: 7월 이벤트 참가 보상 지급"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            {/* 버튼 */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleProceedToConfirm}
                className="px-5 py-2 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
              >
                작업 내용 확인 (다음) →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 2단계 최종 확인 모달 ("작업 내용 확인 후 실행") ───────────── */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-5">
            <div className="border-b border-gray-100 pb-3">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <span>⚠️</span> 작업 내용 확인 후 최종 실행
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                아래 실행 내용을 확인해 주세요. 실행 후 1분간 재실행이 제한(쿨타임)되며, Firebase에 직접 반영됩니다.
              </p>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 text-xs space-y-2.5 text-gray-700 border border-gray-200">
              <div className="flex justify-between">
                <span className="text-gray-400 font-semibold">지급 대상 회원:</span>
                <span className="font-bold text-gray-900">{selectedUids.size} 명</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-semibold">지급 자산:</span>
                <span className="font-bold text-indigo-700">{assetType === 'gem' ? '보석 (Gem)' : '코인 (Coin)'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-semibold">1인당 지급 수량:</span>
                <span className="font-bold text-gray-900">{amountPerUser.toLocaleString()} 개</span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2">
                <span className="text-gray-400 font-semibold">총 지급 수량:</span>
                <span className="font-bold text-indigo-700 text-sm">
                  {(selectedUids.size * amountPerUser).toLocaleString()} 개
                </span>
              </div>

              {assetType === 'gem' && (
                <div className="border-t border-gray-200 pt-2 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-semibold">기존 보석 시세:</span>
                    <span>{gemMarketInfo.market_price.toLocaleString()} 원</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400 font-semibold">신규 입력 시세:</span>
                    <span>{inputGemPrice.trim() ? `${inputGemPrice} 원` : '(미입력 — 기존 유지)'}</span>
                  </div>
                  <div className="flex justify-between text-indigo-900 font-bold pt-1">
                    <span>변동 후 예상 가중평균 시세:</span>
                    <span className="text-sm">{calculatedWeightedPrice} 원 / 개</span>
                  </div>
                </div>
              )}

              <div className="border-t border-gray-200 pt-2">
                <span className="text-gray-400 font-semibold block mb-0.5">작업 사유:</span>
                <p className="bg-white p-2 rounded border border-gray-200 font-medium text-gray-800">{reason}</p>
              </div>
            </div>

            {/* 대상 사용자 미리보기 */}
            <div>
              <span className="text-xs text-gray-500 block mb-1">
                대상 회원 미리보기 (최대 5명):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedUsersList.slice(0, 5).map((u) => (
                  <span key={u.uid} className="bg-gray-100 text-gray-700 text-xs px-2.5 py-1 rounded-md">
                    {u.nickname || u.email || u.uid}
                  </span>
                ))}
                {selectedUsersList.length > 5 && (
                  <span className="text-xs text-gray-400 self-center">
                    외 {selectedUsersList.length - 5}명
                  </span>
                )}
              </div>
            </div>

            {/* 버튼 */}
            <div className="flex items-center justify-between pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  setShowConfirmModal(false);
                  setShowSetupModal(true);
                }}
                className="px-4 py-2 text-sm font-semibold text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
              >
                ← 이전 단계
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleExecuteBulkGrant}
                  className="px-5 py-2.5 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 text-white rounded-lg transition-colors shadow-sm"
                >
                  {submitting ? '처리 중...' : '최종 지급 실행'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
