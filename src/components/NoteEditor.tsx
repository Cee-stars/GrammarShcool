import { useMemo, useState } from 'react';
import {
  canSave,
  normalizeTags,
  similarTo,
  tidy,
  type Contrast,
  type GrammarNote,
  type Met,
} from '../lib/notes';
import { GrowTextarea } from './GrowTextarea';
import { SimilarNotes } from './SimilarNotes';

/** 候補を出し始める文の長さ。短すぎるうちは当てにならず、邪魔になるだけ。 */
const SIMILAR_FROM = 8;

function emptyMet(): Met {
  return { text: '', from: '', addedAt: Date.now() };
}

interface Props {
  draft: GrammarNote;
  /** 似た項目を探すための全項目。 */
  notes: GrammarNote[];
  onSave: (note: GrammarNote) => void;
  /** 既存項目に出会った文を足して終わる経路。 */
  onAttach: (target: GrammarNote, met: Met) => void;
  onCancel: () => void;
}

export function NoteEditor({ draft, notes, onSave, onAttach, onCancel }: Props) {
  // 空の行も持ったまま編集し、保存の直前に tidy で落とす。
  const [note, setNote] = useState<GrammarNote>(() => ({
    ...draft,
    met: draft.met.length > 0 ? draft.met : [emptyMet()],
  }));
  // タグは入力中の見た目をそのまま保つ。区切りの解釈は保存のときだけ。
  const [tagText, setTagText] = useState(draft.tags.join(' '));

  const isNew = !notes.some((existing) => existing.id === draft.id);
  const firstMet = note.met[0]?.text ?? '';

  const candidates = useMemo(() => {
    if (!isNew || firstMet.trim().length < SIMILAR_FROM) return [];
    return similarTo(notes, firstMet);
  }, [isNew, notes, firstMet]);

  const change = (patch: Partial<GrammarNote>) => setNote((current) => ({ ...current, ...patch }));

  const changeMet = (index: number, patch: Partial<Met>) =>
    change({ met: note.met.map((met, at) => (at === index ? { ...met, ...patch } : met)) });

  const changeContrast = (index: number, patch: Partial<Contrast>) =>
    change({
      contrasts: note.contrasts.map((row, at) => (at === index ? { ...row, ...patch } : row)),
    });

  const ready = canSave(note);

  return (
    <div className="editor">
      <div className="note-head">
        <button type="button" className="ghost" onClick={onCancel}>
          ← やめる
        </button>
        <button
          type="button"
          className="primary"
          disabled={!ready}
          onClick={() => onSave(tidy({ ...note, tags: normalizeTags(tagText) }))}
        >
          保存
        </button>
      </div>

      <div className="field">
        <label htmlFor="title">見出し</label>
        <p className="hint">自分の言葉で一文。あとで読んだときに、これだけで思い出せる形に。</p>
        <input
          id="title"
          type="text"
          value={note.title}
          onChange={(event) => change({ title: event.target.value })}
          placeholder="現在完了は過去の話ではなく、今の話"
          autoFocus
        />
        {!ready && <p className="hint">見出しだけ埋めれば保存できます。あとは空でも大丈夫です。</p>}
      </div>

      <div className="field">
        <label>出会った文</label>
        <p className="hint">
          作った例文ではなく、自分が実際に詰まった文を。これがこの文法書の中身になります。
        </p>

        {note.met.map((met, index) => (
          <div key={index} className="met-form">
            <GrowTextarea
              className="sentence"
              value={met.text}
              onChange={(event) => changeMet(index, { text: event.target.value })}
              placeholder="I've lost my keys."
            />
            <div className="row">
              <input
                type="text"
                value={met.from}
                onChange={(event) => changeMet(index, { from: event.target.value })}
                placeholder="どの教材で出てきたか"
              />
              {note.met.length > 1 && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => change({ met: note.met.filter((_, at) => at !== index) })}
                >
                  消す
                </button>
              )}
            </div>
          </div>
        ))}

        <button
          type="button"
          className="ghost"
          onClick={() => change({ met: [...note.met, emptyMet()] })}
        >
          ＋ 出会った文を足す
        </button>

        <SimilarNotes
          candidates={candidates}
          onAttach={(target) => onAttach(target, { ...note.met[0], addedAt: Date.now() })}
        />
      </div>

      <div className="field">
        <label htmlFor="tags">タグ</label>
        <p className="hint">
          空白か読点で区切る。日本語と英語の形を両方入れておくと、どちらで思い出しても当たります。
        </p>
        <input
          id="tags"
          type="text"
          value={tagText}
          onChange={(event) => setTagText(event.target.value)}
          placeholder="時制 have+過去分詞"
        />
      </div>

      <div className="field">
        <label htmlFor="summary">一言で</label>
        <GrowTextarea
          id="summary"
          className="short"
          value={note.summary}
          onChange={(event) => change({ summary: event.target.value })}
          placeholder="過去に起きたことを、今どうなっているかを言うために使う。"
        />
      </div>

      <div className="field">
        <label htmlFor="why">なぜそうなるか</label>
        <p className="hint">
          丸写しにすると、あとで読んでも何も起きません。間違っていてもいいので自分の理解を。
        </p>
        <GrowTextarea
          id="why"
          value={note.why}
          onChange={(event) => change({ why: event.target.value })}
          placeholder="have は本来「持っている」。「鍵をなくした状態を今持っている」が直訳。"
        />
      </div>

      <div className="field">
        <label>混ざりやすいもの</label>

        {note.contrasts.map((row, index) => (
          <div key={index} className="row contrast-row">
            <input
              type="text"
              value={row.form}
              onChange={(event) => changeContrast(index, { form: event.target.value })}
              placeholder="I lost my keys."
            />
            <input
              type="text"
              value={row.means}
              onChange={(event) => changeContrast(index, { means: event.target.value })}
              placeholder="なくした（今あるかは不明）"
            />
            <button
              type="button"
              className="ghost"
              onClick={() => change({ contrasts: note.contrasts.filter((_, at) => at !== index) })}
            >
              消す
            </button>
          </div>
        ))}

        <button
          type="button"
          className="ghost"
          onClick={() => change({ contrasts: [...note.contrasts, { form: '', means: '' }] })}
        >
          ＋ 行を足す
        </button>
      </div>
    </div>
  );
}
