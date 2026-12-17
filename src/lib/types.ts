export type Side = 'groom' | 'bride' | 'both';
export type Method = 'mpesa' | 'tigopesa' | 'airtel' | 'halopesa' | 'cash' | 'bank' | 'other';
export type Rsvp = 'pending' | 'confirmed' | 'declined';
export type Role = 'admin' | 'operator';
export type Currency = 'TZS' | 'USD';
export const CURRENCIES: Currency[] = ['TZS', 'USD'];

export const METHODS: Method[] = ['mpesa', 'tigopesa', 'airtel', 'halopesa', 'cash', 'bank', 'other'];
export const SIDES: Side[] = ['groom', 'bride', 'both'];

export interface Settings {
  family_title: string;
  couple_names: string;
  wedding_date: string | null;
  deadline_date: string | null;
  venue: string;
  /** Offer the bride's side on the contributor form. Missing in data cached before it existed. */
  bride_side?: boolean;
  /** Label put on every amount. Amounts are never converted. Missing in old cached data. */
  currency?: Currency;
  /** Warn about spending on a line with nothing planned. Missing in old cached data (on). */
  warn_unbudgeted?: boolean;
  /** Goes up when the custom monogram changes; 0 means the E and L seal. */
  monogram_v?: number;
}

export interface Totals {
  pledged: number;
  received: number;
  outstanding: number;
  contributors: number;
  paid_full: number;
  partly: number;
  not_paid: number;
  no_pledge: number;
}

export interface Category {
  id: string;
  name: string;
  planned: number;
  spent: number;
  sort: number;
  /** Planned as this share (%) of the lines without a rule. planned is already worked out. */
  rule_pct?: number | null;
}

export interface Task {
  id: string;
  label: string;
  phase: string;
  done: boolean;
  sort: number;
  /** Optional due date (YYYY-MM-DD). Missing in data cached before it existed. */
  due_date?: string | null;
  /** When it was ticked, for the completed list. */
  done_at?: string | null;
  /** The budget line this task pays for. */
  category_id?: string | null;
  /** A short note, shown under its budget line on the Budget page. */
  note?: string;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  starts_at: string | null;
  place: string;
  pinned: boolean;
  created_at: string;
  /** Marked done: it leaves Up Next for the folded Done list. Missing in old cached data. */
  done?: boolean;
  done_at?: string | null;
}

export interface GuestCounts {
  total: number;
  confirmed: number;
  pending: number;
  declined: number;
  /** People, with each invitation's party size added up. Missing in old cached data. */
  people?: number;
  people_confirmed?: number;
  people_pending?: number;
  people_declined?: number;
  cards_sent?: number;
}

/** What anyone with the link sees. */
export interface PublicState {
  settings: Settings;
  totals: Totals;
  categories: Category[];
  tasks: Task[];
  guest_counts: GuestCounts;
  notices: Notice[];
  revision: number;
}

export interface Contributor {
  id: string;
  name: string;
  phone: string;
  side: Side;
  group_name: string;
  pledged: number;
  note: string;
  created_at: string;
  /** When a WhatsApp reminder was last opened for them. */
  last_reminded_at?: string | null;
  /** Who follows the pledge up for collection (for example Emma or Suzy). */
  follow_up?: string[];
}

export interface Payment {
  id: string;
  contributor_id: string;
  amount: number;
  paid_on: string;
  method: Method;
  reference: string;
  note: string;
  recorded_by: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  category_id: string;
  vendor: string;
  amount: number;
  spent_on: string;
  method: Method;
  note: string;
  recorded_by: string | null;
  created_at: string;
}

export interface Guest {
  id: string;
  name: string;
  side: Side;
  status: Rsvp;
  phone?: string;
  group_name?: string;
  /** Everyone on one card. */
  party_size?: number;
  card_sent?: boolean;
}

export interface OperatorInfo {
  id: string;
  name: string;
  /** Only present for admins. */
  phone?: string;
  role?: Role;
  active?: boolean;
  locked?: boolean;
}

export interface Me {
  id: string;
  name: string;
  role: Role;
  phone: string;
}

/** What an unlocked operator sees. */
export interface OperatorState extends PublicState {
  me: Me;
  /** The pledge reminder message; empty means the built-in one. */
  reminder_template?: string;
  contributors: Contributor[];
  payments: Payment[];
  expenses: Expense[];
  guests: Guest[];
  operators: OperatorInfo[];
}

export type Entity = 'contributor' | 'payment' | 'category' | 'expense' | 'notice' | 'task' | 'guest';

export interface ActivityEntry {
  id: number;
  at: string;
  operator_name: string | null;
  action: 'create' | 'update' | 'delete' | 'restore' | 'pin_reset' | 'purge';
  entity: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}
