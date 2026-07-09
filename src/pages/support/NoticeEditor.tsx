import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../firebase';

export default function NoticeEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEdit) {
      const fetchNotice = async () => {
        try {
          const snap = await getDoc(doc(db, 'notices', id));
          if (snap.exists()) {
            const data = snap.data();
            setTitle(data.title ?? '');
            setContent(data.content ?? '');
            setThumbnailUrl(data.thumbnail_url ?? '');
            setIsPinned(data.is_pinned ?? false);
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

      // 본문 에디터의 커서 위치에 이미지 태그 삽입
      const textarea = contentTextareaRef.current;
      const imgTag = `<img src="${url}" alt="image" style="max-width:100%; display:block; margin: 10px 0; border-radius: 8px;" />`;

      if (textarea) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        const newText = text.substring(0, start) + imgTag + text.substring(end);
        setContent(newText);
        
        // 업로드 후 썸네일 주소가 비어있다면 해당 주소를 썸네일로 자동 세팅
        if (!thumbnailUrl) {
          setThumbnailUrl(url);
        }
      } else {
        setContent((prev) => prev + imgTag);
        if (!thumbnailUrl) setThumbnailUrl(url);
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
    if (!title.trim() || !content.trim()) {
      alert('제목과 내용을 모두 입력해 주세요.');
      return;
    }

    setSaving(true);
    try {
      const now = new Date();
      if (isEdit) {
        await updateDoc(doc(db, 'notices', id), {
          title: title.trim(),
          content: content.trim(),
          thumbnail_url: thumbnailUrl.trim() || null,
          is_pinned: isPinned,
          updated_at: now,
        });
      } else {
        const newId = crypto.randomUUID();
        await setDoc(doc(db, 'notices', newId), {
          notice_id: newId,
          title: title.trim(),
          content: content.trim(),
          thumbnail_url: thumbnailUrl.trim() || null,
          is_pinned: isPinned,
          created_at: now,
          updated_at: now,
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
                제목
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="공지사항 제목을 입력하세요"
                className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500"
              />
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

          <div>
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

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">
                본문 내용 (HTML 지원)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  id="image-upload-input"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <label
                  htmlFor="image-upload-input"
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
                  id="notice-content-textarea"
                  ref={contentTextareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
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
                  dangerouslySetInnerHTML={{ __html: content || '<p className="text-gray-400">내용을 입력하면 여기에 프리뷰가 표시됩니다.</p>' }}
                />
              </div>
            </div>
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
