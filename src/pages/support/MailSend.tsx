import React, { useState, useEffect, useMemo, useRef } from 'react';
import { collection, query, limit, getDocs } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../firebase';

interface Recipient {
  uid: string;
  nickname?: string;
  email?: string;
}

interface SendResult {
  uid: string;
  email: string;
  status: 'sent' | 'failed';
  error?: string;
}

const FETCH_LIMIT = 500;
const API_BASE = 'https://cho-fam.web.app/api/mail'; // Production URL for chofam mail API

export default function MailSend() {
  const [apiKey, setApiKey] = useState(() =>
    sessionStorage.getItem('CHO-FAM_admin_key') ||
    (import.meta as any).env.VITE_MAIL_API_KEY ||
    ''
  );

  const [users, setUsers] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());

  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [uploading, setUploading] = useState(false);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastTemplateKey, setLastTemplateKey] = useState('');
  const [sendResults, setSendResults] = useState<SendResult[]>([]);

  const fetchUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const q = query(collection(db, 'users'), limit(FETCH_LIMIT));
      const snap = await getDocs(q);
      const data = snap.docs.map((d) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const u = d.data() as any;
        return { uid: d.id, nickname: u.nickname, email: u.email } as Recipient;
      });
      setUsers(data);
    } catch (err) {
      console.error(err);
      setError('회원 목록을 불러오는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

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

  const selectedUsersList = useMemo(
    () => users.filter((u) => selectedUids.has(u.uid)),
    [users, selectedUids]
  );

  const targetsWithEmail = useMemo(
    () => selectedUsersList.filter((u) => !!u.email),
    [selectedUsersList]
  );
  const targetsWithoutEmail = selectedUsersList.length - targetsWithEmail.length;

  const isAllSelected =
    filteredUsers.length > 0 && filteredUsers.every((u) => selectedUids.has(u.uid));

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

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('이미지 파일만 업로드할 수 있습니다.');
      return;
    }

    setUploading(true);
    try {
      const uniqueId = crypto.randomUUID();
      const ext = file.name.split('.').pop() || 'png';
      const storageRef = ref(storage, `mail-broadcasts/${uniqueId}.${ext}`);

      const uploadResult = await uploadBytes(storageRef, file);
      const url = await getDownloadURL(uploadResult.ref);

      const imgTag = `<img src="${url}" alt="image" style="max-width:100%; display:block; margin: 10px 0; border-radius: 8px;" />`;
      const textarea = contentTextareaRef.current;
      if (textarea) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        setContent(text.substring(0, start) + imgTag + text.substring(end));
      } else {
        setContent((prev) => prev + imgTag);
      }
    } catch (err) {
      console.error(err);
      alert('이미지 업로드에 실패했습니다.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenConfirm = () => {
    if (!apiKey.trim()) {
      alert('Admin API Key를 입력해 주세요.');
      return;
    }
    if (selectedUids.size === 0) {
      alert('발송 대상 회원을 1명 이상 선택해 주세요.');
      return;
    }
    if (!subject.trim() || !content.trim()) {
      alert('메일 제목과 본문은 필수 입력 항목입니다.');
      return;
    }
    setSendResults([]);
    setShowConfirmModal(true);
  };

  const runSend = async (targets: Recipient[], templateKey: string) => {
    setSending(true);
    const results: SendResult[] = [];
    for (const u of targets) {
      try {
        const res = await fetch(`${API_BASE}/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() },
          body: JSON.stringify({ to: u.email, templateKey, location: 'ko' }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        results.push({ uid: u.uid, email: u.email!, status: 'sent' });
      } catch (err) {
        results.push({ uid: u.uid, email: u.email!, status: 'failed', error: (err as Error).message });
      }
      setSendResults([...results]);
    }
    setSending(false);
  };

  const handleSend = async () => {
    setShowConfirmModal(false);
    sessionStorage.setItem('CHO-FAM_admin_key', apiKey.trim());

    const templateKey = `manager_broadcast_${Date.now()}`;
    try {
      const res = await fetch(`${API_BASE}/templates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() },
        body: JSON.stringify({
          key: templateKey,
          description: `매니저 웹 발송: ${subject.trim()}`,
          templates: { ko: { title: subject.trim(), body: content.trim() } },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '메일 양식 생성 실패');
    } catch (err) {
      alert('메일 발송 준비에 실패했습니다: ' + (err as Error).message);
      return;
    }

    setLastTemplateKey(templateKey);
    await runSend(targetsWithEmail, templateKey);
  };

  const handleResendFailed = async () => {
    const failedTargets = sendResults
      .filter((r) => r.status === 'failed')
      .map((r) => ({ uid: r.uid, email: r.email } as Recipient));
    if (failedTargets.length === 0 || !lastTemplateKey) return;
    await runSend(failedTargets, lastTemplateKey);
  };

  const sentCount = sendResults.filter((r) => r.status === 'sent').length;
  const failedCount = sendResults.filter((r) => r.status === 'failed').length;

  return (
    <div className="max-w-6xl mx-auto pb-10 space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-800">메일 발송</h2>
        <p className="text-sm text-gray-500 mt-1">
          회원을 선택하고 메일 내용을 작성하여 CHO-FAM 메일 발송 API로 이메일을 보냅니다.
        </p>
      </div>

      <div className="p-4 bg-white rounded-xl border border-gray-200 flex flex-wrap gap-3 items-center">
        <label className="text-xs font-semibold text-gray-600">Admin API Key</label>
        <input
          type="password"
          placeholder="Admin API Key"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:border-indigo-500 focus:outline-none w-64"
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">{error}</div>
      )}

      {/* 회원 선택 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="p-4 flex items-center justify-between gap-4 border-b border-gray-100">
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="닉네임, 이메일 또는 UID 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-4 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="text-xs text-gray-500">
            선택된 회원: <strong className="text-indigo-600 font-bold">{selectedUids.size}</strong>명 / 전체{' '}
            {filteredUsers.length}명
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-gray-400 text-sm">회원 목록을 로딩 중입니다...</div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-gray-50">
                <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500">
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </th>
                  <th className="py-3 px-4">닉네임 / UID</th>
                  <th className="py-3 px-4">이메일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-gray-400 text-sm">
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
                        <td className="py-3 px-4 text-gray-600">
                          {u.email || <span className="text-red-400 text-xs">이메일 없음</span>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 메일 작성 */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">메일 제목</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="메일 제목을 입력하세요"
            className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">
              메일 본문 (HTML 지원)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="file"
                id="mail-image-upload-input"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <label
                htmlFor="mail-image-upload-input"
                className={`bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs px-3 py-1.5 rounded font-semibold cursor-pointer border border-indigo-200 transition-colors ${
                  uploading ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                {uploading ? '사진 업로드 중...' : '사진 첨부'}
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 h-[400px]">
            <textarea
              ref={contentTextareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="<p>메일 내용을 작성하세요.</p>"
              className="w-full h-full border border-gray-300 rounded-lg p-4 text-sm font-mono focus:outline-none focus:border-indigo-500 resize-none"
            />
            <div className="flex flex-col h-full border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
              <div className="bg-gray-100 border-b border-gray-200 px-4 py-1.5 text-xs font-semibold text-gray-500">
                실시간 프리뷰
              </div>
              <div
                className="p-4 overflow-y-auto flex-1 prose prose-sm max-w-none text-gray-800 bg-white"
                dangerouslySetInnerHTML={{ __html: content || '<p style="color:#9ca3af">내용을 입력하면 여기에 프리뷰가 표시됩니다.</p>' }}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleOpenConfirm}
            disabled={sending}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            발송
          </button>
        </div>
      </div>

      {/* 발송 결과 */}
      {sendResults.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-800">
              발송 결과: 성공 <span className="text-emerald-600">{sentCount}</span> / 실패{' '}
              <span className="text-red-500">{failedCount}</span> / 총 {targetsWithEmail.length}건
            </h3>
            {!sending && failedCount > 0 && (
              <button
                onClick={handleResendFailed}
                className="px-4 py-1.5 text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 rounded-md transition-colors"
              >
                실패 대상만 재발송
              </button>
            )}
          </div>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="py-2 px-3">이메일</th>
                  <th className="py-2 px-3">상태</th>
                  <th className="py-2 px-3">오류</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sendResults.map((r) => (
                  <tr key={r.uid}>
                    <td className="py-2 px-3 font-mono">{r.email}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          r.status === 'sent' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
                        }`}
                      >
                        {r.status === 'sent' ? '성공' : '실패'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-gray-500">{r.error || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 발송 확인 모달 */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-gray-100 space-y-5">
            <div className="border-b border-gray-100 pb-3">
              <h3 className="text-lg font-bold text-gray-800">발송 내용 확인</h3>
              <p className="text-xs text-gray-500 mt-1">아래 내용으로 메일을 발송합니다.</p>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 text-xs space-y-2 text-gray-700 border border-gray-200">
              <div className="flex justify-between">
                <span className="text-gray-400 font-semibold">메일 제목:</span>
                <span className="font-bold text-gray-900">{subject}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 font-semibold">발송 대상:</span>
                <span className="font-bold text-gray-900">{targetsWithEmail.length}명</span>
              </div>
              {targetsWithoutEmail > 0 && (
                <div className="flex justify-between text-amber-600">
                  <span className="font-semibold">이메일 없음 (제외):</span>
                  <span className="font-bold">{targetsWithoutEmail}명</span>
                </div>
              )}
            </div>

            <div>
              <span className="text-xs text-gray-500 block mb-1">대상 회원 미리보기 (최대 5명):</span>
              <div className="flex flex-wrap gap-1.5">
                {targetsWithEmail.slice(0, 5).map((u) => (
                  <span key={u.uid} className="bg-gray-100 text-gray-700 text-xs px-2.5 py-1 rounded-md">
                    {u.nickname || u.email}
                  </span>
                ))}
                {targetsWithEmail.length > 5 && (
                  <span className="text-xs text-gray-400 self-center">외 {targetsWithEmail.length - 5}명</span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleSend}
                className="px-5 py-2 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
              >
                발송 실행
              </button>
            </div>
          </div>
        </div>
      )}

      {sending && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-gray-100 text-center space-y-3">
            <h3 className="text-base font-bold text-gray-800">메일 발송 중...</h3>
            <p className="text-sm text-gray-500">
              {sendResults.length} / {targetsWithEmail.length} 처리 완료
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
