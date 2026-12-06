import { byRecent, isGrammarNote, mergeNotes, type GrammarNote } from './notes';

/** 置き場に預ける中身。書き出しファイルと同じものに、同期用の目印を足しただけ。 */
export interface SyncPayload {
  app: 'grammarshcool';
  version: number;
  /** 最後に書き込んだ時刻。表示用で、突き合わせには使わない。 */
  updatedAt: number;
  notes: GrammarNote[];
}

export const SYNC_VERSION = 1;

/** 自前の置き場（Cloudflare Workers）。鍵を知っている人だけが読み書きできる。 */
export interface SyncSettings {
  endpoint: string;
  key: string;
}

/** 画面から入ってきたままの、まだ確かめていない設定。 */
export interface SyncDraft {
  endpoint: string;
  key: string;
}

export type Validated = { ok: true; settings: SyncSettings } | { ok: false; error: string };

/** 鍵の最短。これより短いものは打ち間違いか、入れ忘れ。 */
const MIN_SECRET = 20;

/** 置き場の URL を整える。受け付けられない形なら null。 */
export function normalizeEndpoint(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }

  // 鍵を平文で載せるので、暗号化されていない経路は受け付けない。
  if (url.protocol !== 'https:') return null;

  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/** 画面の入力を確かめて、置き場の設定に変える。通らなければ理由を返す。 */
export function validateDraft(draft: SyncDraft): Validated {
  const endpoint = normalizeEndpoint(draft.endpoint);
  if (!endpoint) {
    return { ok: false, error: '置き場の URL が読み取れません（https で始まる必要があります）。' };
  }

  const key = draft.key.trim();
  if (key.length < MIN_SECRET) return { ok: false, error: '同期キーが短すぎます。' };

  return { ok: true, settings: { endpoint, key } };
}

/** 保存してあった設定を読み直す。形が変わっていれば捨てる。 */
export function reviveSettings(value: unknown): SyncSettings | null {
  if (!value || typeof value !== 'object') return null;
  const stored = value as Record<string, unknown>;

  const checked = validateDraft({
    endpoint: typeof stored.endpoint === 'string' ? stored.endpoint : '',
    key: typeof stored.key === 'string' ? stored.key : '',
  });
  return checked.ok ? checked.settings : null;
}

/** 鍵の長さ。短いと総当たりで他人の棚に当たりうる。 */
export const KEY_LENGTH = 26;

// 紛らわしい字（0/O、1/I/L）を外した英数字。口頭やメモで写しても壊れない。
const KEY_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

/** 鍵を作る。推測できないことだけが安全性の根拠なので、乱数の質を落とさない。 */
export function generateKey(): string {
  const bytes = new Uint8Array(KEY_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => KEY_ALPHABET[byte % KEY_ALPHABET.length]).join('');
}

export function isSyncPayload(value: unknown): value is SyncPayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as Partial<SyncPayload>;
  return Array.isArray(payload.notes) && payload.notes.every(isGrammarNote);
}

export function buildPayload(notes: GrammarNote[], now = Date.now()): SyncPayload {
  return { app: 'grammarshcool', version: SYNC_VERSION, updatedAt: now, notes };
}

/**
 * 中身の指紋。押す必要があるかを決めるのに使う。
 *
 * 件数だけでは、同じ数のまま中身が変わった場合を取りこぼす。
 * 更新時刻と、出会った文の数まで含めれば、実用上の変化は拾える。
 */
export function signature(notes: GrammarNote[]): string {
  return [...notes]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((note) => `${note.id}:${note.updatedAt}:${note.met.length}`)
    .join(',');
}

export interface MergeResult {
  notes: GrammarNote[];
  /** 手元に、置き場がまだ知らない変更があるか。あれば押す。 */
  shouldPush: boolean;
  /** 置き場に、手元がまだ知らない変更があったか。あれば書き戻す。 */
  shouldApply: boolean;
}

/**
 * 手元と置き場を突き合わせる。
 *
 * 一人が複数の端末で使う前提なので、項目ごとに新しい方を残せばよい。
 * 判断は `mergeNotes`（本文は更新が新しい方、出会った文は両方残す）を流用する。
 * 取り込みで既に使っているものと同じ規則にして、挙動を二つに分けない。
 */
export function mergeWithRemote(local: GrammarNote[], remote: SyncPayload | null): MergeResult {
  if (!remote) {
    return {
      notes: local,
      // 置き場が空なら、手元に何かある場合だけ押す。
      shouldPush: local.length > 0,
      shouldApply: false,
    };
  }

  const notes = mergeNotes(local, remote.notes);
  const merged = signature(notes);

  return {
    notes: byRecent(notes),
    shouldPush: merged !== signature(remote.notes),
    shouldApply: merged !== signature(local),
  };
}
