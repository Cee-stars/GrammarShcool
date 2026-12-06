import { describe, expect, it } from 'vitest';
import {
  addMet,
  byLearned,
  byStuck,
  canSave,
  isGrammarNote,
  isUnfinished,
  mergeNotes,
  newNote,
  normalizeTags,
  search,
  similarTo,
  tidy,
  type GrammarNote,
} from '../notes';

function note(over: Partial<GrammarNote> = {}): GrammarNote {
  return { ...newNote(1000), title: '見出し', ...over };
}

function met(text: string, from = '教材', addedAt = 1000) {
  return { text, from, addedAt };
}

describe('canSave', () => {
  it('見出しだけあれば保存を通す（空欄だらけで置けることが大事）', () => {
    expect(canSave(note({ title: '現在完了' }))).toBe(true);
    expect(canSave(note({ title: '   ' }))).toBe(false);
  });
});

describe('addMet', () => {
  it('出会った文を新しい順に足す', () => {
    const first = addMet(note(), met('I have lost my keys.', '教材A', 2000));
    const second = addMet(first, met('Have you eaten?', '教材B', 3000));

    expect(second.met.map((entry) => entry.text)).toEqual([
      'Have you eaten?',
      'I have lost my keys.',
    ]);
    expect(second.updatedAt).toBe(3000);
  });

  it('同じ文は足さない。同じ教材を練習し直しても増えない', () => {
    const once = addMet(note(), met('I have lost my keys.'));
    const twice = addMet(once, met('  i have LOST my keys.  ', '別の教材', 5000));

    expect(twice.met).toHaveLength(1);
    expect(twice).toBe(once);
  });

  it('空の文は足さない', () => {
    expect(addMet(note(), met('   ')).met).toHaveLength(0);
  });
});

describe('並び替え', () => {
  it('byStuck は何度もぶつかっている順', () => {
    const once = note({ id: 'a', met: [met('x')], updatedAt: 9000 });
    const thrice = note({ id: 'b', met: [met('x'), met('y'), met('z')], updatedAt: 1000 });

    expect(byStuck([once, thrice]).map((entry) => entry.id)).toEqual(['b', 'a']);
  });

  it('byLearned は学んだ順', () => {
    const old = note({ id: 'a', createdAt: 100 });
    const recent = note({ id: 'b', createdAt: 900 });

    expect(byLearned([recent, old]).map((entry) => entry.id)).toEqual(['a', 'b']);
  });
});

describe('isUnfinished', () => {
  it('なぜそうなるかが空、または出会った文が無いものを書きかけとする', () => {
    expect(isUnfinished(note({ why: '', met: [met('x')] }))).toBe(true);
    expect(isUnfinished(note({ why: 'have は持っている', met: [] }))).toBe(true);
    expect(isUnfinished(note({ why: 'have は持っている', met: [met('x')] }))).toBe(false);
  });
});

describe('normalizeTags', () => {
  it('記号と重複を落とす', () => {
    expect(normalizeTags('#時制, have+過去分詞、時制')).toEqual(['時制', 'have+過去分詞']);
  });

  it('空白では切らない。見出しをそのまま貼っても 1 語ずつに割れない', () => {
    expect(normalizeTags('too ~ to V, enough to V')).toEqual(['too ~ to V', 'enough to V']);
  });
});

describe('tidy', () => {
  it('空欄を落として整える', () => {
    const tidied = tidy(
      note({
        title: '  現在完了  ',
        met: [met('  I have lost my keys.  ', '  教材A  '), met('   ', '教材B')],
        contrasts: [
          { form: '', means: '' },
          { form: 'I lost my keys.', means: '' },
        ],
        tags: ['#時制', '時制'],
      }),
      7000,
    );

    expect(tidied.title).toBe('現在完了');
    expect(tidied.met).toEqual([met('I have lost my keys.', '教材A')]);
    // 片側だけ埋まった行は残す。書きかけで置けるほうが大事。
    expect(tidied.contrasts).toEqual([{ form: 'I lost my keys.', means: '' }]);
    expect(tidied.tags).toEqual(['時制']);
    expect(tidied.updatedAt).toBe(7000);
  });
});

