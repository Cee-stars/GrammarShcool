import { useState } from 'react';
import { generateKey } from '../lib/sync';
import type { SyncApi } from '../lib/useSync';

const STATUS_LABELS: Record<SyncApi['status'], string> = {
  off: '使っていません',
  idle: '待機中',
  syncing: '同期中…',
  ok: '同期しました',
  error: '同期できませんでした',
};

function formatTime(time: number): string {
  return new Date(time).toLocaleString(undefined, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SyncPanel({
  settings,
  status,
  message,
  lastSyncedAt,
  configure,
  disable,
  syncNow,
}: SyncApi) {
  const [open, setOpen] = useState(false);
  const [endpoint, setEndpoint] = useState('');
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="sync">
      <div className="sync-head">
        <h2>
          端末間の同期
          <span className={`sync-badge sync-${status}`}>{STATUS_LABELS[status]}</span>
        </h2>
        {settings && (
          <button type="button" className="ghost" onClick={syncNow} disabled={status === 'syncing'}>
            今すぐ同期
          </button>
        )}
      </div>

      {settings ? (
        <>
          <p className="hint">
            文法メモが端末をまたいで揃います。開いたとき、画面に戻ってきたとき、
            書き換えたあとに走ります。
            {lastSyncedAt && ` 最後に合わせたのは ${formatTime(lastSyncedAt)}。`}
          </p>
          <p className="hint">置き場: {settings.endpoint}</p>
          {message && <p className="hint warn">{message}</p>}
          <div className="row">
            <button type="button" className="ghost danger" onClick={disable}>
              同期をやめる
            </button>
          </div>
        </>
      ) : !open ? (
        <>
          <p className="hint">
            iPhone と PC など、複数の端末で同じメモを見たいときに設定します。
            置き場は自分の Cloudflare に置くので、中身は他人の手に渡りません。
          </p>
          <div className="row">
            <button type="button" className="ghost" onClick={() => setOpen(true)}>
              設定する
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="sync-endpoint">置き場の URL</label>
            <p className="hint">
              <code>https://grammarshcool-sync.〜.workers.dev</code> の形。
              置き方は worker/README.md に書いてあります。
            </p>
            <input
              id="sync-endpoint"
              type="text"
              value={endpoint}
              onChange={(event) => setEndpoint(event.target.value)}
              placeholder="https://grammarshcool-sync.example.workers.dev"
            />
          </div>

          <div className="field">
            <label htmlFor="sync-key">同期キー</label>
            <p className="hint">
              この鍵を知っていることが、そのまま読み書きの権利になります。
              1 台目で作り、2 台目には<strong>同じものを貼ってください</strong>。
            </p>
            <input
              id="sync-key"
              type="text"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              placeholder="26 文字の鍵"
            />
            <div className="row">
              <button type="button" className="ghost" onClick={() => setKey(generateKey())}>
                鍵を作る
              </button>
            </div>
          </div>

          {error && <p className="hint warn">{error}</p>}

          <div className="row">
            <button
              type="button"
              className="primary"
              onClick={() => setError(configure({ endpoint, key }))}
            >
              同期を始める
            </button>
            <button type="button" className="ghost" onClick={() => setOpen(false)}>
              やめる
            </button>
          </div>
        </>
      )}
    </section>
  );
}
