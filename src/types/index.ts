export type ShopItemCategory =
  | 'ui_set'
  | 'sfx_set'
  | 'bgm_set'
  | 'character_bgm_set'
  | 'voice_concept';

export const CATEGORY_LABELS: Record<ShopItemCategory, string> = {
  ui_set: 'UI 세트',
  sfx_set: '효과음 세트',
  bgm_set: '배경음악 세트',
  character_bgm_set: '캐릭터 배경음악 세트',
  voice_concept: '음성 컨셉',
};

export interface ShopItem {
  item_id: string;
  name: string;
  description: string;
  category: ShopItemCategory;
  gem_cost: number;
  preview_url?: string;
  catalog_items: string[];
  is_available: boolean;
}

export type TransactionType =
  | 'daily_coin'
  | 'ad_watch'
  | 'phone_verify'
  | 'first_content'
  | 'viral_content'
  | 'creator_revenue'
  | 'purchase_gem'
  | 'gem_to_coin'
  | 'pro_monthly_gem'
  | 'cash_purchase_gem'
  | 'cash_purchase_coin'
  | 'image_gen'
  | 'text'
  | 'hint'
  | 'custom_text'
  | 'image_gen_refund'
  | 'custom_text_refund'
  | 'hint_refund'
  | 'scene_image_gen'
  | 'scene_image_gen_refund'
  | 'scene_video_gen'
  | 'scene_video_gen_refund'
  | 'cover_gen'
  | 'cover_gen_refund'
  | 'item_purchase';

export interface FirestoreTimestamp {
  toDate: () => Date;
}

export interface Transaction {
  tx_id: string;
  uid: string;
  type: TransactionType;
  currency: 'coin' | 'gem';
  amount: number;
  balance_after: number;
  content_id?: string;
  consumer_uid?: string;
  created_at: FirestoreTimestamp | Date;
  note?: string;
}

export type SettlementStatus = 'pending' | 'confirmed' | 'paid' | 'rejected';

export interface CashoutRecord {
  cashout_id: string;
  uid: string;
  cash_amount?: number; // 현금화 신청 (1캐시=1원)
  coin_amount?: number; // 구버전/캐시상점(cash_purchase) 문서 호환
  krw_amount: number;
  withholding_tax: number;
  net_amount: number;
  status: SettlementStatus;
  bank_code: string;
  account_number: string;
  created_at: FirestoreTimestamp | Date;
  paid_at?: FirestoreTimestamp | Date;
}

// ── 프로 크리에이터 현황 ─────────────────────────────────────────────────────

export type CreatorGrade = 'player' | 'creator' | 'pro_creator';

export type SubscriptionPlan = 'free' | 'pro';

export interface ProCreator {
  uid: string;
  nickname?: string;
  email?: string;
  subscription_plan: SubscriptionPlan;
  coin: number;
  gem: number;
  promoted_at?: FirestoreTimestamp | Date; // creator_grade.updated_at
  created_at?: FirestoreTimestamp | Date;
}

// ── 문의 / 신고 ──────────────────────────────────────────────────────────────

export type SupportType = 'inquiry' | 'report';

export type SupportCategory =
  | 'payment'
  | 'bug'
  | 'account'
  | 'content'
  | 'adult'
  | 'hate'
  | 'spam'
  | 'copyright'
  | 'privacy'
  | 'other';

export type SupportStatus = 'open' | string;

export interface SupportInquiry {
  inquiry_id: string;
  uid: string;
  email?: string;
  type: SupportType;
  category: SupportCategory;
  content: string;
  status: SupportStatus;
  created_at: FirestoreTimestamp | Date;
}

// ── 트래픽 모니터링 ──────────────────────────────────────────────────────────

export type AiRequestType =
  | 'game_next'
  | 'image_gen'
  | 'content_eval'
  | 'content_extract'
  | 'chat';

export interface ServerBudget {
  date: string;
  total_cost_krw: number;
  is_blocked: boolean;
}

export interface AiLog {
  log_id: string;
  uid: string;
  request_type: AiRequestType;
  cost_krw: number;
  content_id?: string;
  success: boolean;
  created_at: FirestoreTimestamp | Date;
}

export interface DailyUsage {
  uid: string;
  date: string;
  game_next_count: number;
  image_gen_count: number;
  content_eval_count: number;
  content_extract_count: number;
  chat_count: number;
}

// ── 회원 조회 및 일괄 지급 ───────────────────────────────────────────────────

export interface MemberUser {
  uid: string;
  nickname?: string;
  email?: string;
  coin: number;
  gem: number;
  creator_grade: string;
  subscription_plan: SubscriptionPlan;
  created_at?: FirestoreTimestamp | Date;
}

export interface GemMarketInfo {
  market_price: number;
  total_gem_supply: number;
  updated_at?: string;
}

export interface BulkGrantRequest {
  uids: string[];
  asset_type: 'gem' | 'coin';
  amount_per_user: number;
  reason: string;
  new_gem_price?: number;
}

export interface BulkGrantResult {
  success: boolean;
  granted_user_count: number;
  asset_type: 'gem' | 'coin';
  amount_per_user: number;
  total_granted: number;
  previous_gem_price?: number;
  updated_gem_price?: number;
  errors?: Array<{ uid: string; error: string }>;
}