describe('search', () => {
  const notes = [
    note({
      id: 'a',
      title: '現在完了は過去の話ではなく、今の話',
      tags: ['時制', 'have+過去分詞'],
      met: [met('I have lost my keys.')],
    }),
    note({ id: 'b', title: 'as は「同時」が芯', tags: ['接続詞'], why: '同時に起きている' }),
  ];

  it('空の検索語では絞らない', () => {
    expect(search(notes, '   ')).toHaveLength(2);
  });

  it('タグに # が付いていても当たる', () => {
    expect(search(notes, '#時制').map((entry) => entry.id)).toEqual(['a']);
  });

  it('複数の語はすべて含むものだけ返す', () => {
    expect(search(notes, '時制 keys').map((entry) => entry.id)).toEqual(['a']);
    expect(search(notes, '時制 接続詞')).toHaveLength(0);
  });

  it('英語は大文字小文字を問わない', () => {
    expect(search(notes, 'LOST').map((entry) => entry.id)).toEqual(['a']);
  });
});

describe('similarTo', () => {
  const notes = [
    note({ id: 'perfect', title: '現在完了', met: [met('I have lost my keys.')] }),
    note({ id: 'as', title: 'as は同時', met: [met('I saw it as I left.')] }),
    note({ id: 'if', title: '仮定法', met: [met('I would go if I had time.')] }),
  ];

  it('珍しい語を手がかりにする。どの項目にもある語（I）では決まらない', () => {
    expect(similarTo(notes, 'I have lost my phone.')[0]?.id).toBe('perfect');
  });

  it('語の単位で見る。as が last に当たらない', () => {
    // 共通する語を 1 つも持たない文を渡す。部分一致で見ていれば last が as を拾ってしまう。
    expect(similarTo([notes[1]], 'He gets up at last.')).toHaveLength(0);
  });

  it('日本語だけの入力では候補を出さない', () => {
    expect(similarTo(notes, '現在完了について')).toHaveLength(0);
  });

  it('出す件数を限る', () => {
    expect(similarTo(notes, 'I have seen it as I would go.', 2)).toHaveLength(2);
  });
});

describe('isGrammarNote', () => {
  it('形が揃っているものだけ受け入れる', () => {
    expect(isGrammarNote(note())).toBe(true);
    expect(isGrammarNote(null)).toBe(false);
    expect(isGrammarNote({ ...note(), met: [{ text: 'x' }] })).toBe(false);
    expect(isGrammarNote({ ...note(), tags: 'タグ' })).toBe(false);
    expect(isGrammarNote({ ...note(), id: '' })).toBe(false);
  });
});

describe('mergeNotes', () => {
  it('本文は新しいほうを採り、出会った文は両方残す', () => {
    const here = note({
      id: 'same',
      why: 'こちらの理解',
      met: [met('I have lost my keys.', '教材A', 1000)],
      createdAt: 100,
      updatedAt: 1000,
    });
    const there = note({
      id: 'same',
      why: '書き直した理解',
      met: [met('Have you eaten?', '教材B', 2000)],
      createdAt: 500,
      updatedAt: 2000,
    });

    const [merged] = mergeNotes([here], [there]);

    expect(merged.why).toBe('書き直した理解');
    expect(merged.met.map((entry) => entry.text)).toEqual([
      'Have you eaten?',
      'I have lost my keys.',
    ]);
    expect(merged.createdAt).toBe(100);
    expect(merged.updatedAt).toBe(2000);
  });

  it('同じファイルを二度取り込んでも増えない', () => {
    const only = note({ id: 'one', met: [met('I have lost my keys.')] });

    const once = mergeNotes([], [only]);
    const twice = mergeNotes(once, [only]);

    expect(twice).toHaveLength(1);
    expect(twice[0].met).toHaveLength(1);
  });

  it('知らない項目は足す', () => {
    const merged = mergeNotes([note({ id: 'a' })], [note({ id: 'b' })]);
    expect(merged.map((entry) => entry.id).sort()).toEqual(['a', 'b']);
  });
});
