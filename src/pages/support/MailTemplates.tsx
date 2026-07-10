import React, { useState, useEffect } from 'react';

interface TemplateLocale {
  title: string;
  body: string;
}

interface MailTemplate {
  key: string;
  description: string;
  templates: {
    ko: TemplateLocale;
    en: TemplateLocale;
    ja: TemplateLocale;
    zh: TemplateLocale;
  };
}

const API_BASE = (import.meta as any).env.DEV
  ? 'http://127.0.0.1:5001/cho-fam/us-central1/api/mail'
  : 'https://cho-fam.web.app/api/mail'; // Production URL for chofam mail API
const LOCALES = [
  { code: 'ko', label: '한국어 (ko)' },
  { code: 'en', label: '영어 (en)' },
  { code: 'ja', label: '일본어 (ja)' },
  { code: 'zh', label: '중국어 (zh)' },
];

export default function MailTemplates() {
  const [apiKey, setApiKey] = useState(() => 
    sessionStorage.getItem('CHO-FAM_admin_key') || 
    (import.meta as any).env.MAIL_API_KEY || 
    ''
  );
  const [templates, setTemplates] = useState<MailTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<MailTemplate | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Form states
  const [formKey, setFormKey] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [activeTab, setActiveTab] = useState('ko');
  const [formTemplates, setFormTemplates] = useState<Record<string, TemplateLocale>>({
    ko: { title: '', body: '' },
    en: { title: '', body: '' },
    ja: { title: '', body: '' },
    zh: { title: '', body: '' },
  });

  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchTemplates = async () => {
    if (!apiKey.trim()) {
      setError('Admin API Key를 입력하고 조회해 주세요.');
      return;
    }
    setError('');
    setLoading(true);
    sessionStorage.setItem('CHO-FAM_admin_key', apiKey.trim());
    try {
      const res = await fetch(`${API_BASE}/templates`, {
        headers: { 'x-api-key': apiKey.trim() },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setTemplates(data.templates || []);
    } catch (err: any) {
      console.error(err);
      setError(err.message || '데이터를 불러오는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (apiKey.trim()) {
      fetchTemplates();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectTemplate = (t: MailTemplate) => {
    setSelectedTemplate(t);
    setFormKey(t.key);
    setFormDesc(t.description || '');
    setFormTemplates({
      ko: t.templates?.ko || { title: '', body: '' },
      en: t.templates?.en || { title: '', body: '' },
      ja: t.templates?.ja || { title: '', body: '' },
      zh: t.templates?.zh || { title: '', body: '' },
    });
    setActiveTab('ko');
    setIsEditing(true);
  };

  const initNewTemplate = () => {
    setSelectedTemplate(null);
    setFormKey('');
    setFormDesc('');
    setFormTemplates({
      ko: { title: '', body: '' },
      en: { title: '', body: '' },
      ja: { title: '', body: '' },
      zh: { title: '', body: '' },
    });
    setActiveTab('ko');
    setIsEditing(true);
  };

  const handleCancel = () => {
    setSelectedTemplate(null);
    setIsEditing(false);
  };

  const handleTemplateChange = (lang: string, field: 'title' | 'body', value: string) => {
    setFormTemplates(prev => ({
      ...prev,
      [lang]: {
        ...prev[lang],
        [field]: value,
      },
    }));
  };

  // Translate API Integration using MyMemory
  const translateText = async (text: string, targetLang: string): Promise<string> => {
    if (!text || !text.trim()) return '';
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.trim())}&langpair=ko|${targetLang}`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      if (data.responseData && data.responseData.translatedText) {
        return data.responseData.translatedText;
      }
      return '';
    } catch (err) {
      console.error('Translation failed', err);
      return '';
    }
  };

  const handleAutoTranslate = async () => {
    const koSubject = formTemplates.ko.title;
    const koBody = formTemplates.ko.body;

    if (!koSubject && !koBody) {
      alert('번역할 한국어 제목 또는 본문을 먼저 작성해 주세요.');
      return;
    }

    setTranslating(true);
    const targets = [
      { code: 'en', label: '영어' },
      { code: 'ja', label: '일본어' },
      { code: 'zh', label: '중국어' }
    ];

    try {
      const updated = { ...formTemplates };
      for (const target of targets) {
        if (koSubject) {
          const transSubject = await translateText(koSubject, target.code);
          if (transSubject) updated[target.code].title = transSubject;
        }
        if (koBody) {
          const transBody = await translateText(koBody, target.code);
          if (transBody) updated[target.code].body = transBody;
        }
      }
      setFormTemplates(updated);
      alert('다국어 번역이 완료되었습니다. (번역 결과를 검토 후 수정할 수 있습니다)');
    } catch (err: any) {
      alert('번역 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setTranslating(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKey.trim()) {
      alert('식별 키는 필수 항목입니다.');
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(formKey)) {
      alert('식별 키는 영어, 숫자, 언더스코어(_)만 허용됩니다.');
      return;
    }
    if (!formTemplates.ko.title || !formTemplates.ko.body) {
      alert('한국어(ko) 제목과 본문은 필수 입력 항목입니다.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/templates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey.trim(),
        },
        body: JSON.stringify({
          key: formKey.trim(),
          description: formDesc.trim(),
          templates: formTemplates,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '저장 처리 오류');
      }

      alert('성공적으로 저장되었습니다.');
      await fetchTemplates();
      setSelectedTemplate(null);
      setIsEditing(false);
    } catch (err: any) {
      alert('저장에 실패했습니다: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedTemplate) return;
    if (!window.confirm(`정말로 이 메일 양식(${selectedTemplate.key})을 삭제하시겠습니까?`)) return;

    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/templates/${selectedTemplate.key}`, {
        method: 'DELETE',
        headers: { 'x-api-key': apiKey.trim() },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || '삭제 처리 오류');
      }

      alert('양식이 성공적으로 삭제되었습니다.');
      setSelectedTemplate(null);
      await fetchTemplates();
      initNewTemplate();
    } catch (err: any) {
      alert('삭제에 실패했습니다: ' + err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="pb-10">
      <h2 className="text-xl font-bold text-gray-800 mb-6">메일 양식 관리</h2>

      <div className="mb-6 p-4 bg-white rounded-xl border border-gray-200 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex gap-2 items-center">
          <input
            type="password"
            placeholder="Admin API Key"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:border-indigo-500 focus:outline-none w-64"
          />
          <button
            onClick={fetchTemplates}
            className="px-4 py-1.5 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md transition-colors"
          >
            조회
          </button>
        </div>
        {apiKey.trim() && (
          <button
            onClick={initNewTemplate}
            className="px-4 py-1.5 text-sm font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition-colors"
          >
            + 새 양식 추가
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {loading && <p className="text-gray-400 text-sm mb-4">로딩 중...</p>}

      {!loading && apiKey.trim() && (
        <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6">
          {/* Sidebar 목록 */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 min-h-[400px]">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">양식 식별 키 목록</h3>
            <div className="space-y-2">
              {templates.length === 0 ? (
                <p className="text-gray-400 text-xs py-4 text-center">등록된 양식이 없습니다.</p>
              ) : (
                templates.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => selectTemplate(t)}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${selectedTemplate?.key === t.key
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900 font-semibold'
                        : 'bg-gray-50 border-gray-100 hover:bg-gray-100 text-gray-700'
                      }`}
                  >
                    <div className="font-mono text-xs truncate">{t.key}</div>
                    <div className="text-[11px] text-gray-400 truncate mt-1">{t.description || '설명 없음'}</div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Editor 폼 */}
          <div>
            {!selectedTemplate && !isEditing ? (
              <div className="bg-white rounded-xl border border-gray-200 p-16 text-center text-gray-400 text-sm">
                왼쪽 목록에서 메일 양식을 선택하거나 신규 양식을 추가해 주세요.
              </div>
            ) : (
              <form onSubmit={handleSave} className="bg-white rounded-xl border border-gray-200 p-6 space-y-6">
                <div className="flex justify-between items-center border-b border-gray-100 pb-4">
                  <h3 className="text-base font-bold text-gray-800">
                    {selectedTemplate ? '메일 양식 편집' : '신규 메일 양식 등록'}
                  </h3>
                  {selectedTemplate && (
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="px-3 py-1 text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 rounded-md transition-colors"
                    >
                      {deleting ? '삭제 중...' : '삭제'}
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1.5">식별 키 (Key)</label>
                    <input
                      type="text"
                      placeholder="예: liv_ay_email_verification"
                      value={formKey}
                      onChange={(e) => setFormKey(e.target.value)}
                      disabled={!!selectedTemplate}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-500"
                      required
                    />
                    {!selectedTemplate && (
                      <span className="text-[10px] text-gray-400 mt-1 block">* 영문, 숫자, 언더스코어(_)만 조합하여 입력 가능합니다.</span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1.5">설명</label>
                    <input
                      type="text"
                      placeholder="예: [LIV-AY] 가입 인증 코드 발송용 메일 양식"
                      value={formDesc}
                      onChange={(e) => setFormDesc(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  {/* 자동 번역 배너 */}
                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-indigo-900">다국어 자동 번역 보조</h4>
                      <p className="text-[11px] text-indigo-700/80 mt-0.5">한국어(ko) 양식을 작성한 후 번역 버튼을 누르면 영어/일본어/중국어가 채워집니다.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoTranslate}
                      disabled={translating}
                      className="px-4 py-1.5 text-xs font-bold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 rounded-lg shadow-sm transition-colors shrink-0 disabled:opacity-50"
                    >
                      {translating ? '번역 진행 중...' : '한국어 원문 번역'}
                    </button>
                  </div>

                  {/* 로케일 탭 바 */}
                  <div className="flex border-b border-gray-200 gap-1 mt-6">
                    {LOCALES.map(({ code, label }) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setActiveTab(code)}
                        className={`px-4 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors ${activeTab === code
                            ? 'border-indigo-600 text-indigo-700 bg-indigo-50/30'
                            : 'border-transparent text-gray-400 hover:text-gray-600'
                          }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* 탭 내용 영역 */}
                  <div className="pt-2">
                    {LOCALES.map(({ code }) => (
                      <div key={code} className={activeTab === code ? 'block' : 'hidden'}>
                        <div className="space-y-4">
                          <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1.5">메일 제목 (Subject)</label>
                            <input
                              type="text"
                              placeholder="[LIV-AY] 인증 코드 안내"
                              value={formTemplates[code]?.title || ''}
                              onChange={(e) => handleTemplateChange(code, 'title', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1.5">메일 본문 (HTML Body)</label>
                            <textarea
                              placeholder="<h3>인증코드</h3><p>{{code}}</p>"
                              value={formTemplates[code]?.body || ''}
                              onChange={(e) => handleTemplateChange(code, 'body', e.target.value)}
                              className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none font-mono min-h-[160px] resize-y"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-gray-100 pt-4 mt-6">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="px-4 py-2 text-sm font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
                  >
                    {saving ? '저장 중...' : '저장하기'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
