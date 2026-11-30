import type { GrammarNote } from '../lib/notes';

interface Props {
  candidates: GrammarNote[];
  onAttach: (note: GrammarNote) => void;
}

/**
 * 貼った文に近い既存項目を「これ？」と出す。
 *
 * 同じ文法の項目が 3 つ 4 つに散るのを、作る前に止めるための画面。
 * 選べば出会った文を 1 件足すだけで終わり、新しい項目は増えない。
 */
export function SimilarNotes({ candidates, onAttach }: Props) {
  if (candidates.length === 0) return null;

  return (
    <div className="similar">
      <p className="hint">同じ文法かもしれない項目があります。これなら、足すだけで済みます。</p>
      <ul>
        {candidates.map((note) => (
          <li key={note.id}>
            <span className="note-title">{note.title}</span>
            <button type="button" className="ghost" onClick={() => onAttach(note)}>
              これに足す
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
