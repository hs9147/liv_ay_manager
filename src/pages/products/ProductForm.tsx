import { useState, useRef } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../../firebase';
import type { ShopItem, ShopItemCategory } from '../../types';

interface Props {
  category: ShopItemCategory;
  item?: ShopItem;
  onSave: (data: Omit<ShopItem, 'item_id'>) => Promise<void>;
  onClose: () => void;
}

export default function ProductForm({ category, item, onSave, onClose }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [gemCost, setGemCost] = useState(item?.gem_cost ?? 1);
  const [previewUrl, setPreviewUrl] = useState(item?.preview_url ?? '');
  const [catalogItems, setCatalogItems] = useState<string[]>(item?.catalog_items ?? []);
  const [catalogInput, setCatalogInput] = useState('');
  const [isAvailable, setIsAvailable] = useState(item?.is_available ?? true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const storageRef = ref(
        storage,
        `shop_previews/${category}/${Date.now()}_${file.name}`
      );
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setPreviewUrl(url);
    } catch (err) {
      console.error(err);
      setError('파일 업로드에 실패했습니다.');
    } finally {
      setUploading(false);
    }
  };

  const addCatalogItem = () => {
    const val = catalogInput.trim();
    if (val && !catalogItems.includes(val)) {
      setCatalogItems((prev) => [...prev, val]);
    }
    setCatalogInput('');
  };

  const removeCatalogItem = (id: string) => {
    setCatalogItems((prev) => prev.filter((c) => c !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave({
        name,
        description,
        category,
        gem_cost: gemCost,
        preview_url: previewUrl || undefined,
        catalog_items: catalogItems,
        is_available: isAvailable,
      });
    } catch {
      setError('저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-800">
            {item ? '상품 수정' : '상품 등록'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">상품명 *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">설명 *</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">보석 가격 *</label>
            <input
              type="number"
              min={1}
              value={gemCost}
              onChange={(e) => setGemCost(Number(e.target.value))}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">미리보기 파일</label>
            <div className="flex gap-2">
              <input
                value={previewUrl}
                onChange={(e) => setPreviewUrl(e.target.value)}
                placeholder="URL 직접 입력 또는 파일 업로드"
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="px-3 py-2 text-sm bg-gray-50 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50 whitespace-nowrap"
              >
                {uploading ? '업로드 중...' : '파일 선택'}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*,video/*,image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
            {previewUrl && (
              <p className="text-xs text-gray-400 mt-1 truncate">{previewUrl}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              카탈로그 아이템 ID
            </label>
            <div className="flex gap-2 mb-2">
              <input
                value={catalogInput}
                onChange={(e) => setCatalogInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCatalogItem();
                  }
                }}
                placeholder="ID 입력 후 Enter 또는 추가 버튼"
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                type="button"
                onClick={addCatalogItem}
                className="px-3 py-2 text-sm bg-gray-50 border border-gray-300 rounded-lg hover:bg-gray-100"
              >
                추가
              </button>
            </div>
            {catalogItems.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {catalogItems.map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 text-xs px-2 py-1 rounded-full"
                  >
                    {id}
                    <button
                      type="button"
                      onClick={() => removeCatalogItem(id)}
                      className="text-indigo-300 hover:text-indigo-600 leading-none ml-0.5"
                    >
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-6 bg-gray-200 rounded-full peer peer-focus:ring-2 peer-focus:ring-indigo-300 peer-checked:bg-indigo-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4"></div>
            </label>
            <span className="text-sm text-gray-700">판매 중</span>
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="flex-1 px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {saving ? '저장 중...' : '저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
