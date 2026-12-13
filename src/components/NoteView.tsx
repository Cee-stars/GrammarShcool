import { useState } from 'react';
import { isUnfinished, type GrammarNote, type Met } from '../lib/notes';
import type { SyncSettings } from '../lib/sync';
import { DrillPanel } from './DrillPanel';
import { GrowTextarea } from './GrowTextarea';
import { MarkedText } from './MarkedText';

function formatDate(time: number): string {
  return new Date(time).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
}

interface Props {
  note: GrammarNote;
  /** 置き場の設定。聞き取りの読み上げに使う。 */
  voice: SyncSettings | null;
  onBack: () => void;
  onEdit: () => void;
  onAddMet: (met: Met) => void;
  onRemove: () => void;
}

export function NoteView({ note, voice, onBack, onEdit, onAddMet, onRemove }: Props) {
  // 読むのと聞くのは別の練習なので、同じ項目の中で切り替える。
  const [mode, setMode] = useState<'read' | 'listen'>('read');
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [from, setFrom] = useState('');

  const add = () => {
    onAddMet({ text, from, addedAt: Date.now() });
    setText('');
    setFrom('');
    setAdding(false);
  };

  return (
    <article className="note">
      <div className="note-head">
        <button type="button" className="ghost" onClick={onBack}>
          ← 一覧
        </button>
        <button type="button" className="ghost" onClick={onEdit}>
          書き直す
        </button>
      </div>

      <h1>{note.title}</h1>

      <p className="note-meta">
        {note.tags.map((tag) => (
          <span key={tag} className="tag">
            #{tag}
          </span>
        ))}
        <span className="muted">{formatDate(note.createdAt)}</span>
      </p>

      <div className="segmented" role="tablist" aria-label="この項目の見かた">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'read'}
          className={mode === 'read' ? 'on' : undefined}
          onClick={() => setMode('read')}
        >
          読む
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'listen'}
          className={mode === 'listen' ? 'on' : undefined}
          onClick={() => setMode('listen')}
        >
          聞き取り
        </button>
      </div>

      {mode === 'listen' && <DrillPanel note={note} voice={voice} />}

      {mode === 'read' && isUnfinished(note) && (
        <p className="hint warn">
          書きかけです。
          {note.met.length === 0 && '出会った文がまだありません。'}
          {note.why.trim() === '' &&
            'なぜそうなるかを自分の言葉で書くと、読み返したときに効きます。'}
        </p>
      )}

      {mode === 'read' && (
        <>
          <section>
            <h2>出会った文</h2>
            {note.met.length === 0 && <p className="hint">まだありません。</p>}
            {note.met.map((met) => (
              <blockquote key={`${met.addedAt}-${met.text}`}>
                <p>
                  <MarkedText text={met.text} />
                </p>
                <footer>
                  {met.from !== '' && <span>{met.from}</span>}
                  <span className="muted">{formatDate(met.addedAt)}</span>
                </footer>
              </blockquote>
            ))}

            {adding ? (
              <div className="met-form">
                <GrowTextarea
                  className="sentence"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="また出会った文"
                  autoFocus
                />
                <input
                  type="text"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  placeholder="どの教材で出てきたか"
                />
                <div className="row">
                  <button
                    type="button"
                    className="primary"
                    disabled={text.trim() === ''}
                    onClick={add}
                  >
                    足す
                  </button>
                  <button type="button" className="ghost" onClick={() => setAdding(false)}>
                    やめる
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="ghost" onClick={() => setAdding(true)}>
                ＋ また出会った
              </button>
            )}
          </section>

          {note.summary !== '' && (
            <section>
              <h2>一言で</h2>
              <p className="body">
                <MarkedText text={note.summary} />
              </p>
            </section>
          )}

          {note.why !== '' && (
            <section>
              <h2>なぜそうなるか</h2>
              <p className="body">
                <MarkedText text={note.why} />
              </p>
            </section>
          )}

          {note.contrasts.length > 0 && (
            <section>
              <h2>混ざりやすいもの</h2>
              <table>
                <thead>
                  <tr>
                    <th>形</th>
                    <th>言っていること</th>
                  </tr>
                </thead>
                <tbody>
                  {note.contrasts.map((row, index) => (
                    <tr key={index}>
                      <td>
                        <MarkedText text={row.form} />
                      </td>
                      <td>
                        <MarkedText text={row.means} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <div className="note-foot">
            <button
              type="button"
              className="ghost danger"
              onClick={() => {
                if (window.confirm(`「${note.title}」を消しますか。元に戻せません。`)) onRemove();
              }}
            >
              この項目を消す
            </button>
          </div>
        </>
      )}
    </article>
  );
}
