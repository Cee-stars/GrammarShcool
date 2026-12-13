import { useMemo, useRef, useState } from 'react';
import { backupName, buildBackup, download, parseBackup } from '../lib/backup';
import { toMarkdown } from '../lib/markdown';
import { byRecent, byStuck, isUnfinished, search, type GrammarNote } from '../lib/notes';
import type { NotesApi } from '../lib/useNotes';
import type { SyncApi } from '../lib/useSync';
import { SyncPanel } from './SyncPanel';

const ORDERS = {
  recent: { label: '新しい順', pick: (notes: GrammarNote[]) => byRecent(notes) },
  stuck: { label: 'ぶつかった順', pick: (notes: GrammarNote[]) => byStuck(notes) },
  unfinished: {
    label: '書きかけ',
    pick: (notes: GrammarNote[]) => byRecent(notes.filter(isUnfinished)),
  },
} as const;

type Order = keyof typeof ORDERS;

interface Props extends Pick<NotesApi, 'notes' | 'status' | 'persisted' | 'importNotes'> {
  onOpen: (id: string) => void;
  onNew: () => void;
  sync: SyncApi;
}

export function NoteList({ notes, status, persisted, importNotes, onOpen, onNew, sync }: Props) {
  const [order, setOrder] = useState<Order>('recent');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => ORDERS[order].pick(search(notes, query)), [notes, order, query]);

  const save = (extension: string, text: string, type: string) => {
    download(backupName(extension), text, type);
  };

  const load = async (picked: File) => {
    try {
      const count = await importNotes(parseBackup(await picked.text()));
      setMessage(count > 0 ? `取り込みました。全 ${count} 項目。` : '取り込めませんでした。');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '取り込めませんでした。');
    }
    // 同じファイルをもう一度選べるようにする。
    if (file.current) file.current.value = '';
  };

  return (
    <>
      <div className="hero">
        <h1>文法メモ</h1>
        <p>学んだ文法を、出会った文ごと残しておく。</p>
      </div>

      {status === 'blocked' && (
        <p className="hint warn">
          他の画面でこのアプリが開いたままなので、保存を読み込めません。書いたものは無事です。
          ほかのタブ（またはホーム画面のアプリ）を閉じてから、開き直してください。
        </p>
      )}

      {status === 'unavailable' && (
        <p className="hint warn">
          このブラウザでは保存が使えません（プライベートモードなど）。
          書いたものは閉じると消えます。
        </p>
      )}

      {notes.length === 0 ? (
        <div className="empty">
          <p>まだ 1 件もありません。</p>
          <p className="hint">
            詰まった文に出会ったときが書くときです。文を貼って、なぜそうなるかを自分の言葉で 1
            行書けば、それが最初の項目になります。
          </p>
        </div>
      ) : (
        <>
          <div className="list-head">
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="見出し・タグ・出会った文を探す"
              aria-label="探す"
            />
            <div className="segmented small">
              {(Object.keys(ORDERS) as Order[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={order === key ? 'on' : ''}
                  onClick={() => setOrder(key)}
                >
                  {ORDERS[key].label}
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="hint">
              {order === 'unfinished' ? '書きかけはありません。' : '見つかりませんでした。'}
            </p>
          ) : (
            <ul className="notes">
              {shown.map((note) => (
                <li key={note.id}>
                  <button type="button" className="note-row" onClick={() => onOpen(note.id)}>
                    <span className="note-title">
                      {isUnfinished(note) && (
                        <span className="dot" title="書きかけ" aria-label="書きかけ" />
                      )}
                      {note.title}
                    </span>
                    {/* 見出しだけの項目で、空の行が余白として残らないようにする。 */}
                    {(note.tags.length > 0 || note.met.length > 0) && (
                      <span className="note-meta">
                        {note.tags.map((tag) => (
                          <span key={tag} className="tag">
                            #{tag}
                          </span>
                        ))}
                        {note.met.length > 0 && (
                          <span className="met-count">出会い {note.met.length}</span>
                        )}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="actions">
        <button type="button" className="primary" onClick={onNew}>
          ＋ 文法を書く
        </button>
      </div>

      <section className="data">
        <h2>控え</h2>
        <p className="hint">
          保存はこの端末のブラウザの中だけです。
          {persisted ? '' : '長く開かないと消される場合があるので、'}
          ときどき書き出しておくと安心です。Markdown はアプリが無くても読めます。
        </p>
        <div className="row">
          <button
            type="button"
            className="ghost"
            disabled={notes.length === 0}
            onClick={() => save('md', toMarkdown(notes), 'text/markdown')}
          >
            Markdown で書き出す
          </button>
          <button
            type="button"
            className="ghost"
            disabled={notes.length === 0}
            onClick={() =>
              save('json', JSON.stringify(buildBackup(notes), null, 2), 'application/json')
            }
          >
            JSON で書き出す
          </button>
          <button type="button" className="ghost" onClick={() => file.current?.click()}>
            JSON を取り込む
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) void load(picked);
          }}
        />
        {message !== '' && <p className="hint">{message}</p>}
      </section>

      <SyncPanel {...sync} />
    </>
  );
}
