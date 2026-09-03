export type User = {
  id: string;
  name: string;
  created_at: string;
};

export type AccountType = 'credit' | 'debit' | 'cash';

export type Account = {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  bank_name?: string | null;
  theme_key?: string | null;
  card_type?: string | null;
  network?: string | null;
  sort_order: number;
  is_default?: boolean;
  created_at: string;
};

export type Category = {
  id: string;
  name: string;
  created_at: string;
};

export type Transaction = {
  id: string;
  date: string;
  category_id: string;
  item: string;
  paid_by: string;
  account_id: string;
  total_amount: number;
  owed_amount: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CategoryBudget = {
  id: string;
  category_id: string;
  budget_amount: number;
  created_at: string;
};

export type IncomeRecord = {
  id: string;
  user_id: string;
  pay_date: string;
  amount: number;
  source: string | null;
  notes: string | null;
  created_at: string;
};

export type MerchantSuggestion = {
  item: string;
  category_id?: string;
  count: number;
};

