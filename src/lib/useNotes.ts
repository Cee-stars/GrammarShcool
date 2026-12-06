import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteNote, listNotes, requestPersistentStorage, saveNote } from './db';
import { byRecent, mergeNotes, type GrammarNote } from './notes';
import { hasSeeded, markSeeded, SEED_NOTES } from './seed';

/** 保存が使えない環境（プライベートモードなど）では unavailable になる。読むことは続けられる。 */
export type NotesStatus = 'loading' | 'ready' | 'unavailable';

export interface NotesApi {
  notes: GrammarNote[];
  status: NotesStatus;
  /** ブラウザが保存領域を消さないと約束したか。 */
  persisted: boolean;
  save: (note: GrammarNote) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** 書き出したファイルから取り込む。取り込んだあとの総数を返す。 */
  importNotes: (incoming: GrammarNote[]) => Promise<number>;
}

export function useNotes(): NotesApi {
  const [notes, setNotes] = useState<GrammarNote[]>([]);
  const [status, setStatus] = useState<NotesStatus>('loading');
  const [persisted, setPersisted] = useState(false);

  // 取り込みは最新の一覧を要るが、依存配列に出すと関数が作り直されるので ref で読む。
  const latest = useRef<GrammarNote[]>([]);
  latest.current = notes;

  useEffect(() => {
    listNotes()
      .then(async (loaded) => {
        // 初めて開いた端末は空なので、手元の文法書を入れてから見せる。
        if (loaded.length === 0 && !hasSeeded()) {
          try {
            for (const note of SEED_NOTES) await saveNote(note);
            markSeeded();
            setNotes(byRecent(SEED_NOTES));
            setStatus('ready');
            return;
          } catch {
            // 書き込めなくても、読むだけはできるようにして進む。
            setNotes(byRecent(SEED_NOTES));
            setStatus('unavailable');
            return;
          }
        }
        setNotes(loaded);
        setStatus('ready');
      })
      .catch(() => setStatus('unavailable'));
    // 保存を消されないよう、開いた時点で頼んでおく。
    void requestPersistentStorage().then(setPersisted);
  }, []);

  const save = useCallback(async (note: GrammarNote) => {
    // 画面はすぐ更新する。書き込みを待たせると、保存した手応えが遅れる。
    setNotes((previous) => {
      const without = previous.filter((existing) => existing.id !== note.id);
      return [note, ...without].sort((a, b) => b.updatedAt - a.updatedAt);
    });
    try {
      await saveNote(note);
    } catch {
      setStatus('unavailable');
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    // 保存と同じく、画面を先に更新する。消したのに一覧に残って見えると、
    // 消せなかったのか待てばいいのか分からない。
    setNotes((previous) => previous.filter((note) => note.id !== id));
    try {
      await deleteNote(id);
    } catch {
      setStatus('unavailable');
    }
  }, []);

  const importNotes = useCallback(async (incoming: GrammarNote[]) => {
    const merged = mergeNotes(latest.current, incoming);
    try {
      for (const note of merged) await saveNote(note);
    } catch {
      setStatus('unavailable');
      return 0;
    }
    setNotes(merged);
    return merged.length;
  }, []);

  return { notes, status, persisted, save, remove, importNotes };
}
