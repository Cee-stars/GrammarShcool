import { useCallback, useState } from 'react';
import { NoteEditor } from './components/NoteEditor';
import { NoteList } from './components/NoteList';
import { NoteView } from './components/NoteView';
import { addMet, newNote, type GrammarNote, type Met } from './lib/notes';
import { useNotes } from './lib/useNotes';
import { useSync } from './lib/useSync';
import { reloadFresh, useUpdateCheck } from './lib/useUpdateCheck';

export default function App() {
  const { notes, status, persisted, save, remove, importNotes } = useNotes();
  const stale = useUpdateCheck();

  // 置き場と突き合わせて、端末をまたいで同じ状態にする。
  // 読み込みが終わる前に押すと、空で上書きしかねないので ready を見る。
  const sync = useSync({ notes, ready: status === 'ready', apply: importNotes });
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GrammarNote | null>(null);

  // 消された項目を掴み続けないよう、id で引き直す。見つからなければ一覧に戻る。
  const open = notes.find((note) => note.id === openId) ?? null;

  const saveDraft = useCallback(
    (note: GrammarNote) => {
      void save(note);
      setDraft(null);
      // 書いたものはそのまま読む画面に出す。保存できた手応えになる。
      setOpenId(note.id);
    },
    [save],
  );

  /** 似た項目に出会った文を足して終わる。新しい項目を量産しないための近道。 */
  const attach = useCallback(
    (target: GrammarNote, met: Met) => {
      void save(addMet(target, met));
      setDraft(null);
      setOpenId(target.id);
    },
    [save],
  );

  const addMetToOpen = useCallback(
    (met: Met) => {
      if (!open) return;
      void save(addMet(open, met));
    },
    [open, save],
  );

  const removeOpen = useCallback(() => {
    if (!openId) return;
    void remove(openId);
    setOpenId(null);
  }, [openId, remove]);

  const banner = stale && (
    <div className="update-banner">
      <span>新しい版が公開されています。</span>
      <button type="button" className="primary" onClick={reloadFresh}>
        読み込み直す
      </button>
    </div>
  );

  if (draft) {
    return (
      <>
        {banner}
        <NoteEditor
          key={draft.id}
          draft={draft}
          notes={notes}
          onSave={saveDraft}
          onAttach={attach}
          onCancel={() => setDraft(null)}
        />
      </>
    );
  }

  if (open) {
    return (
      <>
        {banner}
        <NoteView
          key={open.id}
          note={open}
          voice={sync.settings}
          onBack={() => setOpenId(null)}
          onEdit={() => setDraft(open)}
          onAddMet={addMetToOpen}
          onRemove={removeOpen}
        />
      </>
    );
  }

  return (
    <>
      {banner}
      <NoteList
        notes={notes}
        status={status}
        persisted={persisted}
        importNotes={importNotes}
        onOpen={setOpenId}
        onNew={() => setDraft(newNote())}
        sync={sync}
      />
    </>
  );
}
