import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { db } from '../../firebase';
import type { ShopItem, ShopItemCategory } from '../../types';
import { CATEGORY_LABELS } from '../../types';
import ProductForm from './ProductForm';

export default function ProductList() {
  const { category } = useParams<{ category: string }>();
  const cat = (category ?? 'ui_set') as ShopItemCategory;

  const [items, setItems] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<ShopItem | undefined>();

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = query(
        collection(db, 'shopItems'),
        where('category', '==', cat)
      );
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(
        (d) => ({ ...d.data(), item_id: d.id } as ShopItem)
      );
      setItems(data);
    } catch (err) {
      console.error(err);
      setError(
        '데이터를 불러오는 데 실패했습니다. Firestore 권한(admin custom claim)을 확인하세요.'
      );
    } finally {
      setLoading(false);
    }
  }, [cat]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleSave = async (data: Omit<ShopItem, 'item_id'>) => {
    if (editItem) {
      await updateDoc(doc(db, 'shopItems', editItem.item_id), { ...data });
    } else {
      await addDoc(collection(db, 'shopItems'), { ...data });
    }
    setShowForm(false);
    setEditItem(undefined);
    await fetchItems();
  };

  const handleDelete = async (item: ShopItem) => {
    if (!window.confirm(`"${item.name}"을 삭제하시겠습니까?`)) return;
    try {
      await deleteDoc(doc(db, 'shopItems', item.item_id));
      await fetchItems();
    } catch {
      alert('삭제에 실패했습니다.');
    }
  };

  const openCreate = () => {
    setEditItem(undefined);
    setShowForm(true);
  };

  const openEdit = (item: ShopItem) => {
    setEditItem(item);
    setShowForm(true);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-800">{CATEGORY_LABELS[cat]}</h2>
        <button
          onClick={openCreate}
          className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 transition-colors"
        >
          + 상품 등록
        </button>
      </div>

      {loading && <p className="text-gray-400 text-sm">로딩 중...</p>}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="text-center py-16 text-gray-400 text-sm">
          등록된 상품이 없습니다.
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-400 text-xs uppercase tracking-wide">
                <th className="px-4 py-3 text-left font-medium">상품명</th>
                <th className="px-4 py-3 text-left font-medium">설명</th>
                <th className="px-4 py-3 text-right font-medium">보석 가격</th>
                <th className="px-4 py-3 text-center font-medium">판매 상태</th>
                <th className="px-4 py-3 text-center font-medium">카탈로그</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item) => (
                <tr key={item.item_id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-800">{item.name}</div>
                    {item.preview_url && (
                      <a
                        href={item.preview_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-indigo-500 hover:underline"
                      >
                        미리보기
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500 max-w-xs">
                    <div className="truncate">{item.description}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-amber-600">
                    💎 {item.gem_cost}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        item.is_available
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {item.is_available ? '판매 중' : '판매 중지'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center text-gray-400 text-xs">
                    {item.catalog_items.length}개
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openEdit(item)}
                      className="text-indigo-500 hover:text-indigo-700 text-xs mr-3 transition-colors"
                    >
                      수정
                    </button>
                    <button
                      onClick={() => handleDelete(item)}
                      className="text-red-400 hover:text-red-600 text-xs transition-colors"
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

      {showForm && (
        <ProductForm
          category={cat}
          item={editItem}
          onSave={handleSave}
          onClose={() => {
            setShowForm(false);
            setEditItem(undefined);
          }}
        />
      )}
    </div>
  );
}
