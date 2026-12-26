// Shapes and labels of the Teamkasse, shared by the widget, its rows and the booking form.
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { type Receipt } from './Receipts';
import type { Account } from '../../helper/money';

export type Direction = 'IN' | 'OUT' | 'TRANSFER';
export type Category = 'MEMBER_FEE' | 'DONATION' | 'INVESTMENT' | 'EXPENSE' | 'REFUND' | 'OTHER' | 'TRANSFER';

/** One booking of GET /treasury. */
export interface TreasuryEntry {
  id: number;
  direction: Direction;
  /** For a transfer, the account the money left. */
  account: Account;
  /** Transfers only: the account the money went to. */
  toAccount: Account | null;
  amount: number;
  /** ISO date (yyyy-MM-dd) the money moved. */
  date: string;
  category: Category;
  description: string;
  /** Member fees only: the year the fee is for. */
  feeYear: number | null;
  /** Saving this booking marked the member's yearly fee as paid. */
  feeMarked: boolean;
  partyUserId: number | null;
  /** Payer (IN) or recipient (OUT); null for transfers. */
  partyName: string | null;
  /** Spending paid straight to the shop or seller in partyName, not to a person. */
  directPayment: boolean;
  recordedById: number | null;
  recordedByName: string;
  createdAt: number;
  /** When and by whom it was last edited; null when it never was. */
  updatedAt: number | null;
  updatedByName: string | null;
  /** Receipts (Belege), oldest first. */
  receipts: Receipt[];
}

export interface Ledger {
  /** Sum over both accounts. */
  balance: number;
  accounts: { account: Account; balance: number }[];
  canEdit: boolean;
  entries: TreasuryEntry[];
}

export const ACCOUNTS: Account[] = ['BANK', 'PAYPAL'];
export const otherAccount = (a: Account): Account => (a === 'BANK' ? 'PAYPAL' : 'BANK');

export const CATEGORY_LABELS: Record<Category, string> = {
  MEMBER_FEE: 'Mitgliedsbeitrag',
  DONATION: 'Spende',
  INVESTMENT: 'Anschaffung',
  EXPENSE: 'Ausgabe',
  REFUND: 'Erstattung',
  OTHER: 'Sonstiges',
  TRANSFER: 'Umbuchung',
};

export const CATEGORIES_BY_DIRECTION: Record<Direction, Category[]> = {
  IN: ['MEMBER_FEE', 'DONATION', 'REFUND', 'OTHER'],
  OUT: ['INVESTMENT', 'EXPENSE', 'REFUND', 'OTHER'],
  TRANSFER: ['TRANSFER'],
};
export const DEFAULT_CATEGORY: Record<Direction, Category> = { IN: 'MEMBER_FEE', OUT: 'INVESTMENT', TRANSFER: 'TRANSFER' };

export const DIRECTION_STYLE: Record<Direction, { label: string; color: string; bg: string; sign: string; Icon: typeof ArrowDownwardIcon }> = {
  IN: { label: 'Einnahme', color: 'secondary.main', bg: 'rgba(139, 195, 74, 0.15)', sign: '+', Icon: ArrowDownwardIcon },
  OUT: { label: 'Ausgabe', color: 'error.main', bg: 'rgba(244, 67, 54, 0.15)', sign: '−', Icon: ArrowUpwardIcon },
  TRANSFER: { label: 'Umbuchung', color: 'text.secondary', bg: 'rgba(255, 255, 255, 0.08)', sign: '', Icon: SwapHorizIcon },
};
