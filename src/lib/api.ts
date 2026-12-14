import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ActivityEntry, Entity, OperatorState, PublicState } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && key);

export const supabase: SupabaseClient | null = configured
  ? createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

/**
 * An error the interface can explain. `code` is a key the server sends
 * (for example "not_authorized" or "required:name"), or "offline".
 */
export class AppError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

function looksOffline(message: string) {
  return /fetch|network|load failed|timed? ?out/i.test(message);
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new AppError('not_configured');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AppError('offline');
  let res;
  try {
    res = await supabase.rpc(fn, args);
  } catch (e) {
    throw new AppError(looksOffline(String(e)) ? 'offline' : 'unknown');
  }
  if (res.error) {
    const msg = res.error.message || '';
    if (looksOffline(msg) || (res.status === 0)) throw new AppError('offline');
    throw new AppError(msg.split('\n')[0]);
  }
  return res.data as T;
}

export const api = {
  publicState: () => rpc<PublicState>('get_public_state'),
  operatorState: (token: string) => rpc<OperatorState>('get_operator_state', { p_token: token }),
  unlock: (phone: string, pin: string) =>
    rpc<{ token?: string; operator?: { id: string; name: string; role: string }; error?: string; left?: number; until?: string }>(
      'op_unlock', { p_phone: phone, p_pin: pin }),
  lock: (token: string) => rpc<void>('op_lock', { p_token: token }),
  save: <T = Record<string, unknown>>(token: string, entity: Entity, data: Record<string, unknown>) =>
    rpc<T>('op_save', { p_token: token, p_entity: entity, p_data: data }),
  remove: (token: string, entity: Entity, id: string) =>
    rpc<void>('op_delete', { p_token: token, p_entity: entity, p_id: id }),
  restore: (token: string, table: string, id: string) =>
    rpc<void>('op_restore', { p_token: token, p_table: table, p_id: id }),
  activity: (token: string, before?: number) =>
    rpc<ActivityEntry[]>('op_activity', { p_token: token, p_before: before ?? null, p_limit: 60 }),
  renamePhase: (token: string, from: string, to: string) =>
    rpc<number>('op_rename_phase', { p_token: token, p_from: from, p_to: to }),
  saveSettings: (token: string, data: Record<string, unknown>) =>
    rpc<void>('op_save_settings', { p_token: token, p_data: data }),
  markReminded: (token: string, id: string) => rpc<void>('op_mark_reminded', { p_token: token, p_id: id }),
  moveExpenses: (token: string, from: string, to: string) =>
    rpc<number>('op_move_expenses', { p_token: token, p_from: from, p_to: to }),
  setMonogram: (token: string, image: string) => rpc<void>('op_set_monogram', { p_token: token, p_image: image }),
  monogram: () => rpc<string | null>('get_monogram'),
  saveOperator: (token: string, data: Record<string, unknown>) =>
    rpc<Record<string, unknown>>('op_save_operator', { p_token: token, p_data: data }),
};
