import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../firebase';

interface NoticeLocale {
  title: string;
  content: string;
}

const LOCALES = [
  { code: 'ko', label: '한국어 (ko)' },
  { code: 'en', label: '영어 (en)' },
  { code: 'ja', label: '일본어 (ja)' },
  { code: 'zh', label: '중국어 (zh)' },
];

const emptyTranslations = (): Record<string, NoticeLocale> => ({
  ko: { title: '', content: '' },
  en: { title: '', content: '' },
  ja: { title: '', content: '' },
  zh: { title: '', content: '' },
});

export default function NoticeEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('ko');
  const [translations, setTranslations] = useState<Record<string, NoticeLocale>>(emptyTranslations());

  const contentTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (isEdit) {
      const fetchNotice = async () => {
        try {
          const snap = await getDoc(doc(db, 'notices', id));
          if (snap.exists()) {
            const data = snap.data();
            setThumbnailUrl(data.thumbnail_url ?? '');
            setIsPinned(data.is_pinned ?? false);

            if (data.translations) {
              setTranslations({
                ko: data.translations.ko || { title: data.title ?? '', content: data.content ?? '' },
                en: data.translations.en || { title: '', content: '' },
                ja: data.translations.ja || { title: '', content: '' },
                zh: data.translations.zh || { title: '', content: '' },
              });
            } else {
              // 기존(단일 언어) 공지사항 - 한국어 탭에 채우고 나머지는 번역 대기
              setTranslations({
                ko: { title: data.title ?? '', content: data.content ?? '' },
                en: { title: '', content: '' },
                ja: { title: '', content: '' },
                zh: { title: '', content: '' },
              });
            }
          } else {
            setError('공지사항을 찾을 수 없습니다.');
          }
        } catch (err) {
          console.error(err);
          setError('공지사항 데이터를 가져오는 중 오류가 발생했습니다.');
        } finally {
          setLoading(false);
        }
      };
      fetchNotice();
    }
  }, [id, isEdit]);

  const handleLocaleChange = (lang: string, field: 'title' | 'content', value: string) => {
    setTranslations((prev) => ({
      ...prev,
      [lang]: {
        ...prev[lang],
        [field]: value,
      },
    }));
  };

  // 번역 API 연동 (MyMemory)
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
    const koTitle = translations.ko.title;
    const koContent = translations.ko.content;

    if (!koTitle && !koContent) {
      alert('번역할 한국어 제목 또는 본문을 먼저 작성해 주세요.');
      return;
    }

    setTranslating(true);
    const targets = [
      { code: 'en', label: '영어' },
      { code: 'ja', label: '일본어' },
      { code: 'zh', label: '중국어' },
    ];

    try {
      const updated = { ...translations };
      for (const target of targets) {
        if (koTitle) {
          const transTitle = await translateText(koTitle, target.code);
          if (transTitle) updated[target.code].title = transTitle;
        }
        if (koContent) {
          const transContent = await translateText(koContent, target.code);
          if (transContent) updated[target.code].content = transContent;
        }
      }
      setTranslations(updated);
      alert('다국어 번역이 완료되었습니다. (번역 결과를 검토 후 수정할 수 있습니다)');
    } catch (err: any) {
      alert('번역 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setTranslating(false);
    }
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
      const storageRef = ref(storage, `notices/${uniqueId}.${ext}`);

      const uploadResult = await uploadBytes(storageRef, file);
      const url = await getDownloadURL(uploadResult.ref);

      // 현재 활성화된 언어 탭의 커서 위치에 이미지 태그 삽입
      const textarea = contentTextareaRefs.current[activeTab];
      const imgTag = `<img src="${url}" alt="image" style="max-width:100%; display:block; margin: 10px 0; border-radius: 8px;" />`;

      if (textarea) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        const newText = text.substring(0, start) + imgTag + text.substring(end);
        handleLocaleChange(activeTab, 'content', newText);
      } else {
        handleLocaleChange(activeTab, 'content', (translations[activeTab]?.content || '') + imgTag);
      }

      // 업로드 후 썸네일 주소가 비어있다면 해당 주소를 썸네일로 자동 세팅
      if (!thumbnailUrl) {
        setThumbnailUrl(url);
      }
    } catch (err) {
      console.error(err);
      alert('이미지 업로드에 실패했습니다.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!translations.ko.title.trim() || !translations.ko.content.trim()) {
      alert('한국어(ko) 제목과 본문은 필수 입력 항목입니다.');
      return;
    }

    setSaving(true);
    try {
      const now = new Date();
      const trimmedTranslations = LOCALES.reduce((acc, { code }) => {
        acc[code] = {
          title: translations[code].title.trim(),
          content: translations[code].content.trim(),
        };
        return acc;
      }, {} as Record<string, NoticeLocale>);

      const payload = {
        title: trimmedTranslations.ko.title,
        content: trimmedTranslations.ko.content,
        translations: trimmedTranslations,
        thumbnail_url: thumbnailUrl.trim() || null,
        is_pinned: isPinned,
        updated_at: now,
      };

      if (isEdit) {
        await updateDoc(doc(db, 'notices', id), payload);
      } else {
        const newId = crypto.randomUUID();
        await setDoc(doc(db, 'notices', newId), {
          notice_id: newId,
          ...payload,
          created_at: now,
        });
      }
      navigate('/support/notices');
    } catch (err) {
      console.error(err);
      alert('저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="text-gray-400 text-sm">로딩 중...</p>;
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <button
          onClick={() => navigate('/support/notices')}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          &larr; 목록으로
        </button>
        <h2 className="text-xl font-bold text-gray-800">
          {isEdit ? '공지사항 수정' : '공지사항 작성'}
        </h2>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex gap-4">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                대표 이미지 (썸네일) URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={thumbnailUrl}
                  onChange={(e) => setThumbnailUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500"
                />
                {thumbnailUrl && (
                  <div className="w-10 h-10 border border-gray-200 rounded overflow-hidden bg-gray-50 flex items-center justify-center shrink-0">
                    <img src={thumbnailUrl} alt="Thumbnail preview" className="object-cover w-full h-full" />
                  </div>
                )}
              </div>
            </div>
            <div className="w-40 flex flex-col justify-end pb-1.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 w-4 height-4"
                />
                <span className="text-sm font-semibold text-gray-600">상단 고정</span>
              </label>
            </div>
          </div>

          {/* 자동 번역 배너 */}
          <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl flex items-center justify-between gap-4">
            <div>
              <h4 className="text-xs font-bold text-indigo-900">다국어 자동 번역 보조</h4>
              <p className="text-[11px] text-indigo-700/80 mt-0.5">한국어(ko) 제목/본문을 작성한 후 번역 버튼을 누르면 영어/일본어/중국어가 채워집니다.</p>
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
          <div className="flex border-b border-gray-200 gap-1 mt-2">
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
                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                      제목
                    </label>
                    <input
                      type="text"
                      value={translations[code]?.title || ''}
                      onChange={(e) => handleLocaleChange(code, 'title', e.target.value)}
                      placeholder="공지사항 제목을 입력하세요"
                      className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">
                        본문 내용 (HTML 지원)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="file"
                          id={`image-upload-input-${code}`}
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                        <label
                          htmlFor={`image-upload-input-${code}`}
                          className={`bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs px-3 py-1.5 rounded font-semibold cursor-pointer border border-indigo-200 transition-colors ${
                            uploading ? 'opacity-50 pointer-events-none' : ''
                          }`}
                        >
                          {uploading ? '사진 업로드 중...' : '사진 첨부'}
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 h-[450px]">
                      {/* HTML Editor */}
                      <div className="flex flex-col h-full">
                        <textarea
                          ref={(el) => { contentTextareaRefs.current[code] = el; }}
                          value={translations[code]?.content || ''}
                          onChange={(e) => handleLocaleChange(code, 'content', e.target.value)}
                          placeholder="<p>공지사항 내용을 작성하세요.</p>"
                          className="w-full flex-1 border border-gray-300 rounded-lg p-4 text-sm font-mono focus:outline-none focus:border-indigo-500 resize-none h-full"
                        />
                      </div>

                      {/* Real-time HTML Preview */}
                      <div className="flex flex-col h-full border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
                        <div className="bg-gray-100 border-b border-gray-200 px-4 py-1.5 text-xs font-semibold text-gray-500">
                          실시간 프리뷰
                        </div>
                        <div
                          className="p-4 overflow-y-auto flex-1 prose prose-sm max-w-none text-gray-800 bg-white"
                          dangerouslySetInnerHTML={{ __html: translations[code]?.content || '<p className="text-gray-400">내용을 입력하면 여기에 프리뷰가 표시됩니다.</p>' }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/support/notices')}
            className="border border-gray-300 hover:bg-gray-50 text-gray-700 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            {saving ? '저장 중...' : '저장 완료'}
          </button>
        </div>
      </form>
    </div>
  );
}
