import { useCallback, useEffect, useRef, useState } from 'react';
import type { GrammarNote } from './notes';
import {
  buildPayload,
  mergeWithRemote,
  reviveSettings,
  signature,
  validateDraft,
  type SyncDraft,
  type SyncSettings,
} from './sync';
import { fetchRemote, pushRemote, SyncError } from './syncClient';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'ok' | 'error';

const STORAGE_KEY = 'grammarshcool:sync';

/** 変更のたびに押しに行かないための間引き。書いている最中は一文字ごとに変わる。 */
const PUSH_DEBOUNCE_MS = 4000;

export interface SyncApi {
  settings: SyncSettings | null;
  status: SyncStatus;
  message: string | null;
  lastSyncedAt: number | null;
  /** 置き場を設定する。受け付けられなければ理由を返す。 */
  configure: (draft: SyncDraft) => string | null;
  disable: () => void;
  syncNow: () => void;
}

interface Input {
  notes: GrammarNote[];
  /** 手元の読み込みが終わっているか。終わる前に押すと空で上書きしかねない。 */
  ready: boolean;
  apply: (notes: GrammarNote[]) => Promise<number>;
}

function read(): SyncSettings | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? reviveSettings(JSON.parse(stored)) : null;
  } catch {
    return null;
  }
}

/**
 * 置き場と突き合わせて、端末をまたいで同じ状態にする。
 *
 * 流れは 引く → 混ぜる → 必要なら書き戻す / 押す。
 */
export function useSync({ notes, ready, apply }: Input): SyncApi {
  const [settings, setSettings] = useState<SyncSettings | null>(read);
  const [status, setStatus] = useState<SyncStatus>(() => (read() ? 'idle' : 'off'));
  const [message, setMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // 走っている間に二重で走らせない。
  const running = useRef(false);
  // 最後に合わせ終えた時点の指紋。これと変わらない限り押しに行かない。
  const syncedSignature = useRef<string | null>(null);
  const latest = useRef({ notes, settings, apply });
  latest.current = { notes, settings, apply };

  const run = useCallback(async () => {
    const { settings: config, notes: local } = latest.current;
    if (!config || running.current) return;

    running.current = true;
    setStatus('syncing');
    setMessage(null);

    try {
      let remote = await fetchRemote(config);
      let merged = mergeWithRemote(local, remote.payload);

      if (merged.shouldApply) await latest.current.apply(merged.notes);

      if (merged.shouldPush) {
        let result = await pushRemote(config, buildPayload(merged.notes), remote.rev);

        // 別の端末が先に書いていた。返ってきた中身と混ぜ直して、もう一度だけ出す。
        if (!result.ok) {
          remote = result.remote;
          merged = mergeWithRemote(merged.notes, remote.payload);

          if (merged.shouldApply) await latest.current.apply(merged.notes);

          result = await pushRemote(config, buildPayload(merged.notes), remote.rev);
          if (!result.ok) {
            throw new SyncError('他の端末と書き込みがぶつかりました。少し後にもう一度試します。');
          }
        }
      }

      syncedSignature.current = signature(merged.notes);
      setLastSyncedAt(Date.now());
      setStatus('ok');
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof SyncError ? error.message : '同期できませんでした。');
    } finally {
      running.current = false;
    }
  }, []);

  const syncNow = useCallback(() => {
    void run();
  }, [run]);

  // 開いたとき、そして画面に戻ってきたとき。別の端末で書いた分を拾う。
  useEffect(() => {
    if (!settings || !ready) return;

    void run();

    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [settings, ready, run]);

  // 手元が変わったら押しに行く。間引かないと、打つたびに通信してしまう。
  useEffect(() => {
    if (!settings || !ready) return;

    if (signature(notes) === syncedSignature.current) return;

    const timer = window.setTimeout(() => void run(), PUSH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [notes, settings, ready, run]);

  const configure = useCallback((draft: SyncDraft): string | null => {
    const checked = validateDraft(draft);
    if (!checked.ok) return checked.error;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checked.settings));
    } catch {
      return 'この端末では設定を保存できませんでした。';
    }

    syncedSignature.current = null;
    setSettings(checked.settings);
    setStatus('idle');
    setMessage(null);
    return null;
  }, []);

  const disable = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 消せなくても、この画面では使わない状態にする。
    }
    syncedSignature.current = null;
    setSettings(null);
    setStatus('off');
    setMessage(null);
    setLastSyncedAt(null);
  }, []);

  return { settings, status, message, lastSyncedAt, configure, disable, syncNow };
}
